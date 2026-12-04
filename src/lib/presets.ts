// Preset のクエリ。読み取り・catalog からの取り込みに加え、版の pin (docs/worker-protocol-payload.md「preset の pin」)
// もここに置く。promote は resolveDerivationSource (lib/requests.ts) を要るため、循環 import を避けて lib/promote.ts に分けている。

import { getGenerationByIdOrShortId, nowIso } from './db';
import { getCatalog } from './catalogs';
import { badRequest, conflict, notFound } from './errors';
import { presetBodySchema, presetBodyDeliverSchema, type PresetBody } from '../schemas/presets';
import { uuidv7 } from './uuidv7';
import { parseOrThrow } from './validate';
import { REFERENCE_RENDER_POSE } from './request-rules';
import type { JsonObject } from './overrides';
import type { PresetKind, PresetRow, PresetSource, PresetStatus } from '../types';

// catalogs.ts の extractNames と同じ判定だが、catalogs.ts は段階 C で消えるため共有せず複製している。
function extractEntryName(entry: unknown): string | null {
  if (typeof entry === 'string') return entry;
  if (entry && typeof entry === 'object' && typeof (entry as Record<string, unknown>).name === 'string') {
    return (entry as Record<string, unknown>).name as string;
  }
  return null;
}

export interface PresetSummary {
  id: string;
  recipe: string;
  kind: PresetKind;
  name: string;
  version: number;
  status: PresetStatus;
  source: PresetSource;
  source_generation_id: string | null;
  base_fingerprint: string | null;
  note: string | null;
  created_at: string;
}

function summarizePreset(row: PresetRow): PresetSummary {
  return {
    id: row.id,
    recipe: row.recipe,
    kind: row.kind,
    name: row.name,
    version: row.version,
    status: row.status,
    source: row.source,
    source_generation_id: row.source_generation_id,
    base_fingerprint: row.base_fingerprint,
    note: row.note,
    created_at: row.created_at,
  };
}

export interface PresetImportResult {
  imported: PresetSummary[];
  rerooted: PresetSummary[];
  skipped: { recipe: string; kind: PresetKind; name: string }[];
}

/**
 * Idempotent: a name already present is skipped unless its latest active version roots on a different recipe pose,
 * in which case a new version rooted on the pose of its own name is appended; repeated calls converge rather than
 * accumulating rows (docs/worker-protocol-payload.md「preset の移行」段階 A).
 */
export async function importFromCatalog(db: D1Database, recipeRef: string): Promise<PresetImportResult> {
  const found = await getCatalog(db, recipeRef);
  if (!found) throw notFound('recipe catalog');

  const imported: PresetSummary[] = [];
  const rerooted: PresetSummary[] = [];
  const skipped: { recipe: string; kind: PresetKind; name: string }[] = [];
  const now = nowIso();

  // カタログ1件あたり数十〜百件のエントリを回すので、存在確認は一度で済ませる（preset は物理削除しないため一覧が途中で古くなることもない）。
  const { results: existingRows } = await db
    .prepare('SELECT DISTINCT recipe, kind, name FROM presets')
    .all<{ recipe: string; kind: string; name: string }>();
  const seen = new Set((existingRows ?? []).map((r) => [r.recipe, r.kind, r.name].join('\u0000')));

  const inserts: D1PreparedStatement[] = [];
  const insertStatement = db.prepare(
    `INSERT INTO presets (id, recipe, kind, name, version, body_json, status, source, source_generation_id, note, created_by, created_at, base_fingerprint)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  // costume / expression は import しない。catalog がそれらに publish するのは名前の配列だけで、
  // 行にしても何も足さない (docs/domain-model-preset.md「Preset」body の形)。
  const kind: PresetKind = 'pose';
  for (const recipe of found.doc.recipes) {
    const r = recipe as Record<string, unknown>;
    if (typeof r.name !== 'string') continue;
    const recipeName = r.name;

    const entries = r.poses;
    if (!Array.isArray(entries)) continue;

    for (const entry of entries) {
      const name = extractEntryName(entry);
      if (name === null) continue;

      const key = [recipeName, kind, name].join('\u0000');
      let version = 1;
      let note: string | null = null;
      const isNew = !seen.has(key);
      if (!isNew) {
        const previousRoot = await staleRootPose(db, recipeName, kind, name);
        if (previousRoot === null) {
          skipped.push({ recipe: recipeName, kind, name });
          continue;
        }
        const max = await db
          .prepare('SELECT MAX(version) AS v FROM presets WHERE recipe = ? AND kind = ? AND name = ?')
          .bind(recipeName, kind, name)
          .first<{ v: number }>();
        version = (max?.v ?? 0) + 1;
        note = `re-rooted onto recipe pose ${name} (was ${previousRoot})`;
      }
      seen.add(key);

      const row: PresetRow = {
        id: uuidv7(),
        recipe: recipeName,
        kind,
        name,
        version,
        body_json: JSON.stringify({ recipe_pose: name }),
        status: 'active',
        source: 'import',
        source_generation_id: null,
        note,
        created_by: 'system',
        created_at: now,
        idempotency_key: null,
        base_fingerprint: null,
      };
      inserts.push(
        insertStatement.bind(
          row.id,
          row.recipe,
          row.kind,
          row.name,
          row.version,
          row.body_json,
          row.status,
          row.source,
          row.source_generation_id,
          row.note,
          row.created_by,
          row.created_at,
          row.base_fingerprint,
        ),
      );
      (isNew ? imported : rerooted).push(summarizePreset(row));
    }
  }

  if (inserts.length > 0) await db.batch(inserts);

  return { imported, rerooted, skipped };
}

/** The other recipe pose that the latest active version of `name` roots on; null when it roots on `name` itself, is not a pose chain, or cannot be resolved. */
async function staleRootPose(db: D1Database, recipe: string, kind: PresetKind, name: string): Promise<string | null> {
  const latest = await getPresetRow(db, recipe, kind, name);
  if (!latest) return null;
  try {
    const { record } = await resolvePreset(db, latest);
    const root = (record as Record<string, unknown>).recipe_pose;
    return typeof root === 'string' && root !== name ? root : null;
  } catch {
    return null;
  }
}

const PIN_KINDS: PresetKind[] = ['pose', 'costume', 'expression'];

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Pins in `generation.presets` bypass resolution from `parameters` but must still agree per kind
 * (worker decides by fiat, not chimera — docs/worker-protocol-payload.md「preset の pin」). Returns null when
 * `generation.presets` is absent/not an array. A malformed entry throws rather than being skipped,
 * since dropping it would silently re-resolve that kind to the latest active version instead of the
 * one the caller named.
 */
function existingPins(generation: JsonObject): { kind: PresetKind; name: string; version: number }[] | null {
  const presets = generation.presets;
  if (!Array.isArray(presets)) return null;
  const pins: { kind: PresetKind; name: string; version: number }[] = [];
  for (const entry of presets) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw badRequest('generation.presets entry must be an object');
    }
    const e = entry as Record<string, unknown>;
    if (typeof e.kind !== 'string' || typeof e.name !== 'string' || typeof e.version !== 'number') {
      throw badRequest('generation.presets entry requires kind, name and a numeric version');
    }
    if (!(PIN_KINDS as readonly string[]).includes(e.kind)) {
      throw badRequest(`generation.presets has an unknown kind: ${e.kind}`);
    }
    pins.push({ kind: e.kind as PresetKind, name: e.name, version: e.version });
  }
  return pins;
}

function assertPinsMatchParameters(generation: JsonObject): void {
  const presets = generation.presets;
  if (!Array.isArray(presets)) return;
  const parameters = isJsonObject(generation.parameters) ? generation.parameters : {};

  for (const entry of presets) {
    if (!entry || typeof entry !== 'object') continue;
    const kind = (entry as Record<string, unknown>).kind;
    const name = (entry as Record<string, unknown>).name;
    if (typeof kind !== 'string' || typeof name !== 'string') continue;

    const paramValue = parameters[kind];
    if (typeof paramValue !== 'string') continue;
    if (paramValue !== name) throw badRequest(`parameters.${kind} does not match the pinned preset`);
  }
}

/**
 * Pure transform: resolves `generation.parameters.{pose,costume,expression}` to pinned entries under
 * `generation.presets` (docs/worker-protocol-payload.md「preset の pin」). Returns `payload` unchanged by reference
 * when there's nothing to pin, so callers hashing the result don't see spurious differences.
 */
export async function pinPresets(db: D1Database, payload: JsonObject): Promise<JsonObject> {
  const generation = payload.generation;
  if (!isJsonObject(generation)) return payload;
  if (generation.graph || typeof generation.recipe !== 'string') return payload;
  // 明示された pin は版ごと尊重し、pin されていない kind だけ parameters から解決する — derive_request が
  // 「一部の kind だけ pin を引き継ぎ、残りは呼び出し側の指名」という payload を組むため。
  const given = existingPins(generation);
  if (given) assertPinsMatchParameters(generation);

  const recipe = generation.recipe;
  if (!(await recipeHasPresets(db, recipe))) return payload;

  const parameters = isJsonObject(generation.parameters) ? generation.parameters : {};
  const pinnedKinds = new Set((given ?? []).map((pin) => pin.kind));
  const pins = [...(given ?? [])];
  for (const kind of PIN_KINDS) {
    if (pinnedKinds.has(kind)) continue;
    const name = parameters[kind];
    if (typeof name !== 'string' || name === '') continue;
    // reference_render の generate が描く yukari_persona は worker 内部の基本キャラクターで、Preset の行もカタログの pose も持たない。
    if (kind === 'pose' && name === REFERENCE_RENDER_POSE) continue;
    // import が作るのは pose だけ（docs/domain-model-preset.md「Preset」）。行が一つも無い kind は worker 側の
    // 上書きに任せて素通しにし、行のある kind で名前が無いときだけ 400 にする。
    if (!(await recipeHasPresetsOfKind(db, recipe, kind))) continue;
    const row = await getPresetRow(db, recipe, kind, name);
    if (!row) throw badRequest(`preset not found: ${recipe}/${kind}/${name}`);
    pins.push({ kind, name, version: row.version });
  }

  if (pins.length === (given?.length ?? 0)) return payload;

  return { ...payload, generation: { ...generation, presets: pins } };
}

export interface ListPresetsFilters {
  recipe?: string;
  kind?: PresetKind;
  includeDeprecated?: boolean;
}

/** One row per (recipe, kind, name), the highest version the status filter admits — so a name whose newest version was deprecated still surfaces at its latest active version rather than disappearing. */
export async function listPresets(db: D1Database, filters: ListPresetsFilters = {}): Promise<PresetSummary[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (filters.recipe) {
    conditions.push('recipe = ?');
    params.push(filters.recipe);
  }
  if (filters.kind) {
    conditions.push('kind = ?');
    params.push(filters.kind);
  }
  if (!filters.includeDeprecated) {
    conditions.push("status = 'active'");
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const { results } = await db
    .prepare(
      `SELECT * FROM (
         SELECT *, ROW_NUMBER() OVER (PARTITION BY recipe, kind, name ORDER BY version DESC) AS rn
         FROM presets
         ${where}
       ) WHERE rn = 1
       ORDER BY recipe, kind, name`,
    )
    .bind(...params)
    .all<PresetRow>();

  return (results ?? []).map(summarizePreset);
}

/** Every version of one (recipe, kind, name), newest first; [] when the name doesn't exist. */
export async function listPresetVersions(
  db: D1Database,
  recipe: string,
  kind: PresetKind,
  name: string,
  includeDeprecated = false,
): Promise<PresetSummary[]> {
  const conditions = ['recipe = ?', 'kind = ?', 'name = ?'];
  const params: unknown[] = [recipe, kind, name];
  if (!includeDeprecated) conditions.push("status = 'active'");

  const { results } = await db
    .prepare(`SELECT * FROM presets WHERE ${conditions.join(' AND ')} ORDER BY version DESC`)
    .bind(...params)
    .all<PresetRow>();

  return (results ?? []).map(summarizePreset);
}

/** Whether `recipe` has any Preset row at all, regardless of kind/status. */
export async function recipeHasPresets(db: D1Database, recipe: string): Promise<boolean> {
  const row = await db.prepare('SELECT 1 FROM presets WHERE recipe = ? LIMIT 1').bind(recipe).first();
  return row !== null;
}

/** Whether `recipe` has any Preset row of `kind`, regardless of status. */
export async function recipeHasPresetsOfKind(db: D1Database, recipe: string, kind: PresetKind): Promise<boolean> {
  const row = await db.prepare('SELECT 1 FROM presets WHERE recipe = ? AND kind = ? LIMIT 1').bind(recipe, kind).first();
  return row !== null;
}

/** version omitted resolves to the latest active version; an explicit version ignores status, since a past request may have pinned a version since deprecated. */
export async function getPresetRow(
  db: D1Database,
  recipe: string,
  kind: PresetKind,
  name: string,
  version?: number,
): Promise<PresetRow | null> {
  if (version !== undefined) {
    return db
      .prepare('SELECT * FROM presets WHERE recipe = ? AND kind = ? AND name = ? AND version = ?')
      .bind(recipe, kind, name, version)
      .first<PresetRow>();
  }
  return db
    .prepare(
      `SELECT * FROM presets WHERE recipe = ? AND kind = ? AND name = ? AND status = 'active'
       ORDER BY version DESC LIMIT 1`,
    )
    .bind(recipe, kind, name)
    .first<PresetRow>();
}

const MAX_RESOLVE_DEPTH = 20;

export interface ResolvedPreset {
  record: unknown;
  patches: unknown[];
  parameters?: Record<string, string>;
  identity_override?: string;
}

/**
 * Follows body_json.base up to the root ({ recipe_pose }) row, flattening every promote hop's
 * patches oldest-first — the shape the worker's graph compiler needs (docs/domain-model-preset.md「Preset」
 * body の形). Depth is capped as a guard against a corrupted or cyclic base reference.
 */
export async function resolvePreset(db: D1Database, row: PresetRow): Promise<ResolvedPreset> {
  const bodies: PresetBody[] = [];
  let current = row;

  for (let depth = 0; depth < MAX_RESOLVE_DEPTH; depth++) {
    const body = parseOrThrow(presetBodySchema, JSON.parse(current.body_json));
    bodies.push(body);

    if ('recipe_pose' in body) {
      const patches: unknown[] = [];
      const parameters: Record<string, string> = {};
      let identityOverride: string | undefined;
      for (let i = bodies.length - 2; i >= 0; i--) {
        const hop = bodies[i];
        if (!hop || !('patches' in hop)) continue;
        patches.push(...hop.patches);
        Object.assign(parameters, hop.parameters);
        identityOverride = hop.identity_override ?? identityOverride;
      }
      return {
        record: body,
        patches,
        ...(Object.keys(parameters).length > 0 ? { parameters } : {}),
        ...(identityOverride ? { identity_override: identityOverride } : {}),
      };
    }

    // kind deliver: 全文上書きの leaf で、base への連鎖を持たない (schemas/presets.ts の presetBodyDeliverSchema)。
    if ('options' in body) {
      return { record: body, patches: [] };
    }

    const { base } = body;
    const baseRow = await getPresetRow(db, base.recipe, base.kind, base.name, base.version);
    if (!baseRow) {
      throw conflict(`preset base missing: ${base.recipe}/${base.kind}/${base.name}@${base.version}`);
    }
    current = baseRow;
  }

  throw conflict(`preset base chain too deep (> ${MAX_RESOLVE_DEPTH}): ${row.recipe}/${row.kind}/${row.name}@${row.version}`);
}

/** The JSON shape both GET /presets/{recipe}/{kind}/{name}/{version} and MCP get_preset return. */
export function serializeResolvedPreset(row: PresetRow, resolved: ResolvedPreset) {
  return { ...summarizePreset(row), ...resolved };
}

/** The `{kind, name, version}[]` pinned onto `payload.generation.presets`, if any (set by pinPresets at request-creation time). */
export function extractPins(payload: unknown): { kind: string; name: string; version: number }[] | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const generation = (payload as Record<string, unknown>).generation;
  if (!generation || typeof generation !== 'object') return undefined;
  const presets = (generation as Record<string, unknown>).presets;
  return Array.isArray(presets) ? (presets as { kind: string; name: string; version: number }[]) : undefined;
}

/**
 * deliver payload の `profile` を `options` に展開する (docs/worker-protocol-payload.md「deliver profile」)。
 * 明示された `options` の同名キーが profile の値に勝つ。未知の profile / generation は notFound を投げるので、
 * queued 行を作らせないよう createRequest より前に呼ぶこと。
 */
export async function applyDeliverProfile(db: D1Database, payload: JsonObject): Promise<JsonObject> {
  const profile = payload.profile;
  if (!isJsonObject(profile) || typeof profile.name !== 'string') return payload;

  const generationId = payload.generation_id;
  if (typeof generationId !== 'string') throw badRequest('profile requires a generation_id');

  const generation = await getGenerationByIdOrShortId(db, generationId);
  if (!generation) throw notFound('generation');
  const owner = generation.request_id
    ? await db.prepare('SELECT recipe FROM requests WHERE id = ?').bind(generation.request_id).first<{ recipe: string | null }>()
    : null;
  if (!owner?.recipe) throw notFound('deliver profile');

  const version = typeof profile.version === 'number' ? profile.version : undefined;
  const row = await getPresetRow(db, owner.recipe, 'deliver', profile.name, version);
  if (!row) throw notFound('deliver profile');

  const body = parseOrThrow(presetBodyDeliverSchema, JSON.parse(row.body_json));
  const requestOptions = isJsonObject(payload.options) ? payload.options : {};

  return {
    ...payload,
    options: { ...body.options, ...requestOptions },
    profile: { name: profile.name, version: row.version },
  };
}

/** A `deliver` Preset's body, with its options inlined for the DeliverSection profile buttons. */
export interface DeliverProfileSummary {
  name: string;
  version: number;
  options: JsonObject;
}

/** Latest active `deliver` Presets for `recipe` — one query (same latest-per-name window as listPresets) rather than listPresets + a getPresetRow per name, since a recipe can carry many profiles. */
export async function listDeliverProfiles(db: D1Database, recipe: string): Promise<DeliverProfileSummary[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM (
         SELECT *, ROW_NUMBER() OVER (PARTITION BY name ORDER BY version DESC) AS rn
         FROM presets WHERE recipe = ? AND kind = 'deliver' AND status = 'active'
       ) WHERE rn = 1
       ORDER BY name`,
    )
    .bind(recipe)
    .all<PresetRow>();

  return (results ?? []).map((row) => {
    const body = parseOrThrow(presetBodyDeliverSchema, JSON.parse(row.body_json));
    return { name: row.name, version: row.version, options: body.options as JsonObject };
  });
}
