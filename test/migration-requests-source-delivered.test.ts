import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { REFINING_KINDS, type RequestKind } from '../src/lib/kinds';
import { clearRequests, createGeneration, createRequest, postJson } from './helpers';

const NAME = '0067_requests_source_delivered.sql';

// デプロイ後に本番で読み取りだけで流す照合。PR 本文の同じクエリと揃える。
const CONSISTENCY_SQL = `
SELECT r.id, r.kind, 'source_generation_id' AS mismatch
FROM requests r
WHERE r.source_generation_id IS NOT (
  CASE WHEN r.kind IN ('finalize', 'redraw', 'repair', 'masked_redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation')
    THEN COALESCE(
      (SELECT g.id FROM generations g WHERE g.id = json_extract(r.payload_json, '$.generation_id')),
      (SELECT g.id FROM generations g WHERE g.short_id = json_extract(r.payload_json, '$.generation_id')))
  END)
UNION ALL
SELECT r.id, r.kind, 'delivered'
FROM requests r
WHERE r.delivered != (
  CASE WHEN r.kind IN ('deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation', 'finalize')
    OR json_extract(r.parameters_json, '$.kind') IN ('deliver', 'hires-chain')
    OR (json_extract(r.parameters_json, '$.kind') = 'repair' AND json_extract(r.parameters_json, '$.deliver_only') = 1)
  THEN 1 ELSE 0 END)
UNION ALL
SELECT r.id, r.kind, 'in_flight_finalize'
FROM requests r
WHERE r.kind = 'finalize' AND r.status IN ('queued', 'running')
UNION ALL
SELECT r.id, r.kind, 'in_flight_without_source'
FROM requests r
WHERE r.status IN ('queued', 'running') AND r.source_generation_id IS NULL
  AND json_extract(r.payload_json, '$.generation_id') IS NOT NULL
  AND r.kind NOT IN ('finalize', 'redraw', 'repair', 'masked_redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation')`;

async function mismatches(): Promise<{ id: string; mismatch: string }[]> {
  const { results } = await env.DB.prepare(CONSISTENCY_SQL).all<{ id: string; mismatch: string }>();
  return results ?? [];
}

async function backfill(): Promise<void> {
  const migration = env.TEST_MIGRATIONS.find((m) => m.name === NAME)!;
  await env.DB.prepare('UPDATE requests SET source_generation_id = NULL, delivered = 0').run();
  for (const query of migration.queries) {
    if (/^(?:--[^\n]*\n|\s)*UPDATE requests/.test(query)) await env.DB.prepare(query).run();
  }
}

async function row(id: string): Promise<{ source_generation_id: string | null; delivered: number }> {
  return (await env.DB.prepare('SELECT source_generation_id, delivered FROM requests WHERE id = ?').bind(id).first())!;
}

describe(`migrations/${NAME}`, () => {
  it('adds the columns and the source index, and drops the payload expression index', async () => {
    const { results } = await env.DB.prepare("SELECT name FROM pragma_table_info('requests')").all<{ name: string }>();
    expect((results ?? []).map((r) => r.name)).toEqual(expect.arrayContaining(['source_generation_id', 'delivered']));
    const indexes = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'requests'").all<{ name: string }>();
    const names = indexes.results.map((r) => r.name);
    expect(names).toContain('idx_requests_source_generation_id');
    expect(names).not.toContain('idx_requests_payload_generation_id');
  });

  it('backfills the source with the generation UUID for every refining kind, from a UUID or a short_id', async () => {
    const { generation } = await createGeneration();
    const byUuid: string[] = [];
    const byShort: string[] = [];
    for (const kind of REFINING_KINDS) {
      byUuid.push((await createRequest({ kind, payload: { generation_id: generation.id } })).body.id);
      byShort.push((await createRequest({ kind, payload: { generation_id: generation.short_id } })).body.id);
    }
    await backfill();
    for (const id of [...byUuid, ...byShort]) expect((await row(id)).source_generation_id).toBe(generation.id);
    expect(await mismatches()).toEqual([]);
  });

  it('leaves the source NULL for an unresolvable id and for kinds without a source', async () => {
    const { generation } = await createGeneration();
    const unresolvable = await createRequest({ kind: 'finalize', payload: { generation_id: 'no-such-picture' } });
    const missingUuid = await createRequest({ kind: 'repair', payload: { generation_id: crypto.randomUUID() } });
    const generate = await createRequest({ kind: 'generate', payload: { generation_id: generation.id } });
    const reference = await createRequest({ kind: 'reference', payload: { generation_id: generation.short_id } });
    await backfill();
    for (const id of [unresolvable.body.id, missingUuid.body.id, generate.body.id, reference.body.id]) {
      expect((await row(id)).source_generation_id).toBeNull();
    }
    expect(await mismatches()).toEqual([]);
  });

  it('sets delivered for the delivered kinds and the legacy parameters.kind rows, and only for them', async () => {
    const { generation } = await createGeneration();
    const payload = { generation_id: generation.id };
    const delivered = new Map<string, boolean>();
    const deliveredKinds: RequestKind[] = ['deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation', 'finalize'];
    for (const kind of deliveredKinds) {
      delivered.set((await createRequest({ kind, payload })).body.id, true);
    }
    const plainKinds: RequestKind[] = ['redraw', 'masked_redraw', 'generate', 'reference', 'train'];
    for (const kind of plainKinds) {
      delivered.set((await createRequest({ kind, payload })).body.id, false);
    }
    delivered.set((await createRequest({ kind: 'generate', parameters: { kind: 'hires-chain' } })).body.id, true);
    delivered.set((await createRequest({ kind: 'generate', parameters: { kind: 'deliver' } })).body.id, true);
    delivered.set((await createRequest({ kind: 'repair', payload, parameters: { kind: 'repair', deliver_only: true } })).body.id, true);
    delivered.set((await createRequest({ kind: 'repair', payload, parameters: { kind: 'repair', deliver_only: false } })).body.id, false);
    delivered.set((await createRequest({ kind: 'repair', payload, parameters: null })).body.id, false);
    delivered.set((await createRequest({ kind: 'redraw', payload, parameters: { kind: 'repair' } })).body.id, false);
    await backfill();
    for (const [id, expected] of delivered) expect((await row(id)).delivered, id).toBe(expected ? 1 : 0);
    expect(await mismatches()).toEqual([]);
  });
});

describe('the consistency query', () => {
  beforeEach(clearRequests);


  it('reports a row whose columns disagree with the old rules', async () => {
    const { generation } = await createGeneration();
    const wrong = await createRequest({ kind: 'deliver', payload: { generation_id: generation.id } });
    await env.DB.prepare('UPDATE requests SET source_generation_id = NULL, delivered = 0 WHERE id = ?').bind(wrong.body.id).run();
    expect((await mismatches()).map((m) => m.mismatch).sort()).toEqual(['delivered', 'source_generation_id']);
  });

  it('reports an in-flight finalize row and an in-flight row of a kind without a source that still names a generation', async () => {
    const { generation } = await createGeneration();
    await createRequest({ kind: 'finalize', status: 'queued', payload: { generation_id: generation.id } });
    await createRequest({ kind: 'reference', status: 'running', payload: { generation_id: generation.id } });
    expect((await mismatches()).map((m) => m.mismatch).sort()).toEqual(['in_flight_finalize', 'in_flight_without_source']);
  });
});

describe('createRequest fills the source and delivered columns', () => {
  it('stores the generation UUID when the payload names it by short_id', async () => {
    const { generation } = await createGeneration();
    const res = await postJson<{ id: string }>('/api/v1/requests', {
      kind: 'deliver',
      payload: { generation_id: generation.short_id },
      idempotency_key: crypto.randomUUID(),
      created_by: 'gui',
    });
    expect(res.status).toBe(201);
    expect(await row(res.body.id)).toEqual({ source_generation_id: generation.id, delivered: 1 });
  });

  it('stores no source for a kind that has none, and delivered 0 for a kind whose output is not delivered', async () => {
    const { generation } = await createGeneration();
    const redraw = await postJson<{ id: string }>('/api/v1/requests', {
      kind: 'redraw',
      payload: { generation_id: generation.id, options: { method: 'hires', hires: 2048 } },
      idempotency_key: crypto.randomUUID(),
      created_by: 'gui',
    });
    expect(await row(redraw.body.id)).toEqual({ source_generation_id: generation.id, delivered: 0 });
    const generate = await createRequest({ kind: 'generate' });
    expect(await row(generate.body.id)).toEqual({ source_generation_id: null, delivered: 0 });
  });
});
