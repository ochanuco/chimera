// REST (src/routes/catalogs.ts) と MCP tools `list_catalog`/`get_pose` の両方がここを呼ぶ。recipe_ref ごとに最新の1件だけ保持する。

import { nowIso } from './db';
import {
  PREVIEW_ASPECTS,
  offloadImages,
  referencedImageKeys,
  removeUnreferencedImages,
  storeImages,
  type PreviewAspect,
} from './catalog-images';
import type { RecipeCatalogDoc } from '../schemas/catalogs';
import type { RecipeCatalogRow } from '../types';

function extractNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const names: string[] = [];
  for (const item of value) {
    if (typeof item === 'string') {
      names.push(item);
    } else if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).name === 'string') {
      names.push((item as Record<string, unknown>).name as string);
    }
  }
  return names;
}

export async function putCatalog(
  db: D1Database,
  bucket: R2Bucket,
  recipeRef: string,
  doc: RecipeCatalogDoc,
): Promise<RecipeCatalogRow> {
  const offloaded = await offloadImages(doc);
  const now = nowIso();
  const existing = await db
    .prepare('SELECT published_at, catalog_json FROM recipe_catalogs WHERE recipe_ref = ?')
    .bind(recipeRef)
    .first<{ published_at: string; catalog_json: string }>();
  const publishedAt = existing?.published_at ?? now;
  const previous = existing ? referencedImageKeys(JSON.parse(existing.catalog_json) as RecipeCatalogDoc) : new Set<string>();
  // 行が存在しない object を指さないよう、R2 が先。
  await storeImages(bucket, offloaded.images, previous);

  await db
    .prepare(
      `INSERT INTO recipe_catalogs (recipe_ref, catalog_json, git_commit, git_branch, published_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (recipe_ref) DO UPDATE SET
         catalog_json = excluded.catalog_json,
         git_commit = excluded.git_commit,
         git_branch = excluded.git_branch,
         updated_at = excluded.updated_at`,
    )
    .bind(recipeRef, JSON.stringify(offloaded.doc), doc.git_commit ?? null, doc.git_branch ?? null, publishedAt, now)
    .run();

  try {
    for (const key of offloaded.images.keys()) previous.delete(key);
    await removeUnreferencedImages(db, bucket, previous);
  } catch (err) {
    console.error('catalog image cleanup failed', err);
  }

  const row = await db.prepare('SELECT * FROM recipe_catalogs WHERE recipe_ref = ?').bind(recipeRef).first<RecipeCatalogRow>();
  return row!;
}

export interface CatalogWithDoc {
  row: RecipeCatalogRow;
  doc: RecipeCatalogDoc;
}

export async function getCatalog(db: D1Database, recipeRef: string): Promise<CatalogWithDoc | null> {
  const row = await db.prepare('SELECT * FROM recipe_catalogs WHERE recipe_ref = ?').bind(recipeRef).first<RecipeCatalogRow>();
  if (!row) return null;
  return { row, doc: JSON.parse(row.catalog_json) as RecipeCatalogDoc };
}

export interface CatalogListItem extends ReturnType<typeof summarizeCatalog> {
  recipe_ref: string;
  published_at: string;
  updated_at: string;
}

/** Every published catalog as its prompt-free summary, plus when it was first published and last replaced. */
export async function listCatalogs(db: D1Database): Promise<CatalogListItem[]> {
  const { results } = await db
    .prepare('SELECT * FROM recipe_catalogs ORDER BY recipe_ref ASC')
    .all<RecipeCatalogRow>();

  return (results ?? []).map((r) => ({
    recipe_ref: r.recipe_ref,
    published_at: r.published_at,
    updated_at: r.updated_at,
    ...summarizeCatalog(JSON.parse(r.catalog_json) as RecipeCatalogDoc),
  }));
}

/**
 * Recipe names, pose/costume/expression NAMES, prompt part names, bare `identity_tags`,
 * `parameters`, `patches` vocabulary and git info — no prompt bodies. What `list_catalog` and the
 * PUT response return; `get_pose` returns the full pose record via `findCatalogPose` instead.
 */
/** The recipe's pose-less base: its name, canvas and the parts it leaves blank for a free prompt. */
function summarizeBasePose(value: unknown): Record<string, unknown> | null {
  const base = plainObject(value);
  if (!base || typeof base.name !== 'string') return null;
  const parts = Array.isArray(base.parts) ? base.parts : [];
  const blankParts = parts
    .map((part) => plainObject(part))
    .filter((part) => part && typeof part.name === 'string' && part.text === '')
    .map((part) => part!.name as string);
  return { name: base.name, canvas: base.canvas ?? null, blank_parts: blankParts };
}

export function summarizeCatalog(doc: RecipeCatalogDoc) {
  const recipes = doc.recipes.map((recipe) => {
    const r = recipe as Record<string, unknown>;
    const summary: Record<string, unknown> = { name: r.name, poses: extractNames(r.poses) };
    if ('costumes' in r) summary.costumes = extractNames(r.costumes);
    if ('expressions' in r) summary.expressions = extractNames(r.expressions);
    if ('parts' in r) summary.parts = r.parts;
    if ('identity_tags' in r) summary.identity_tags = r.identity_tags;
    const base = summarizeBasePose(r.base_pose);
    if (base) summary.base_pose = base;
    if ('parameters' in r) summary.parameters = r.parameters;
    for (const key of ['angles', 'angle_labels', 'framings', 'framing_labels']) {
      if (key in r) summary[key] = r[key];
    }
    // dials: {redraw?, deliver?, repair?, patches?} の word -> number map。chimera は表示にしか使わず、
    // word の実在確認や number への解決は worker が行う (docs/worker-protocol-payload.md「deliver profile」)。
    if ('qualities' in r) summary.qualities = r.qualities;
    if ('quality_labels' in r) summary.quality_labels = r.quality_labels;
    if ('dials' in r) summary.dials = r.dials;
    if ('deliver' in r) summary.deliver = stripBackdropThumbnails(r.deliver);
    if ('redraw' in r) summary.redraw = r.redraw;
    if ('trail' in r) summary.trail = r.trail;
    return summary;
  });
  const backdrops = findBackdrops(doc);
  return {
    recipes,
    patches: doc.patches,
    ...('dof' in doc ? { dof: (doc as { dof?: unknown }).dof } : {}),
    ...('lens' in doc ? { lens: (doc as { lens?: unknown }).lens } : {}),
    ...('saturation' in doc ? { saturation: (doc as { saturation?: unknown }).saturation } : {}),
    ...('photo' in doc ? { photo: (doc as { photo?: unknown }).photo } : {}),
    ...('trail' in doc ? { trail: (doc as { trail?: unknown }).trail } : {}),
    git_commit: doc.git_commit ?? null,
    git_branch: doc.git_branch ?? null,
    generated_at: doc.generated_at ?? null,
    // 画像と R2 の参照は summary に出さない (PUT 応答 / GET 一覧 / MCP list_catalog 共通)。
    ...(backdrops.length > 0 ? { backdrops: backdrops.map(summarizeBackdrop) } : {}),
  };
}

export interface CatalogBackdrop {
  name: string;
  label: string;
  /** data URI か `r2:` の参照。previews も同じ。 */
  thumbnail: string;
  /** 夜の柄（`<pattern>-night`）。「ランダム」はこれを選ばない。 */
  night: boolean;
  /** `deliver.backdrop_sets` の name。 */
  set: string | null;
  /** 枠の紙の色を省略した stage で worker が使う色。 */
  paper: string | null;
  previews: Partial<Record<PreviewAspect, string>> | null;
}

function summarizeBackdrop({ name, label, night, set, paper }: CatalogBackdrop) {
  return { name, label, night, ...(set ? { set } : {}), ...(paper ? { paper } : {}) };
}

function stripBackdropThumbnails(deliver: unknown): unknown {
  const block = plainObject(deliver);
  if (!block || !Array.isArray(block.backdrops)) return deliver;
  return { ...block, backdrops: parseBackdrops(block.backdrops).map(summarizeBackdrop) };
}

/**
 * パターン背景の一覧 (サムネイル付き)。`recipe` を渡すとその recipe の `deliver.backdrops` (背景色が recipe ごと) を返し、
 * それが無い旧カタログでは top-level `backdrops` に戻る。どちらも無ければ空配列。
 */
export function findBackdrops(doc: RecipeCatalogDoc, recipe?: string | null): CatalogBackdrop[] {
  if (recipe) {
    const own = parseBackdrops(plainObject(findRecipe(doc, recipe)?.deliver)?.backdrops);
    if (own.length > 0) return own;
  }
  return parseBackdrops((doc as { backdrops?: unknown }).backdrops);
}

function parseBackdrops(raw: unknown): CatalogBackdrop[] {
  if (!Array.isArray(raw)) return [];
  const result: CatalogBackdrop[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const { name, label, thumbnail, night, set, paper, previews } = item as Record<string, unknown>;
    if (typeof name === 'string' && typeof label === 'string' && typeof thumbnail === 'string') {
      result.push({
        name,
        label,
        thumbnail,
        night: night === true,
        set: typeof set === 'string' ? set : null,
        paper: hexColor(paper),
        previews: parsePreviews(previews),
      });
    }
  }
  return result;
}

function hexColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : null;
}

function parsePreviews(raw: unknown): CatalogBackdrop['previews'] {
  const entry = plainObject(raw);
  if (!entry) return null;
  const found = PREVIEW_ASPECTS.flatMap((aspect) => (typeof entry[aspect] === 'string' ? [[aspect, entry[aspect] as string] as const] : []));
  return found.length > 0 ? Object.fromEntries(found) : null;
}

export interface BackdropSet {
  name: string;
  label: string;
  lines: { line: string; rim: string }[];
  papers: string[];
}

/** `recipes[].deliver.backdrop_sets` (表示順)。無いカタログは空配列。 */
export function findBackdropSets(doc: RecipeCatalogDoc, recipe: string | null): BackdropSet[] {
  const raw = recipe ? plainObject(findRecipe(doc, recipe)?.deliver)?.backdrop_sets : null;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const entry = plainObject(item);
    if (!entry || typeof entry.name !== 'string' || typeof entry.label !== 'string') return [];
    const lines = (Array.isArray(entry.lines) ? entry.lines : []).flatMap((pair) => {
      const line = hexColor(plainObject(pair)?.line);
      const rim = hexColor(plainObject(pair)?.rim);
      return line && rim ? [{ line, rim }] : [];
    });
    const papers = (Array.isArray(entry.papers) ? entry.papers : []).flatMap((value) => hexColor(value) ?? []);
    return [{ name: entry.name, label: entry.label, lines, papers }];
  });
}

export interface StageFrameDefaults {
  sides: Record<string, string> | null;
  line: { color?: string; width?: number; pattern?: string } | null;
  rim: { color?: string; width?: number } | null;
  paper: string | null;
  /** `stage.frame.expand`: 全辺共通の boolean か、辺ごとの boolean。 */
  expand: boolean | Record<string, boolean> | null;
}

/**
 * Top-level `stage.frame` (chagama が埋める frame の既定値)。`recipe` を渡すと、その recipe の `stage.frame` の line / rim
 * (枠の色が recipe ごと) を上に重ねる。枠エディタの初期値にだけ使い、request には埋めない。セクションが無ければ null。
 */
export function findStageFrameDefaults(doc: RecipeCatalogDoc, recipe?: string | null): StageFrameDefaults | null {
  const shared = plainObject(plainObject((doc as { stage?: unknown }).stage)?.frame);
  if (!shared) return null;
  const own = recipe ? plainObject(plainObject(findRecipe(doc, recipe)?.stage)?.frame) : null;
  const band = (key: 'line' | 'rim') => {
    const base = plainObject(shared[key]);
    const over = plainObject(own?.[key]);
    return base && over ? { ...base, ...over } : (over ?? shared[key]);
  };
  const frame: Record<string, unknown> = { ...shared, line: band('line'), rim: band('rim') };
  const stroke = (value: unknown) => {
    const entry = plainObject(value);
    return entry ? { color: typeof entry.color === 'string' ? entry.color : undefined, width: typeof entry.width === 'number' ? entry.width : undefined } : null;
  };
  return {
    sides: plainObject(frame.sides) as Record<string, string> | null,
    line: (() => {
      const line = stroke(frame.line);
      const pattern = plainObject(frame.line)?.pattern;
      return line && typeof pattern === 'string' ? { ...line, pattern } : line;
    })(),
    rim: stroke(frame.rim),
    paper: typeof frame.paper === 'string' ? frame.paper : null,
    expand: typeof frame.expand === 'boolean' ? frame.expand : (plainObject(frame.expand) as Record<string, boolean> | null),
  };
}

function findRecipe(doc: RecipeCatalogDoc, recipeName: string): Record<string, unknown> | null {
  const recipe = doc.recipes.find((r) => (r as { name: string }).name === recipeName);
  return recipe ? (recipe as Record<string, unknown>) : null;
}

function plainObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function findDials(doc: RecipeCatalogDoc, recipeName: string, scope: string): Record<string, Record<string, number>> | null {
  const dials = plainObject(plainObject(findRecipe(doc, recipeName)?.dials)?.[scope]);
  return dials as Record<string, Record<string, number>> | null;
}

/** `recipes[].dials.deliver` for one recipe name — the word -> number map DeliverFields renders as buttons. null when the catalog, recipe, or its dials.deliver are absent. */
export function findDeliverDials(doc: RecipeCatalogDoc, recipeName: string): Record<string, Record<string, number>> | null {
  return findDials(doc, recipeName, 'deliver');
}

export interface ModelChoice {
  /** `generation.parameters.quality` の値。 */
  name: string;
  label: string;
}

/** recipe が下書きに使えるモデル (`recipes[].quality_labels`)。無ければ空配列。 */
export function findModelChoices(doc: RecipeCatalogDoc, recipeName: string): ModelChoice[] {
  const labels = plainObject(findRecipe(doc, recipeName)?.quality_labels) ?? {};
  return Object.entries(labels).flatMap(([name, label]) => (typeof label === 'string' ? [{ name, label }] : []));
}

/** モデルに付属する LoRA のファイル名 (`recipes[].model_loras`)。画風の LoRA は含まない。 */
export function findModelLoras(doc: RecipeCatalogDoc, recipeName: string): string[] {
  const names = findRecipe(doc, recipeName)?.model_loras;
  return Array.isArray(names) ? names.filter((name): name is string => typeof name === 'string') : [];
}

export type DeliverDefaults = Record<string, unknown>;

/** `recipes[].deliver.defaults` for one recipe name — the booleans DeliverFields presets its checkboxes from. null when the catalog, recipe, or its deliver.defaults are absent. */
export function findDeliverDefaults(doc: RecipeCatalogDoc, recipeName: string): DeliverDefaults | null {
  return plainObject(plainObject(findRecipe(doc, recipeName)?.deliver)?.defaults);
}

export interface MatteChoice {
  choices: string[];
  value: string;
}

/** `recipes[].deliver.matte` and its default. null when the catalog has none, or the default is not one of them. */
export function findMatte(doc: RecipeCatalogDoc, recipeName: string): MatteChoice | null {
  const listed = plainObject(findRecipe(doc, recipeName)?.deliver)?.matte;
  const choices = Array.isArray(listed) ? listed.filter((name): name is string => typeof name === 'string') : [];
  const value = findDeliverDefaults(doc, recipeName)?.matte;
  return typeof value === 'string' && choices.includes(value) ? { choices, value } : null;
}

export interface WhiteBand {
  color: string;
  width: number;
}

/** `recipes[].deliver.white_band`: the thin band a transparent figure can wear. null when the catalog has none. */
export function findWhiteBand(doc: RecipeCatalogDoc, recipeName: string): WhiteBand | null {
  const band = plainObject(plainObject(findRecipe(doc, recipeName)?.deliver)?.white_band);
  return typeof band?.color === 'string' && typeof band.width === 'number' ? { color: band.color, width: band.width } : null;
}

export interface OutlineChoices {
  /** The recipe's own rows, innermost first; the last one is the outer band the colour applies to. */
  rows: { color: string; width: number }[];
  colors: { name: string; label: string; color: string }[];
  shadowLengths: number[];
  shadowDefault: number;
}

export const OUTLINE_STYLE_LABELS = { extruded: '立体', stitch: '縫い目', double: '二重線', flat: '平ら' } as const;
export type OutlineStyle = keyof typeof OUTLINE_STYLE_LABELS;

/** `recipes[].deliver.outline_style`: the styles the worker draws, in display order. */
export function findOutlineStyles(doc: RecipeCatalogDoc | null, recipeName: string | null): OutlineStyle[] {
  const listed = doc && recipeName ? plainObject(findRecipe(doc, recipeName)?.deliver)?.outline_style : null;
  const offered = Array.isArray(listed) ? listed : ['extruded', 'flat'];
  return (Object.keys(OUTLINE_STYLE_LABELS) as OutlineStyle[]).filter((style) => offered.includes(style));
}

/** What the outline editor can adjust: `deliver.outline_colors` and `deliver.shadow_length`. null when the catalog lacks either. */
export function findOutlineChoices(doc: RecipeCatalogDoc, recipeName: string): OutlineChoices | null {
  const deliver = plainObject(findRecipe(doc, recipeName)?.deliver);
  const list = (value: unknown): Record<string, unknown>[] =>
    Array.isArray(value) ? value.map(plainObject).filter((v): v is Record<string, unknown> => v !== null) : [];
  const hex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const rows = list(plainObject(deliver?.outlines)?.default).flatMap(({ color, width }) =>
    hex(color) && typeof width === 'number' ? [{ color: color.toLowerCase(), width }] : [],
  );
  const colors = list(deliver?.outline_colors).flatMap(({ name, label, color }) =>
    typeof name === 'string' && typeof label === 'string' && hex(color) ? [{ name, label, color: color.toLowerCase() }] : [],
  );
  const shadowLengths = Array.isArray(deliver?.shadow_length) ? deliver.shadow_length.filter((v): v is number => typeof v === 'number') : [];
  const shadowDefault = findDeliverDefaults(doc, recipeName)?.shadow_length;
  if (rows.length === 0 || colors.length === 0 || typeof shadowDefault !== 'number' || !shadowLengths.includes(shadowDefault)) return null;
  return { rows, colors, shadowLengths, shadowDefault };
}

export type RedrawDefaults = Record<string, Record<string, unknown>>;

/** `recipes[].redraw.defaults` for one recipe name — per-method initial values (`hires`: hires_denoise). null when absent. */
export function findRedrawDefaults(doc: RecipeCatalogDoc, recipeName: string): RedrawDefaults | null {
  const defaults = plainObject(plainObject(findRecipe(doc, recipeName)?.redraw)?.defaults);
  if (!defaults) return null;
  const result: RedrawDefaults = {};
  for (const [method, value] of Object.entries(defaults)) {
    const fields = plainObject(value);
    if (fields) result[method] = fields;
  }
  return result;
}

/** `recipes[].deliver.backdrop_color` for one recipe name — the solid-colour backdrop's initial value. null when absent or not `#RRGGBB`. */
export function findDeliverBackdropColor(doc: RecipeCatalogDoc, recipeName: string): string | null {
  const color = plainObject(findRecipe(doc, recipeName)?.deliver)?.backdrop_color;
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : null;
}

export interface DofChoice {
  values: string[];
  default: string;
}

export interface DofCatalog {
  min: number;
  max: number;
  default: number;
  stops: number[];
  /** `dof.scope`: which layers are blurred by default. Layers the catalog leaves out default to true. */
  scope: { figure: boolean; outline: boolean; backdrop: boolean };
  /** `dof.viewfinder`; null when absent or malformed (no "off" among values, or a default outside values). */
  viewfinder: DofChoice | null;
  /** `dof.focus`: the help text for choosing the focus point. null when absent. */
  focus: string | null;
  /** `dof.guide_radius_per_f`: radius of the in-focus guide circle as a fraction of the long side, per unit of F. null when absent or not a positive number. */
  guideRadiusPerF: number | null;
  /** `dof.photo.focal_length`: the lenses a photo-set picture can be shot through. null when absent or malformed. */
  focalLength: DofChoice | null;
}

function parseDofChoice(raw: unknown, required: string): DofChoice | null {
  const choice = raw as { values?: unknown; default?: unknown } | null | undefined;
  if (!choice || typeof choice !== 'object') return null;
  const { values } = choice;
  if (!Array.isArray(values) || !values.every((v) => typeof v === 'string') || !values.includes(required)) return null;
  if (typeof choice.default !== 'string' || !values.includes(choice.default)) return null;
  return { values: values as string[], default: choice.default };
}

function parseFocalLength(choice: unknown): DofChoice | null {
  const entry = plainObject(choice);
  const values = entry?.values;
  if (!Array.isArray(values) || values.length === 0 || !values.every((v) => typeof v === 'string')) return null;
  if (typeof entry?.default !== 'string' || !values.includes(entry.default)) return null;
  return { values: values as string[], default: entry.default };
}

/** Top-level `dof` section (schema_version 3) — the F-number range and stops, scope defaults, viewfinder choices and focus text of the `dof` request kind. null when the section or its f_number is absent or malformed. */
export function findDof(doc: RecipeCatalogDoc): DofCatalog | null {
  const dof = plainObject((doc as { dof?: unknown }).dof);
  const f = dof?.f_number as { min?: unknown; max?: unknown; default?: unknown; stops?: unknown } | null | undefined;
  if (!dof || !f || typeof f !== 'object') return null;
  const { min, max, stops } = f;
  if (typeof min !== 'number' || typeof max !== 'number' || typeof f.default !== 'number') return null;
  if (!Array.isArray(stops) || stops.length === 0 || !stops.every((s) => typeof s === 'number')) return null;
  const scope = plainObject(dof.scope);
  const layer = (name: string): boolean => (typeof scope?.[name] === 'boolean' ? (scope[name] as boolean) : true);
  const guide = dof.guide_radius_per_f;
  return {
    min,
    max,
    default: f.default,
    stops: stops as number[],
    scope: { figure: layer('figure'), outline: layer('outline'), backdrop: layer('backdrop') },
    viewfinder: parseDofChoice(dof.viewfinder, 'off'),
    focus: typeof dof.focus === 'string' ? dof.focus : null,
    guideRadiusPerF: typeof guide === 'number' && Number.isFinite(guide) && guide > 0 ? guide : null,
    focalLength: parseFocalLength(plainObject(dof.photo)?.focal_length),
  };
}

/** Looks up a single pose record (full body, prompts included) by recipe name + pose name. Either miss returns null. */
export function findCatalogPose(doc: RecipeCatalogDoc, recipeName: string, poseName: string): unknown | null {
  const recipe = doc.recipes.find((r) => (r as { name: string }).name === recipeName);
  if (!recipe) return null;
  const poses = (recipe as { poses?: unknown }).poses;
  if (!Array.isArray(poses)) return null;
  for (const pose of poses) {
    if (typeof pose === 'string' && pose === poseName) return pose;
    if (pose && typeof pose === 'object' && (pose as Record<string, unknown>).name === poseName) return pose;
  }
  const base = plainObject((recipe as { base_pose?: unknown }).base_pose);
  return base && base.name === poseName ? base : null;
}

/** Top-level `saturation.strength` — the default blend of the `saturation` request kind. null when absent or outside 0..1. */
export function findSaturation(doc: RecipeCatalogDoc): { strength: number } | null {
  const strength = plainObject(plainObject((doc as { saturation?: unknown }).saturation)?.strength)?.default;
  return typeof strength === 'number' && strength >= 0 && strength <= 1 ? { strength } : null;
}

export interface TrailTemplate {
  name: string;
  label: string;
  points: [number, number][];
  front: boolean[];
}

export interface TrailCatalog {
  templates: TrailTemplate[];
  defaultTemplate: string;
  width: { min: number; max: number; default: number };
  pointRange: [number, number];
}

function parseTrailTemplate(raw: unknown): TrailTemplate | null {
  const entry = plainObject(raw);
  if (!entry || typeof entry.name !== 'string' || typeof entry.label !== 'string') return null;
  const { points, front } = entry;
  if (!Array.isArray(points) || points.length !== 4) return null;
  if (!points.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && Number.isFinite(v)))) return null;
  if (!Array.isArray(front) || front.length !== 4 || !front.every((f) => typeof f === 'boolean')) return null;
  return { name: entry.name, label: entry.label, points: points as [number, number][], front: front as boolean[] };
}

/** Top-level `trail` — the templates and ranges of the `trail` request kind. null when absent or without a usable template. */
export function findTrail(doc: RecipeCatalogDoc): TrailCatalog | null {
  const trail = plainObject((doc as { trail?: unknown }).trail);
  if (!trail || !Array.isArray(trail.templates)) return null;
  const templates = trail.templates.map(parseTrailTemplate).filter((t): t is TrailTemplate => t !== null);
  if (templates.length === 0) return null;
  const named = typeof trail.default_template === 'string' && templates.some((t) => t.name === trail.default_template);
  const width = plainObject(trail.width);
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const range = trail.point_range;
  const pointRange: [number, number] =
    Array.isArray(range) && range.length === 2 && range.every((v) => typeof v === 'number') ? [range[0] as number, range[1] as number] : [-1, 2];
  return {
    templates,
    defaultTemplate: named ? (trail.default_template as string) : templates[0]!.name,
    width: { min: num(width?.min, 1), max: num(width?.max, 15), default: num(width?.default, 5) },
    pointRange,
  };
}

/** `recipes[].trail.color` — the recipe's default trail colour. null when absent or not #rrggbb. */
export function findTrailColor(doc: RecipeCatalogDoc, recipeName: string): string | null {
  const color = plainObject(findRecipe(doc, recipeName)?.trail)?.color;
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : null;
}
