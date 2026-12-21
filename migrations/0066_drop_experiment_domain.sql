-- Experiment / ExperimentRun / ExperimentPromotion / Observation / PairwiseJudgment を落とす（docs/adr/0003-drop-experiment-domain.md）。
-- requests.run_id が experiment_runs を指す外部キーなので、先に requests から run_id を外す。手順は 0058 と同じで、
-- 外部キーの検査を COMMIT まで遅らせ、requests を同じ名前で作り直す。request_references は ON DELETE CASCADE なので退避して戻す。
-- deploy: allow-row-loss experiments
-- deploy: allow-row-loss experiment_runs
-- deploy: allow-row-loss experiment_tags
-- deploy: allow-row-loss experiment_promotions
-- deploy: allow-row-loss observations
-- deploy: allow-row-loss pairwise_judgments
PRAGMA defer_foreign_keys = true;

CREATE TABLE _m66_request_references AS SELECT * FROM request_references;
CREATE TABLE _m66_requests AS SELECT * FROM requests;

DROP TABLE requests;

CREATE TABLE requests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'done', 'failed', 'cancelled')),
  payload_json TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  recipe_ref TEXT NOT NULL DEFAULT 'production',
  worker_id TEXT,
  attempt INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  claimed_at TEXT,
  heartbeat_at TEXT,
  finished_at TEXT,
  error TEXT,
  result_json TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL CHECK (created_by IN ('brain', 'mcp', 'gui', 'system')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  short_id TEXT,
  recipe TEXT,
  raw_instruction TEXT,
  parameters_json TEXT,
  patches_json TEXT,
  pose_fingerprint TEXT,
  preset_versions_json TEXT,
  git_commit TEXT,
  git_dirty INTEGER,
  reroll_of_generation_id TEXT,
  worker_version TEXT
);

INSERT INTO requests SELECT
  id, kind, status, payload_json, payload_hash, recipe_ref, worker_id, attempt, max_attempts,
  claimed_at, heartbeat_at, finished_at, error, result_json, idempotency_key, created_by, created_at, updated_at,
  short_id, recipe, raw_instruction, parameters_json, patches_json, pose_fingerprint, preset_versions_json,
  git_commit, git_dirty, reroll_of_generation_id, worker_version
FROM _m66_requests;

CREATE INDEX idx_requests_status_created_at ON requests(status, created_at);
CREATE INDEX idx_requests_worker_id ON requests(worker_id);
CREATE UNIQUE INDEX idx_requests_short_id ON requests(short_id);
CREATE INDEX idx_requests_reroll_of ON requests(reroll_of_generation_id) WHERE reroll_of_generation_id IS NOT NULL;
CREATE INDEX idx_requests_payload_generation_id ON requests(json_extract(payload_json, '$.generation_id'));

INSERT INTO request_references SELECT * FROM _m66_request_references;
DROP TABLE _m66_request_references;
DROP TABLE _m66_requests;

DROP TABLE pairwise_judgments;
DROP TABLE observations;
DROP TABLE experiment_promotions;
DROP TABLE experiment_tags;
DROP TABLE experiment_runs;
DROP TABLE experiments;
