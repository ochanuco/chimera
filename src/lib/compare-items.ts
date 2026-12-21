// /compare の、Generation 行 -> CompareItem の組み立て。

import { MAX_GENERATION_IDS, queryGenerations } from './generations';
import { parseJsonArray } from './preset-references';
import { renderFactsForJob } from './render-facts';
import type { GenerationCardData } from '../ui/components/GenerationCard';
import type { CompareItem, CompareSemantic } from '../ui/pages/Compare';
import type { ComfyJobRow, GenerationRow } from '../types';

/** Parses a Generation's semantic_json into CompareSemantic; NULL or unparseable JSON is treated as "not analyzed". */
function parseCompareSemantic(row: GenerationRow): CompareSemantic | null {
  if (!row.semantic_json) return null;
  try {
    const parsed = JSON.parse(row.semantic_json) as {
      core?: Partial<CompareSemantic['core']>;
      strengths?: string[];
      defects?: string[];
      attributes?: Record<string, unknown>;
    };
    return {
      summary: row.summary,
      core: {
        pose: parsed.core?.pose ?? null,
        expression: parsed.core?.expression ?? null,
        outfit: parsed.core?.outfit ?? null,
        style: parsed.core?.style ?? null,
        composition: parsed.core?.composition ?? null,
      },
      strengths: parsed.strengths ?? [],
      defects: parsed.defects ?? [],
      attributes: parsed.attributes ?? {},
    };
  } catch {
    return null;
  }
}

/** rows と同じ順の CompareItem。カード用の項目は Gallery/Bookmarks と同じ queryGenerations から取る (docs/ui-compare.md「Compare」)。 */
export async function buildCompareItems(db: D1Database, rows: GenerationRow[], origin: string): Promise<CompareItem[]> {
  if (rows.length === 0) return [];

  const requestIds = Array.from(new Set(rows.map((row) => row.request_id).filter((id): id is string => id !== null)));
  const requestChangesById = new Map<string, { raw_instruction: string | null; patches_json: string | null }>();
  if (requestIds.length > 0) {
    const placeholders = requestIds.map(() => '?').join(', ');
    const { results } = await db
      .prepare(`SELECT id, raw_instruction, patches_json FROM requests WHERE id IN (${placeholders})`)
      .bind(...requestIds)
      .all<{ id: string; raw_instruction: string | null; patches_json: string | null }>();
    for (const r of results ?? []) requestChangesById.set(r.id, r);
  }

  const jobIds = Array.from(new Set(rows.map((row) => row.comfy_job_id)));
  const jobsById = new Map<string, ComfyJobRow>();
  if (jobIds.length > 0) {
    const placeholders = jobIds.map(() => '?').join(', ');
    const { results } = await db
      .prepare(`SELECT * FROM comfy_jobs WHERE id IN (${placeholders})`)
      .bind(...jobIds)
      .all<ComfyJobRow>();
    for (const j of results ?? []) jobsById.set(j.id, j);
  }
  const renderFactsByGenerationId = new Map(
    await Promise.all(
      rows.map(async (row) => {
        const job = jobsById.get(row.comfy_job_id);
        return [row.id, job ? await renderFactsForJob(db, job) : null] as const;
      }),
    ),
  );

  const cardData = await queryGenerations(db, { ids: rows.map((row) => row.id).join(',') }, origin);
  const cardByGenerationId = new Map(cardData.items.map((item) => [item.id, item]));

  return rows.map((row) => {
    const card = cardByGenerationId.get(row.id);
    if (!card) throw new Error(`generation ${row.id} missing from its own queryGenerations lookup`);
    const changes = row.request_id ? requestChangesById.get(row.request_id) : undefined;
    return {
      ...card,
      seed: row.seed,
      created_at: row.created_at,
      raw_instruction: changes?.raw_instruction ?? null,
      patches: parseJsonArray(changes?.patches_json ?? null),
      semantic: parseCompareSemantic(row),
      render_facts: renderFactsByGenerationId.get(row.id) ?? null,
    };
  });
}

