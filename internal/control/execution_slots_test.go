package control

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"
)

func awaitSessionState(t *testing.T, c *Controller, sid, state string) *Session {
	t.Helper()
	deadline := time.Now().Add(8 * time.Second)
	for time.Now().Before(deadline) {
		s, err := c.Get("tenant-a", sid)
		if err != nil {
			t.Fatal(err)
		}
		if s.State == state {
			return s
		}
		time.Sleep(10 * time.Millisecond)
	}
	s, _ := c.Get("tenant-a", sid)
	t.Fatalf("%s: wanted %s, got %s", sid, state, s.State)
	return nil
}

func TestExecutionSlotsConcurrentAdmissionAndRestart(t *testing.T) {
	cfg := testConfig(t)
	cfg.ExecutionSlots, cfg.SchedulerInterval = 2, 10*time.Millisecond
	c, err := New(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if c != nil {
			c.Close()
		}
	}()
	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			id := fmt.Sprintf("station-%d", i)
			if _, err := c.Create(context.Background(), "tenant-a", CreateSession{SessionID: id, WorkspaceID: id}); err != nil {
				t.Error(err)
			}
		}(i)
	}
	wg.Wait()
	c.lock()
	pool, _ := c.executionPoolLocked("tenant-a", time.Now())
	firstQueued := c.slotWaitersLocked()[0].session.SessionID
	c.mu.Unlock()
	if pool.Used != 2 || pool.Peak != 2 || pool.Queued != 6 {
		t.Fatalf("bad admission: %+v", pool)
	}
	for _, s := range c.List("tenant-a") {
		if s.State == "QUEUED" && s.Actor.UID != "" {
			t.Fatal("queued session created an actor")
		}
	}
	if err := c.Close(); err != nil {
		t.Fatal(err)
	}
	c = nil
	c, err = New(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range c.List("tenant-a") {
		if s.State == "RUNNING" {
			if _, _, err := c.Lifecycle(context.Background(), "tenant-a", s.SessionID, "suspend", LifecycleRequest{OperationID: "free-slot", ExpectedEpoch: s.Epoch}); err != nil {
				t.Fatal(err)
			}
			break
		}
	}
	admitted := awaitSessionState(t, c, firstQueued, "RUNNING")
	replay, err := c.Create(context.Background(), "tenant-a", CreateSession{SessionID: firstQueued, WorkspaceID: firstQueued})
	if err != nil || replay.Actor.UID != admitted.Actor.UID {
		t.Fatal("replay changed admitted identity", err)
	}
	c.lock()
	pool, _ = c.executionPoolLocked("tenant-a", time.Now())
	c.mu.Unlock()
	if pool.Used != 2 || pool.Peak != 2 || pool.Queued != 5 || pool.SlotSeconds <= 0 {
		t.Fatalf("queue did not survive restart: %+v", pool)
	}
}

func TestExecutionSlotsResumeCannotOverbook(t *testing.T) {
	cfg := testConfig(t)
	cfg.ExecutionSlots = 1
	c := newTestController(t, cfg)
	for _, id := range []string{"one", "two"} {
		createTestSession(t, c, "tenant-a", id)
		if _, _, err := c.Lifecycle(context.Background(), "tenant-a", id, "suspend", LifecycleRequest{OperationID: "sleep", ExpectedEpoch: 1}); err != nil {
			t.Fatal(err)
		}
	}
	var wg sync.WaitGroup
	for _, id := range []string{"one", "two"} {
		wg.Add(1)
		go func(id string) {
			defer wg.Done()
			_, _, err := c.Lifecycle(context.Background(), "tenant-a", id, "resume", LifecycleRequest{OperationID: "wake", ExpectedEpoch: 1})
			if err != nil {
				assertCode(t, err, "resume_capacity_wait")
			}
		}(id)
	}
	wg.Wait()
	var running, waiting *Session
	for _, s := range c.List("tenant-a") {
		if s.State == "RUNNING" {
			running = s
		} else {
			waiting = s
		}
	}
	if running == nil || waiting == nil || waiting.State != "SUSPENDED" || waiting.Epoch != 1 || waiting.Lifecycle["wake"].AttemptCount != 0 {
		t.Fatal("resume mutated without a slot", running, waiting)
	}
	_, _, err := c.Lifecycle(context.Background(), "tenant-a", running.SessionID, "suspend", LifecycleRequest{OperationID: "free", ExpectedEpoch: running.Epoch})
	if err != nil {
		t.Fatal(err)
	}
	time.Sleep(time.Until(waiting.Lifecycle["wake"].RetryAfter))
	woken, _, err := c.Lifecycle(context.Background(), "tenant-a", waiting.SessionID, "resume", LifecycleRequest{OperationID: "wake", ExpectedEpoch: 1})
	if err != nil || woken.Epoch != 2 || woken.Lifecycle["wake"].AttemptCount != 1 {
		t.Fatal("same operation did not resume", woken, err)
	}
}

func TestExecutionSlotsThreeWorkstationsTwoSlots(t *testing.T) {
	cfg := testConfig(t)
	cfg.ExecutionSlots, cfg.EnableWorkbenchTasks, cfg.EnableAutonomousScheduler = 2, true, true
	cfg.SchedulerPolicy, cfg.SchedulerInterval = "agentcloud-v2", 20*time.Millisecond
	cfg.ModelTimeout = 10 * time.Second
	c := newTestController(t, cfg)
	for _, id := range []string{"one", "two", "three"} {
		s := createTestSession(t, c, "tenant-a", id)
		if id == "three" && s.State != "QUEUED" {
			t.Fatalf("third session should wait: %s", s.State)
		}
	}
	for _, id := range []string{"one", "two", "three"} {
		if _, err := c.StartTask("tenant-a", id, StartTask{ID: "repair", Prompt: "修复平均值", Source: "scripted-demo"}); err != nil {
			t.Fatal(err)
		}
	}
	for _, id := range []string{"one", "two", "three"} {
		if task := awaitTask(t, c, id, "repair"); task.Status != "COMPLETED" {
			t.Fatalf("task failed: %+v", task)
		}
		awaitSessionState(t, c, id, "SUSPENDED")
	}
	s, _ := c.Get("tenant-a", "one")
	if _, err := c.ReturnDemand(context.Background(), "tenant-a", "one", LifecycleRequest{OperationID: "read-file", ExpectedEpoch: s.Epoch}); err != nil {
		t.Fatal(err)
	}
	s = awaitSessionState(t, c, "one", "RUNNING")
	read, err := c.Tool(context.Background(), "tenant-a", "one", ToolRequest{ID: "read", Epoch: s.Epoch, Kind: "file_read", Path: s.Tasks["repair"].Directory + "/solution.py"})
	if err != nil || read.Result.Content != demoFixed {
		t.Fatal("restored file changed", err)
	}
	c.lock()
	pool, _ := c.executionPoolLocked("tenant-a", time.Now())
	c.mu.Unlock()
	if pool.Peak != 2 || pool.Used > 2 || pool.Queued != 0 {
		t.Fatalf("invalid shared pool: %+v", pool)
	}
}

func TestExecutionSlotsActiveToolHoldsSlot(t *testing.T) {
	cfg := testConfig(t)
	cfg.ExecutionSlots, cfg.EnableAutonomousScheduler, cfg.SchedulerPolicy = 1, true, "agentcloud-v2"
	cfg.SchedulerInterval = 10 * time.Millisecond
	c := newTestController(t, cfg)
	createTestSession(t, c, "tenant-a", "busy")
	result := make(chan error, 1)
	go func() {
		_, err := c.Tool(context.Background(), "tenant-a", "busy", ToolRequest{ID: "slow", Epoch: 1, Kind: "shell", Command: "sleep 3; printf done"})
		result <- err
	}()
	deadline := time.Now().Add(time.Second)
	for {
		s, _ := c.Get("tenant-a", "busy")
		if s.ActiveTools == 1 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("tool did not start")
		}
		time.Sleep(10 * time.Millisecond)
	}
	queued := createTestSession(t, c, "tenant-a", "waiting")
	if queued.State != "QUEUED" {
		t.Fatal("capacity exceeded while tool runs")
	}
	time.Sleep(2200 * time.Millisecond)
	s, _ := c.Get("tenant-a", "busy")
	if s.State != "RUNNING" || s.ActiveTools != 1 || s.Manifest != nil {
		t.Fatalf("active tool was suspended: %+v", s)
	}
	if err := <-result; err != nil {
		t.Fatal(err)
	}
	awaitSessionState(t, c, "waiting", "RUNNING")
}

func TestLocalSnapshotRetentionPreservesRestore(t *testing.T) {
	cfg := testConfig(t)
	c := newTestController(t, cfg)
	s := createTestSession(t, c, "tenant-a", "retention")
	for i := 0; i < 4; i++ {
		var err error
		s, _, err = c.Lifecycle(context.Background(), "tenant-a", s.SessionID, "suspend", LifecycleRequest{OperationID: fmt.Sprintf("sleep-%d", i), ExpectedEpoch: s.Epoch})
		if err != nil {
			t.Fatal(err)
		}
		s, _, err = c.Lifecycle(context.Background(), "tenant-a", s.SessionID, "resume", LifecycleRequest{OperationID: fmt.Sprintf("wake-%d", i), ExpectedEpoch: s.Epoch})
		if err != nil {
			t.Fatal(err)
		}
	}
	files, err := os.ReadDir(filepath.Join(cfg.DataDir, "snapshots", "tenant-a", "retention"))
	if err != nil || len(files) != 2 {
		t.Fatal("snapshot retention", len(files), err)
	}
}
