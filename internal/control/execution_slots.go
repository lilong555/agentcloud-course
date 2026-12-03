package control

import (
	"context"
	"sort"
	"time"
)

// A slot reserves admission for one session, including an in-flight lifecycle
// or an unknown outcome. Physical memory remains a backend observation.
func holdsExecutionSlot(s *Session) bool {
	return s.State != "QUEUED" && s.State != "SUSPENDED"
}

func (c *Controller) usedSlotsLocked() int {
	n := 0
	for _, s := range c.state.Sessions {
		if holdsExecutionSlot(s) {
			n++
		}
	}
	return n
}

type slotWaiter struct {
	session *Session
	since   time.Time
}

// Creation and managed return share a FIFO queue. Identities and timestamps
// come from the journal so a restart preserves order.
func (c *Controller) slotWaitersLocked() []slotWaiter {
	var waiting []slotWaiter
	for _, s := range c.state.Sessions {
		if s.State == "QUEUED" {
			waiting = append(waiting, slotWaiter{s, s.CreatedAt})
		} else if s.State == "SUSPENDED" && s.Autonomous != nil && s.Autonomous.ReturnDemand {
			waiting = append(waiting, slotWaiter{s, s.Autonomous.ReturnRequestedAt})
		}
	}
	sort.Slice(waiting, func(i, j int) bool {
		if waiting[i].since.Equal(waiting[j].since) {
			return key(waiting[i].session.TenantID, waiting[i].session.SessionID) < key(waiting[j].session.TenantID, waiting[j].session.SessionID)
		}
		return waiting[i].since.Before(waiting[j].since)
	})
	return waiting
}

func (c *Controller) slotAvailableLocked(s *Session) bool {
	if c.cfg.ExecutionSlots == 0 || holdsExecutionSlot(s) {
		return true
	}
	if c.usedSlotsLocked() >= c.cfg.ExecutionSlots {
		return false
	}
	waiting := c.slotWaitersLocked()
	return len(waiting) == 0 || waiting[0].session == s
}

func (c *Controller) admissionLoop() {
	defer c.workers.Done()
	ticker := time.NewTicker(c.cfg.SchedulerInterval)
	defer ticker.Stop()
	for {
		select {
		case <-c.ctx.Done():
			return
		case <-ticker.C:
			c.lock()
			waiting := c.slotWaitersLocked()
			if c.ready() != nil || len(waiting) == 0 || waiting[0].session.State != "QUEUED" || !c.slotAvailableLocked(waiting[0].session) {
				c.mu.Unlock()
				continue
			}
			s := waiting[0].session
			s.State = "CREATING"
			c.event(s, "session.admitted", "coordinator_execution_slots")
			if err := c.persistContext(c.ctx); err != nil {
				c.mu.Unlock()
				continue
			}
			ctx, cancel := context.WithTimeout(c.ctx, c.cfg.ModelTimeout)
			_, _ = c.ensureCreated(ctx, s) // releases the controller lock
			cancel()
		}
	}
}

type slotMeter struct {
	StartedAt time.Time
	At        time.Time
	Used      int
	Peak      int
	Seconds   float64
}

func (c *Controller) sampleSlotsLocked(now time.Time) {
	m := &c.slots
	if m.StartedAt.IsZero() {
		m.StartedAt, m.At = now, now
	}
	if now.After(m.At) {
		m.Seconds += now.Sub(m.At).Seconds() * float64(m.Used)
	}
	m.At, m.Used = now, c.usedSlotsLocked()
	m.Peak = max(m.Peak, m.Used)
}

type ExecutionPool struct {
	Source          string    `json:"source"`
	Limit           int       `json:"limit"`
	Used            int       `json:"used"`
	Peak            int       `json:"peak"`
	Queued          int       `json:"queued"`
	SlotSeconds     float64   `json:"slot_seconds"`
	WindowStartedAt time.Time `json:"window_started_at"`
	ObservedAt      time.Time `json:"observed_at"`
}

func (c *Controller) executionPoolLocked(tenant string, now time.Time) (ExecutionPool, map[string]int) {
	c.sampleSlotsLocked(now)
	positions := map[string]int{}
	for i, waiter := range c.slotWaitersLocked() {
		if waiter.session.TenantID == tenant {
			positions[waiter.session.SessionID] = i + 1
		}
	}
	return ExecutionPool{Source: "coordinator_session_admission", Limit: c.cfg.ExecutionSlots,
		Used: c.slots.Used, Peak: c.slots.Peak, Queued: len(positions), SlotSeconds: c.slots.Seconds,
		WindowStartedAt: c.slots.StartedAt, ObservedAt: now}, positions
}
