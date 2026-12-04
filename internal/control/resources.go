package control

import (
	"context"
	"errors"
	"sort"
	"sync"
	"time"
)

// ResourceConfig controls admission of local shell commands. Memory is a
// reservation estimate; Threads configures cooperative runtime thread limits.
type ResourceConfig struct {
	CgroupRoot   string        `json:"-"`
	Pids         int           `json:"pids_per_tool,omitempty"`
	CPUPercent   int           `json:"cpu_quota_percent,omitempty"`
	Enabled      bool          `json:"enabled"`
	Concurrency  int           `json:"concurrency"`
	Threads      int           `json:"threads_per_tool"`
	MemoryMB     int           `json:"memory_per_tool_mb"`
	ReserveMB    int           `json:"host_reserve_mb"`
	QueueTimeout time.Duration `json:"-"`
}

func (r *ResourceConfig) validate() error {
	if !r.Enabled {
		if r.CgroupRoot != "" {
			return errors.New("cgroup execution requires local resources")
		}
		return nil
	}
	if r.Concurrency == 0 {
		r.Concurrency = 2
	}
	if r.Threads == 0 {
		r.Threads = 2
	}
	if r.MemoryMB == 0 {
		r.MemoryMB = 512
	}
	if r.ReserveMB == 0 {
		r.ReserveMB = 1024
	}
	if r.QueueTimeout == 0 {
		r.QueueTimeout = 5 * time.Minute
	}
	if r.Pids == 0 {
		r.Pids = 128
	}
	if r.Pids < 4 || r.Pids > 8192 || r.CPUPercent < 0 || r.CPUPercent > 6400 || (r.CPUPercent > 0 && r.CgroupRoot == "") {
		return errors.New("invalid cgroup budget; CPU quota requires a cgroup root")
	}
	if r.Concurrency < 1 || r.Concurrency > 32 || r.Threads < 1 || r.Threads > 64 || r.MemoryMB < 16 || r.MemoryMB > 65536 || r.ReserveMB < 16 || r.ReserveMB > 1048576 || r.QueueTimeout < time.Millisecond || r.QueueTimeout > time.Hour {
		return errors.New("invalid local resource budget")
	}
	return nil
}

type HostResources struct {
	Scope                string    `json:"scope"`
	ObservedAt           time.Time `json:"observed_at"`
	MemoryTotalBytes     uint64    `json:"memory_total_bytes"`
	MemoryAvailableBytes uint64    `json:"memory_available_bytes"`
	MemoryAvailable      bool      `json:"memory_available"`
	CPUPercent           *float64  `json:"cpu_percent"`
	MemoryPressure       *float64  `json:"memory_pressure_avg10"`
	IOPressure           *float64  `json:"io_pressure_avg10"`
}

type ToolUsage struct {
	MemoryBytes     uint64 `json:"memory_bytes,omitempty"`
	PeakMemoryBytes uint64 `json:"peak_memory_bytes,omitempty"`
	Tasks           uint64 `json:"tasks,omitempty"`
	OOMKills        uint64 `json:"oom_kills,omitempty"`
	CPUThrottledUS  uint64 `json:"cpu_throttled_us,omitempty"`
	Source          string `json:"source"`
	RSSBytes        uint64 `json:"rss_bytes"`
	PeakRSSBytes    uint64 `json:"sampled_peak_rss_bytes"`
	Processes       int    `json:"processes"`
	PeakProcesses   int    `json:"peak_processes"`
	Samples         int    `json:"samples"`
	CPUMilliseconds int64  `json:"cpu_ms"`
	Threads         int    `json:"thread_budget"`
	GroupDrained    bool   `json:"group_drained"`
}

type ResourceJobView struct {
	SessionID   string     `json:"session_id"`
	OperationID string     `json:"tool_op_id"`
	Status      string     `json:"status"`
	Reason      string     `json:"reason"`
	QueuedAt    time.Time  `json:"queued_at"`
	StartedAt   *time.Time `json:"started_at,omitempty"`
	Usage       ToolUsage  `json:"usage"`
}

type ResourceView struct {
	Config        ResourceConfig    `json:"config"`
	Host          HostResources     `json:"host"`
	Running       int               `json:"running"`
	Queued        int               `json:"queued"`
	ReservedBytes uint64            `json:"reserved_bytes"`
	Jobs          []ResourceJobView `json:"jobs"`
	Accounting    string            `json:"accounting"`
	Enforcement   string            `json:"enforcement"`
}

type resourceJob struct {
	tenant string
	view   ResourceJobView
	ctx    context.Context
	cancel context.CancelFunc
	pid    int
	active bool
}

type resourcePool struct {
	groups      *cgroupPool
	mu          sync.Mutex
	cfg         ResourceConfig
	jobs        []*resourceJob
	host        HostResources
	changed     chan struct{}
	lastSession string
}

func newResourcePool(cfg ResourceConfig) *resourcePool {
	return &resourcePool{cfg: cfg, changed: make(chan struct{}), host: readHostResources()}
}

func (p *resourcePool) notifyLocked() { close(p.changed); p.changed = make(chan struct{}) }

func (p *resourcePool) enqueue(ctx context.Context, tenant, session, operation string, at time.Time) (*resourceJob, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if len(p.jobs) >= 128 {
		return nil, problem(429, "resource_queue_full", "工具队列已满，请等待已有任务完成")
	}
	jobCtx, cancel := context.WithCancel(ctx)
	j := &resourceJob{tenant: tenant, ctx: jobCtx, cancel: cancel, view: ResourceJobView{SessionID: session, OperationID: operation, Status: "QUEUED", Reason: "等待资源检查", QueuedAt: at}}
	p.jobs = append(p.jobs, j)
	p.notifyLocked()
	return j, nil
}

// Round-robin by session when possible; an aged head takes precedence.
// All shell jobs use the same reservation, so skipping a session cannot admit
// a larger job ahead of a smaller one or strand a larger request.
func (p *resourcePool) candidateLocked() *resourceJob {
	var first *resourceJob
	for _, j := range p.jobs {
		if j.active || j.ctx.Err() != nil {
			continue
		}
		if first == nil {
			first = j
		}
		if time.Since(first.view.QueuedAt) > 5*time.Second {
			return first
		}
		if key(j.tenant, j.view.SessionID) != p.lastSession {
			return j
		}
	}
	return first
}

func (p *resourcePool) reasonLocked(j *resourceJob) string {
	active := 0
	for _, other := range p.jobs {
		if other.active {
			active++
		}
	}
	if active >= p.cfg.Concurrency {
		return "等待正在执行的命令释放并发预算"
	}
	if p.candidateLocked() != j {
		return "按工位轮转等待执行"
	}
	if !p.host.MemoryAvailable || time.Since(p.host.ObservedAt) > 3*time.Second {
		return "等待有效的主机内存观测"
	}
	// Conservatively retain the complete reservation of each active command.
	// This deliberately leaves extra room rather than guessing future RSS.
	need := uint64(p.cfg.ReserveMB+(active+1)*p.cfg.MemoryMB) << 20
	if p.host.MemoryAvailableBytes < need {
		return "可用内存低于预留预算，等待内存回落"
	}
	if p.host.MemoryPressure != nil && *p.host.MemoryPressure >= 10 {
		return "内存压力较高，暂缓启动新命令"
	}
	if p.host.IOPressure != nil && *p.host.IOPressure >= 20 {
		return "磁盘压力较高，暂缓启动新命令"
	}
	return ""
}

func (p *resourcePool) acquire(j *resourceJob) error {
	timer := time.NewTimer(time.Until(j.view.QueuedAt.Add(p.cfg.QueueTimeout)))
	defer timer.Stop()
	for {
		p.mu.Lock()
		if err := j.ctx.Err(); err != nil {
			p.mu.Unlock()
			return err
		}
		j.view.Reason = p.reasonLocked(j)
		if j.view.Reason == "" {
			j.active = true
			j.view.Status = "RUNNING"
			now := time.Now().UTC()
			j.view.StartedAt = &now
			p.lastSession = key(j.tenant, j.view.SessionID)
			p.notifyLocked()
			p.mu.Unlock()
			return nil
		}
		changed := p.changed
		p.mu.Unlock()
		select {
		case <-j.ctx.Done():
			return j.ctx.Err()
		case <-timer.C:
			return errors.New("资源队列等待超时，命令尚未执行")
		case <-changed:
		}
	}
}

func (p *resourcePool) release(j *resourceJob) {
	p.mu.Lock()
	defer p.mu.Unlock()
	j.cancel()
	if j.pid > 0 && !j.view.Usage.GroupDrained {
		j.view.Status = "CLEANUP_REQUIRED"
		j.view.Reason = "进程组清理待核对，预算继续保留"
		p.notifyLocked()
		return
	}
	for i, item := range p.jobs {
		if item == j {
			p.jobs = append(p.jobs[:i], p.jobs[i+1:]...)
			break
		}
	}
	p.notifyLocked()
}

func (p *resourcePool) cancel(tenant, session, operation string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	for _, j := range p.jobs {
		if j.tenant == tenant && j.view.SessionID == session && j.view.OperationID == operation {
			j.cancel()
			j.view.Reason = "正在取消并清理命令"
		}
	}
	p.notifyLocked()
}

func (p *resourcePool) started(j *resourceJob, pid int) {
	p.mu.Lock()
	defer p.mu.Unlock()
	j.pid = pid
}

func (p *resourcePool) usage(j *resourceJob, u ToolUsage) {
	p.mu.Lock()
	defer p.mu.Unlock()
	j.view.Usage = u
}

func (p *resourcePool) view(tenant string) ResourceView {
	p.mu.Lock()
	defer p.mu.Unlock()
	v := ResourceView{Config: p.cfg, Host: p.host, Jobs: []ResourceJobView{}, Accounting: "linux_proc_process_group_rss", Enforcement: "admission_and_cooperative_threads"}
	if p.groups != nil {
		v.Accounting, v.Enforcement = "linux_cgroup_v2", "cgroup_v2_memory_pids"
		if p.cfg.CPUPercent > 0 {
			v.Enforcement += "_cpu"
		}
	}
	for _, j := range p.jobs {
		if j.active {
			v.Running++
			v.ReservedBytes += uint64(p.cfg.MemoryMB) << 20
		} else {
			v.Queued++
		}
		if j.tenant == tenant {
			item := j.view
			if !j.active && j.ctx.Err() == nil {
				item.Reason = p.reasonLocked(j)
			}
			v.Jobs = append(v.Jobs, item)
		}
	}
	sort.SliceStable(v.Jobs, func(i, j int) bool { return v.Jobs[i].QueuedAt.Before(v.Jobs[j].QueuedAt) })
	return v
}

func (c *Controller) resourceLoop() {
	defer c.workers.Done()
	ticker := time.NewTicker(250 * time.Millisecond)
	defer ticker.Stop()
	var previous cpuCounters
	for {
		host := readHostResources()
		now := readCPUCounters()
		if previous.total > 0 && now.total > previous.total {
			percent := 100 * (1 - float64(now.idle-previous.idle)/float64(now.total-previous.total))
			host.CPUPercent = &percent
		}
		previous = now
		c.resources.mu.Lock()
		c.resources.host = host
		c.resources.notifyLocked()
		c.resources.mu.Unlock()
		select {
		case <-c.ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

type resourceExecution struct {
	pool *resourcePool
	job  *resourceJob
}
type resourceContextKey struct{}

// Called with c.mu held, after ordinary identity and admission validation.
func (c *Controller) queueToolLocked(ctx context.Context, s *Session, input ToolRequest, hash string) (*ToolReceipt, error) {
	now := time.Now().UTC()
	j, err := c.resources.enqueue(c.ctx, s.TenantID, s.SessionID, input.ID, now)
	if err != nil {
		c.mu.Unlock()
		return nil, err
	}
	receipt := &ToolReceipt{ID: input.ID, Epoch: input.Epoch, Status: "QUEUED", PayloadHash: hash, QueuedAt: &now}
	s.Tools[input.ID] = receipt
	c.event(s, "tool.queued", input.ID)
	if err = c.persistContext(ctx); err != nil {
		c.resources.release(j)
		c.mu.Unlock()
		return nil, err
	}
	out := copyValue(receipt)
	c.operations.Add(1)
	c.mu.Unlock()
	go func() {
		defer c.operations.Done()
		defer c.resources.release(j)
		if err := c.resources.acquire(j); err != nil {
			c.cancelQueuedTool(s.TenantID, s.SessionID, input.ID, err.Error())
			return
		}
		work := context.WithValue(j.ctx, resourceContextKey{}, resourceExecution{c.resources, j})
		if _, err := c.tool(work, s.TenantID, s.SessionID, input, j); err != nil {
			c.cancelQueuedTool(s.TenantID, s.SessionID, input.ID, err.Error())
		}
	}()
	return out, nil
}

func (c *Controller) cancelQueuedTool(tenant, session, operation, reason string) {
	c.lock()
	defer c.mu.Unlock()
	s, err := c.find(tenant, session)
	if err != nil {
		return
	}
	r := s.Tools[operation]
	if r == nil || r.Status != "QUEUED" {
		return
	}
	now := time.Now().UTC()
	r.Status = "CANCELED"
	r.Error = reason
	r.FinishedAt = &now
	c.event(s, "tool.canceled", operation)
	_ = c.persistContext(context.WithoutCancel(c.ctx))
}

func (c *Controller) CancelTool(tenant, session, operation string) (*ToolReceipt, error) {
	c.lock()
	defer c.mu.Unlock()
	if err := c.ready(); err != nil {
		return nil, err
	}
	s, err := c.find(tenant, session)
	if err != nil {
		return nil, err
	}
	r := s.Tools[operation]
	if r == nil {
		return nil, problem(404, "tool_not_found", "工具操作不存在")
	}
	if c.resources == nil {
		return nil, problem(409, "resource_mode_disabled", "请在本地资源模式下管理命令")
	}
	c.resources.cancel(tenant, session, operation)
	if r.Status == "QUEUED" {
		now := time.Now().UTC()
		r.Status = "CANCELED"
		r.Error = "已取消，命令尚未执行"
		r.FinishedAt = &now
		c.event(s, "tool.canceled", operation)
		if err = c.persistContext(c.ctx); err != nil {
			return nil, err
		}
	}
	return copyValue(r), nil
}
