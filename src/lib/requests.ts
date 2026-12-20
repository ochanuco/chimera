// lib/experiments.ts が canonicalPayloadHash / buildRunRequestPayload をここから呼ぶが、逆方向には依存しない
// (循環 import 回避のため touchExperiment は lib/db.ts 側に置く)。

import {
  chunk,
  D1_MAX_BOUND_PARAMS,
  getGenerationByIdOrShortId,
  nowIso,
  resolveRequestShortIds,
  resolveRequestThumbnails,
  touchExperiment,
} from './db';
import { parseJsonObject, type JsonObject } from './overrides';
import { ApiError, badRequest, conflict, notFound } from './errors';
import { uuidv7 } from './uuidv7';
import { FINALIZE_CREATION_MESSAGE, PARTIAL_FIX_CREATION_MESSAGE, REFERENCE_RENDER_POSE } from './request-rules';
import { assertPatchGrammar, type PatchList } from './patch-grammar';
import { applyDeliverProfile, extractPins, pinPresets } from './presets';
import { applyFinishDefaults } from './finish-defaults';
import { stableStringify } from './json-canonical';
import { createUniqueRequestShortId } from './shortid';
import { validate } from './validate';
import { TRAIN_DEFAULT_EPOCHS, trainResultSchema } from '../schemas/request-payloads';
import { normalizeResolution, resolutionStatements, type ResolutionInput } from './request-resolution';
import type {
  ExperimentRow,
  ExperimentRunRow,
  GenerationRow,
  RequestCreatedBy,
  RequestKind,
  RequestRow,
  RequestStatus,
} from '../types';

/** `kind + "\n" + 正規化 payload` の SHA-256 hex（idempotency 再送の一致判定に使う）。 */
export async function canonicalPayloadHash(kind: string, payload: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(`${kind}\n${stableStringify(payload)}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** ExperimentRun 由来の generate payload。comfy-recipes の watch.build_request と同じ request.json v1 形式にする（語彙は解釈せず base_parameters を詰め替えるだけ）。 */
export function buildRunRequestPayload(experiment: ExperimentRow, run: ExperimentRunRow): JsonObject {
  const baseParameters = parseJsonObject(experiment.base_parameters_json) as JsonObject & { count?: unknown; seeds?: unknown };
  const { count, seeds, ...baseRest } = baseParameters;
  // pose sweep の Run は overrides に自分の pose と seed を持ち、Experiment の共有値より優先する。
  const { parameters: runParameters, seeds: runSeeds, ...workerOverrides } = parseJsonObject(run.overrides_json) as JsonObject & {
    parameters?: { pose?: unknown };
    seeds?: unknown;
  };
  const parameters = typeof runParameters?.pose === 'string' ? { ...baseRest, pose: runParameters.pose } : baseRest;
  const instruction = run.objective ?? `run #${run.run_index} of ${experiment.name}`;
  // seeds は Run の overrides.seeds、無ければ全 Run で共有する base_parameters.seeds が request.seeds になり、件数は seeds で決まる (docs/generation-request.md「Seeds」)。
  const validSeeds = (value: unknown): number[] | null =>
    Array.isArray(value) && value.length > 0 && value.every((n) => Number.isInteger(n) && n >= 0) ? (value as number[]) : null;
  const sharedSeeds = validSeeds(runSeeds) ?? validSeeds(seeds);
  const requestBody: JsonObject = sharedSeeds
    ? { instruction, count: sharedSeeds.length, seeds: sharedSeeds }
    : { instruction, count: typeof count === 'number' ? count : 1 };
  const payload: JsonObject = {
    schema_version: 1,
    request: requestBody,
    generation: { recipe: experiment.base_recipe, parameters },
    semantic: { summary: instruction },
    experiment: {
      experiment_id: experiment.id,
      run_id: run.id,
      overrides: workerOverrides,
    },
  };
  // base_generation_id は「再現(rebuild)対象」で、pose/outfit の構図参照とは purpose が違う (docs/generation-request.md)。
  if (experiment.base_generation_id) {
    payload.references = [{ generation_id: experiment.base_generation_id, purpose: 'rebuild' }];
  }
  return payload;
}

/** `resolveDerivationSource` が遡れる仕上げ連鎖の上限。循環データに対する安全弁。 */
const MAX_DERIVATION_HOPS = 10;

const REFINING_KINDS: readonly RequestKind[] = ['finalize', 'redraw', 'repair', 'masked_redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation'];

export interface DerivationSource {
  generation: GenerationRow;
  request: RequestRow;
}

/**
 * `derive_request` の起点解決。redraw/deliver/repair が積む Request は `parameters_json` が
 * 仕上げ payload で generate parameters ではないため、そのまま親にすると worker のバリデーションに落ちる。
 * `generations.refines_generation_id` を遡り、仕上げ元の無い raw Generation とその Request まで戻す。
 */
export async function resolveDerivationSource(db: D1Database, generation: GenerationRow): Promise<DerivationSource> {
  let current = generation;

  for (let hop = 0; hop < MAX_DERIVATION_HOPS; hop++) {
    if (!current.refines_generation_id) {
      const request = await requestOfGeneration(db, current);
      if (REFINING_KINDS.includes(request.kind)) {
        throw conflict(`refinement request '${request.short_id ?? request.id}' has no source generation; cannot resolve a derivation source`);
      }
      return { generation: current, request };
    }
    const next = await getGenerationByIdOrShortId(db, current.refines_generation_id);
    if (!next) {
      throw conflict(`refinement generation '${current.short_id}' has no source generation; cannot resolve a derivation source`);
    }
    current = next;
  }

  throw conflict(`refinement generation '${current.short_id}' derivation chain exceeds ${MAX_DERIVATION_HOPS} hops`);
}

/** Generation が属する Request。所属が無い (request_id が NULL か行が無い) Generation は 404。 */
export async function requestOfGeneration(db: D1Database, generation: Pick<GenerationRow, 'request_id' | 'short_id'>): Promise<RequestRow> {
  const row = generation.request_id
    ? await db.prepare('SELECT * FROM requests WHERE id = ?').bind(generation.request_id).first<RequestRow>()
    : null;
  if (!row) throw notFound(`request of generation '${generation.short_id}'`);
  return row;
}

export interface BuildDerivedRequestPayloadInput {
  parentGenerationId: string;
  /** Set only when the caller (derive_request) resolved a different Generation than the one requested — the redrawn/delivered/repaired pick the agent looked at. Adds a second purpose="derive" reference. */
  requestedGenerationId?: string;
  /** null/empty means the parent Request is graph-mode (no single recipe) and cannot be derived. */
  parentRecipe: string | null;
  parentParameters: JsonObject;
  /** Parent Request's `patches_json` (the request's own patch layer; the pinned preset's patches are not included), or `[]` if absent. */
  parentPatches: unknown[];
  /** Parent Request's `preset_versions_json` pins, or `[]` if absent (docs/worker-protocol-payload.md「preset の pin」). */
  parentPresets: { kind: string; name: string; version: number }[];
  /** Whether the parent recipe has any Preset row at all (`recipeHasPresets` in ./presets) — a recipe with none has no preset body that can drift, so replaying its patches without a pin stays safe. */
  parentRecipeHasPresets: boolean;
  instruction: string;
  count: number;
  seeds?: number[];
  parameters?: JsonObject;
  patches?: unknown[];
  replacePatches: boolean;
  semantic: JsonObject;
  reference?: { aspect?: string; instruction?: string };
  /** `generation.identity_override`. Not carried from the parent: the reason covers only the patches of this request. */
  identityOverride?: string;
}

/**
 * request.json v1 payload (docs/generation-request.md) for MCP `derive_request`: the parent
 * Generation's recipe/parameters/patches carried forward and merged with the caller's diff.
 * Pure so it can be unit-tested without D1 — the parent lookup happens in the caller.
 */
export function buildDerivedRequestPayload(input: BuildDerivedRequestPayloadInput): JsonObject {
  if (!input.parentRecipe) {
    throw conflict('parent request has no recipe; a graph-mode request cannot be derived');
  }
  // patches は書かれた時点の preset 本文への差分。pin が無いと worker が現行版を解決し、差分の宛先がずれて
  // text op が needle 不在で落ちる (docs/worker-protocol-payload.md「preset の pin」)。参考画像の pose は worker 内の層だけで
  // preset 行を持たず、pin が無いのが正しい状態なので対象外。
  const parentIsReferencePose = input.parentParameters.pose === REFERENCE_RENDER_POSE;
  if (!input.replacePatches && input.parentPatches.length > 0 && input.parentPresets.length === 0 && input.parentRecipeHasPresets && !parentIsReferencePose) {
    throw conflict(
      'parent request carries patches but no pinned preset version, so the preset body those patches target may have moved since; ' +
        'pass replace_patches: true with patches restated against the current preset, or derive from a request that has pins',
    );
  }

  const mergedParameters: JsonObject = { ...input.parentParameters, ...(input.parameters ?? {}) };
  const mergedPatches: unknown[] = input.replacePatches
    ? (input.patches ?? [])
    : [...input.parentPatches, ...(input.patches ?? [])];

  // A pin carries forward only for a kind the caller didn't override. The parent Request's `parameters_json` holds the
  // worker-resolved `recipe_pose`, not the preset name, so the carried pin's `name` overwrites
  // `mergedParameters[kind]` to keep the two in sync (docs/worker-protocol-payload.md「preset の pin」).
  const overriddenKinds = new Set(Object.keys(input.parameters ?? {}));
  const carriedPresets = input.parentPresets.filter((pin) => !overriddenKinds.has(pin.kind));
  for (const pin of carriedPresets) mergedParameters[pin.kind] = pin.name;

  const generation: JsonObject = { recipe: input.parentRecipe, parameters: mergedParameters };
  if (mergedPatches.length > 0) generation.patches = mergedPatches;
  if (carriedPresets.length > 0) generation.presets = carriedPresets;
  if (input.identityOverride !== undefined) generation.identity_override = input.identityOverride;

  const request: JsonObject = { instruction: input.instruction, count: input.count };
  if (input.seeds) request.seeds = input.seeds;

  const reference: JsonObject = { generation_id: input.parentGenerationId, purpose: 'derive' };
  if (input.reference?.aspect !== undefined) reference.aspect = input.reference.aspect;
  if (input.reference?.instruction !== undefined) reference.instruction = input.reference.instruction;

  const references: JsonObject[] = [reference];
  if (input.requestedGenerationId && input.requestedGenerationId !== input.parentGenerationId) {
    references.push({ generation_id: input.requestedGenerationId, purpose: 'derive', aspect: 'delivered' });
  }

  return {
    schema_version: 1,
    request,
    generation,
    references,
    semantic: input.semantic,
  };
}

export async function getRequestOr404(db: D1Database, id: string): Promise<RequestRow> {
  const row = await db.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first<RequestRow>();
  if (!row) throw notFound('request');
  return row;
}

/** 納品された絵を産んだ Request か。deliver・dof・lens・photo と古い finalize、および deliver_only の repair や hires-chain の出力。
 * worker (chagama の picture_source.is_delivered) と同じ判定で、redraw / repair / deliver の入力にできない。 */
export function isDeliveredRequest(request: Pick<RequestRow, 'kind' | 'parameters_json'>): boolean {
  if (request.kind === 'deliver' || request.kind === 'dof' || request.kind === 'lens' || request.kind === 'photo' || request.kind === 'stage' || request.kind === 'trail' || request.kind === 'lighting' || request.kind === 'saturation' || request.kind === 'finalize') return true;
  const parameters = parseJsonObject(request.parameters_json);
  return parameters.kind === 'deliver' || parameters.kind === 'hires-chain' || (parameters.kind === 'repair' && parameters.deliver_only === true);
}

/** The most recent redraw/deliver/repair/masked_redraw (or older finalize) request whose `result.generation_ids` includes `generationId` — the request that produced it. */
export async function findProducingRequest(db: D1Database, generationId: string): Promise<RequestRow | null> {
  return db
    .prepare(
      `SELECT * FROM requests
       WHERE kind IN ('finalize', 'redraw', 'repair', 'masked_redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation') AND result_json IS NOT NULL
       AND EXISTS (SELECT 1 FROM json_each(result_json, '$.generation_ids') WHERE value = ?)
       ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(generationId)
    .first<RequestRow>();
}

/** backfill 行 (migrations/0011_requests.sql) は SHA-256 を持たず payload_hash='backfill' が仮置き。再送の一致判定ではその場で計算し直す。 */
async function resolvedStoredHash(row: RequestRow): Promise<string> {
  if (row.payload_hash !== 'backfill') return row.payload_hash;
  return canonicalPayloadHash(row.kind, JSON.parse(row.payload_json));
}

async function replayOrConflict(existing: RequestRow, kind: RequestKind, newHash: string): Promise<CreateRequestResult> {
  const storedHash = await resolvedStoredHash(existing);
  if (existing.kind !== kind || storedHash !== newHash) {
    throw conflict('idempotency_key reused with a different kind or payload');
  }
  return { row: existing, created: false };
}

/** recipe_ref の既定。契約上は "production" だが、段階 4 まで box にそのブランチが無いので wrangler var で "main" に寄せる (docs/worker-protocol.md「注意」節)。 */
export function defaultRecipeRef(env: { REQUESTS_DEFAULT_RECIPE_REF?: string }): string {
  return env.REQUESTS_DEFAULT_RECIPE_REF || 'production';
}

export interface CreateRequestInput {
  kind: RequestKind;
  /** import だけは省略でき、省略時は {schema_version: 1, request: {instruction}} を保存する。 */
  payload?: JsonObject;
  /** kind=import の解決済みの値。import は done で作られ、worker は claim しない。 */
  resolution?: ResolutionInput;
  /** kind=import だけが持てる。Run の結果として紐付け、Run を pending から外す。 */
  run_id?: string;
  recipe_ref?: string;
  idempotency_key: string;
  created_by: RequestCreatedBy;
  /** kind=generate のリロールだけが持つ。元絵の raw Generation id。 */
  reroll_of_generation_id?: string;
  /** kind=train だけが 'done' で作れる。最初の版（手で回した学習）の記録で、`result` を伴う。 */
  status?: 'done';
  result?: JsonObject;
}

export interface CreateRequestResult {
  row: RequestRow;
  /** false ならキーの再送で既存行をそのまま返した（何も作成していない）。 */
  created: boolean;
}

export interface CreateRequestOptions {
  /**
   * `kind=generate` かつ run_id があるときの Run 解決・所属検証 (worker-protocol.md) を行うか。既定 true。
   * createExperimentRun はまだコミットしていない同じ db.batch 内で呼ぶため false にする（SELECT で見えない）。
   */
  runValidation?: boolean;
  /** `recipe_ref` 省略時の値。routes / MCP は defaultRecipeRef(env) を渡す。 */
  defaultRecipeRef?: string;
  /**
   * 呼び出し側が渡した patches を、その Request の recipe_ref のカタログの文法で検査する。
   * 再送の判定より後、INSERT より前に行うので、受理済みの Request の再送はカタログが変わっても既存の行を返す。
   * リロールなど保存済みの patches を引き継ぐ経路は渡さない。
   */
  checkPatches?: PatchList;
}

export async function createRequest(
  db: D1Database,
  input: CreateRequestInput,
  options: CreateRequestOptions = {},
): Promise<CreateRequestResult> {
  const { runValidation = true } = options;
  if (input.kind === 'finalize') throw badRequest(FINALIZE_CREATION_MESSAGE);
  if (input.kind === 'repair' || input.kind === 'masked_redraw') throw badRequest(PARTIAL_FIX_CREATION_MESSAGE);
  if (input.kind === 'import') return createImportRequest(db, input, options);
  if (input.payload === undefined) throw badRequest('payload is required');
  // generate の preset pin (worker-protocol-payload.md「preset の pin」)、
  // deliver profile の展開 (worker-protocol-payload.md「deliver profile」) は payload をハッシュする前にここで行う
  // — 内部呼び出しや idempotency 再送もこの正規化を通す。
  // backdrop "random" / frame "default" の置き換え (worker-protocol-payload-finish.md「柄のランダム」「既定の枠」) も同じく、profile の展開の後に行う。
  const recipeRef = input.recipe_ref ?? options.defaultRecipeRef ?? 'production';
  const profiled =
    input.kind === 'generate'
      ? await pinPresets(db, input.payload)
      : input.kind === 'deliver'
        ? await applyDeliverProfile(db, input.payload)
        : input.payload;
  const finished = await applyFinishDefaults(db, profiled, { kind: input.kind, recipeRef, idempotencyKey: input.idempotency_key });
  const payload = input.kind === 'train' ? withTrainDefaults(finished) : finished;
  const payloadHash = await canonicalPayloadHash(input.kind, input.result ? { payload, result: input.result } : payload);

  const existing = await db
    .prepare('SELECT * FROM requests WHERE idempotency_key = ?')
    .bind(input.idempotency_key)
    .first<RequestRow>();
  if (existing) return replayOrConflict(existing, input.kind, payloadHash);

  if (options.checkPatches) {
    await assertPatchGrammar(db, recipeRef, options.checkPatches.patches, options.checkPatches.basePath);
  }

  // redraw/deliver/repair/masked_redraw の worker は generation_id 自身の画像を読む（derive_request の
  // resolveDerivationSource のような別 Generation への遡りはしない、docs/worker-protocol.md「元画像を読みます」）。
  // original purge 済みならその読み出しが失敗するのでここで止める。idempotency 再送（上の early return）は
  // ここを通らないので、purge より前に作られた行の再送は妨げない。
  if (REFINING_KINDS.includes(input.kind)) {
    const generationId = (payload as { generation_id?: unknown }).generation_id;
    if (typeof generationId === 'string') {
      const generation = await getGenerationByIdOrShortId(db, generationId);
      if (generation?.original_purged_at) {
        throw new ApiError(
          409,
          'original_purged',
          `generation '${generation.short_id}' had its original image purged, so it can no longer be redrawn, delivered or repaired`,
        );
      }
    }
  }

  let runId: string | null = null;
  if (runValidation && input.kind === 'generate') {
    const experimentBlock = (input.payload as { experiment?: { run_id?: unknown; experiment_id?: unknown } }).experiment;
    const candidateRunId = typeof experimentBlock?.run_id === 'string' ? experimentBlock.run_id : undefined;
    if (candidateRunId) {
      const run = await db
        .prepare('SELECT id, experiment_id FROM experiment_runs WHERE id = ?')
        .bind(candidateRunId)
        .first<{ id: string; experiment_id: string }>();
      if (!run) throw notFound('experiment run');
      if (run.experiment_id !== experimentBlock?.experiment_id) {
        throw badRequest("payload.experiment.experiment_id does not match the run's experiment");
      }
      runId = run.id;
    }
  }
  // redraw / deliver / repair / masked_redraw の payload.experiment は無視する。

  const id = uuidv7();
  const now = nowIso();
  const settled = input.status === 'done' && input.result !== undefined;

  try {
    await db
      .prepare(
        `INSERT INTO requests (
           id, kind, status, payload_json, payload_hash, recipe_ref, run_id, worker_id, attempt, max_attempts,
           claimed_at, heartbeat_at, finished_at, error, result_json, idempotency_key, created_by, created_at, updated_at,
           short_id, reroll_of_generation_id
         ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 3, NULL, NULL, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        input.kind,
        settled ? 'done' : 'queued',
        JSON.stringify(payload),
        payloadHash,
        recipeRef,
        runId,
        settled ? now : null,
        settled ? JSON.stringify(input.result) : null,
        input.idempotency_key,
        input.created_by,
        now,
        now,
        await createUniqueRequestShortId(db),
        input.reroll_of_generation_id ?? null,
      )
      .run();
  } catch (err) {
    // 同時 create が UNIQUE (idempotency_key) で衝突するレース。先に確定した側を読み直す。
    const raced = await db
      .prepare('SELECT * FROM requests WHERE idempotency_key = ?')
      .bind(input.idempotency_key)
      .first<RequestRow>();
    if (!raced) throw err;
    return replayOrConflict(raced, input.kind, payloadHash);
  }

  return { row: await getRequestOr404(db, id), created: true };
}

/** train の epochs は省略されたら mode の既定で埋める。ハッシュの前に行うので、省略した再送と明示した再送は同じ内容になる。 */
function withTrainDefaults(payload: JsonObject): JsonObject {
  const mode = payload.mode;
  if (payload.epochs !== undefined || (mode !== 'incremental' && mode !== 'scratch')) return payload;
  return { ...payload, epochs: TRAIN_DEFAULT_EPOCHS[mode] };
}

/**
 * kind=import: 手加工・合成などキューを通らない画像の登録枠。done で作り、同じ Request に Job と Generation を ingest する。
 * 再送の一致は payload と解決済みの値の両方で見る。
 */
async function createImportRequest(
  db: D1Database,
  input: CreateRequestInput,
  options: CreateRequestOptions,
): Promise<CreateRequestResult> {
  const resolutionInput = input.resolution;
  if (!resolutionInput) throw badRequest('parameters is required for kind import');
  const payload: JsonObject = input.payload ?? {
    schema_version: 1,
    request: { instruction: resolutionInput.raw_instruction ?? null },
  };
  const payloadHash = await canonicalPayloadHash('import', { payload, resolution: resolutionInput, run_id: input.run_id ?? null });

  const find = () => db.prepare('SELECT * FROM requests WHERE idempotency_key = ?').bind(input.idempotency_key).first<RequestRow>();
  const existing = await find();
  if (existing) return replayOrConflict(existing, 'import', payloadHash);

  const resolution = await normalizeResolution(db, resolutionInput, null);
  if (input.run_id !== undefined) {
    const run = await db.prepare('SELECT id FROM experiment_runs WHERE id = ?').bind(input.run_id).first();
    if (!run) throw notFound(`experiment run '${input.run_id}'`);
    const taken = await db.prepare('SELECT 1 FROM requests WHERE run_id = ?').bind(input.run_id).first();
    if (taken) throw conflict('run already has a request');
  }
  const id = uuidv7();
  const now = nowIso();
  const shortId = await createUniqueRequestShortId(db);
  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO requests (
             id, kind, status, payload_json, payload_hash, recipe_ref, run_id, worker_id, attempt, max_attempts,
             claimed_at, heartbeat_at, finished_at, error, result_json, idempotency_key, created_by, created_at, updated_at,
             short_id
           ) VALUES (?, 'import', 'done', ?, ?, ?, ?, NULL, 0, 3, NULL, NULL, ?, NULL, NULL, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          JSON.stringify(payload),
          payloadHash,
          input.recipe_ref ?? options.defaultRecipeRef ?? 'production',
          input.run_id ?? null,
          now,
          input.idempotency_key,
          input.created_by,
          now,
          now,
          shortId,
        ),
      ...resolutionStatements(db, { requestId: id, shortId, resolution }),
    ]);
  } catch (err) {
    const raced = await find();
    if (!raced) throw err;
    return replayOrConflict(raced, 'import', payloadHash);
  }
  return { row: await getRequestOr404(db, id), created: true };
}

export interface RequestListFilters {
  status?: RequestStatus;
  kind?: RequestKind;
  run_id?: string;
  /** claim した worker。自分が握ったまま落ちた行を起動時に拾うために使う。 */
  worker_id?: string;
  /** UUID / short_id どちらでも受ける。該当する Generation が無ければ空リストを返す。 */
  generation_id?: string;
}

export async function listRequests(
  db: D1Database,
  filters: RequestListFilters,
  limit: number,
  offset: number,
): Promise<RequestRow[]> {
  const conditions: string[] = [];
  const binds: unknown[] = [];

  if (filters.status) {
    conditions.push('status = ?');
    binds.push(filters.status);
  }
  if (filters.kind) {
    conditions.push('kind = ?');
    binds.push(filters.kind);
  }
  if (filters.run_id) {
    conditions.push('run_id = ?');
    binds.push(filters.run_id);
  }
  if (filters.worker_id) {
    conditions.push('worker_id = ?');
    binds.push(filters.worker_id);
  }
  if (filters.generation_id) {
    const generation = await getGenerationByIdOrShortId(db, filters.generation_id);
    if (!generation) return [];
    conditions.push("kind IN ('finalize', 'redraw', 'repair', 'masked_redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation') AND json_extract(payload_json, '$.generation_id') IN (?, ?)");
    binds.push(generation.id, generation.short_id);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { results } = await db
    .prepare(`SELECT * FROM requests ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .bind(...binds, limit, offset)
    .all<RequestRow>();
  return results ?? [];
}

/** heartbeat 途絶の判定閾値: `status = running` かつ `heartbeat_at` がこれより古い。 */
const HEARTBEAT_TIMEOUT_MS = 5 * 60 * 1000;

export interface RequeuedRequestRow {
  id: string;
  kind: RequestKind;
  recipe_ref: string;
  status: RequestStatus;
}

/**
 * stale な running 行 (`heartbeat_at` が5分より古い) を回収する。`attempt < max_attempts` なら queued に戻し、
 * それ以外は failed にする (worker-protocol.md「状態遷移」)。claimRequest と WorkerHub の alarm の両方が
 * これを呼ぶ — 回収の規則は1つだけ持つ。
 */
export async function requeueStaleRunning(db: D1Database, now: string): Promise<RequeuedRequestRow[]> {
  const staleThreshold = new Date(new Date(now).getTime() - HEARTBEAT_TIMEOUT_MS).toISOString();
  const { results } = await db
    .prepare(
      `UPDATE requests
       SET status = CASE WHEN attempt >= max_attempts THEN 'failed' ELSE 'queued' END,
           error = CASE WHEN attempt >= max_attempts THEN 'heartbeat timeout' ELSE error END,
           finished_at = CASE WHEN attempt >= max_attempts THEN ? ELSE finished_at END,
           worker_id = NULL,
           worker_version = NULL,
           updated_at = ?
       WHERE status = 'running' AND heartbeat_at < ?
       RETURNING id, kind, recipe_ref, status`,
    )
    .bind(now, now, staleThreshold)
    .all<RequeuedRequestRow>();
  return results ?? [];
}

/** GPU 機の起床の自己修復 (src/lib/gpu-wake.ts の shouldHealWake) が見る、最古の queued 行と running 行の数。 */
export async function queuedAgeForWake(db: D1Database): Promise<{ oldest_queued_at: string | null; running: number }> {
  const row = await db
    .prepare(
      `SELECT (SELECT MIN(created_at) FROM requests WHERE status = 'queued') AS oldest_queued_at,
              (SELECT COUNT(*) FROM requests WHERE status = 'running') AS running`,
    )
    .first<{ oldest_queued_at: string | null; running: number }>();
  return { oldest_queued_at: row?.oldest_queued_at ?? null, running: row?.running ?? 0 };
}

const DEFAULT_CLAIM_KINDS: RequestKind[] = ['generate', 'redraw', 'repair', 'masked_redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation', 'reference', 'reference_render'];

export async function claimRequest(
  db: D1Database,
  workerId: string,
  kinds?: RequestKind[],
  workerVersion?: string | null,
): Promise<{ row: RequestRow | null; requeued: RequeuedRequestRow[] }> {
  // 1) stale な running 行を回収する。claim の直前にだけ走査するので cron は要らない。
  const requeued = await requeueStaleRunning(db, nowIso());

  // 2) queued の最古の1件を1文で running にする。複数 worker が同時に呼んでも同じ行を2度渡さない (worker-protocol-api.md「Claim」)。
  // train は kinds に明示した worker だけが取る。省略時の全種に入れると、train を知らない worker が学習の行を取って落とす。
  const kindsList = kinds && kinds.length > 0 ? kinds : DEFAULT_CLAIM_KINDS;
  const placeholders = kindsList.map(() => '?').join(', ');
  const claimedAt = nowIso();
  const row = await db
    .prepare(
      `UPDATE requests
       SET status = 'running', worker_id = ?, worker_version = ?, claimed_at = ?, heartbeat_at = ?, attempt = attempt + 1, updated_at = ?
       WHERE id = (
         SELECT id FROM requests WHERE status = 'queued' AND kind IN (${placeholders})
         ORDER BY created_at ASC, id ASC LIMIT 1
       )
       RETURNING *`,
    )
    .bind(workerId, workerVersion ?? null, claimedAt, claimedAt, claimedAt, ...kindsList)
    .first<RequestRow>();
  return { row: row ?? null, requeued };
}

export interface UpdateRequestInput {
  status: 'running' | 'queued' | 'done' | 'failed' | 'cancelled';
  worker_id?: string;
  result?: { generation_ids: string[]; recipe_commit?: string } | Record<string, unknown>;
  error?: string;
}

const TERMINAL_STATUSES: RequestStatus[] = ['done', 'failed', 'cancelled'];

export async function updateRequest(db: D1Database, row: RequestRow, body: UpdateRequestInput): Promise<RequestRow> {
  if (TERMINAL_STATUSES.includes(row.status)) {
    throw conflict('request is already in a terminal state');
  }

  const now = nowIso();

  if (body.status === 'cancelled') {
    // queued 以外からの cancelled は409 (worker-protocol-api.md「Update Request」)。
    if (row.status !== 'queued') throw conflict('cancelled is only allowed from a queued request');
    await db
      .prepare('UPDATE requests SET status = ?, finished_at = ?, updated_at = ? WHERE id = ?')
      .bind('cancelled', now, now, row.id)
      .run();
    return getRequestOr404(db, row.id);
  }

  // running/done/failed は claim した worker だけが書ける。stale 判定で別 worker に渡った後の旧 worker の書き込みはここで弾く。
  if (row.status !== 'running') throw conflict('request is not running');
  if (body.worker_id !== row.worker_id) throw conflict('worker_id does not match the claim');

  if (body.status === 'running') {
    await db.prepare('UPDATE requests SET heartbeat_at = ?, updated_at = ? WHERE id = ?').bind(now, now, row.id).run();
    return getRequestOr404(db, row.id);
  }

  // release: 自分が claim したまま落ちた行を、途絶の5分を待たずに手放す。行き先は途絶と同じ規則にする
  // — 規則を2つ持つと attempt の扱いが2通りに割れる (docs/worker-protocol.md「状態遷移」)。
  if (body.status === 'queued') {
    const exhausted = row.attempt >= row.max_attempts;
    await db
      .prepare(
        exhausted
          ? `UPDATE requests SET status = 'failed', error = ?, finished_at = ?, worker_id = NULL, worker_version = NULL, updated_at = ? WHERE id = ?`
          : `UPDATE requests SET status = 'queued', worker_id = NULL, worker_version = NULL, updated_at = ? WHERE id = ?`,
      )
      .bind(...(exhausted ? ['released after max attempts', now, now, row.id] : [now, row.id]))
      .run();
    return getRequestOr404(db, row.id);
  }

  if (body.status === 'failed') {
    await db
      .prepare('UPDATE requests SET status = ?, error = ?, finished_at = ?, updated_at = ? WHERE id = ?')
      .bind('failed', body.error ?? null, now, now, row.id)
      .run();
    return getRequestOr404(db, row.id);
  }

  // done
  const result = body.result;
  if (!result) throw badRequest('result is required when status is done');
  if (row.kind === 'train') {
    if (!validate(trainResultSchema, result).ok) {
      throw badRequest('result of a train must be {name, hf_repo, hf_branch, hf_revision, sha256, comparison_request_ids}');
    }
  } else if (!Array.isArray((result as { generation_ids?: unknown }).generation_ids)) {
    throw badRequest('result.generation_ids is required when status is done');
  }
  const resultJson = JSON.stringify(result);

  // pin が無ければ preset_versions_json は書かない — payload.generation.presets は request 作成時に
  // pinPresets が置いたものだけを持つ（graph-mode や preset 未導入の recipe では presets キー自体が無い）。
  const pins = extractPins(JSON.parse(row.payload_json));
  const presetVersionsJson = pins && pins.length > 0 ? JSON.stringify(pins) : null;

  const doneStatement = db
    .prepare(
      'UPDATE requests SET status = ?, result_json = ?, finished_at = ?, updated_at = ?, preset_versions_json = COALESCE(?, preset_versions_json) WHERE id = ?',
    )
    .bind('done', resultJson, now, now, presetVersionsJson, row.id);

  const run = row.run_id
    ? await db.prepare('SELECT experiment_id FROM experiment_runs WHERE id = ?').bind(row.run_id).first<{ experiment_id: string }>()
    : null;
  if (row.run_id && !run) throw notFound('experiment run');
  await doneStatement.run();
  if (run) await touchExperiment(db, run.experiment_id, now);

  return getRequestOr404(db, row.id);
}

/** ナビの queue pill が出す件数の窓 (docs/ui.md「キュー状態」)。24h を超えた failed は落ちる。 */
const SUMMARY_FAILED_WINDOW_MS = 24 * 60 * 60 * 1000;

/** キュー pill の展開パネルに出すグループ数の上限。 */
const SUMMARY_GROUP_CAP = 20;

export interface RequestSummaryWorker {
  worker_id: string | null;
  kinds: RequestKind[] | null;
  version: string | null;
  commit: string | null;
  connected_at: string | null;
}

export interface RequestSummaryGroup {
  key: string;
  /** redraw / deliver / repair / masked_redraw の仕上げ元 Generation が属する Request。thumbnail はその最初の Generation。 */
  request: { id: string; short_id: string | null; thumbnail_generation_short_id: string | null } | null;
  experiment: { id: string; short_id: string } | null;
  /** 仕上げ元 Request の最初の Generation (`/g/:short_id`) または Experiment 詳細 (`/experiments/:short_id`) への遷移先。無ければ null。 */
  href: string | null;
  kinds: Partial<Record<RequestKind, number>>;
  counts: { queued: number; running: number; failed: number };
  /** claimed_at / finished_at / created_at のうちグループ内最大値 (ISO8601、文字列比較で十分)。 */
  latest_at: string;
}

export interface RequestSummary {
  counts: { queued: number; running: number; failed_24h: number };
  groups: RequestSummaryGroup[];
}

interface SummaryRequestRow {
  id: string;
  kind: RequestKind;
  status: RequestStatus;
  payload_json: string;
  run_id: string | null;
  claimed_at: string | null;
  finished_at: string | null;
  created_at: string;
}

function extractPayloadGenerationId(payloadJson: string): string | null {
  try {
    const payload = JSON.parse(payloadJson) as { generation_id?: unknown };
    return typeof payload.generation_id === 'string' ? payload.generation_id : null;
  } catch {
    return null;
  }
}

/** redraw/deliver/repair/masked_redraw の payload.generation_id (UUID か short_id) から所属 Request id を引く。 */
async function resolveGenerationRequestIds(db: D1Database, refs: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = Array.from(new Set(refs));
  if (unique.length === 0) return map;
  for (const part of chunk(unique, Math.floor(D1_MAX_BOUND_PARAMS / 2))) {
    const placeholders = part.map(() => '?').join(', ');
    const { results } = await db
      .prepare(`SELECT id, short_id, request_id FROM generations WHERE id IN (${placeholders}) OR short_id IN (${placeholders})`)
      .bind(...part, ...part)
      .all<{ id: string; short_id: string; request_id: string | null }>();
    for (const r of results ?? []) {
      if (!r.request_id) continue;
      map.set(r.id, r.request_id);
      map.set(r.short_id, r.request_id);
    }
  }
  return map;
}

type SummaryExperimentRef = { id: string; short_id: string };

/** generate request の run_id から所属 Experiment を引く (Run 単体の詳細ページは無いので遷移先は Experiment)。 */
async function resolveRunExperiments(db: D1Database, runIds: string[]): Promise<Map<string, SummaryExperimentRef>> {
  const map = new Map<string, SummaryExperimentRef>();
  const unique = Array.from(new Set(runIds));
  if (unique.length === 0) return map;
  for (const part of chunk(unique, D1_MAX_BOUND_PARAMS)) {
    const placeholders = part.map(() => '?').join(', ');
    const { results } = await db
      .prepare(
        `SELECT er.id AS run_id, e.id AS experiment_id, e.short_id AS experiment_short_id
         FROM experiment_runs er JOIN experiments e ON e.id = er.experiment_id
         WHERE er.id IN (${placeholders})`,
      )
      .bind(...part)
      .all<{ run_id: string; experiment_id: string; experiment_short_id: string }>();
    for (const r of results ?? []) map.set(r.run_id, { id: r.experiment_id, short_id: r.experiment_short_id });
  }
  return map;
}

function latestTimestamp(row: SummaryRequestRow): string {
  let latest = row.created_at;
  if (row.claimed_at && row.claimed_at > latest) latest = row.claimed_at;
  if (row.finished_at && row.finished_at > latest) latest = row.finished_at;
  return latest;
}

interface SummaryBucket {
  key: string;
  sourceRequestId: string | null;
  experiment: SummaryExperimentRef | null;
  kinds: Partial<Record<RequestKind, number>>;
  counts: { queued: number; running: number; failed: number };
  latest_at: string;
}

/**
 * ナビの queue pill / パネル (docs/ui.md「キュー状態」) 向けの集計。1 グループ = 1 遷移先:
 * 仕上げ元の Request (redraw/deliver/repair/masked_redraw)、Experiment (generate で run_id あり)、request 単体 (generate で run_id 無し)。
 */
export async function summarizeRequests(db: D1Database, now: string): Promise<RequestSummary> {
  const cutoff = new Date(new Date(now).getTime() - SUMMARY_FAILED_WINDOW_MS).toISOString();

  const { results } = await db
    .prepare(
      `SELECT id, kind, status, payload_json, run_id, claimed_at, finished_at, created_at
       FROM requests
       WHERE status IN ('queued', 'running') OR (status = 'failed' AND finished_at >= ?)`,
    )
    .bind(cutoff)
    .all<SummaryRequestRow>();
  const rows = results ?? [];

  const counts = { queued: 0, running: 0, failed_24h: 0 };
  for (const row of rows) {
    if (row.status === 'queued') counts.queued += 1;
    else if (row.status === 'running') counts.running += 1;
    else if (row.status === 'failed') counts.failed_24h += 1;
  }

  const generationRefs: string[] = [];
  const runIds: string[] = [];
  for (const row of rows) {
    if (row.kind === 'generate') {
      if (row.run_id) runIds.push(row.run_id);
    } else {
      const generationId = extractPayloadGenerationId(row.payload_json);
      if (generationId) generationRefs.push(generationId);
    }
  }
  const [generationToRequest, runToExperiment] = await Promise.all([
    resolveGenerationRequestIds(db, generationRefs),
    resolveRunExperiments(db, runIds),
  ]);

  const buckets = new Map<string, SummaryBucket>();
  for (const row of rows) {
    let key: string;
    let sourceRequestId: string | null = null;
    let experiment: SummaryExperimentRef | null = null;

    if (row.kind === 'generate') {
      const resolved = row.run_id ? (runToExperiment.get(row.run_id) ?? null) : null;
      if (resolved) {
        key = `experiment:${resolved.id}`;
        experiment = resolved;
      } else {
        key = `request:${row.id}`;
      }
    } else {
      const generationId = extractPayloadGenerationId(row.payload_json);
      const resolvedRequestId = generationId ? (generationToRequest.get(generationId) ?? null) : null;
      if (resolvedRequestId) {
        key = `request:${resolvedRequestId}`;
        sourceRequestId = resolvedRequestId;
      } else {
        key = `request:${row.id}`;
      }
    }

    const rowLatest = latestTimestamp(row);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { key, sourceRequestId, experiment, kinds: {}, counts: { queued: 0, running: 0, failed: 0 }, latest_at: rowLatest };
      buckets.set(key, bucket);
    }
    bucket.kinds[row.kind] = (bucket.kinds[row.kind] ?? 0) + 1;
    if (row.status === 'queued') bucket.counts.queued += 1;
    else if (row.status === 'running') bucket.counts.running += 1;
    else if (row.status === 'failed') bucket.counts.failed += 1;
    if (rowLatest > bucket.latest_at) bucket.latest_at = rowLatest;
  }

  const sourceRequestIds = Array.from(buckets.values())
    .map((b) => b.sourceRequestId)
    .filter((id): id is string => id !== null);
  const [sourceRequests, requestThumbnails] = await Promise.all([
    resolveRequestShortIds(db, sourceRequestIds),
    resolveRequestThumbnails(db, sourceRequestIds),
  ]);

  const groups: RequestSummaryGroup[] = Array.from(buckets.values()).map((b) => {
    let request: RequestSummaryGroup['request'] = null;
    let href: string | null = null;
    if (b.sourceRequestId) {
      const thumbnail = requestThumbnails.get(b.sourceRequestId) ?? null;
      request = { id: b.sourceRequestId, short_id: sourceRequests.get(b.sourceRequestId) ?? null, thumbnail_generation_short_id: thumbnail };
      href = thumbnail ? `/g/${thumbnail}` : null;
    } else if (b.experiment) {
      href = `/experiments/${b.experiment.short_id}`;
    }
    return { key: b.key, request, experiment: b.experiment, href, kinds: b.kinds, counts: b.counts, latest_at: b.latest_at };
  });

  groups.sort((a, b) => {
    const aRunning = a.counts.running > 0 ? 0 : 1;
    const bRunning = b.counts.running > 0 ? 0 : 1;
    if (aRunning !== bRunning) return aRunning - bRunning;
    if (a.latest_at === b.latest_at) return 0;
    return a.latest_at > b.latest_at ? -1 : 1;
  });

  return { counts, groups: groups.slice(0, SUMMARY_GROUP_CAP) };
}
