package control

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"sort"
	"strings"
	"time"
)

// WorkbenchTask is an application task; its status is independent of the
// execution session's lifecycle and the individual model/tool receipts.
type WorkbenchTask struct {
	ID           string     `json:"task_id"`
	Prompt       string     `json:"prompt"`
	Source       string     `json:"source"`
	Template     string     `json:"template,omitempty"`
	Status       string     `json:"status"`
	Phase        string     `json:"phase"`
	Directory    string     `json:"directory"`
	Summary      string     `json:"summary,omitempty"`
	Error        string     `json:"error,omitempty"`
	Steps        []TaskStep `json:"steps"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
	WaitingModel bool       `json:"waiting_model,omitempty"`
}

type TaskStep struct {
	Usage  *ToolUsage `json:"usage,omitempty"`
	Title  string     `json:"title"`
	ToolID string     `json:"tool_op_id,omitempty"`
	Output string     `json:"output,omitempty"`
}

type StartTask struct {
	ID       string `json:"task_id"`
	Prompt   string `json:"prompt"`
	Source   string `json:"source"`
	Template string `json:"template,omitempty"`
}

func (c *Controller) workbenchRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /v1/workbench", c.authenticated(func(w http.ResponseWriter, r *http.Request, tenant string) error {
		c.lock()
		err := c.ready()
		if err != nil {
			c.mu.Unlock()
			return err
		}
		pool, positions := c.executionPoolLocked(tenant, time.Now().UTC())
		events := []Event{}
		for _, event := range c.state.Events {
			if event.TenantID == tenant && workbenchEvent(event.Kind) && (c.resources != nil || !strings.HasPrefix(event.Kind, "tool.")) {
				events = append(events, event)
			}
		}
		if len(events) > 80 {
			events = events[len(events)-80:]
		}
		sessions := []*Session{}
		for _, s := range c.state.Sessions {
			if s.TenantID == tenant {
				sessions = append(sessions, copyValue(s))
			}
		}
		c.mu.Unlock()
		sort.Slice(sessions, func(i, j int) bool { return sessions[i].CreatedAt.Before(sessions[j].CreatedAt) })
		views := []map[string]any{}
		for _, s := range sessions {
			operations := map[string]string{}
			for id, receipt := range s.Tools {
				operations[id] = receipt.Status
			}
			for id, receipt := range s.Lifecycle {
				operations[id] = receipt.Status
			}
			for id, receipt := range s.ReturnDemands {
				operations[id] = receipt.Status
			}
			tasks := []*WorkbenchTask{}
			for _, task := range s.Tasks {
				tasks = append(tasks, task)
			}
			sort.Slice(tasks, func(i, j int) bool { return tasks[i].CreatedAt.Before(tasks[j].CreatedAt) })
			views = append(views, map[string]any{
				"external_workspace": s.LocalDirectory != "",
				"external_tools":     externalToolViews(s),
				"operations":         operations,
				"session_id":         s.SessionID, "display_name": s.DisplayName, "state": s.State,
				"gate": s.Gate, "epoch": s.Epoch, "tasks": tasks, "updated_at": s.UpdatedAt,
				"actual_fidelity": s.ActualFidelity, "manifest": s.Manifest,
				"active_tools":   s.ActiveTools,
				"queue_position": positions[s.SessionID], "scheduler": s.Autonomous,
			})
		}
		var resources *ResourceView
		if c.resources != nil {
			view := c.resources.view(tenant)
			resources = &view
		}
		respond(w, 200, map[string]any{"resources": resources, "sessions": views, "events": events, "templates": workbenchTemplates(), "rehearsal_enabled": c.cfg.ModelURL == rehearsalModelURL, "backend": c.cfg.Backend.Name(), "pool": pool, "scheduler_policy": c.schedulerPolicy(),
			"tasks_enabled":     c.cfg.EnableWorkbenchTasks,
			"model_configured":  c.cfg.WorkbenchModel != "" && c.cfg.ModelURL != "" && !strings.HasPrefix(c.cfg.ModelURL, "mock://"),
			"scheduler_enabled": c.cfg.EnableAutonomousScheduler})
		return nil
	}))
	mux.HandleFunc("POST /v1/sessions/{id}/tasks", c.authenticated(func(w http.ResponseWriter, r *http.Request, tenant string) error {
		var input StartTask
		if err := decode(w, r, &input); err != nil {
			return err
		}
		task, err := c.StartTask(tenant, r.PathValue("id"), input)
		if err != nil {
			return err
		}
		respond(w, http.StatusAccepted, task)
		return nil
	}))
}

func (c *Controller) StartTask(tenant, sid string, input StartTask) (*WorkbenchTask, error) {
	if !c.cfg.EnableWorkbenchTasks {
		return nil, problem(403, "tasks_disabled", "请启用工作台任务执行")
	}
	if !validID(input.ID) || strings.TrimSpace(input.Prompt) == "" || len(input.Prompt) > 8192 {
		return nil, problem(400, "invalid_task", "任务需要稳定 ID 和 1～8192 字节的说明")
	}
	if input.Source != "scripted-demo" && input.Source != "model" && input.Source != "rehearsal" && input.Source != "resource-demo" {
		return nil, problem(400, "invalid_task_source", "请选择固定修复、离线演练或真实模型任务")
	}
	if _, ok := taskFixture(input.Template); !ok {
		return nil, problem(400, "invalid_task_template", "请选择已有任务模板")
	}
	if input.Source == "resource-demo" && (c.resources == nil || input.Template == "") {
		return nil, problem(409, "resource_mode_required", "数据任务演示需要本地资源模式和任务模板")
	}
	c.lock()
	defer c.mu.Unlock()
	if err := c.ready(); err != nil {
		return nil, err
	}
	s, err := c.find(tenant, sid)
	if err != nil {
		return nil, err
	}
	if prior := s.Tasks[input.ID]; prior != nil {
		if prior.Prompt != input.Prompt || prior.Source != input.Source || prior.Template != input.Template {
			return nil, problem(409, "payload_conflict", "原任务 ID 已绑定其他输入")
		}
		return copyValue(prior), nil
	}
	if input.Source == "rehearsal" && c.cfg.ModelURL != rehearsalModelURL {
		return nil, problem(409, "rehearsal_not_enabled", "请通过 --rehearsal 启动离线演练")
	}
	if input.Source == "model" && (c.cfg.WorkbenchModel == "" || c.cfg.ModelURL == "" || strings.HasPrefix(c.cfg.ModelURL, "mock://")) {
		return nil, problem(409, "model_not_configured", "请在服务端配置模型地址与名称")
	}
	managed := c.cfg.ExecutionSlots > 0 && c.cfg.EnableAutonomousScheduler && s.State != "RECOVERY_REQUIRED"
	if !managed && (s.State != "RUNNING" || s.Gate != "OPEN") {
		return nil, problem(409, "workstation_asleep", "请先唤醒工位")
	}
	for _, task := range s.Tasks {
		if task.Status == "RUNNING" {
			return nil, problem(409, "task_busy", "当前工位正在执行任务")
		}
	}
	if len(s.Tasks) >= 32 {
		return nil, problem(429, "task_quota", "每个工位最多保留 32 个任务，请创建新工位")
	}
	if s.Tasks == nil {
		s.Tasks = map[string]*WorkbenchTask{}
	}
	now := time.Now().UTC()
	task := &WorkbenchTask{ID: input.ID, Prompt: input.Prompt, Source: input.Source, Template: input.Template, Status: "RUNNING", Phase: "准备任务项目", Directory: "tasks/" + payloadHash([]string{tenant, sid, input.ID})[:16], Steps: []TaskStep{}, CreatedAt: now, UpdatedAt: now}
	s.Tasks[task.ID] = task
	c.event(s, "task.started", task.ID)
	if err = c.persistContext(c.ctx); err != nil {
		return nil, err
	}
	out := copyValue(task)
	c.operations.Add(1)
	go func() {
		defer c.operations.Done()
		ctx, cancel := context.WithTimeout(c.ctx, 10*time.Minute)
		defer cancel()
		summary, err := c.runWorkbenchTask(ctx, tenant, sid, out)
		_ = c.editTask(tenant, sid, out.ID, func(t *WorkbenchTask) {
			t.WaitingModel = false
			t.Status, t.Phase, t.Summary = "COMPLETED", "测试通过", summary
			if err != nil {
				t.Status, t.Phase, t.Error = "NEEDS_ATTENTION", "请查看执行记录", err.Error()
				if c.ctx.Err() != nil {
					t.Status, t.Phase, t.Error = "INTERRUPTED", "执行已中断", "服务已停止，请查看原工具回执和文件后继续工作。"
				}
			}
		})
	}()
	return out, nil
}

func (c *Controller) editTask(tenant, sid, taskID string, edit func(*WorkbenchTask)) error {
	c.lock()
	defer c.mu.Unlock()
	s, err := c.find(tenant, sid)
	if err != nil {
		return err
	}
	task := s.Tasks[taskID]
	edit(task)
	task.UpdatedAt = time.Now().UTC()
	c.event(s, "task.updated", taskID)
	return c.persistContext(context.WithoutCancel(c.ctx))
}

func taskOperation(tenant, sid, tid, phase string) string {
	return "task-" + payloadHash([]string{tenant, sid, tid, phase})[:32]
}

// A closed gate keeps the worker waiting for an explicit/scheduled resume.
// Unknown outcomes terminate the task with its original receipts preserved.
func (c *Controller) taskSession(ctx context.Context, tenant, sid string) (*Session, error) {
	var requestedEpoch uint64
	for {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		s, err := c.Get(tenant, sid)
		if err != nil {
			return nil, err
		}
		if s.State == "RECOVERY_REQUIRED" {
			return nil, errors.New("工位执行结果需要核对，请查看原回执")
		}
		if s.State == "RUNNING" && s.Gate == "OPEN" {
			return s, nil
		}
		if c.cfg.ExecutionSlots > 0 && c.cfg.EnableAutonomousScheduler && (s.State == "SUSPENDED" || s.State == "CHECKPOINTED") && requestedEpoch != s.Epoch {
			if _, err := c.ReturnDemand(ctx, tenant, sid, LifecycleRequest{OperationID: "task-return-" + newID(), ExpectedEpoch: s.Epoch}); err != nil {
				return nil, err
			}
			requestedEpoch = s.Epoch
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(100 * time.Millisecond):
		}
	}
}

func (c *Controller) taskTool(ctx context.Context, tenant, sid string, task *WorkbenchTask, step string, tool ToolRequest) (ToolResult, error) {
	if err := c.editTask(tenant, sid, task.ID, func(t *WorkbenchTask) { t.Phase = step }); err != nil {
		return ToolResult{}, err
	}
	var r *ToolReceipt
	var err error
	for attempt := 0; attempt < 2; attempt++ {
		var s *Session
		s, err = c.taskSession(ctx, tenant, sid)
		if err != nil {
			return ToolResult{}, err
		}
		tool.ID, tool.Epoch, tool.TimeoutMS = taskOperation(tenant, sid, task.ID, step), s.Epoch, 30000
		r, err = c.Tool(ctx, tenant, sid, tool)
		var api *APIError
		// These rejections precede execution; a manual sleep may close the gate
		// between observation and admission. Keep the same operation identity.
		if !errors.As(err, &api) || (api.Code != "admission_closed" && api.Code != "stale_epoch") {
			break
		}
	}
	if err != nil {
		return ToolResult{}, err
	}
	for r.Status == "QUEUED" || r.Status == "RUNNING" {
		select {
		case <-ctx.Done():
			if c.resources != nil {
				_, _ = c.CancelTool(tenant, sid, tool.ID)
			}
			return ToolResult{}, ctx.Err()
		case <-time.After(100 * time.Millisecond):
		}
		r, err = c.ToolStatus(tenant, sid, tool.ID)
		if err != nil {
			return ToolResult{}, err
		}
	}
	if r.Status != "COMPLETED" {
		return ToolResult{}, fmt.Errorf("工具 %s 状态为 %s，请核对原回执", r.ID, r.Status)
	}
	output := r.Result.Content + r.Result.Stdout + r.Result.Stderr
	if r.Result.Error != nil {
		output += r.Result.Error.Message
	}
	if tool.Kind == "shell" {
		output += fmt.Sprintf("\n退出码：%d", r.Result.ExitCode)
	}
	runes := []rune(output)
	if len(runes) > 8000 {
		output = string(runes[:8000]) + "\n完整输出保存在工具回执中。"
	}
	err = c.editTask(tenant, sid, task.ID, func(t *WorkbenchTask) {
		t.Steps = append(t.Steps, TaskStep{Title: step, ToolID: r.ID, Output: output, Usage: r.Result.Usage})
	})
	return r.Result, err
}

const demoBroken = "def average(values):\n    if not values:\n        return 0\n    return sum(values) / (len(values) + 1)\n"
const demoFixed = "def average(values):\n    if not values:\n        return 0\n    return sum(values) / len(values)\n"
const demoTests = "import unittest\nfrom solution import average\n\nclass AverageTests(unittest.TestCase):\n    def test_average(self):\n        self.assertEqual(average([2, 4, 6]), 4)\n    def test_empty(self):\n        self.assertEqual(average([]), 0)\n    def test_single(self):\n        self.assertEqual(average([5]), 5)\n"

func (c *Controller) runWorkbenchTask(ctx context.Context, tenant, sid string, task *WorkbenchTask) (string, error) {
	if task.Source == "resource-demo" {
		return c.runResourceTask(ctx, tenant, sid, task)
	}
	fixture, ok := taskFixture(task.Template)
	if !ok {
		return "", errors.New("任务模板不存在")
	}
	for _, file := range []struct{ name, content string }{{"solution.py", fixture.broken}, {"test_solution.py", fixture.tests}} {
		if _, err := c.taskTool(ctx, tenant, sid, task, "准备 "+file.name, ToolRequest{Kind: "file_write", Path: task.Directory + "/" + file.name, Content: file.content}); err != nil {
			return "", err
		}
	}
	command := "python3 -B -m unittest discover -s " + task.Directory + " -p 'test_*.py' -v"
	baseline, err := c.taskTool(ctx, tenant, sid, task, "运行原始测试", ToolRequest{Kind: "shell", Command: command})
	if err != nil {
		return "", err
	}
	if baseline.ExitCode == 0 {
		return "", errors.New("示例原始测试应呈现待修复缺陷，请检查执行环境")
	}
	summary := "已完成固定示例：" + fixture.Title + "，三项 Python 单元测试通过。"
	if task.Source == "scripted-demo" {
		if _, err = c.taskTool(ctx, tenant, sid, task, "按示例方案修复 solution.py", ToolRequest{Kind: "file_write", Path: task.Directory + "/solution.py", Content: fixture.fixed}); err != nil {
			return "", err
		}
	} else {
		summary, err = c.taskModelLoop(ctx, tenant, sid, task, command, baseline)
		if err != nil {
			return "", err
		}
	}
	if _, err = c.taskTool(ctx, tenant, sid, task, "还原验收测试", ToolRequest{Kind: "file_write", Path: task.Directory + "/test_solution.py", Content: fixture.tests}); err != nil {
		return "", err
	}
	result, err := c.taskTool(ctx, tenant, sid, task, "独立验证最终测试", ToolRequest{Kind: "shell", Command: command})
	if err != nil {
		return "", err
	}
	if result.ExitCode != 0 {
		return "", errors.New("最终测试仍有失败，请查看测试输出并继续排查")
	}
	return summary, nil
}

func workbenchModelTools() []any {
	tools := []any{}
	for _, item := range []struct {
		name   string
		fields []string
	}{{"read_file", []string{"path"}}, {"write_file", []string{"path", "content"}}, {"shell", []string{"command"}}} {
		properties := map[string]any{}
		for _, field := range item.fields {
			properties[field] = map[string]string{"type": "string"}
		}
		tools = append(tools, map[string]any{"type": "function", "function": map[string]any{"name": item.name, "parameters": map[string]any{"type": "object", "properties": properties, "required": item.fields, "additionalProperties": false}}})
	}
	return tools
}

func (c *Controller) taskModelLoop(ctx context.Context, tenant, sid string, task *WorkbenchTask, testCommand string, baseline ToolResult) (string, error) {
	messages := []any{
		map[string]any{"role": "system", "content": "你负责一个独立研发任务。使用 read_file、write_file、shell 工具读取并修改实际源码，保留测试的断言。工具路径相对工作区。先检查源码和测试，修改后运行测试，测试通过后用中文简述结果。项目目录：" + task.Directory + "；测试命令：" + testCommand},
		map[string]any{"role": "user", "content": task.Prompt + "\n原始测试输出：\n" + baseline.Stdout + baseline.Stderr},
	}
	for turn := 0; turn < 12; turn++ {
		if _, err := c.taskSession(ctx, tenant, sid); err != nil {
			return "", err
		}
		body := map[string]any{"model": c.cfg.WorkbenchModel, "messages": messages, "tools": workbenchModelTools(), "tool_choice": "auto", "max_tokens": 4096}
		if task.Source == "rehearsal" {
			body["agentcloud_rehearsal"] = map[string]any{"template": task.Template, "directory": task.Directory, "test_command": testCommand, "turn": turn}
		}
		payload, err := json.Marshal(body)
		if err != nil {
			return "", err
		}
		if len(payload) > 512<<10 {
			return "", errors.New("任务上下文已达到 512 KiB，请查看当前文件和执行记录")
		}
		logical := taskOperation(tenant, sid, task.ID, fmt.Sprintf("model-%d", turn))
		if err := c.editTask(tenant, sid, task.ID, func(t *WorkbenchTask) { t.Phase, t.WaitingModel = "等待模型回复", true }); err != nil {
			return "", err
		}
		if _, err := c.Submit(tenant, sid, logical, payload); err != nil {
			return "", err
		}
		var request *ModelRequest
		for {
			request, err = c.Request(tenant, sid, logical, 0)
			if err != nil {
				return "", err
			}
			if request.Status == "COMPLETED" {
				break
			}
			if request.Status == "OUTCOME_UNKNOWN" {
				return "", errors.New("模型请求结果未知；原请求已保留，请检查模型服务后核对")
			}
			select {
			case <-ctx.Done():
				return "", ctx.Err()
			case <-time.After(100 * time.Millisecond):
			}
		}
		if err := c.editTask(tenant, sid, task.ID, func(t *WorkbenchTask) { t.Phase, t.WaitingModel = "准备执行模型结果", false }); err != nil {
			return "", err
		}
		session, err := c.taskSession(ctx, tenant, sid)
		if err != nil {
			return "", err
		}
		if _, err = c.Request(tenant, sid, logical, session.Epoch); err != nil {
			return "", err
		}
		var response struct {
			Choices []struct {
				Message struct {
					Content   string `json:"content"`
					ToolCalls []struct {
						ID       string `json:"id"`
						Type     string `json:"type"`
						Function struct {
							Name      string `json:"name"`
							Arguments string `json:"arguments"`
						} `json:"function"`
					} `json:"tool_calls"`
				} `json:"message"`
			} `json:"choices"`
		}
		if err = json.Unmarshal(request.Result, &response); err != nil || len(response.Choices) == 0 {
			return "", errors.New("模型回复缺少有效的消息")
		}
		message := response.Choices[0].Message
		if len(message.ToolCalls) == 0 {
			return message.Content, nil
		}
		if len(message.ToolCalls) > 16 {
			return "", errors.New("单轮工具调用达到上限")
		}
		messages = append(messages, map[string]any{"role": "assistant", "content": message.Content, "tool_calls": message.ToolCalls})
		for index, call := range message.ToolCalls {
			var args map[string]string
			if err = json.Unmarshal([]byte(call.Function.Arguments), &args); err != nil {
				return "", errors.New("模型工具参数需要字符串对象")
			}
			var tool ToolRequest
			switch call.Function.Name {
			case "read_file":
				if len(args) != 1 || args["path"] == "" {
					return "", errors.New("read_file 需要 path")
				}
				tool = ToolRequest{Kind: "file_read", Path: args["path"]}
			case "write_file":
				_, hasContent := args["content"]
				if len(args) != 2 || args["path"] == "" || !hasContent {
					return "", errors.New("write_file 需要 path 和 content")
				}
				tool = ToolRequest{Kind: "file_write", Path: args["path"], Content: args["content"]}
			case "shell":
				if len(args) != 1 || args["command"] == "" {
					return "", errors.New("shell 需要 command")
				}
				tool = ToolRequest{Kind: "shell", Command: args["command"]}
			default:
				return "", errors.New("模型返回了未注册的工具")
			}
			result, err := c.taskTool(ctx, tenant, sid, task, fmt.Sprintf("第 %d 轮 · %d · %s", turn+1, index+1, call.Function.Name), tool)
			if err != nil {
				return "", err
			}
			encoded, _ := json.Marshal(result)
			messages = append(messages, map[string]any{"role": "tool", "tool_call_id": call.ID, "content": string(encoded)})
		}
	}
	return "", errors.New("任务已执行 12 轮，请检查当前成果后继续")
}
