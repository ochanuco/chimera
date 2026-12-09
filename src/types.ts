import type { WorkerHub } from './worker-hub';

export interface Bindings {
  DB: D1Database;
  IMAGES: R2Bucket;
  IMAGE_TRANSFORM: ImagesBinding;
  /** requests 行の recipe_ref 既定。段階 4 のリリース経路が入るまでは "main"（docs/worker-protocol.md）。 */
  REQUESTS_DEFAULT_RECIPE_REF?: string;
  /** WorkerHub Durable Object。単一インスタンスを idFromName('global') で使う (src/worker-hub.ts)。 */
  WORKER_HUB: DurableObjectNamespace<WorkerHub>;
  /** PostHog の project API key（`wrangler secret put POSTHOG_KEY`）。未設定なら telemetry は無効(docs/ui.md "Telemetry")。 */
  POSTHOG_KEY?: string;
  /** PostHog の api_host。省略時 https://us.i.posthog.com */
  POSTHOG_HOST?: string;
  /** wol API の origin と Access service token `wol_client`（いずれも `wrangler secret put`、1Password `chabatake-services/wol`）。どれか欠ければ GPU 機の起床と状態取得は無効 (src/lib/gpu-wake.ts)。 */
  WOL_BASE_URL?: string;
  WOL_CLIENT_ID?: string;
  WOL_CLIENT_SECRET?: string;
  /** MCP の依頼系ツールが worker の反応を待つ上限 (ms)。未設定なら 30000、"0" なら待たない (src/lib/request-settle.ts)。 */
  MCP_ENQUEUE_WAIT_MS?: string;
  /** Cloudflare の version metadata。ローカル・テストでは未設定。 */
  CF_VERSION_METADATA?: { id: string; tag: string; timestamp: string };
}

export type AppEnv = { Bindings: Bindings };

export type JobStatus = 'created' | 'queued' | 'running' | 'completed' | 'ingested' | 'failed';
export type Rating = 'bad' | 'neutral' | 'good';
export type Actor = 'human' | 'claude';
export type CreatedBy = 'human' | 'claude';

export type ExperimentStatus = 'active' | 'stabilized' | 'promoted' | 'abandoned';
export type PromotionStatus = 'proposed' | 'applied' | 'rejected';

export interface ExperimentRow {
  id: string;
  short_id: string;
  name: string;
  description: string | null;
  note: string | null;
  status: ExperimentStatus;
  base_recipe: string | null;
  base_parameters_json: string | null;
  base_generation_id: string | null;
  character_id: string | null;
  bookmark: number;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface ExperimentRunRow {
  id: string;
  experiment_id: string;
  run_index: number;
  parent_run_id: string | null;
  generation_id: string | null;
  overrides_json: string;
  objective: string | null;
  evaluation_json: string | null;
  decision_json: string | null;
  note: string | null;
  idempotency_key: string | null;
  variables_json: string | null;
  created_at: string;
  updated_at: string;
}

export type JudgmentVerdict = 'left' | 'right' | 'tie';
export type JudgmentWinner = 'baseline' | 'arm' | 'tie';

export interface PairwiseJudgmentRow {
  id: string;
  experiment_id: string | null;
  baseline_run_id: string | null;
  arm_run_id: string | null;
  seed: number;
  left_generation_id: string;
  right_generation_id: string;
  baseline_generation_id: string;
  verdict: JudgmentVerdict;
  judged_at: string;
}

export interface ExperimentPromotionRow {
  id: string;
  experiment_id: string;
  source_run_id: string | null;
  promoted_overrides_json: string;
  status: PromotionStatus;
  target_repository: string;
  target_path: string | null;
  commit_sha: string | null;
  pull_request_url: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface ComfyJobRow {
  id: string;
  request_id: string;
  /** redraw / repair / masked_redraw / deliver (と古い finalize) の Job が仕上げる元の Generation。 */
  source_generation_id: string | null;
  comfy_prompt_id: string | null;
  seed: number | null;
  job_index: number | null;
  status: JobStatus;
  idempotency_key: string;
  graph: string | null;
  render_facts_json: string | null;
  created_at: string;
  updated_at: string;
}

export interface CharacterRow {
  id: string;
  name: string;
  aliases: string | null;
}

export interface GenerationRow {
  id: string;
  short_id: string;
  comfy_job_id: string;
  character_id: string | null;
  seed: number | null;
  original_filename: string | null;
  comfy_output_index: number | null;
  r2_object_key: string;
  image_width: number | null;
  image_height: number | null;
  image_size: number | null;
  note: string | null;
  rating: Rating | null;
  bookmark: number;
  semantic_schema_version: number | null;
  summary: string | null;
  semantic_json: string | null;
  summary_status: string | null;
  summary_model: string | null;
  summary_updated_at: string | null;
  created_at: string;
  /** original.png が過去の保持期間ジョブで削除された時刻 (migrations/0023)。保持期間ジョブは廃止済みで、新たに削除されることはない。null なら未削除。 */
  original_purged_at: string | null;
  request_id: string;
  /** 仕上げ元の Generation。raw Generation は NULL。 */
  refines_generation_id: string | null;
  /** 'moss' | 'anima' | 'il'。checkpoint 名から決め、仕上げ済みは元から引き継ぐ。不明は NULL (migrations/0050)。 */
  model_family: string | null;
}

export interface GenerationAssetRow {
  id: string;
  generation_id: string;
  role: string;
  region: string;
  r2_object_key: string;
  content_type: string;
  size: number;
  created_at: string;
  updated_at: string;
}

export interface TagRow {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface RequestReferenceRow {
  id: string;
  source_generation_id: string;
  target_request_id: string;
  purpose: string | null;
  aspect: string | null;
  instruction: string | null;
  created_at: string;
}

export type RequestKind = 'generate' | 'finalize' | 'redraw' | 'repair' | 'masked_redraw' | 'deliver' | 'dof' | 'lens' | 'photo' | 'stage' | 'lighting' | 'saturation' | 'reference' | 'reference_render' | 'import';
export type RequestStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
export type RequestCreatedBy = 'brain' | 'mcp' | 'gui' | 'system';

export interface RequestRow {
  id: string;
  kind: RequestKind;
  status: RequestStatus;
  payload_json: string;
  payload_hash: string;
  recipe_ref: string;
  run_id: string | null;
  worker_id: string | null;
  worker_version: string | null;
  attempt: number;
  max_attempts: number;
  claimed_at: string | null;
  heartbeat_at: string | null;
  finished_at: string | null;
  error: string | null;
  result_json: string | null;
  idempotency_key: string;
  created_by: RequestCreatedBy;
  created_at: string;
  updated_at: string;
  /** 生成前に worker が resolution を報告するまで (queued の間) は NULL。 */
  short_id: string | null;
  recipe: string | null;
  raw_instruction: string | null;
  parameters_json: string | null;
  patches_json: string | null;
  pose_fingerprint: string | null;
  preset_versions_json: string | null;
  git_commit: string | null;
  git_dirty: number | null;
  /** リロールの元絵 (raw Generation) の id。リロールで作られた generate Request だけが持つ。 */
  reroll_of_generation_id: string | null;
}

export interface RecipeCatalogRow {
  recipe_ref: string;
  catalog_json: string;
  git_commit: string | null;
  git_branch: string | null;
  worker_id: string | null;
  published_at: string;
  updated_at: string;
}

export type PresetKind = 'pose' | 'costume' | 'expression' | 'deliver';
export type PresetStatus = 'active' | 'deprecated';
export type PresetSource = 'import' | 'promote';
export type PresetCreatedBy = 'system' | 'mcp' | 'gui';

export interface PresetRow {
  id: string;
  recipe: string;
  kind: PresetKind;
  name: string;
  version: number;
  body_json: string;
  status: PresetStatus;
  source: PresetSource;
  source_generation_id: string | null;
  note: string | null;
  created_by: PresetCreatedBy;
  created_at: string;
  idempotency_key: string | null;
  base_fingerprint: string | null;
}

/** pose の基準 render の pin (migrations/0022, src/lib/preset-references.ts)。 */
export interface PresetReferenceRow {
  id: string;
  recipe: string;
  kind: PresetKind;
  name: string;
  generation_id: string;
  source_generation_id: string;
  seed: number;
  idempotency_key: string | null;
  created_by: PresetCreatedBy;
  created_at: string;
  superseded_at: string | null;
}

export type PublicationCreatedBy = 'gui' | 'mcp' | 'api' | 'system';

export interface GenerationPublicationRow {
  id: string;
  generation_id: string;
  url: string | null;
  published_at: string;
  created_by: PublicationCreatedBy;
  idempotency_key: string | null;
  deleted: number;
  created_at: string;
  updated_at: string;
}

export interface GenerationSafetyRow {
  generation_id: string;
  model: string;
  rating_json: string;
  tags_json: string;
  rated_at: string;
}

export type ObservationOutcome = 'accepted' | 'rejected' | 'inconclusive';
export type ObservationSource = 'import' | 'mcp' | 'gui';

export interface ObservationRow {
  id: string;
  character: string;
  pose: string | null;
  component: string | null;
  parameter: string;
  value: string;
  outcome: ObservationOutcome;
  reason: string;
  seed: number | null;
  render_id: string | null;
  generation_ids_json: string | null;
  recipe: string | null;
  observed_at: string | null;
  supersedes_id: string | null;
  source: ObservationSource;
  created_at: string;
}

