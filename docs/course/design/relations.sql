-- 在已启用 PostgreSQL 实体日志的演示库执行。使用一致读快照和临时表，结束即回滚。
BEGIN ISOLATION LEVEL REPEATABLE READ;
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM agentcloud.journal WHERE id = 1 AND data->>'entity_format' = '1') THEN
        RAISE EXCEPTION '需要 entity_format=1 的协调器日志';
    END IF;
END $$;

CREATE TEMP TABLE work_session (
    tenant_id text NOT NULL,
    session_id text NOT NULL,
    workspace_id text NOT NULL,
    display_name text,
    state text NOT NULL,
    gate text NOT NULL,
    epoch bigint NOT NULL CHECK (epoch > 0),
    PRIMARY KEY (tenant_id, session_id),
    UNIQUE (tenant_id, workspace_id)
);
CREATE TEMP TABLE agent_task (
    tenant_id text NOT NULL,
    session_id text NOT NULL,
    task_id text NOT NULL,
    prompt text NOT NULL,
    source text NOT NULL,
    status text NOT NULL,
    directory text NOT NULL,
    PRIMARY KEY (tenant_id, session_id, task_id),
    FOREIGN KEY (tenant_id, session_id) REFERENCES work_session
);
CREATE UNIQUE INDEX one_running_task ON agent_task (tenant_id, session_id) WHERE status = 'RUNNING';
CREATE TEMP TABLE tool_receipt (
    tenant_id text NOT NULL,
    session_id text NOT NULL,
    tool_op_id text NOT NULL,
    receipt_seq bigint NOT NULL,
    status text NOT NULL,
    exit_code integer,
    PRIMARY KEY (tenant_id, session_id, tool_op_id),
    UNIQUE (tenant_id, session_id, receipt_seq),
    FOREIGN KEY (tenant_id, session_id) REFERENCES work_session
);
CREATE TEMP TABLE task_step (
    tenant_id text NOT NULL,
    session_id text NOT NULL,
    task_id text NOT NULL,
    step_no bigint NOT NULL CHECK (step_no > 0),
    title text NOT NULL,
    tool_op_id text,
    PRIMARY KEY (tenant_id, session_id, task_id, step_no),
    FOREIGN KEY (tenant_id, session_id, task_id) REFERENCES agent_task,
    FOREIGN KEY (tenant_id, session_id, tool_op_id) REFERENCES tool_receipt
);

INSERT INTO work_session
SELECT data->>'tenant_id', data->>'session_id', data->>'workspace_id',
       data->>'display_name', data->>'state', data->>'gate', (data->>'epoch')::bigint
FROM agentcloud.journal_entities WHERE kind = 'sessions';

CREATE TEMP VIEW source_task AS
SELECT data->>'tenant_id' AS tenant_id, data->>'session_id' AS session_id,
       t.key AS task_id, t.value AS task
FROM agentcloud.journal_entities CROSS JOIN LATERAL jsonb_each(data->'tasks') AS t
WHERE kind = 'sessions';
INSERT INTO agent_task
SELECT tenant_id, session_id, task_id, task->>'prompt', task->>'source', task->>'status', task->>'directory'
FROM source_task;
INSERT INTO tool_receipt
SELECT split_part(entity_key, '/', 1), split_part(entity_key, '/', 2), data->>'tool_op_id',
       (data->>'receipt_seq')::bigint, data->>'status',
       CASE WHEN data->>'status' = 'COMPLETED' THEN (data#>>'{result,exit_code}')::integer END
FROM agentcloud.journal_entities WHERE kind = 'tools';
INSERT INTO task_step
SELECT tenant_id, session_id, task_id, s.ordinality, s.value->>'title', s.value->>'tool_op_id'
FROM source_task CROSS JOIN LATERAL jsonb_array_elements(NULLIF(task->'steps', 'null'::jsonb)) WITH ORDINALITY AS s;

-- 一行对应一项任务；无任务的工位和正在准备的任务仍可见。
SELECT w.tenant_id, w.session_id, w.state, a.task_id, a.status,
       count(s.step_no) AS recorded_steps,
       count(r.tool_op_id) FILTER (WHERE r.status = 'COMPLETED') AS confirmed_tools
FROM work_session w
LEFT JOIN agent_task a USING (tenant_id, session_id)
LEFT JOIN task_step s USING (tenant_id, session_id, task_id)
LEFT JOIN tool_receipt r USING (tenant_id, session_id, tool_op_id)
GROUP BY w.tenant_id, w.session_id, w.state, a.task_id, a.status
ORDER BY w.tenant_id, w.session_id, a.task_id;
ROLLBACK;
