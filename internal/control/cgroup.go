package control

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"
)

// Each journal owns one namespace inside an explicitly delegated cgroup v2
// directory. The journal lock is acquired before cleanup of a previous run.
type cgroupPool struct {
	root string
	cfg  ResourceConfig
}

type toolCgroup struct {
	path string
	file *os.File
}

func cgroupID(parts ...string) string {
	sum := sha256.Sum256([]byte(strings.Join(parts, "\x00")))
	return hex.EncodeToString(sum[:16])
}

func openCgroupPool(cfg ResourceConfig, dataDir string) (*cgroupPool, error) {
	if cfg.CgroupRoot == "" {
		return nil, nil
	}
	root, err := filepath.EvalSymlinks(cfg.CgroupRoot)
	if err != nil {
		return nil, err
	}
	if !filepath.IsAbs(root) || root == "/sys/fs/cgroup" {
		return nil, errors.New("tool-cgroup-root requires a dedicated delegated cgroup directory")
	}
	var stat syscall.Statfs_t
	if err = syscall.Statfs(root, &stat); err != nil {
		return nil, err
	}
	if stat.Type != 0x63677270 {
		return nil, errors.New("tool-cgroup-root must be on cgroup v2")
	}
	controllers, err := os.ReadFile(filepath.Join(root, "cgroup.controllers"))
	if err != nil {
		return nil, err
	}
	required := []string{"memory", "pids"}
	if cfg.CPUPercent > 0 {
		required = append(required, "cpu")
	}
	available := " " + strings.TrimSpace(string(controllers)) + " "
	for _, name := range required {
		if !strings.Contains(available, " "+name+" ") {
			return nil, fmt.Errorf("cgroup controller %s is not delegated", name)
		}
	}
	settings := "+" + strings.Join(required, " +")
	if err = os.WriteFile(filepath.Join(root, "cgroup.subtree_control"), []byte(settings), 0600); err != nil {
		return nil, fmt.Errorf("enable delegated controllers: %w", err)
	}
	canonicalData, err := filepath.Abs(dataDir)
	if err != nil {
		return nil, err
	}
	p := &cgroupPool{root: filepath.Join(root, "agentcloud-"+cgroupID(canonicalData)), cfg: cfg}
	if err = os.Mkdir(p.root, 0700); err != nil && !errors.Is(err, os.ErrExist) {
		return nil, err
	}
	if err = p.cleanup(); err != nil {
		return nil, fmt.Errorf("recover previous command cgroups: %w", err)
	}
	if err = os.WriteFile(filepath.Join(p.root, "cgroup.subtree_control"), []byte(settings), 0600); err != nil {
		return nil, err
	}
	return p, nil
}

func (p *cgroupPool) create(tenant, session, operation string) (*toolCgroup, error) {
	g := &toolCgroup{path: filepath.Join(p.root, "tool-"+cgroupID(tenant, session, operation))}
	if err := os.Mkdir(g.path, 0700); err != nil {
		return nil, err
	}
	values := map[string]string{
		"memory.max":       strconv.FormatUint(uint64(p.cfg.MemoryMB)<<20, 10),
		"memory.swap.max":  "0",
		"memory.oom.group": "1",
		"pids.max":         strconv.Itoa(p.cfg.Pids),
	}
	if p.cfg.CPUPercent > 0 {
		values["cpu.max"] = fmt.Sprintf("%d 100000", p.cfg.CPUPercent*1000)
	}
	for name, value := range values {
		if err := os.WriteFile(filepath.Join(g.path, name), []byte(value), 0600); err != nil {
			_ = os.Remove(g.path)
			return nil, fmt.Errorf("set %s: %w", name, err)
		}
	}
	file, err := os.Open(g.path)
	if err != nil {
		_ = os.Remove(g.path)
		return nil, err
	}
	g.file = file
	return g, nil
}

func (g *toolCgroup) kill() error {
	return os.WriteFile(filepath.Join(g.path, "cgroup.kill"), []byte("1"), 0600)
}

func readCgroupNumber(path string) (uint64, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return 0, err
	}
	return strconv.ParseUint(strings.TrimSpace(string(data)), 10, 64)
}

func readCgroupCounters(path string) (map[string]uint64, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	values := map[string]uint64{}
	for _, line := range strings.Split(string(data), "\n") {
		fields := strings.Fields(line)
		if len(fields) != 2 {
			continue
		}
		n, err := strconv.ParseUint(fields[1], 10, 64)
		if err != nil {
			return nil, err
		}
		values[fields[0]] = n
	}
	return values, nil
}

func (g *toolCgroup) sample(u *ToolUsage) error {
	memory, err := readCgroupNumber(filepath.Join(g.path, "memory.current"))
	if err != nil {
		return err
	}
	peak, err := readCgroupNumber(filepath.Join(g.path, "memory.peak"))
	if err != nil {
		return err
	}
	tasks, err := readCgroupNumber(filepath.Join(g.path, "pids.current"))
	if err != nil {
		return err
	}
	events, err := readCgroupCounters(filepath.Join(g.path, "memory.events"))
	if err != nil {
		return err
	}
	cpu, err := readCgroupCounters(filepath.Join(g.path, "cpu.stat"))
	if err != nil {
		return err
	}
	u.MemoryBytes, u.PeakMemoryBytes, u.Tasks = memory, peak, tasks
	u.OOMKills, u.CPUMilliseconds, u.CPUThrottledUS = events["oom_kill"], int64(cpu["usage_usec"]/1000), cpu["throttled_usec"]
	u.Samples++
	return nil
}

func (g *toolCgroup) drained() (bool, error) {
	values, err := readCgroupCounters(filepath.Join(g.path, "cgroup.events"))
	if err != nil {
		return false, err
	}
	n, exists := values["populated"]
	if !exists {
		return false, errors.New("cgroup.events has no populated field")
	}
	return n == 0, nil
}

func (g *toolCgroup) remove() error {
	if g.file != nil {
		_ = g.file.Close()
		g.file = nil
	}
	// A command may create subgroups of its own. Only remove empty cgroup
	// directories; kernel control files are never unlinked.
	var remove func(string) error
	remove = func(path string) error {
		entries, err := os.ReadDir(path)
		if err != nil {
			return err
		}
		for _, entry := range entries {
			if entry.IsDir() {
				if err = remove(filepath.Join(path, entry.Name())); err != nil {
					return err
				}
			}
		}
		return os.Remove(path)
	}
	return remove(g.path)
}

func (p *cgroupPool) cleanup() error {
	entries, err := os.ReadDir(p.root)
	if err != nil {
		return err
	}
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		if !strings.HasPrefix(entry.Name(), "tool-") || len(entry.Name()) != 37 {
			return fmt.Errorf("unexpected cgroup directory %q", entry.Name())
		}
		g := &toolCgroup{path: filepath.Join(p.root, entry.Name())}
		if err = g.kill(); err != nil {
			return err
		}
		deadline := time.Now().Add(2 * time.Second)
		for {
			drained, err := g.drained()
			if err != nil {
				return err
			}
			if drained {
				break
			}
			if time.Now().After(deadline) {
				return errors.New("cgroup cleanup timed out; resource budget remains reserved")
			}
			time.Sleep(10 * time.Millisecond)
		}
		if err = g.remove(); err != nil {
			return err
		}
	}
	return nil
}
