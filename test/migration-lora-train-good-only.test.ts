import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearGenerationData, createGeneration, postJson } from './helpers';

beforeEach(async () => {
  await clearGenerationData();
});

async function replay(): Promise<void> {
  const migration = env.TEST_MIGRATIONS.find((m) => m.name === '0068_lora_train_good_only.sql')!;
  for (const query of migration.queries) await env.DB.prepare(query).run();
}

describe('0068_lora_train_good_only', () => {
  it('removes lora:train from roots that are not good, keeps good ones', async () => {
    const good = (await createGeneration()).generation;
    const bad = (await createGeneration()).generation;
    await postJson(`/api/v1/generations/${good.id}/rating`, { rating: 'good' }, 'PUT');
    await postJson(`/api/v1/generations/${good.id}/tags`, { name: 'lora:train' });
    const tag = await env.DB.prepare("SELECT id FROM tags WHERE name = 'lora:train'").first<{ id: string }>();
    await env.DB.prepare('INSERT INTO generation_tags (id, generation_id, tag_id, created_at) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), bad.id, tag!.id, '2026-01-01T00:00:00.000Z').run();

    await replay();
    const { results } = await env.DB.prepare('SELECT generation_id FROM generation_tags WHERE tag_id = ?').bind(tag!.id).all<{ generation_id: string }>();
    expect((results ?? []).map((r) => r.generation_id)).toEqual([good.id]);
  });
});
