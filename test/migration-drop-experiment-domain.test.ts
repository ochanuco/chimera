import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { createGeneration } from './helpers';

async function names(type: 'table' | 'index'): Promise<string[]> {
  const { results } = await env.DB.prepare('SELECT name FROM sqlite_master WHERE type = ?').bind(type).all<{ name: string }>();
  return (results ?? []).map((r) => r.name);
}

describe('migrations/0066 drop the experiment domain', () => {
  it('leaves none of its tables, indexes or the requests.run_id column behind', async () => {
    const tables = await names('table');
    for (const gone of ['experiments', 'experiment_runs', 'experiment_tags', 'experiment_promotions', 'observations', 'pairwise_judgments']) {
      expect(tables, gone).not.toContain(gone);
    }
    expect(tables.filter((n) => n.startsWith('_m66'))).toEqual([]);
    expect((await names('index')).filter((n) => n.includes('experiment') || n.includes('pairwise') || n.includes('observation') || n === 'idx_requests_run_id')).toEqual([]);
    const { results } = await env.DB.prepare("SELECT name FROM pragma_table_info('requests')").all<{ name: string }>();
    expect((results ?? []).map((r) => r.name)).not.toContain('run_id');
  });

  it('keeps the requests indexes and the foreign keys that point at requests', async () => {
    const indexes = await names('index');
    for (const expected of [
      'idx_requests_status_created_at',
      'idx_requests_worker_id',
      'idx_requests_short_id',
      'idx_requests_reroll_of',
      'idx_requests_payload_generation_id',
    ]) {
      expect(indexes, expected).toContain(expected);
    }
    for (const [table, from] of [
      ['generations', 'request_id'],
      ['comfy_jobs', 'request_id'],
      ['request_references', 'target_request_id'],
      ['reference_safety', 'request_id'],
    ]) {
      const { results } = await env.DB.prepare(`SELECT "from", "table" FROM pragma_foreign_key_list('${table}')`).all<{ from: string; table: string }>();
      expect((results ?? []).some((fk) => fk.from === from && fk.table === 'requests'), `${table}.${from}`).toBe(true);
    }
    await createGeneration();
    const { results } = await env.DB.prepare('PRAGMA foreign_key_check').all();
    expect(results).toEqual([]);
  });
});
