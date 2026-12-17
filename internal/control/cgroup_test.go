package control

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"
)

func cgroupTestConfig(t *testing.T) Config {
	t.Helper()
	root := os.Getenv("AGENTCLOUD_CGROUP_ROOT")
	if root == "" {
		t.Skip("use scripts/cgroup_run.py for real delegated cgroup tests")
	}
	cfg := resourceTestConfig(t)
	cfg.Resources.CgroupRoot = root
	cfg.Resources.MemoryMB = 64
	cfg.Resources.Pids = 16
	return cfg
}

func TestCgroupLimitsAndDetachedCleanup(t *testing.T) {
	cfg := cgroupTestConfig(t)
	c := newTestController(t, cfg)
	s := createTestSession(t, c, "tenant-a", "detached")
	command := `python3 -c 'import os,subprocess; from pathlib import Path; root=Path("/sys/fs/cgroup")/Path("/proc/self/cgroup").read_text().strip()[3:].lstrip("/"); assert (root/"memory.max").read_text().strip()=="67108864"; assert (root/"pids.max").read_text().strip()=="16"; child=subprocess.Popen(["sleep","60"],start_new_session=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); Path("child.pid").write_text(str(child.pid)); print("limits applied before execution")'`
	if _, err := c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "detached-child", Epoch: s.Epoch, Kind: "shell", Command: command}); err != nil {
		t.Fatal(err)
	}
	r := receiptDone(t, c, s.SessionID, "detached-child")
	if r.Status != "COMPLETED" || r.Result.ExitCode != 0 || r.Result.Usage == nil || r.Result.Usage.Source != "linux_cgroup_v2" || !r.Result.Usage.GroupDrained || r.Result.Usage.PeakMemoryBytes == 0 {
		t.Fatalf("cgroup receipt: %+v", r)
	}
	if !strings.Contains(r.Result.Stdout, "limits applied") {
		t.Fatal(r.Result)
	}
	pidText, err := os.ReadFile(filepath.Join(cfg.DataDir, "workspaces", "tenant-a", "detached", "child.pid"))
	if err != nil {
		t.Fatal(err)
	}
	pid, err := strconv.Atoi(string(pidText))
	if err != nil {
		t.Fatal(err)
	}
	resourceWait(t, func() bool {
		data, err := os.ReadFile(filepath.Join("/proc", strconv.Itoa(pid), "stat"))
		return os.IsNotExist(err) || strings.Contains(string(data), ") Z ")
	})
	resourceWait(t, func() bool { return c.resources.view("tenant-a").Running == 0 })
}

func TestCgroupOOMReleasesBudget(t *testing.T) {
	cfg := cgroupTestConfig(t)
	cfg.Resources.MemoryMB = 32
	c := newTestController(t, cfg)
	s := createTestSession(t, c, "tenant-a", "oom")
	if _, err := c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "allocate", Epoch: s.Epoch, Kind: "shell", Command: "python3 -c 'data=bytearray(256*1024*1024)'"}); err != nil {
		t.Fatal(err)
	}
	r := receiptDone(t, c, s.SessionID, "allocate")
	if r.Status != "COMPLETED" || r.Result.ExitCode == 0 || r.Result.Usage == nil || r.Result.Usage.OOMKills == 0 || !r.Result.Usage.GroupDrained {
		t.Fatalf("OOM receipt: %+v", r)
	}
	if _, err := c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "next", Epoch: s.Epoch, Kind: "shell", Command: "printf next"}); err != nil {
		t.Fatal(err)
	}
	if next := receiptDone(t, c, s.SessionID, "next"); next.Status != "COMPLETED" || next.Result.Stdout != "next" {
		t.Fatalf("next command: %+v", next)
	}
}

func TestCgroupRecoveryAndRequiredController(t *testing.T) {
	cfg := cgroupTestConfig(t)
	if err := cfg.Resources.validate(); err != nil {
		t.Fatal(err)
	}
	p, err := openCgroupPool(cfg.Resources, cfg.DataDir)
	if err != nil {
		t.Fatal(err)
	}
	g, err := p.create("tenant-a", "recovery", "orphan")
	if err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command("sleep", "60")
	cmd.SysProcAttr = &syscall.SysProcAttr{UseCgroupFD: true, CgroupFD: int(g.file.Fd()), Setsid: true}
	if err = cmd.Start(); err != nil {
		_ = g.remove()
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = cmd.Process.Kill(); _ = cmd.Wait(); _ = g.remove() })
	if _, err = openCgroupPool(cfg.Resources, cfg.DataDir); err != nil {
		t.Fatal(err)
	}
	if _, err = os.Stat(g.path); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("orphan cgroup remains: %v", err)
	}
	controllers, err := os.ReadFile(filepath.Join(cfg.Resources.CgroupRoot, "cgroup.controllers"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(" "+strings.TrimSpace(string(controllers))+" ", " cpu ") {
		cfg.Resources.CPUPercent = 100
		if _, err = openCgroupPool(cfg.Resources, cfg.DataDir); err == nil || !strings.Contains(err.Error(), "cpu is not delegated") {
			t.Fatalf("missing CPU controller accepted: %v", err)
		}
	}
}

func TestCgroupPidsAndCancellation(t *testing.T) {
	cfg := cgroupTestConfig(t)
	cfg.Resources.Pids = 8
	c := newTestController(t, cfg)
	s := createTestSession(t, c, "tenant-a", "pids")
	command := "python3 -u -c 'import subprocess,time;\ntry:\n for _ in range(40): subprocess.Popen([\"sleep\",\"60\"], start_new_session=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)\nexcept BlockingIOError: print(\"pids limited\",flush=True)\ntime.sleep(60)'"
	if _, err := c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "forks", Epoch: s.Epoch, Kind: "shell", Command: command}); err != nil {
		t.Fatal(err)
	}
	resourceWait(t, func() bool {
		jobs := c.resources.view("tenant-a").Jobs
		return len(jobs) == 1 && jobs[0].Usage.Tasks == 8
	})
	if _, err := c.CancelTool("tenant-a", s.SessionID, "forks"); err != nil {
		t.Fatal(err)
	}
	r := receiptDone(t, c, s.SessionID, "forks")
	if r.Status != "OUTCOME_UNKNOWN" || r.Result.Usage == nil || !r.Result.Usage.GroupDrained || !strings.Contains(r.Result.Stdout, "pids limited") {
		t.Fatalf("pids/cancel receipt: %+v", r)
	}
	resourceWait(t, func() bool { return c.resources.view("tenant-a").Running == 0 })
}

func TestCgroupCPUQuotaWhenDelegated(t *testing.T) {
	cfg := cgroupTestConfig(t)
	data, err := os.ReadFile(filepath.Join(cfg.Resources.CgroupRoot, "cgroup.controllers"))
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(" "+strings.TrimSpace(string(data))+" ", " cpu ") {
		t.Skip("CPU controller is not delegated in this environment")
	}
	cfg.Resources.CPUPercent = 50
	c := newTestController(t, cfg)
	s := createTestSession(t, c, "tenant-a", "cpu")
	command := `python3 -c 'from pathlib import Path; root=Path("/sys/fs/cgroup")/Path("/proc/self/cgroup").read_text().strip()[3:].lstrip("/"); print((root/"cpu.max").read_text().strip())'`
	if _, err = c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "quota", Epoch: s.Epoch, Kind: "shell", Command: command}); err != nil {
		t.Fatal(err)
	}
	r := receiptDone(t, c, s.SessionID, "quota")
	if r.Status != "COMPLETED" || r.Result.ExitCode != 0 || strings.TrimSpace(r.Result.Stdout) != "50000 100000" {
		t.Fatalf("CPU quota: %+v", r)
	}
}

func TestCgroupCoordinatorCrash(t *testing.T) {
	if directory := os.Getenv("AGENTCLOUD_CRASH_HELPER"); directory != "" {
		cfg := Config{DataDir: directory, Backend: &LocalBackend{Root: directory, AllowShell: true}, Tokens: map[string]string{"test-token": "tenant-a"}, Resources: ResourceConfig{Enabled: true, CgroupRoot: os.Getenv("AGENTCLOUD_CGROUP_ROOT"), Concurrency: 1, MemoryMB: 64, ReserveMB: 16}}
		c, err := New(context.Background(), cfg)
		if err != nil {
			t.Fatal(err)
		}
		s := createTestSession(t, c, "tenant-a", "crashed")
		command := `python3 -u -c 'import subprocess,time; from pathlib import Path; p=subprocess.Popen(["sleep","60"],start_new_session=True); Path("child.pid").write_text(str(p.pid)); time.sleep(60)'`
		if _, err = c.Tool(context.Background(), "tenant-a", s.SessionID, ToolRequest{ID: "inflight", Epoch: s.Epoch, Kind: "shell", Command: command}); err != nil {
			t.Fatal(err)
		}
		select {}
	}
	cfg := cgroupTestConfig(t)
	program, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	child := exec.Command(program, "-test.run=^TestCgroupCoordinatorCrash$")
	child.Env = append(os.Environ(), "AGENTCLOUD_CRASH_HELPER="+cfg.DataDir)
	if err = child.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = child.Process.Kill() })
	pidFile := filepath.Join(cfg.DataDir, "workspaces", "tenant-a", "crashed", "child.pid")
	resourceWait(t, func() bool { data, err := os.ReadFile(pidFile); return err == nil && len(data) > 0 })
	if err = child.Process.Kill(); err != nil {
		t.Fatal(err)
	}
	_ = child.Wait()
	reopened := newTestController(t, cfg)
	r, err := reopened.ToolStatus("tenant-a", "crashed", "inflight")
	if err != nil || r.Status != "OUTCOME_UNKNOWN" {
		t.Fatalf("crash receipt: %+v %v", r, err)
	}
	pid, _ := os.ReadFile(pidFile)
	resourceWait(t, func() bool {
		data, err := os.ReadFile(filepath.Join("/proc", string(pid), "stat"))
		return os.IsNotExist(err) || strings.Contains(string(data), ") Z ")
	})
	if reopened.resources.view("tenant-a").Running != 0 {
		t.Fatal("recovered commands retained budget")
	}
}
