// リロール: 元絵 (raw Generation) の generate payload を seed だけ変えて 4 枚振り直すか、seed はそのままモデルだけ替えて 1 枚描く。
// prompt も recipe も触らないので semantic 判断を伴わず、GUI が積んでよい。

import { parseJsonObject, type JsonObject } from './overrides';
import { findModelChoices, findModelLoras, getCatalog, type ModelChoice } from './catalogs';
import { badRequest, conflict } from './errors';
import { createRequest, requestOfGeneration } from './requests';
import { findRootGeneration } from './workbench';
import type { GenerationRow, RequestRow, RequestStatus } from '../types';

export const REROLL_COUNT = 4;

export interface RerollNode {
  id: string;
  short_id: string;
  rating: 'bad' | 'neutral' | 'good' | null;
  bookmark: boolean;
  delivered: false;
  image_width: number | null;
  image_height: number | null;
  image_size: number | null;
  created_at: string;
}

export interface RerollRequestView {
  id: string;
  status: RequestStatus;
  error: string | null;
  created_at: string;
}

export interface RerollRound {
  request: RerollRequestView;
  /** モデルを替えて描いた回の、モデルの名前。seed を振り直した回は null。 */
  model: string | null;
  /** この回が描く枚数。 */
  count: number;
  generations: RerollNode[];
}

export interface RerollState {
  root: RerollNode;
  /** null: 元絵が generate の recipe 指定でなく、振り直せない。 */
  recipe: string | null;
  /** 替えられるモデル。recipe がモデルを選べない、または元絵が graph で描かれていれば空。 */
  models: ModelChoice[];
  /** 古い順。まだ振っていなければ空。 */
  rounds: RerollRound[];
}

function nodeOf(row: Pick<GenerationRow, 'id' | 'short_id' | 'rating' | 'bookmark' | 'image_width' | 'image_height' | 'image_size' | 'created_at'>): RerollNode {
  return {
    id: row.id,
    short_id: row.short_id,
    rating: row.rating,
    bookmark: row.bookmark === 1,
    delivered: false,
    image_width: row.image_width,
    image_height: row.image_height,
    image_size: row.image_size,
    created_at: row.created_at,
  };
}

function recipeOf(request: Pick<RequestRow, 'kind' | 'payload_json'>): string | null {
  if (request.kind !== 'generate') return null;
  const generation = parseJsonObject(request.payload_json).generation;
  const recipe = (generation as { recipe?: unknown } | undefined)?.recipe;
  return typeof recipe === 'string' && recipe !== '' ? recipe : null;
}

/**
 * 元の payload から seeds を外し、件数を 4 にする。payload の `experiment` ブロックは引き継がないが、
 * その overrides.patches は `generation.patches` に移す。worker も experiment の patches を同じ場所へ読み替えて描く。
 */
export function rerollPayload(source: JsonObject): JsonObject {
  const { experiment, ...rest } = source;
  const { seeds: _seeds, ...request } = (source.request ?? {}) as JsonObject;
  const patches = ((experiment as JsonObject | undefined)?.overrides as JsonObject | undefined)?.patches;
  const generation = (source.generation ?? {}) as JsonObject;
  const carried = patches != null && generation.patches == null ? { generation: { ...generation, patches } } : {};
  return { ...rest, ...carried, request: { ...request, count: REROLL_COUNT } };
}

/** モデルを決める patch。替えた先のモデルの設定を上書きしてしまうので、モデルを替えるときは外す。 */
const MODEL_PATCH_TARGETS = new Set(['render.model', 'render.steps', 'render.cfg', 'render.guided_steps', 'render.sampler', 'render.scheduler']);

/** 元の payload のモデルだけを `model` に替え、同じ seed で 1 枚描く。`render.loras` からはモデル付属の LoRA だけを抜く。 */
export function switchModelPayload(source: JsonObject, model: string, seed: number, modelLoras: readonly string[]): JsonObject {
  const base = rerollPayload(source);
  const generation = base.generation as JsonObject;
  const patches = (Array.isArray(generation.patches) ? (generation.patches as JsonObject[]) : [])
    .filter((patch) => !MODEL_PATCH_TARGETS.has(patch.target as string))
    .map((patch) =>
      patch.target === 'render.loras' && Array.isArray(patch.value)
        ? { ...patch, value: patch.value.filter((lora) => !(Array.isArray(lora) && modelLoras.includes(lora[0]))) }
        : patch,
    );
  return {
    ...base,
    request: { ...(base.request as JsonObject), count: 1, seeds: [seed] },
    generation: {
      ...generation,
      parameters: { ...((generation.parameters ?? {}) as JsonObject), quality: model },
      ...(generation.patches == null ? {} : { patches }),
    },
  };
}

function hasGraph(request: Pick<RequestRow, 'payload_json'>): boolean {
  return (parseJsonObject(request.payload_json).generation as JsonObject | undefined)?.graph != null;
}

async function modelsOf(db: D1Database, request: RequestRow, defaultRecipeRef: string): Promise<{ choices: ModelChoice[]; loras: string[] }> {
  const recipe = recipeOf(request);
  if (!recipe || hasGraph(request)) return { choices: [], loras: [] };
  const catalog = await getCatalog(db, request.recipe_ref ?? defaultRecipeRef);
  if (!catalog) return { choices: [], loras: [] };
  return { choices: findModelChoices(catalog.doc, recipe), loras: findModelLoras(catalog.doc, recipe) };
}

/** 回の payload から、替えたモデルと枚数を読む。seed を振り直した回は seeds を持たない。 */
function roundFacts(request: RequestRow, choices: ModelChoice[]): Pick<RerollRound, 'model' | 'count'> {
  const payload = parseJsonObject(request.payload_json);
  const { seeds, count } = (payload.request ?? {}) as { seeds?: unknown; count?: unknown };
  const quality = ((payload.generation as JsonObject | undefined)?.parameters as JsonObject | undefined)?.quality;
  const model = Array.isArray(seeds) && typeof quality === 'string' ? quality : null;
  return {
    model: model && (choices.find((choice) => choice.name === model)?.label ?? model),
    count: typeof count === 'number' ? count : REROLL_COUNT,
  };
}

async function listRerollRequests(db: D1Database, rootId: string): Promise<RequestRow[]> {
  const { results } = await db
    .prepare('SELECT * FROM requests WHERE reroll_of_generation_id = ? ORDER BY created_at ASC, id ASC')
    .bind(rootId)
    .all<RequestRow>();
  return results ?? [];
}

export async function getRerollState(db: D1Database, generation: GenerationRow, defaultRecipeRef: string): Promise<RerollState> {
  const root = await findRootGeneration(db, generation);
  const [sourceRequest, rerolls] = await Promise.all([requestOfGeneration(db, root), listRerollRequests(db, root.id)]);
  const { choices } = await modelsOf(db, sourceRequest, defaultRecipeRef);
  const rounds = await Promise.all(
    rerolls.map(async (reroll): Promise<RerollRound> => {
      const { results } = await db
        .prepare(
          `SELECT id, short_id, rating, bookmark, image_width, image_height, image_size, created_at
           FROM generations WHERE request_id = ? ORDER BY created_at ASC, id ASC`,
        )
        .bind(reroll.id)
        .all<GenerationRow>();
      return {
        request: { id: reroll.id, status: reroll.status, error: reroll.error, created_at: reroll.created_at },
        ...roundFacts(reroll, choices),
        generations: (results ?? []).map(nodeOf),
      };
    }),
  );
  return { root: nodeOf(root), recipe: recipeOf(sourceRequest), models: choices, rounds };
}

export interface CreateRerollResult {
  row: RequestRow;
  created: boolean;
}

/** 直近の回が queued / running ならそれを返し (created: false)、そうでなければ次の回を積む。`model` を渡すと seed の代わりにモデルを替える。 */
export async function createReroll(db: D1Database, generation: GenerationRow, defaultRecipeRef: string, model?: string): Promise<CreateRerollResult> {
  const root = await findRootGeneration(db, generation);
  const rerolls = await listRerollRequests(db, root.id);
  const latest = rerolls[rerolls.length - 1];
  if (latest && (latest.status === 'queued' || latest.status === 'running')) return { row: latest, created: false };

  const source = await requestOfGeneration(db, root);
  if (!recipeOf(source)) throw conflict(`generation '${root.short_id}' was not drawn from a generate request with a recipe; it cannot be rerolled`);

  const sourcePayload = parseJsonObject(source.payload_json);
  let payload = rerollPayload(sourcePayload);
  if (model !== undefined) {
    const { choices, loras } = await modelsOf(db, source, defaultRecipeRef);
    if (!choices.some((choice) => choice.name === model)) throw badRequest(`model '${model}' is not one generation '${root.short_id}' can be drawn with`);
    const job = await db.prepare('SELECT seed FROM comfy_jobs WHERE id = ?').bind(root.comfy_job_id).first<{ seed: number | null }>();
    if (job?.seed == null) throw conflict(`generation '${root.short_id}' has no recorded seed; its model cannot be switched`);
    payload = switchModelPayload(sourcePayload, model, job.seed, loras);
  }

  // 回番号を key に入れるので、同じ回への同時 POST は idempotency_key の衝突で 1 件に畳まれる。
  return createRequest(
    db,
    {
      kind: 'generate',
      payload,
      recipe_ref: source.recipe_ref,
      idempotency_key: `reroll:${root.id}:${rerolls.length + 1}`,
      created_by: 'gui',
      reroll_of_generation_id: root.id,
    },
    { defaultRecipeRef },
  );
}
