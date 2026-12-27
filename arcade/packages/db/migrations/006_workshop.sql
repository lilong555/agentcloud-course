-- Permission is bound to the reviewed public version, never to a future draft.
ALTER TABLE games
  ADD COLUMN remix_version_id uuid,
  ADD COLUMN source_game_id uuid,
  ADD COLUMN source_version_id uuid,
  ADD CONSTRAINT remix_version_same_game FOREIGN KEY (id,remix_version_id) REFERENCES game_versions(game_id,id),
  ADD CONSTRAINT remix_source FOREIGN KEY (source_game_id,source_version_id) REFERENCES game_versions(game_id,id) MATCH FULL,
  ADD CONSTRAINT distinct_source CHECK (source_game_id IS NULL OR source_game_id <> id);

-- The studio's own original campaign is the playable starting example.
UPDATE games SET remix_version_id=published_version_id
 WHERE seed_key='red-dune' AND status='published'
 AND id='d9bba31a-0672-442e-a3c9-1416afd6b9a5' AND published_version_id='3dbe4626-ea6d-40e5-9c1e-520c64b87ea6';

CREATE INDEX play_sessions_recent ON play_sessions (first_ready_at, game_id) WHERE first_ready_at IS NOT NULL;
CREATE INDEX games_remixed ON games (source_game_id) WHERE source_game_id IS NOT NULL AND status='published';
