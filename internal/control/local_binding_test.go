package control

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestLocalBindingScopeAndLifecycle(t *testing.T) {
	cfg := resourceTestConfig(t)
	root := t.TempDir()
	bound := filepath.Join(root, "ticket")
	if err := os.Mkdir(bound, 0700); err != nil {
		t.Fatal(err)
	}
	cfg.Tokens = map[string]string{"trusted-local": "tenant-a"}
	cfg.Backend.(*LocalBackend).BindRoot = root
	c := newTestController(t, cfg)
	s, err := c.Create(context.Background(), "tenant-a", CreateSession{SessionID: "ticket", WorkspaceID: "ticket", LocalDirectory: bound})
	if err != nil {
		t.Fatal(err)
	}
	if _, err = c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "write", Epoch: s.Epoch, Kind: "file_write", Path: "shared.txt", Content: "original"}); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(bound, "shared.txt"))
	if err != nil || string(data) != "original" {
		t.Fatalf("shared file: %q %v", data, err)
	}
	_, _, err = c.Lifecycle(context.Background(), "tenant-a", s.SessionID, "suspend", LifecycleRequest{OperationID: "suspend", ExpectedEpoch: s.Epoch})
	assertCode(t, err, "external_workspace_lifecycle")
	_, err = c.Create(context.Background(), "tenant-a", CreateSession{SessionID: "overlap", WorkspaceID: "overlap", LocalDirectory: bound})
	assertCode(t, err, "workspace_busy")
	_, err = c.Create(context.Background(), "tenant-a", CreateSession{SessionID: "outside", WorkspaceID: "outside", LocalDirectory: t.TempDir()})
	assertCode(t, err, "workspace_outside_root")
	if err = c.Close(); err != nil {
		t.Fatal(err)
	}
	reopened := newTestController(t, cfg)
	r, err := reopened.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "read", Epoch: s.Epoch, Kind: "file_read", Path: "shared.txt"})
	if err != nil || r.Result.Content != "original" {
		t.Fatalf("restart bound workspace: %v %v", r, err)
	}
	cfg = resourceTestConfig(t)
	cfg.Backend.(*LocalBackend).BindRoot = root
	cfg.Tokens = map[string]string{"a": "tenant-a", "b": "tenant-b"}
	if other, err := New(context.Background(), cfg); err == nil {
		other.Close()
		t.Fatal("multi-tenant external bindings accepted")
	}
}
