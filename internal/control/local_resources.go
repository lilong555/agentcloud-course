package control

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"syscall"
	"time"
)

func readHostResources() HostResources {
	h := HostResources{Scope: "Linux / WSL 可见环境", ObservedAt: time.Now().UTC()}
	if data, err := os.ReadFile("/proc/meminfo"); err == nil {
		for _, line := range strings.Split(string(data), "\n") {
			f := strings.Fields(line)
			if len(f) < 2 {
				continue
			}
			n, err := strconv.ParseUint(f[1], 10, 64)
			if err != nil {
				continue
			}
			switch f[0] {
			case "MemTotal:":
				h.MemoryTotalBytes = n * 1024
			case "MemAvailable:":
				h.MemoryAvailableBytes = n * 1024
				h.MemoryAvailable = true
			}
		}
	}
	h.MemoryPressure = readPressure("memory")
	h.IOPressure = readPressure("io")
	return h
}

func readPressure(kind string) *float64 {
	data, err := os.ReadFile("/proc/pressure/" + kind)
	if err != nil {
		return nil
	}
	for _, line := range strings.Split(string(data), "\n") {
		f := strings.Fields(line)
		if len(f) < 2 || f[0] != "some" {
			continue
		}
		for _, field := range f[1:] {
			if value, ok := strings.CutPrefix(field, "avg10="); ok {
				n, err := strconv.ParseFloat(value, 64)
				if err == nil {
					return &n
				}
			}
		}
	}
	return nil
}

type cpuCounters struct{ total, idle uint64 }

func readCPUCounters() cpuCounters {
	data, err := os.ReadFile("/proc/stat")
	if err != nil {
		return cpuCounters{}
	}
	line, _, _ := strings.Cut(string(data), "\n")
	f := strings.Fields(line)
	var c cpuCounters
	// guest times are already included in user/nice; count the first 8 fields.
	for i := 1; i < len(f) && i <= 8; i++ {
		n, _ := strconv.ParseUint(f[i], 10, 64)
		c.total += n
		if i == 4 || i == 5 {
			c.idle += n
		}
	}
	return c
}

func readProcessGroup(group int) (rss uint64, processes int, err error) {
	entries, err := os.ReadDir("/proc")
	if err != nil {
		return 0, 0, err
	}
	for _, entry := range entries {
		if _, e := strconv.Atoi(entry.Name()); e != nil {
			continue
		}
		data, e := os.ReadFile("/proc/" + entry.Name() + "/stat")
		if e != nil {
			continue
		}
		// comm may contain whitespace and parentheses. Fields after the final
		// ')' begin at state (field 3); pgrp is 5, RSS pages is 24.
		end := strings.LastIndexByte(string(data), ')')
		if end < 0 {
			continue
		}
		f := strings.Fields(string(data)[end+1:])
		if len(f) < 22 {
			continue
		}
		pgid, e := strconv.Atoi(f[2])
		if e != nil || pgid != group || f[0] == "Z" {
			continue
		}
		pages, e := strconv.ParseUint(f[21], 10, 64)
		if e == nil {
			rss += pages * uint64(os.Getpagesize())
		}
		processes++
	}
	return
}

// runMeasuredShell owns foreground commands and their configured process range.
func (b *LocalBackend) runMeasuredShell(ctx context.Context, s *Session, input ToolRequest, execution resourceExecution) (ToolResult, error) {
	if err := ctx.Err(); err != nil {
		return ToolResult{}, err
	}
	var group *toolCgroup
	if execution.pool.groups != nil {
		var err error
		group, err = execution.pool.groups.create(s.TenantID, s.SessionID, input.ID)
		if err != nil {
			return ToolResult{}, err
		}
		defer group.remove()
	}
	threads := strconv.Itoa(execution.pool.cfg.Threads)
	command := exec.CommandContext(ctx, "/bin/sh", "-c", input.Command)
	command.Dir = b.workspace(s)
	command.Env = []string{"PATH=/usr/local/bin:/usr/bin:/bin", "HOME=" + b.workspace(s), "LANG=C.UTF-8", "PYTHONUNBUFFERED=1",
		"OMP_NUM_THREADS=" + threads, "OPENBLAS_NUM_THREADS=" + threads, "MKL_NUM_THREADS=" + threads, "NUMEXPR_NUM_THREADS=" + threads,
		"GOMAXPROCS=" + threads, "CMAKE_BUILD_PARALLEL_LEVEL=" + threads, "CARGO_BUILD_JOBS=" + threads, "MAKEFLAGS=-j" + threads}
	command.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	if group != nil {
		// clone3 places the child in the cgroup before it can execute or fork.
		command.SysProcAttr.UseCgroupFD = true
		command.SysProcAttr.CgroupFD = int(group.file.Fd())
	}
	stdout, stderr := &boundedBuffer{maximum: 1 << 20}, &boundedBuffer{maximum: 1 << 20}
	command.Stdout, command.Stderr = stdout, stderr
	command.Cancel = func() error {
		if command.Process == nil {
			return nil
		}
		if group != nil {
			return group.kill()
		}
		return syscall.Kill(-command.Process.Pid, syscall.SIGKILL)
	}
	command.WaitDelay = 2 * time.Second
	u := ToolUsage{Source: "linux_proc_process_group_rss", Threads: execution.pool.cfg.Threads}
	if group != nil {
		u.Source = "linux_cgroup_v2"
	}
	if err := command.Start(); err != nil {
		return ToolResult{}, err
	}
	pid := command.Process.Pid
	execution.pool.started(execution.job, pid)
	done := make(chan error, 1)
	go func() { done <- command.Wait() }()
	ticker := time.NewTicker(100 * time.Millisecond)
	defer ticker.Stop()
	sample := func() bool {
		if group != nil {
			if err := group.sample(&u); err != nil {
				return false
			}
			execution.pool.usage(execution.job, u)
			return true
		}
		rss, n, err := readProcessGroup(pid)
		if err != nil {
			return false
		}
		u.RSSBytes = rss
		u.Processes = n
		if n > 0 {
			u.Samples++
			u.PeakRSSBytes = max(u.PeakRSSBytes, rss)
			u.PeakProcesses = max(u.PeakProcesses, n)
		}
		execution.pool.usage(execution.job, u)
		return true
	}
	sample()
	var runErr error
wait:
	for {
		select {
		case runErr = <-done:
			break wait
		case <-ticker.C:
			sample()
		}
	}
	if group != nil {
		_ = group.kill()
	} else {
		_ = syscall.Kill(-pid, syscall.SIGKILL)
	}
	deadline := time.Now().Add(2 * time.Second)
	for {
		observed := sample()
		drained := observed && u.Processes == 0
		if group != nil {
			var err error
			drained, err = group.drained()
			drained = drained && err == nil && observed
		}
		if drained {
			u.GroupDrained = true
			break
		}
		if time.Now().After(deadline) {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if command.ProcessState != nil && group == nil {
		u.CPUMilliseconds = (command.ProcessState.UserTime() + command.ProcessState.SystemTime()).Milliseconds()
	}
	execution.pool.usage(execution.job, u)
	result := ToolResult{Stdout: stdout.String(), Stderr: stderr.String(), Usage: &u}
	if command.ProcessState != nil {
		result.ExitCode = command.ProcessState.ExitCode()
	}
	if !u.GroupDrained {
		return result, errors.New("命令执行范围清理未确认，请核对原操作")
	}
	if ctx.Err() != nil {
		return result, fmt.Errorf("tool deadline, cancellation or shutdown: %w", ctx.Err())
	}
	if stdout.exceeded || stderr.exceeded {
		return result, errors.New("tool output exceeded 1 MiB")
	}
	var exitErr *exec.ExitError
	if errors.As(runErr, &exitErr) {
		return result, nil
	}
	return result, runErr
}
