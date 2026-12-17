package control

import (
	"sort"
	"time"
)

func externalToolViews(s *Session) []map[string]any {
	if s.LocalDirectory == "" {
		return nil
	}
	receipts := make([]*ToolReceipt, 0, len(s.Tools))
	for _, receipt := range s.Tools {
		if receipt.QueuedAt != nil { // Only commands, excluding file-pane reads.
			receipts = append(receipts, receipt)
		}
	}
	at := func(r *ToolReceipt) time.Time { return *r.QueuedAt }
	sort.Slice(receipts, func(i, j int) bool { return at(receipts[i]).Before(at(receipts[j])) })
	if len(receipts) > 12 {
		receipts = receipts[len(receipts)-12:]
	}
	views := []map[string]any{}
	for _, receipt := range receipts {
		output := []rune(receipt.Result.Stdout + receipt.Result.Stderr)
		if len(output) > 8000 {
			output = append(output[:8000], []rune("\n完整输出保存在工具回执中。")...)
		}
		views = append(views, map[string]any{"tool_op_id": receipt.ID, "status": receipt.Status,
			"output": string(output), "exit_code": receipt.Result.ExitCode, "error": receipt.Error, "usage": receipt.Result.Usage})
	}
	return views
}
