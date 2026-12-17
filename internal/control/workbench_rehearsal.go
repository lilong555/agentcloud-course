package control

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"
)

const rehearsalModelURL = "mock://workbench-rehearsal"

// Rehearsal uses the real request/receipt lifecycle with explicit fixture replies.
// Its six-second waits are presentation timing, not measurements of a model.
func workbenchRehearsal(ctx context.Context, payload json.RawMessage) (json.RawMessage, error) {
	var input struct {
		Plan *struct {
			Template  string `json:"template"`
			Directory string `json:"directory"`
			Command   string `json:"test_command"`
			Turn      int    `json:"turn"`
		} `json:"agentcloud_rehearsal"`
	}
	if json.Unmarshal(payload, &input) != nil || input.Plan == nil {
		return nil, errors.New("离线演练需要工作台任务")
	}
	p := input.Plan
	f, ok := taskFixture(p.Template)
	if !ok || !strings.HasPrefix(p.Directory, "tasks/") || strings.Contains(p.Directory, "..") || p.Turn < 0 || p.Turn > 2 {
		return nil, errors.New("离线演练任务参数无效")
	}
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-time.After(6 * time.Second):
	}
	message := map[string]any{"role": "assistant", "content": "离线演练：" + f.Title + "，三项 Python 单元测试通过。"}
	call := func(id, name string, fields map[string]string) any {
		args, _ := json.Marshal(fields)
		return map[string]any{"id": id, "type": "function", "function": map[string]any{"name": name, "arguments": string(args)}}
	}
	switch p.Turn {
	case 0:
		message["content"] = "离线演练：读取当前任务源码。"
		message["tool_calls"] = []any{call("read", "read_file", map[string]string{"path": p.Directory + "/solution.py"})}
	case 1:
		message["content"] = "离线演练：应用预设修复并执行测试。"
		message["tool_calls"] = []any{
			call("write", "write_file", map[string]string{"path": p.Directory + "/solution.py", "content": f.fixed}),
			call("test", "shell", map[string]string{"command": p.Command}),
		}
	}
	return json.Marshal(map[string]any{"model": "agentcloud-rehearsal-fixture", "choices": []any{map[string]any{"message": message}}, "execution_kind": "rehearsal-fixture"})
}
