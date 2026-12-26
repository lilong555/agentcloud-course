ALTER TABLE play_sessions ADD COLUMN show_id uuid;
CREATE INDEX play_sessions_show_time ON play_sessions (show_id, started_at) WHERE show_id IS NOT NULL;
