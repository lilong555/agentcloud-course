package control

import (
	"context"
	_ "embed"
)

//go:embed resource_demo.py
var resourceDemoScript string

func (c *Controller) runResourceTask(ctx context.Context, tenant, sid string, task *WorkbenchTask) (string, error) {
	if _, err := c.taskTool(ctx, tenant, sid, task, "准备数据处理脚本", ToolRequest{Kind: "file_write", Path: task.Directory + "/analysis.py", Content: resourceDemoScript}); err != nil {
		return "", err
	}
	result, err := c.taskTool(ctx, tenant, sid, task, "生成、归档并校验 20 万条样例记录", ToolRequest{Kind: "shell", Command: "python3 -u " + task.Directory + "/analysis.py " + task.Template})
	if err != nil {
		return "", err
	}
	if result.ExitCode != 0 {
		return "", problem(409, "resource_demo_failed", "数据处理未完成，请查看命令输出")
	}
	return "已完成 20 万条样例记录的生成、排序、压缩与独立校验。报告：" + task.Directory + "/report.json", nil
}
