// resolveDerivationSource (lib/requests.ts) と getPresetRow / resolvePreset (lib/presets.ts) の両方に
// 依存するため独立ファイル — presets.ts が requests.ts を import しない片方向依存を保つため。

import { getGenerationByIdOrShortId, nowIso } from './db';
import { requestOfGeneration, resolveDerivationSource } from './requests';
import { conflict, notFound } from './errors';
import { getPresetRow, resolvePreset, serializeResolvedPreset } from './presets';
import { parseJsonObjectOrNull } from './overrides';
import { uuidv7 } from './uuidv7';
import { deliverOptionsSchema, stripRemovedDeliverOptions } from '../schemas/request-payloads';
import { presetBodyDeliverSchema } from '../schemas/presets';
import { parseOrThrow } from './validate';
import type { GenerationRow, PresetCreatedBy, PresetKind, PresetRow } from '../types';

export interface PromoteGenerationToPresetInput {
  generation_id: string;
  name: string;
  kind: PresetKind;
  base_version?: number;
  note?: string;
  idempotency_key: string;
  created_by: PresetCreatedBy;
}

/** The `{kind, name, version}` entry pinned for `kind` in a generate request's `generation.presets`, if any. */
function findPin(payloadJson: string, kind: PresetKind): { name: string; version: number } | undefined {
  let payload: { generation?: { presets?: unknown } };
  try {
    payload = JSON.parse(payloadJson) as { generation?: { presets?: unknown } };
  } catch {
    return undefined;
  }
  const presets = payload.generation?.presets;
  if (!Array.isArray(presets)) return undefined;
  for (const entry of presets) {
    if (
      entry &&
      typeof entry === 'object' &&
      (entry as Record<string, unknown>).kind === kind &&
      typeof (entry as Record<string, unknown>).name === 'string' &&
      typeof (entry as Record<string, unknown>).version === 'number'
    ) {
      return { name: (entry as Record<string, unknown>).name as string, version: (entry as Record<string, unknown>).version as number };
    }
  }
  return undefined;
}

/** generate parameters a promoted version carries alongside its patches: the ones that change what the base pose renders. */
const CARRIED_PARAMETERS = ['costume', 'expression', 'legwear', 'legwear_state', 'angle', 'framing'] as const;

/** `generation.identity_override` of a generate request's payload, if any. */
function findIdentityOverride(payloadJson: string): string | undefined {
  try {
    const payload = JSON.parse(payloadJson) as { generation?: { identity_override?: unknown } };
    const value = payload.generation?.identity_override;
    return typeof value === 'string' && value ? value : undefined;
  } catch {
    return undefined;
  }
}

export async function promoteGenerationToPreset(db: D1Database, input: PromoteGenerationToPresetInput) {
  const existing = await db.prepare('SELECT * FROM presets WHERE idempotency_key = ?').bind(input.idempotency_key).first<PresetRow>();

  const generation = await getGenerationByIdOrShortId(db, input.generation_id);
  if (!generation) throw notFound('generation');

  // 再送は同じ入力のときだけ既存の版を返す — key を使い回して別の Generation/名前を渡すと、無関係な版が
  // 200 で「昇格できた」と読まれてしまう (createRequest の payload_hash 不一致と同じ規則)。
  if (existing) {
    const sameInput =
      existing.source_generation_id === generation.id && existing.kind === input.kind && existing.name === input.name;
    if (!sameInput) throw conflict('idempotency_key already used for a different promotion');
    return serializeResolvedPreset(existing, await resolvePreset(db, existing));
  }

  if (generation.rating !== 'good') throw conflict('promote requires rating good');

  const { request: sourceRequest } = await resolveDerivationSource(db, generation);
  const recipe = sourceRequest.recipe;
  if (!recipe) throw conflict('promote requires a recipe-mode request');

  // その Generation を作った generate request が pin していた版。pin を持たない Request では undefined のまま base_version へ落ちる。
  const pin = sourceRequest.kind === 'generate' ? findPin(sourceRequest.payload_json, input.kind) : undefined;

  const baseVersion = input.base_version ?? pin?.version;
  if (baseVersion === undefined) {
    throw conflict('no pinned preset for this generation; pass base_version');
  }

  const requestParameters = parseJsonObjectOrNull(sourceRequest.parameters_json) ?? {};
  const parameterName = requestParameters[input.kind];
  const baseName = pin?.name ?? (typeof parameterName === 'string' ? parameterName : undefined);
  if (baseName === undefined) {
    // base_version を渡しても名前が決まらないので、そちらを促すメッセージにはしない。
    throw conflict(`the source request names no ${input.kind}; nothing to promote from`);
  }

  const baseRow = await getPresetRow(db, recipe, input.kind, baseName, baseVersion);
  if (!baseRow) {
    throw conflict(`preset base missing: ${recipe}/${input.kind}/${baseName}@${baseVersion}`);
  }

  // patches は Request 行から取る。semantic.attributes.patches は生成後に書き換わりうるので正本になれない
  // (docs/domain-model-preset.md「Preset」不変条件)。全文上書きと redraw/deliver/repair/masked_redraw の出力は patches
  // を持たないのでここで弾かれる。
  let patches: unknown[] = [];
  if (sourceRequest.patches_json) {
    try {
      const parsed = JSON.parse(sourceRequest.patches_json) as unknown;
      if (Array.isArray(parsed)) patches = parsed;
    } catch {
      patches = [];
    }
  }
  if (patches.length === 0) {
    throw conflict('promote requires a request with patches');
  }

  // 起点 request の costume など patches の外の描き方と identity_override も版に載せる。
  const parameters: Record<string, string> = {};
  for (const key of CARRIED_PARAMETERS) {
    const value = requestParameters[key];
    if (key !== input.kind && typeof value === 'string' && value) parameters[key] = value;
  }
  const identityOverride = sourceRequest.kind === 'generate' ? findIdentityOverride(sourceRequest.payload_json) : undefined;

  const bodyJson = JSON.stringify({
    base: { recipe, kind: input.kind, name: baseName, version: baseVersion },
    patches,
    ...(Object.keys(parameters).length > 0 ? { parameters } : {}),
    ...(identityOverride ? { identity_override: identityOverride } : {}),
  });

  const id = uuidv7();
  const now = nowIso();

  try {
    // MAX(version) の読み取りと確定を1文にして、同じ (recipe, kind, name) への同時 promote が同じ次番号を
    // 読んで UNIQUE(recipe, kind, name, version) に落ちるレースを避ける (lib/experiments.ts の run_index 採番と同じ手)。
    await db
      .prepare(
        `INSERT INTO presets (id, recipe, kind, name, version, body_json, status, source, source_generation_id, note, created_by, created_at, idempotency_key, base_fingerprint)
         SELECT ?, ?, ?, ?, COALESCE(MAX(version), 0) + 1, ?, 'active', 'promote', ?, ?, ?, ?, ?, ?
         FROM presets WHERE recipe = ? AND kind = ? AND name = ?`,
      )
      .bind(
        id,
        recipe,
        input.kind,
        input.name,
        bodyJson,
        generation.id,
        input.note ?? null,
        input.created_by,
        now,
        input.idempotency_key,
        sourceRequest.pose_fingerprint,
        recipe,
        input.kind,
        input.name,
      )
      .run();
  } catch (err) {
    // 同時 promote が UNIQUE (idempotency_key) に落ちるレース。先に確定した側を読み直す。version の衝突
    // (別 idempotency_key の同時 promote) はここでは拾えないので、そのまま呼び出し元に投げる。
    const raced = await db.prepare('SELECT * FROM presets WHERE idempotency_key = ?').bind(input.idempotency_key).first<PresetRow>();
    if (!raced) throw err;
    return serializeResolvedPreset(raced, await resolvePreset(db, raced));
  }

  const row = await db.prepare('SELECT * FROM presets WHERE id = ?').bind(id).first<PresetRow>();
  if (!row) throw new Error('promoted preset row missing after insert');

  return serializeResolvedPreset(row, await resolvePreset(db, row));
}

/** この Generation が deliver Request の納品物か (promote-profile を出す条件)。 */
export async function isDeliverResult(db: D1Database, generation: Pick<GenerationRow, 'request_id'>): Promise<boolean> {
  if (!generation.request_id) return false;
  const row = await db.prepare('SELECT kind FROM requests WHERE id = ?').bind(generation.request_id).first<{ kind: string }>();
  return row?.kind === 'deliver';
}

export interface PromoteGenerationToProfileInput {
  generation_id: string;
  name: string;
  note?: string;
  idempotency_key: string;
  created_by: PresetCreatedBy;
}

/**
 * Turns a rating=good deliver-kind Generation into a new `deliver` Preset version (docs/worker-protocol.md
 * 「deliver profile」). Unlike promoteGenerationToPreset there is no base chain to resolve — the body is
 * that Generation's own deliver request payload.options, as queued (after any applyDeliverProfile expansion).
 */
export async function promoteGenerationToProfile(db: D1Database, input: PromoteGenerationToProfileInput) {
  const existing = await db.prepare('SELECT * FROM presets WHERE idempotency_key = ?').bind(input.idempotency_key).first<PresetRow>();

  const generation = await getGenerationByIdOrShortId(db, input.generation_id);
  if (!generation) throw notFound('generation');

  // 再送は同じ入力のときだけ既存の版を返す (promoteGenerationToPreset と同じ規則)。
  if (existing) {
    const sameInput = existing.source_generation_id === generation.id && existing.kind === 'deliver' && existing.name === input.name;
    if (!sameInput) throw conflict('idempotency_key already used for a different promotion');
    return serializeResolvedPreset(existing, await resolvePreset(db, existing));
  }

  if (generation.rating !== 'good') throw conflict('promote requires rating good');

  const deliverRequest = await requestOfGeneration(db, generation);
  if (!deliverRequest.recipe) throw conflict('promote requires a recipe-mode request');
  if (deliverRequest.kind !== 'deliver') throw conflict('generation is not a deliver-kind result; nothing to promote from');

  const payload = JSON.parse(deliverRequest.payload_json) as { options?: unknown };
  const options = parseOrThrow(deliverOptionsSchema, stripRemovedDeliverOptions(payload.options ?? {}));
  const bodyJson = JSON.stringify(parseOrThrow(presetBodyDeliverSchema, { options }));

  const id = uuidv7();
  const now = nowIso();

  try {
    // MAX(version) の読み取りと確定を1文にする (promoteGenerationToPreset と同じレース対策)。
    await db
      .prepare(
        `INSERT INTO presets (id, recipe, kind, name, version, body_json, status, source, source_generation_id, note, created_by, created_at, idempotency_key, base_fingerprint)
         SELECT ?, ?, 'deliver', ?, COALESCE(MAX(version), 0) + 1, ?, 'active', 'promote', ?, ?, ?, ?, ?, NULL
         FROM presets WHERE recipe = ? AND kind = 'deliver' AND name = ?`,
      )
      .bind(
        id,
        deliverRequest.recipe,
        input.name,
        bodyJson,
        generation.id,
        input.note ?? null,
        input.created_by,
        now,
        input.idempotency_key,
        deliverRequest.recipe,
        input.name,
      )
      .run();
  } catch (err) {
    // 同時 promote が UNIQUE (idempotency_key) に落ちるレース (promoteGenerationToPreset と同じ)。
    const raced = await db.prepare('SELECT * FROM presets WHERE idempotency_key = ?').bind(input.idempotency_key).first<PresetRow>();
    if (!raced) throw err;
    return serializeResolvedPreset(raced, await resolvePreset(db, raced));
  }

  const row = await db.prepare('SELECT * FROM presets WHERE id = ?').bind(id).first<PresetRow>();
  if (!row) throw new Error('promoted preset row missing after insert');

  return serializeResolvedPreset(row, await resolvePreset(db, row));
}
