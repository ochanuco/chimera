import { badRequest } from './errors';
import { kindsOfPhase } from './kinds';
import { findRootGeneration } from './workbench';
import type { GenerationRow } from '../types';

export const LORA_TRAIN_TAG = 'lora:train';

/** 学習候補にできるのは、仕上げ連鎖の根で、generate の Request が産んだ元絵だけ。 */
export const RAW_KINDS: readonly string[] = kindsOfPhase('generate');

export interface LoraTrainTarget {
  /** タグを付け外しする元絵の id。 */
  id: string;
  /** 元絵に `lora:train` が付いているか。 */
  on: boolean;
}

/** 渡された Generation の連鎖の元絵が学習候補にできるなら、それを返す。import の連鎖など、元絵が render でなければ null。 */
export async function resolveLoraTrainRoot(db: D1Database, generation: GenerationRow): Promise<GenerationRow | null> {
  const root = await findRootGeneration(db, generation);
  if (root.refines_generation_id) return null;
  const request = await db.prepare('SELECT kind FROM requests WHERE id = ?').bind(root.request_id).first<{ kind: string }>();
  return request && RAW_KINDS.includes(request.kind) ? root : null;
}

/** `lora:train` の付け外しの対象。連鎖の途中を指していても元絵に寄せ、元絵が学習候補にできなければ 400。 */
export async function loraTrainWriteTarget(db: D1Database, generation: GenerationRow): Promise<GenerationRow> {
  const root = await resolveLoraTrainRoot(db, generation);
  if (!root) throw badRequest(`${LORA_TRAIN_TAG} can only be set on a raw generate render (or a picture refined from one)`);
  return root;
}

/** 一覧の各 Generation について、元絵の id と学習候補の状態を 2 クエリでまとめて引く。学習候補にできない連鎖は結果に含まれない。 */
export async function loraTrainTargets(db: D1Database, generationIds: string[]): Promise<Map<string, LoraTrainTarget>> {
  const result = new Map<string, LoraTrainTarget>();
  if (generationIds.length === 0) return result;
  const kinds = JSON.stringify(RAW_KINDS);
  const { results } = await db
    .prepare(
      `WITH RECURSIVE up(origin, id, parent) AS (
         SELECT g.id, g.id, g.refines_generation_id FROM generations g WHERE g.id IN (SELECT value FROM json_each(?1))
         UNION
         SELECT up.origin, p.id, p.refines_generation_id FROM up JOIN generations p ON p.id = up.parent
       )
       SELECT up.origin AS origin, up.id AS root_id,
         EXISTS (SELECT 1 FROM generation_tags gt JOIN tags t ON t.id = gt.tag_id WHERE gt.generation_id = up.id AND t.name = ?3) AS on_flag
       FROM up
       JOIN generations rg ON rg.id = up.id
       JOIN requests r ON r.id = rg.request_id
       WHERE up.parent IS NULL AND r.kind IN (SELECT value FROM json_each(?2))`,
    )
    .bind(JSON.stringify(generationIds), kinds, LORA_TRAIN_TAG)
    .all<{ origin: string; root_id: string; on_flag: number }>();
  for (const row of results ?? []) result.set(row.origin, { id: row.root_id, on: row.on_flag === 1 });
  return result;
}
