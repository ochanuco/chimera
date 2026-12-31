// catalog の背景画像は R2 に内容アドレスで置き、catalog_json には参照だけを残す (docs/api-preset.md「Recipe Catalog」)。

import { badRequest } from './errors';
import type { RecipeCatalogDoc } from '../schemas/catalogs';

export const CATALOG_IMAGE_PREFIX = 'catalog-images/';
export const PREVIEW_ASPECTS = ['portrait', 'square', 'landscape'] as const;
export type PreviewAspect = (typeof PREVIEW_ASPECTS)[number];
export type CatalogImageType = 'png' | 'webp';

// 配信と削除はこの形の参照だけを辿る。任意の R2 key を読ませない・消させないため。
const REF_RE = /^r2:(catalog-images\/[0-9a-f]{64}\.(?:png|webp))$/;
const DATA_URI_RE = /^data:image\/(png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
// Worker が同時に開ける接続の上限。
const PUT_CONCURRENCY = 6;
const DELETE_BATCH = 1000;

export function catalogImageKey(value: unknown): string | null {
  return typeof value === 'string' ? (REF_RE.exec(value)?.[1] ?? null) : null;
}

function hasSignature(bytes: Uint8Array, type: CatalogImageType): boolean {
  const at = (offset: number, expected: number[]) => expected.every((b, i) => bytes[offset + i] === b);
  return type === 'png' ? at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) : at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50]);
}

/** `data:image/<type>;base64,...` を bytes にする。型が違う・base64 が壊れている・中身の先頭がその形式でなければ null。 */
export function decodeImageDataUri(value: string, type: CatalogImageType): Uint8Array | null {
  const match = DATA_URI_RE.exec(value);
  if (!match || match[1] !== type) return null;
  let binary: string;
  try {
    binary = atob(match[2]!);
  } catch {
    return null;
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return hasSignature(bytes, type) ? bytes : null;
}

type Entry = Record<string, unknown>;

function plainObject(value: unknown): Entry | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Entry) : null;
}

interface ImageSlot {
  value: unknown;
  type: CatalogImageType;
  /** エラーに載せる位置。 */
  path: string;
  recipe: string | null;
  name: unknown;
  /** null は thumbnail。 */
  preview: string | null;
}

/** 背景画像の欄 (thumbnail と previews の各値) を `replace` の返り値に差し替えた写しを作る。欄が無い (undefined / null) ものは触らない。 */
function mapImages(doc: RecipeCatalogDoc, replace: (slot: ImageSlot) => unknown): RecipeCatalogDoc {
  const list = (raw: unknown[], recipe: string | null, path: string): unknown[] =>
    raw.map((item, i) => {
      const entry = plainObject(item);
      if (!entry) return item;
      const next: Entry = { ...entry };
      const at = `${path}.${i}`;
      if (entry.thumbnail !== undefined && entry.thumbnail !== null) {
        next.thumbnail = replace({ value: entry.thumbnail, type: 'png', path: `${at}.thumbnail`, recipe, name: entry.name, preview: null });
      }
      if (entry.previews !== undefined && entry.previews !== null) {
        const previews = plainObject(entry.previews);
        if (!previews) throw badRequest(`${at}.previews must be an object`);
        next.previews = Object.fromEntries(
          Object.entries(previews).map(([key, value]) => [
            key,
            value === null ? value : replace({ value, type: 'webp', path: `${at}.previews.${key}`, recipe, name: entry.name, preview: key }),
          ]),
        );
      }
      return next;
    });

  const recipes = doc.recipes.map((recipe, i) => {
    const deliver = plainObject((recipe as Entry).deliver);
    if (!deliver || !Array.isArray(deliver.backdrops)) return recipe;
    return { ...recipe, deliver: { ...deliver, backdrops: list(deliver.backdrops, recipe.name, `recipes.${i}.deliver.backdrops`) } };
  });
  const top = (doc as { backdrops?: unknown }).backdrops;
  return { ...doc, recipes, ...(Array.isArray(top) ? { backdrops: list(top, null, 'backdrops') } : {}) };
}

export function referencedImageKeys(doc: RecipeCatalogDoc): Set<string> {
  const keys = new Set<string>();
  mapImages(doc, ({ value }) => {
    const key = catalogImageKey(value);
    if (key) keys.add(key);
    return value;
  });
  return keys;
}

export interface OffloadedCatalog {
  /** 画像の欄が `r2:<key>` になった写し。 */
  doc: RecipeCatalogDoc;
  images: Map<string, { bytes: Uint8Array; contentType: string }>;
}

/** すべての画像を検査して key を決める。1 つでも壊れていれば何も書く前に 400。 */
export async function offloadImages(doc: RecipeCatalogDoc): Promise<OffloadedCatalog> {
  const unique = new Map<string, { bytes: Uint8Array; type: CatalogImageType }>();
  mapImages(doc, ({ value, type, path }) => {
    const known = typeof value === 'string' ? unique.get(value) : undefined;
    if (known && known.type === type) return value;
    const bytes = typeof value === 'string' ? decodeImageDataUri(value, type) : null;
    if (!bytes) throw badRequest(`${path} must be a data:image/${type};base64 image`);
    unique.set(value as string, { bytes, type });
    return value;
  });

  const images: OffloadedCatalog['images'] = new Map();
  const refs = new Map<string, string>();
  for (const [value, { bytes, type }] of unique) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const key = `${CATALOG_IMAGE_PREFIX}${Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')}.${type}`;
    images.set(key, { bytes, contentType: `image/${type}` });
    refs.set(value, `r2:${key}`);
  }
  return { doc: mapImages(doc, ({ value }) => refs.get(value as string)), images };
}

export async function storeImages(bucket: R2Bucket, images: OffloadedCatalog['images'], stored: Set<string>): Promise<void> {
  const queue = [...images].filter(([key]) => !stored.has(key));
  const worker = async () => {
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [key, { bytes, contentType }] = next;
      await bucket.put(key, bytes, { httpMetadata: { contentType } });
    }
  };
  await Promise.all(Array.from({ length: PUT_CONCURRENCY }, worker));
}

/** `candidates` のうち、保存されているどの catalog も参照しないものを消す。 */
export async function removeUnreferencedImages(db: D1Database, bucket: R2Bucket, candidates: Set<string>): Promise<void> {
  if (candidates.size === 0) return;
  const stale = new Set(candidates);
  const { results } = await db.prepare('SELECT catalog_json FROM recipe_catalogs').all<{ catalog_json: string }>();
  for (const row of results ?? []) {
    for (const key of referencedImageKeys(JSON.parse(row.catalog_json) as RecipeCatalogDoc)) stale.delete(key);
  }
  const keys = [...stale];
  for (let i = 0; i < keys.length; i += DELETE_BATCH) await bucket.delete(keys.slice(i, i + DELETE_BATCH));
}

/** 保存されている欄の値 (参照か、offload 前の data URI) を配信する body にする。 */
export async function readCatalogImage(bucket: R2Bucket, value: string, type: CatalogImageType): Promise<BodyInit | null> {
  const key = catalogImageKey(value);
  if (!key) return decodeImageDataUri(value, type);
  if (!key.endsWith(`.${type}`)) return null;
  return (await bucket.get(key))?.body ?? null;
}

function imagePath(recipeRef: string, catalogVersion: string | null, file: string, recipe: string | null): string {
  const params = new URLSearchParams();
  if (recipe) params.set('recipe', recipe);
  if (catalogVersion) params.set('v', catalogVersion);
  const q = params.size > 0 ? `?${params}` : '';
  return `/api/v1/catalogs/${encodeURIComponent(recipeRef)}/backdrops/${file}${q}`;
}

export function backdropThumbnailUrl(recipeRef: string, catalogVersion: string | null, name: string, recipe: string | null): string {
  return imagePath(recipeRef, catalogVersion, `${encodeURIComponent(name)}.png`, recipe);
}

export function backdropPreviewUrl(recipeRef: string, catalogVersion: string | null, name: string, aspect: PreviewAspect, recipe: string | null): string {
  return imagePath(recipeRef, catalogVersion, `${encodeURIComponent(name)}/${aspect}.webp`, recipe);
}

/** catalog 全体を返すときは、参照を配信ルートの URL に置き換える。data URI のまま保存された catalog はそのまま返る。 */
export function withImageUrls(doc: RecipeCatalogDoc, recipeRef: string, catalogVersion: string): RecipeCatalogDoc {
  return mapImages(doc, ({ value, name, preview, recipe }) => {
    if (!catalogImageKey(value) || typeof name !== 'string') return catalogImageKey(value) ? null : value;
    if (preview === null) return backdropThumbnailUrl(recipeRef, catalogVersion, name, recipe);
    const aspect = PREVIEW_ASPECTS.find((a) => a === preview);
    return aspect ? backdropPreviewUrl(recipeRef, catalogVersion, name, aspect, recipe) : null;
  });
}
