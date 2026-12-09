// Publication: 1回分の納品（Xへの投稿）(docs/domain-model.md#publication)。

import { nowIso } from './db';
import { uuidv7 } from './uuidv7';
import { notFound } from './errors';
import type { GenerationPublicationRow, PublicationCreatedBy } from '../types';

export function serializePublication(row: GenerationPublicationRow) {
  return {
    id: row.id,
    generation_id: row.generation_id,
    url: row.url,
    published_at: row.published_at,
    created_by: row.created_by,
    deleted: row.deleted === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** newest (published_at) first。 */
export async function listPublicationsForGeneration(
  db: D1Database,
  generationId: string,
): Promise<GenerationPublicationRow[]> {
  const { results } = await db
    .prepare('SELECT * FROM generation_publications WHERE generation_id = ? ORDER BY published_at DESC, id DESC')
    .bind(generationId)
    .all<GenerationPublicationRow>();
  return results ?? [];
}

export interface CreatePublicationInput {
  url?: string | null;
  publishedAt?: string;
  createdBy: PublicationCreatedBy;
  idempotencyKey?: string;
}

/** Creates one Publication row. idempotencyKey が指定され既存行と一致すれば作成済みの行をそのまま返す（再送は200相当）。 */
export async function createPublication(
  db: D1Database,
  generationId: string,
  input: CreatePublicationInput,
): Promise<{ row: GenerationPublicationRow; created: boolean }> {
  if (input.idempotencyKey) {
    const replayed = await db
      .prepare('SELECT * FROM generation_publications WHERE idempotency_key = ?')
      .bind(input.idempotencyKey)
      .first<GenerationPublicationRow>();
    if (replayed) return { row: replayed, created: false };
  }

  const now = nowIso();
  const row: GenerationPublicationRow = {
    id: uuidv7(),
    generation_id: generationId,
    url: input.url ?? null,
    published_at: input.publishedAt ?? now,
    created_by: input.createdBy,
    idempotency_key: input.idempotencyKey ?? null,
    deleted: 0,
    created_at: now,
    updated_at: now,
  };

  try {
    await db
      .prepare(
        `INSERT INTO generation_publications (id, generation_id, url, published_at, created_by, idempotency_key, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        row.id,
        row.generation_id,
        row.url,
        row.published_at,
        row.created_by,
        row.idempotency_key,
        row.created_at,
        row.updated_at,
      )
      .run();
  } catch (err) {
    if (!input.idempotencyKey) throw err;
    // 並行リクエストが同じ idempotency_key で先着した場合のフォールバック。
    const raced = await db
      .prepare('SELECT * FROM generation_publications WHERE idempotency_key = ?')
      .bind(input.idempotencyKey)
      .first<GenerationPublicationRow>();
    if (!raced) throw err;
    return { row: raced, created: false };
  }

  return { row, created: true };
}

export async function getPublicationOr404(db: D1Database, id: string): Promise<GenerationPublicationRow> {
  const row = await db.prepare('SELECT * FROM generation_publications WHERE id = ?').bind(id).first<GenerationPublicationRow>();
  if (!row) throw notFound('publication');
  return row;
}

/** 省略したキーは今の値のまま残す。 */
export async function updatePublication(
  db: D1Database,
  id: string,
  patch: { url?: string | null; deleted?: boolean },
): Promise<GenerationPublicationRow> {
  const sets: string[] = [];
  const binds: (string | number | null)[] = [];
  if (patch.url !== undefined) {
    sets.push('url = ?');
    binds.push(patch.url);
  }
  if (patch.deleted !== undefined) {
    sets.push('deleted = ?');
    binds.push(patch.deleted ? 1 : 0);
  }
  sets.push('updated_at = ?');
  binds.push(nowIso());
  await db
    .prepare(`UPDATE generation_publications SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...binds, id)
    .run();
  return getPublicationOr404(db, id);
}

export async function deletePublication(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM generation_publications WHERE id = ?').bind(id).run();
}
