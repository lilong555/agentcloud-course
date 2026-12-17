package control

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func awaitTask(t *testing.T, c *Controller, sid, tid string) *WorkbenchTask {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		s, err := c.Get("tenant-a", sid)
		if err != nil {
			t.Fatal(err)
		}
		task := s.Tasks[tid]
		if task != nil && task.Status != "RUNNING" {
			return task
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("task did not finish")
	return nil
}

func TestWorkbenchTaskDurableRoundTrip(t *testing.T) {
	cfg := testConfig(t)
	workbenchDurableRoundTrip(t, cfg)
}

func TestWorkbenchPostgresDurableRoundTrip(t *testing.T) {
	cfg := testConfig(t)
	cfg.DatabaseURL = isolatedControllerDatabase(t)
	workbenchDurableRoundTrip(t, cfg)
}

func workbenchDurableRoundTrip(t *testing.T, cfg Config) {
	t.Helper()
	cfg.EnableWorkbenchTasks = true
	c, err := New(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if c != nil {
			c.Close()
		}
	}()
	s, err := c.Create(context.Background(), "tenant-a", CreateSession{SessionID: "course", WorkspaceID: "course", DisplayName: "Python 作业"})
	if err != nil {
		t.Fatal(err)
	}
	input := StartTask{ID: "repair", Prompt: "修复平均值", Source: "scripted-demo"}
	first, err := c.StartTask("tenant-a", s.SessionID, input)
	if err != nil {
		t.Fatal(err)
	}
	repeat, err := c.StartTask("tenant-a", s.SessionID, input)
	if err != nil || repeat.ID != first.ID {
		t.Fatal("duplicate changed identity", err)
	}
	input.Prompt = "changed"
	_, err = c.StartTask("tenant-a", s.SessionID, input)
	assertCode(t, err, "payload_conflict")
	_, err = c.StartTask("tenant-b", s.SessionID, input)
	assertCode(t, err, "session_not_found")
	task := awaitTask(t, c, s.SessionID, first.ID)
	if task.Status != "COMPLETED" {
		t.Fatalf("task failed: %+v", task)
	}
	if len(task.Steps) != 6 || !strings.Contains(task.Steps[2].Output, "FAILED") || !strings.Contains(task.Steps[5].Output, "OK") {
		t.Fatalf("expected failing baseline and real passing test: %+v", task.Steps)
	}
	_, _, err = c.Lifecycle(context.Background(), "tenant-a", s.SessionID, "suspend", LifecycleRequest{OperationID: "sleep", ExpectedEpoch: 1})
	if err != nil {
		t.Fatal(err)
	}
	c.Close()
	c = nil
	c, err = New(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	s, err = c.Get("tenant-a", "course")
	if err != nil || s.State != "SUSPENDED" || s.DisplayName != "Python 作业" || s.Tasks[task.ID].Status != "COMPLETED" {
		t.Fatal("restart lost state", s, err)
	}
	s, _, err = c.Lifecycle(context.Background(), "tenant-a", s.SessionID, "resume", LifecycleRequest{OperationID: "wake", ExpectedEpoch: 1})
	if err != nil {
		t.Fatal(err)
	}
	read, err := c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "read-result", Epoch: s.Epoch, Kind: "file_read", Path: task.Directory + "/solution.py"})
	if err != nil || read.Result.Content != demoFixed {
		t.Fatal("restore changed source", read, err)
	}
	previousCount := len(s.Tools)
	input.Prompt = "修复平均值"
	_, err = c.StartTask("tenant-a", s.SessionID, input)
	if err != nil {
		t.Fatal(err)
	}
	s, _ = c.Get("tenant-a", s.SessionID)
	if len(s.Tools) != previousCount+1 {
		t.Fatal("replay executed new tools")
	}
}

func TestWorkbenchModelToolLoop(t *testing.T) {
	var calls atomic.Int32
	var directory string
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Messages []map[string]any `json:"messages"`
		}
		if json.NewDecoder(r.Body).Decode(&body) != nil {
			t.Error("invalid model payload")
		}
		message := map[string]any{"role": "assistant", "content": "已修复平均值计算。"}
		if calls.Add(1) == 1 {
			args, _ := json.Marshal(map[string]string{"path": directory + "/solution.py", "content": demoFixed})
			message["tool_calls"] = []any{map[string]any{"id": "call-1", "type": "function", "function": map[string]any{"name": "write_file", "arguments": string(args)}}}
		} else {
			assistant := body.Messages[len(body.Messages)-2]
			toolCall := assistant["tool_calls"].([]any)[0].(map[string]any)
			if toolCall["type"] != "function" {
				t.Error("tool call type lost")
			}
			if body.Messages[len(body.Messages)-1]["role"] != "tool" {
				t.Error("tool result missing")
			}
		}
		respond(w, 200, map[string]any{"choices": []any{map[string]any{"message": message}}})
	}))
	defer upstream.Close()
	cfg := testConfig(t)
	cfg.EnableWorkbenchTasks = true
	cfg.WorkbenchModel = "test-model"
	cfg.ModelURL = upstream.URL
	c := newTestController(t, cfg)
	createTestSession(t, c, "tenant-a", "model-session")
	directory = "tasks/" + payloadHash([]string{"tenant-a", "model-session", "task"})[:16]
	_, err := c.StartTask("tenant-a", "model-session", StartTask{ID: "task", Prompt: "请修复示例", Source: "model"})
	if err != nil {
		t.Fatal(err)
	}
	task := awaitTask(t, c, "model-session", "task")
	if task.Status != "COMPLETED" || calls.Load() != 2 {
		t.Fatal(task, calls.Load())
	}
}

func TestWorkbenchTemplateBindsTaskIdentity(t *testing.T) {
	cfg := testConfig(t)
	cfg.EnableWorkbenchTasks = true
	c := newTestController(t, cfg)
	createTestSession(t, c, "tenant-a", "templates")
	input := StartTask{ID: "billing", Prompt: "修复并测试", Source: "scripted-demo", Template: "billing"}
	if _, err := c.StartTask("tenant-a", "templates", input); err != nil {
		t.Fatal(err)
	}
	input.Template = "logs"
	_, err := c.StartTask("tenant-a", "templates", input)
	assertCode(t, err, "payload_conflict")
	task := awaitTask(t, c, "templates", "billing")
	if task.Status != "COMPLETED" || task.Template != "billing" || !strings.Contains(task.Steps[2].Output, "FAILED") || !strings.Contains(task.Steps[len(task.Steps)-1].Output, "OK") {
		t.Fatal(task)
	}
}

func TestWorkbenchRehearsalOptInAndCancellation(t *testing.T) {
	cfg := testConfig(t)
	cfg.EnableWorkbenchTasks = true
	c := newTestController(t, cfg)
	createTestSession(t, c, "tenant-a", "rehearsal")
	input := StartTask{ID: "preview", Prompt: "演练", Source: "rehearsal", Template: "billing"}
	_, err := c.StartTask("tenant-a", "rehearsal", input)
	assertCode(t, err, "rehearsal_not_enabled")
	// Confirmed receipts remain readable after starting in a different mode.
	c.lock()
	c.state.Sessions[key("tenant-a", "rehearsal")].Tasks = map[string]*WorkbenchTask{
		input.ID: {ID: input.ID, Prompt: input.Prompt, Source: input.Source, Template: input.Template, Status: "COMPLETED"},
	}
	c.mu.Unlock()
	replay, err := c.StartTask("tenant-a", "rehearsal", input)
	if err != nil || replay.Status != "COMPLETED" {
		t.Fatal(replay, err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	_, err = workbenchRehearsal(ctx, json.RawMessage(`{"agentcloud_rehearsal":{"template":"billing","directory":"tasks/example","turn":0}}`))
	if !errors.Is(err, context.Canceled) {
		t.Fatal("rehearsal did not stop with the controller", err)
	}
}

func TestWorkbenchUnknownModelStopsWithoutRetry(t *testing.T) {
	var calls atomic.Int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { calls.Add(1); w.WriteHeader(503) }))
	defer upstream.Close()
	cfg := testConfig(t)
	cfg.EnableWorkbenchTasks = true
	cfg.WorkbenchModel = "model"
	cfg.ModelURL = upstream.URL
	c := newTestController(t, cfg)
	createTestSession(t, c, "tenant-a", "failed")
	_, err := c.StartTask("tenant-a", "failed", StartTask{ID: "task", Prompt: "修复", Source: "model"})
	if err != nil {
		t.Fatal(err)
	}
	task := awaitTask(t, c, "failed", "task")
	if task.Status != "NEEDS_ATTENTION" || calls.Load() != 1 {
		t.Fatal(task, calls.Load())
	}
	if !strings.Contains(task.Error, "模型请求结果未知") {
		t.Fatal(task.Error)
	}
}

func TestWorkbenchFileListingConfined(t *testing.T) {
	cfg := testConfig(t)
	c := newTestController(t, cfg)
	s := createTestSession(t, c, "tenant-a", "files")
	root := filepath.Join(cfg.DataDir, "workspaces", "tenant-a", "files")
	if err := os.Mkdir(filepath.Join(root, "notes"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "hello.txt"), []byte("hello"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, ".agentcloud-private"), []byte("private"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(t.TempDir(), filepath.Join(root, "outside")); err != nil {
		t.Fatal(err)
	}
	r, err := c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "list", Epoch: 1, Kind: "file_list", Path: "."})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(r.Result.Content, "hello.txt") || strings.Contains(r.Result.Content, "outside") || strings.Contains(r.Result.Content, ".agentcloud") {
		t.Fatal(r.Result)
	}
	_, err = c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "escape", Epoch: 1, Kind: "file_list", Path: "../"})
	assertCode(t, err, "invalid_path")
	r, err = c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "symlink", Epoch: 1, Kind: "file_list", Path: "outside"})
	if err != nil || r.Result.Error == nil {
		t.Fatal("symlink escaped", r, err)
	}
	_, err = c.Tool(context.Background(), "tenant-b", s.SessionID, ToolRequest{ID: "other", Epoch: 1, Kind: "file_list", Path: "."})
	assertCode(t, err, "session_not_found")
}

func TestWorkbenchReadMissingFileKeepsWorkstationUsable(t *testing.T) {
	c := newTestController(t, testConfig(t))
	createTestSession(t, c, "tenant-a", "missing")
	r, err := c.Tool(context.Background(), "tenant-a", "missing", ToolRequest{ID: "read", Epoch: 1, Kind: "file_read", Path: "deleted.txt"})
	if err != nil || r.Status != "COMPLETED" || r.Result.Error == nil || r.Result.Error.Code != "FILE_NOT_FOUND" {
		t.Fatal(r, err)
	}
	s, _ := c.Get("tenant-a", "missing")
	if s.State != "RUNNING" || s.Gate != "OPEN" {
		t.Fatal("missing read closed the workstation", s)
	}
}

func TestWorkbenchInterruptedTaskOnBoot(t *testing.T) {
	cfg := testConfig(t)
	c, err := New(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	createTestSession(t, c, "tenant-a", "interrupted")
	c.lock()
	s := c.state.Sessions[key("tenant-a", "interrupted")]
	s.Tasks = map[string]*WorkbenchTask{"task": {ID: "task", Status: "RUNNING", Steps: []TaskStep{{Title: "已保存操作"}}}}
	c.persist()
	c.mu.Unlock()
	c.Close()
	c = newTestController(t, cfg)
	s, _ = c.Get("tenant-a", "interrupted")
	if s.Tasks["task"].Status != "INTERRUPTED" || len(s.Tasks["task"].Steps) != 1 {
		t.Fatal(s.Tasks)
	}
}

func TestWorkbenchTaskWaitsThroughManualSleep(t *testing.T) {
	workbenchTaskWaitsThroughSleep(t, false)
}

func TestWorkbenchModelWaitReleasesSlotAndReturns(t *testing.T) {
	workbenchTaskWaitsThroughSleep(t, true)
}

func workbenchTaskWaitsThroughSleep(t *testing.T, automatic bool) {
	t.Helper()
	cfg := testConfig(t)
	cfg.EnableWorkbenchTasks = true
	if automatic {
		cfg.ExecutionSlots, cfg.EnableAutonomousScheduler, cfg.SchedulerPolicy = 1, true, "agentcloud-v2"
		cfg.SchedulerInterval = 20 * time.Millisecond
	}
	entered, release := make(chan struct{}), make(chan struct{})
	var calls atomic.Int32
	directory := "tasks/" + payloadHash([]string{"tenant-a", "sleeping", "task"})[:16]
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		message := map[string]any{"role": "assistant", "content": "修复完成"}
		if calls.Add(1) == 1 {
			close(entered)
			select {
			case <-release:
			case <-r.Context().Done():
				return
			}
			args, _ := json.Marshal(map[string]string{"path": directory + "/solution.py", "content": demoFixed})
			message["tool_calls"] = []any{map[string]any{"id": "write", "type": "function", "function": map[string]any{"name": "write_file", "arguments": string(args)}}}
		}
		respond(w, 200, map[string]any{"choices": []any{map[string]any{"message": message}}})
	}))
	defer upstream.Close()
	cfg.ModelURL, cfg.WorkbenchModel = upstream.URL, "test-model"
	cfg.ModelTimeout = 10 * time.Second
	c := newTestController(t, cfg)
	createTestSession(t, c, "tenant-a", "sleeping")
	if _, err := c.StartTask("tenant-a", "sleeping", StartTask{ID: "task", Prompt: "修复", Source: "model"}); err != nil {
		t.Fatal(err)
	}
	select {
	case <-entered:
	case <-time.After(5 * time.Second):
		t.Fatal("model was not reached")
	}
	if automatic {
		awaitSessionState(t, c, "sleeping", "SUSPENDED")
		peer := createTestSession(t, c, "tenant-a", "peer")
		if peer.State != "RUNNING" {
			t.Fatal("model wait did not release slot")
		}
	} else if _, _, err := c.Lifecycle(context.Background(), "tenant-a", "sleeping", "suspend", LifecycleRequest{OperationID: "sleep", ExpectedEpoch: 1}); err != nil {
		t.Fatal(err)
	}
	close(release)
	logical := taskOperation("tenant-a", "sleeping", "task", "model-0")
	waitFor(t, func() bool {
		r, err := c.Request("tenant-a", "sleeping", logical, 0)
		return err == nil && r.Status == "COMPLETED"
	})
	s, _ := c.Get("tenant-a", "sleeping")
	if s.State != "SUSPENDED" || s.Tasks["task"].Status != "RUNNING" || len(s.Tasks["task"].Steps) != 3 {
		t.Fatal("task wrote while suspended", s.Tasks)
	}
	if !automatic {
		if _, _, err := c.Lifecycle(context.Background(), "tenant-a", "sleeping", "resume", LifecycleRequest{OperationID: "wake", ExpectedEpoch: 1}); err != nil {
			t.Fatal(err)
		}
	}
	task := awaitTask(t, c, "sleeping", "task")
	if task.Status != "COMPLETED" {
		t.Fatal(task)
	}
	if automatic {
		s, _ := c.Get("tenant-a", "sleeping")
		if s.Epoch != 2 || calls.Load() != 2 {
			t.Fatal("model continuation did not use the restored session", s.Epoch, calls.Load())
		}
	}
}
