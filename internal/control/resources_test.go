package control

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func resourceTestConfig(t *testing.T) Config {
	cfg := testConfig(t)
	cfg.Resources = ResourceConfig{Enabled: true, Concurrency: 1, Threads: 1, MemoryMB: 16, ReserveMB: 16, QueueTimeout: 10 * time.Second}
	return cfg
}

func resourceWait(t *testing.T, check func() bool) {
	t.Helper()
	until := time.Now().Add(8 * time.Second)
	for !check() {
		if time.Now().After(until) {
			t.Fatal("resource condition timed out")
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func receiptDone(t *testing.T, c *Controller, sid, id string) *ToolReceipt {
	t.Helper()
	var out *ToolReceipt
	resourceWait(t, func() bool {
		r, err := c.ToolStatus("tenant-a", sid, id)
		if err != nil {
			t.Fatal(err)
		}
		out = r
		return r.Status != "QUEUED" && r.Status != "RUNNING"
	})
	return out
}

func TestResourceQueueIdentityLightToolsAndModelProgress(t *testing.T) {
	cfg := resourceTestConfig(t)
	c := newTestController(t, cfg)
	a := createTestSession(t, c, "tenant-a", "a")
	b := createTestSession(t, c, "tenant-a", "b")
	input := ToolRequest{ID: "busy", Epoch: a.Epoch, Kind: "shell", TimeoutMS: 10000, Command: "python3 -u -c 'import os,time; from pathlib import Path; data=bytearray(24*1024*1024); print(os.environ[\"OMP_NUM_THREADS\"],flush=True); Path(\"ready\").write_text(\"ready\");\nwhile not Path(\"release\").exists(): time.sleep(.01)'"}
	if r, err := c.Tool(context.Background(), "tenant-a", "a", input); err != nil || r.Status != "QUEUED" {
		t.Fatalf("queue: %v %v", r, err)
	}
	root := filepath.Join(cfg.DataDir, "workspaces", "tenant-a", "a")
	resourceWait(t, func() bool { _, err := os.Stat(filepath.Join(root, "ready")); return err == nil })
	second := ToolRequest{ID: "queued", Epoch: b.Epoch, Kind: "shell", Command: "printf executed > marker"}
	first, err := c.Tool(context.Background(), "tenant-a", "b", second)
	if err != nil {
		t.Fatal(err)
	}
	duplicate, err := c.Tool(context.Background(), "tenant-a", "b", second)
	if err != nil || duplicate.Status != "QUEUED" || duplicate.QueuedAt == nil || !duplicate.QueuedAt.Equal(*first.QueuedAt) {
		t.Fatalf("duplicate: %v %v", duplicate, err)
	}
	changed := second
	changed.Command = "printf changed"
	_, err = c.Tool(context.Background(), "tenant-a", "b", changed)
	assertCode(t, err, "payload_conflict")
	_, err = c.CancelTool("tenant-b", "b", "queued")
	assertCode(t, err, "session_not_found")
	view := c.resources.view("tenant-b")
	if len(view.Jobs) != 0 || view.Running != 1 {
		t.Fatalf("tenant isolation: %+v", view)
	}
	if r, err := c.Tool(context.Background(), "tenant-a", "b", ToolRequest{ID: "light", Epoch: b.Epoch, Kind: "file_write", Path: "note", Content: "ready"}); err != nil || r.Status != "COMPLETED" {
		t.Fatalf("light tool blocked: %v %v", r, err)
	}
	if _, err = c.Submit("tenant-a", "b", "model", json.RawMessage(`{"model":"controlled"}`)); err != nil {
		t.Fatal(err)
	}
	resourceWait(t, func() bool {
		r, err := c.Request("tenant-a", "b", "model", 0)
		return err == nil && r.Status == "COMPLETED"
	})
	resourceWait(t, func() bool { return c.resources.view("tenant-a").Jobs[0].Usage.PeakRSSBytes >= 24<<20 })
	if _, err = c.CancelTool("tenant-a", "b", "queued"); err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(root, "release"), []byte("go"), 0600); err != nil {
		t.Fatal(err)
	}
	r := receiptDone(t, c, "a", "busy")
	if r.Status != "COMPLETED" || r.Result.Usage == nil || !r.Result.Usage.GroupDrained || r.Result.Usage.PeakRSSBytes < 24<<20 || strings.TrimSpace(r.Result.Stdout) != "1" {
		t.Fatalf("usage/cleanup: %+v", r)
	}
	if r := receiptDone(t, c, "b", "queued"); r.Status != "CANCELED" || r.Sequence != 0 {
		t.Fatalf("canceled: %+v", r)
	}
	if _, err = os.Stat(filepath.Join(cfg.DataDir, "workspaces", "tenant-a", "b", "marker")); !os.IsNotExist(err) {
		t.Fatalf("canceled command executed: %v", err)
	}
	resourceWait(t, func() bool { return len(c.resources.view("tenant-a").Jobs) == 0 })
}

func TestResourceRunningCancellationCleansChildGroup(t *testing.T) {
	cfg := resourceTestConfig(t)
	c := newTestController(t, cfg)
	s := createTestSession(t, c, "tenant-a", "cancel")
	_, err := c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "run", Epoch: s.Epoch, Kind: "shell", TimeoutMS: 20000, Command: "python3 -u -c 'import subprocess,time; from pathlib import Path; p=subprocess.Popen([\"sleep\",\"60\"]); Path(\"ready\").write_text(str(p.pid)); time.sleep(60)'"})
	if err != nil {
		t.Fatal(err)
	}
	resourceWait(t, func() bool {
		v := c.resources.view("tenant-a")
		return len(v.Jobs) > 0 && v.Jobs[0].Usage.Processes >= 2
	})
	if _, err = c.CancelTool("tenant-a", s.SessionID, "run"); err != nil {
		t.Fatal(err)
	}
	r := receiptDone(t, c, s.SessionID, "run")
	if r.Status != "OUTCOME_UNKNOWN" || r.Result.Usage == nil || !r.Result.Usage.GroupDrained {
		t.Fatalf("running cancellation: %+v", r)
	}
	state, _ := c.Get("tenant-a", s.SessionID)
	if state.State != "RECOVERY_REQUIRED" {
		t.Fatal(state.State)
	}
	resourceWait(t, func() bool { return c.resources.view("tenant-a").Running == 0 })
}

func TestResourceQueueRechecksGateAndRestartPreservesReceipts(t *testing.T) {
	cfg := resourceTestConfig(t)
	cfg.Resources.ReserveMB = 1048576
	c, err := New(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	s := createTestSession(t, c, "tenant-a", "closed")
	_, err = c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "queued", Epoch: s.Epoch, Kind: "shell", Command: "touch should-not-run"})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err = c.Lifecycle(context.Background(), "tenant-a", s.SessionID, "suspend", LifecycleRequest{OperationID: "suspend", ExpectedEpoch: s.Epoch}); err != nil {
		t.Fatal(err)
	}
	// Let the waiting command obtain a budget after the lifecycle changed.
	c.resources.mu.Lock()
	c.resources.cfg.ReserveMB = 16
	c.resources.notifyLocked()
	c.resources.mu.Unlock()
	r := receiptDone(t, c, s.SessionID, "queued")
	if r.Status != "CANCELED" || r.Sequence != 0 {
		t.Fatalf("stale queued operation: %+v", r)
	}
	if err = c.Close(); err != nil {
		t.Fatal(err)
	}
	reopened := newTestController(t, cfg)
	r, err = reopened.ToolStatus("tenant-a", s.SessionID, "queued")
	if err != nil || r.Status != "CANCELED" {
		t.Fatalf("restart: %v %v", r, err)
	}
}

func TestResourceAdmissionPressureAndSessionFairness(t *testing.T) {
	cfg := ResourceConfig{Enabled: true, Concurrency: 1, Threads: 1, MemoryMB: 16, ReserveMB: 16, QueueTimeout: 30 * time.Millisecond}
	p := newResourcePool(cfg)
	p.host.MemoryAvailable = true
	p.host.MemoryAvailableBytes = 1 << 30
	a, _ := p.enqueue(context.Background(), "tenant-a", "a", "one", time.Now())
	if err := p.acquire(a); err != nil {
		t.Fatal(err)
	}
	a2, _ := p.enqueue(context.Background(), "tenant-a", "a", "two", time.Now())
	b, _ := p.enqueue(context.Background(), "tenant-a", "b", "one", time.Now())
	p.release(a)
	p.mu.Lock()
	next := p.candidateLocked()
	p.mu.Unlock()
	if next != b {
		t.Fatal("a busy session overtook another session")
	}
	pressure := 15.0
	p.host.MemoryPressure = &pressure
	if err := p.acquire(b); err == nil {
		t.Fatal("memory pressure did not hold admission")
	}
	p.release(b)
	p.release(a2)
}

func TestResourceShutdownCancelsQueuedAndDrainsRunning(t *testing.T) {
	cfg := resourceTestConfig(t)
	c, err := New(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	s := createTestSession(t, c, "tenant-a", "shutdown")
	_, err = c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "first", Epoch: s.Epoch, Kind: "shell", TimeoutMS: 20000, Command: "sleep 20"})
	if err != nil {
		t.Fatal(err)
	}
	resourceWait(t, func() bool {
		v := c.resources.view("tenant-a")
		return len(v.Jobs) == 1 && v.Jobs[0].Usage.Processes > 0
	})
	_, err = c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "second", Epoch: s.Epoch, Kind: "shell", Command: "touch should-not-run"})
	if err != nil {
		t.Fatal(err)
	}
	if err = c.Close(); err != nil {
		t.Fatal(err)
	}
	c2 := newTestController(t, cfg)
	a, _ := c2.ToolStatus("tenant-a", s.SessionID, "first")
	b, _ := c2.ToolStatus("tenant-a", s.SessionID, "second")
	if a.Status != "OUTCOME_UNKNOWN" || a.Result.Usage == nil || !a.Result.Usage.GroupDrained || b.Status != "CANCELED" {
		t.Fatalf("shutdown receipts: %+v %+v", a, b)
	}
}
