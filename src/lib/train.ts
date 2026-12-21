// 画風 LoRA の学習 (kind train) を、積む時点のタグから組む (docs/adr/0002-train-request-for-style-lora.md)。
import { nowIso } from './db';
import { badRequest, conflict } from './errors';
import { GOOD_LINE_CTE, LORA_TRAIN_TAG, RAW_KINDS } from './lora-train';
import { createRequest } from './requests';
import { TRAIN_DEFAULT_EPOCHS, type TrainPayload } from '../schemas/request-payloads';
import type { RequestRow } from '../types';

/** `lora:train` が指す LoRA の系列名。HF の repo 名と同じ。 */
export const STYLE_LORA = 'yukari-style';

type TrainMode = TrainPayload['mode'];

export interface TrainParent {
  request_id: string;
  name: string;
  generation_ids: string[];
}

export interface PendingTrain {
  request_id: string;
  name: string;
  status: 'queued' | 'running';
}

export interface TrainPlan {
  pending: PendingTrain | null;
  lora: string;
  name: string;
  generation_ids: string[];
  parent: TrainParent | null;
  added: number;
  removed: number;
  added_ids: string[];
  removed_ids: string[];
  default_mode: TrainMode;
  default_epochs: { incremental: number; scratch: number };
}

/** 今 `lora:train` が付いている元絵（連鎖の根で、generate が産んだもの）のうち、自分か子孫が good で original が残っているものの id。 */
export async function loraTrainSnapshot(db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare(
      `WITH RECURSIVE ${GOOD_LINE_CTE}
       SELECT DISTINCT g.id AS id
       FROM generations g
       JOIN generation_tags gt ON gt.generation_id = g.id
       JOIN tags t ON t.id = gt.tag_id
       JOIN requests r ON r.id = g.request_id
       WHERE t.name = ?1 AND g.refines_generation_id IS NULL AND r.kind IN (SELECT value FROM json_each(?2))
         AND g.original_purged_at IS NULL AND g.id IN (SELECT id FROM good_line)
       ORDER BY g.id`,
    )
    .bind(LORA_TRAIN_TAG, JSON.stringify(RAW_KINDS))
    .all<{ id: string }>();
  return (results ?? []).map((r) => r.id);
}

/** 同じ系列で最後に終わった train。親になる。 */
export async function latestDoneTrain(db: D1Database, lora: string): Promise<TrainParent | null> {
  const row = await db
    .prepare(
      `SELECT id, payload_json FROM requests
       WHERE kind = 'train' AND status = 'done' AND json_extract(payload_json, '$.lora') = ?
       ORDER BY created_at DESC, id DESC LIMIT 1`,
    )
    .bind(lora)
    .first<Pick<RequestRow, 'id' | 'payload_json'>>();
  if (!row) return null;
  const payload = JSON.parse(row.payload_json) as { name: string; generation_ids: string[] };
  return { request_id: row.id, name: payload.name, generation_ids: payload.generation_ids };
}

/** 同じ系列で queued か running の train。あるあいだは次を積めない。 */
export async function pendingTrain(db: D1Database, lora: string): Promise<PendingTrain | null> {
  const row = await db
    .prepare(
      `SELECT id, status, payload_json FROM requests
       WHERE kind = 'train' AND status IN ('queued', 'running') AND json_extract(payload_json, '$.lora') = ?
       ORDER BY created_at ASC, id ASC LIMIT 1`,
    )
    .bind(lora)
    .first<Pick<RequestRow, 'id' | 'status' | 'payload_json'>>();
  if (!row) return null;
  return { request_id: row.id, name: (JSON.parse(row.payload_json) as { name: string }).name, status: row.status as 'queued' | 'running' };
}

/** 積んだ日（JST）から作る版の名前。同じ名前の train があれば `-2`, `-3` … を付ける。 */
export async function nextTrainName(db: D1Database, lora: string, now: string): Promise<string> {
  const jst = new Date(new Date(now).getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10).replaceAll('-', '');
  const base = `${lora}-${jst}`;
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    const taken = await db
      .prepare(`SELECT 1 AS x FROM requests WHERE kind = 'train' AND json_extract(payload_json, '$.name') = ?`)
      .bind(candidate)
      .first();
    if (!taken) return candidate;
  }
}

export async function planTrain(db: D1Database, now = nowIso()): Promise<TrainPlan> {
  const [snapshot, parent, name, pending] = await Promise.all([
    loraTrainSnapshot(db),
    latestDoneTrain(db, STYLE_LORA),
    nextTrainName(db, STYLE_LORA, now),
    pendingTrain(db, STYLE_LORA),
  ]);
  const current = new Set(snapshot);
  const before = new Set(parent?.generation_ids ?? []);
  const addedIds = snapshot.filter((id) => !before.has(id));
  const removedIds = [...before].filter((id) => !current.has(id));
  return {
    pending,
    lora: STYLE_LORA,
    name,
    generation_ids: snapshot,
    parent,
    added: addedIds.length,
    removed: removedIds.length,
    added_ids: addedIds,
    removed_ids: removedIds,
    default_mode: parent && removedIds.length === 0 ? 'incremental' : 'scratch',
    default_epochs: { ...TRAIN_DEFAULT_EPOCHS },
  };
}

/** GET /api/v1/trains/plan の応答。学習セットの id は載せず、枚数だけ返す。 */
export function loraTrainPlanView(plan: TrainPlan) {
  return {
    lora: plan.lora,
    name: plan.name,
    pending: plan.pending,
    total: plan.generation_ids.length,
    parent: plan.parent ? { request_id: plan.parent.request_id, name: plan.parent.name } : null,
    added: plan.added,
    removed: plan.removed,
    default_mode: plan.default_mode,
    default_epochs: plan.default_epochs,
  };
}

export interface CreateTrainInput {
  mode?: TrainMode;
  epochs?: number;
  idempotency_key: string;
}

/** 現在のタグから train を積む。同じ idempotency_key の再送は、タグが変わっていても最初の行をそのまま返す。 */
export async function createTrainFromTags(
  db: D1Database,
  input: CreateTrainInput,
  options: { createdBy: 'gui' | 'mcp' | 'brain'; defaultRecipeRef: string },
): Promise<{ row: RequestRow; created: boolean }> {
  const replay = await db.prepare('SELECT * FROM requests WHERE idempotency_key = ?').bind(input.idempotency_key).first<RequestRow>();
  if (replay) {
    if (replay.kind !== 'train') throw badRequest('idempotency_key is used by another kind of request');
    return { row: replay, created: false };
  }
  const plan = await planTrain(db);
  if (plan.pending) throw conflict(`学習「${plan.pending.name}」が${plan.pending.status === 'running' ? '実行中' : '待機中'}です`);
  if (plan.generation_ids.length === 0) throw badRequest(`no raw generation carries ${LORA_TRAIN_TAG}`);
  const mode = input.mode ?? plan.default_mode;
  if (mode === 'incremental' && !plan.parent) throw badRequest('mode incremental needs a finished train to continue from');
  const payload = {
    lora: plan.lora,
    name: plan.name,
    mode,
    parent: mode === 'incremental' && plan.parent ? { request_id: plan.parent.request_id, name: plan.parent.name } : null,
    generation_ids: plan.generation_ids,
    epochs: input.epochs ?? TRAIN_DEFAULT_EPOCHS[mode],
  };
  return createRequest(db, { kind: 'train', payload, idempotency_key: input.idempotency_key, created_by: options.createdBy }, { defaultRecipeRef: options.defaultRecipeRef });
}
