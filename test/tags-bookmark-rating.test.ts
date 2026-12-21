import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { createRequest, createGeneration, getJson, postJson, req, del } from './helpers';

describe('Tags', () => {
  it('assigns a tag to a generation, reuses it by name, and is idempotent', async () => {
    const { generation } = await createGeneration();
    const name = `outfit-good-${crypto.randomUUID().slice(0, 8)}`;

    const first = await postJson<{ id: string; name: string }>(`/api/v1/generations/${generation.id}/tags`, {
      name,
      created_by: 'human',
    });
    expect(first.status).toBe(201);

    const second = await postJson<{ id: string; name: string }>(`/api/v1/generations/${generation.id}/tags`, {
      name,
    });
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);

    const context = await getJson<{ tags: string[] }>(`/api/v1/generations/${generation.id}/context`);
    expect(context.body.tags).toEqual([name]);
  });

  it('renames a tag', async () => {
    const { generation } = await createGeneration();
    const name = `rename-me-${crypto.randomUUID().slice(0, 8)}`;
    const created = await postJson<{ id: string }>(`/api/v1/generations/${generation.id}/tags`, { name });

    const renamed = await postJson<{ name: string }>(`/api/v1/tags/${created.body.id}`, { name: `${name}-v2` }, 'PATCH');
    expect(renamed.status).toBe(200);
    expect(renamed.body.name).toBe(`${name}-v2`);
  });

  it('deletes a tag and removes its assignments', async () => {
    const { generation } = await createGeneration();
    const name = `delete-me-${crypto.randomUUID().slice(0, 8)}`;
    const created = await postJson<{ id: string }>(`/api/v1/generations/${generation.id}/tags`, { name });

    const deleted = await del(`/api/v1/tags/${created.body.id}`);
    expect(deleted.status).toBe(204);

    const context = await getJson<{ tags: string[] }>(`/api/v1/generations/${generation.id}/context`);
    expect(context.body.tags).toEqual([]);
  });

  it('removes a tag assignment by name, URL-encoded, and is idempotent', async () => {
    const { generation } = await createGeneration();
    const { generation: other } = await createGeneration();
    const name = `lora:train-${crypto.randomUUID().slice(0, 8)}`;
    await postJson(`/api/v1/generations/${generation.id}/tags`, { name });
    await postJson(`/api/v1/generations/${other.id}/tags`, { name });

    const path = `/api/v1/generations/${generation.id}/tags/by-name/${encodeURIComponent(name)}`;
    expect((await del(path)).status).toBe(204);
    expect((await del(path)).status).toBe(204);
    expect((await del(`/api/v1/generations/${generation.id}/tags/by-name/never-assigned`)).status).toBe(204);

    const context = await getJson<{ tags: string[] }>(`/api/v1/generations/${generation.id}/context`);
    expect(context.body.tags).toEqual([]);
    const otherContext = await getJson<{ tags: string[] }>(`/api/v1/generations/${other.id}/context`);
    expect(otherContext.body.tags).toEqual([name]);
  });

  it('returns 404 for by-name removal on an unknown generation', async () => {
    const res = await del('/api/v1/generations/00000000-0000-0000-0000-000000000000/tags/by-name/x');
    expect(res.status).toBe(404);
  });

  it('removes a single tag assignment via DELETE /generations/{id}/tags/{tagId}', async () => {
    const { generation } = await createGeneration();
    const name = `single-${crypto.randomUUID().slice(0, 8)}`;
    const created = await postJson<{ id: string }>(`/api/v1/generations/${generation.id}/tags`, { name });

    const removed = await del(`/api/v1/generations/${generation.id}/tags/${created.body.id}`);
    expect(removed.status).toBe(204);

    const context = await getJson<{ tags: string[] }>(`/api/v1/generations/${generation.id}/context`);
    expect(context.body.tags).toEqual([]);
  });

  it('supports prefix search via ?q=', async () => {
    const prefix = `zzzq-${crypto.randomUUID().slice(0, 6)}`;
    const { generation } = await createGeneration();
    await postJson(`/api/v1/generations/${generation.id}/tags`, { name: `${prefix}-alpha` });
    await postJson(`/api/v1/generations/${generation.id}/tags`, { name: `${prefix}-beta` });

    const res = await getJson<{ items: { name: string }[] }>(`/api/v1/tags?q=${prefix}`);
    expect(res.body.items).toHaveLength(2);
  });
});

describe('Bookmark', () => {
  it('toggles bookmark on a generation', async () => {
    const { generation } = await createGeneration();

    for (const path of [`/api/v1/generations/${generation.id}/bookmark`]) {
      const put = await req(path, { method: 'PUT' });
      expect(put.status).toBe(200);
      expect(await put.json()).toEqual({ bookmark: true });

      const delRes = await req(path, { method: 'DELETE' });
      expect(delRes.status).toBe(200);
      expect(await delRes.json()).toEqual({ bookmark: false });
    }

  });
});

describe('Rating', () => {
  it('sets and clears a generation rating', async () => {
    const { generation } = await createGeneration();

    const good = await req(`/api/v1/generations/${generation.id}/rating`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: 'good' }),
    });
    expect(good.status).toBe(200);

    const context = await getJson<{ rating: string | null }>(`/api/v1/generations/${generation.id}/context`);
    expect(context.body.rating).toBe('good');

    const cleared = await req(`/api/v1/generations/${generation.id}/rating`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: null }),
    });
    expect(cleared.status).toBe(200);
    const context2 = await getJson<{ rating: string | null }>(`/api/v1/generations/${generation.id}/context`);
    expect(context2.body.rating).toBeNull();
  });

  it('rejects an invalid rating value', async () => {
    const { generation } = await createGeneration();
    const res = await req(`/api/v1/generations/${generation.id}/rating`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating: 'excellent' }),
    });
    expect(res.status).toBe(400);
  });
});

describe('lora:train tag', () => {
  const name = 'lora:train';
  const tagsOf = async (id: string) => (await getJson<{ tags: string[] }>(`/api/v1/generations/${id}/context`)).body.tags;
  const refinedFrom = async (sourceId: string) =>
    (await createGeneration({ requestOverrides: { kind: 'deliver' }, jobOverrides: { source_generation_id: sourceId } })).generation;

  const rate = (id: string, rating: string | null) => postJson(`/api/v1/generations/${id}/rating`, { rating }, 'PUT');

  it('puts the tag on a raw generate render as is', async () => {
    const { generation } = await createGeneration();
    await rate(generation.id, 'good');
    const res = await postJson<{ generation_id: string }>(`/api/v1/generations/${generation.id}/tags`, { name });
    expect(res.body.generation_id).toBe(generation.id);
    expect(await tagsOf(generation.id)).toContain(name);
  });

  it('rejects an unrated chain, and accepts one whose refined picture is good', async () => {
    const { generation: raw } = await createGeneration();
    const tip = await refinedFrom(raw.id);
    expect((await postJson(`/api/v1/generations/${raw.id}/tags`, { name })).status).toBe(400);
    expect((await postJson(`/api/v1/generations/${tip.id}/tags`, { name })).status).toBe(400);
    await rate(tip.id, 'good');
    const res = await postJson<{ generation_id: string }>(`/api/v1/generations/${raw.id}/tags`, { name });
    expect(res.status).toBe(201);
    expect(await tagsOf(raw.id)).toContain(name);
  });

  it('rejects a good chain whose original was purged', async () => {
    const { generation: raw } = await createGeneration();
    await rate(raw.id, 'good');
    await env.DB.prepare('UPDATE generations SET original_purged_at = ? WHERE id = ?').bind('2026-01-01T00:00:00.000Z', raw.id).run();
    expect((await postJson(`/api/v1/generations/${raw.id}/tags`, { name })).status).toBe(400);
  });

  it('resolves a refined generation to the root of its chain', async () => {
    const { generation: raw } = await createGeneration();
    const mid = await refinedFrom(raw.id);
    const tip = await refinedFrom(mid.id);
    await rate(tip.id, 'good');

    const res = await postJson<{ generation_id: string }>(`/api/v1/generations/${tip.id}/tags`, { name, created_by: 'human' });
    expect(res.body.generation_id).toBe(raw.id);
    expect(await tagsOf(raw.id)).toContain(name);
    expect(await tagsOf(tip.id)).not.toContain(name);

    expect((await del(`/api/v1/generations/${mid.id}/tags/by-name/${encodeURIComponent(name)}`)).status).toBe(204);
    expect(await tagsOf(raw.id)).not.toContain(name);
  });

  it('rejects a chain whose root is not a generate render', async () => {
    const { generation: photo } = await createGeneration({
      requestOverrides: { kind: 'import', status: 'done', parameters: { kind: 'photo' }, idempotency_key: crypto.randomUUID() },
    });
    const staged = await refinedFrom(photo.id);
    expect((await postJson(`/api/v1/generations/${photo.id}/tags`, { name })).status).toBe(400);
    expect((await postJson(`/api/v1/generations/${staged.id}/tags`, { name })).status).toBe(400);
  });

  it('reports the root and its state on list items', async () => {
    const { generation: raw } = await createGeneration();
    const tip = await refinedFrom(raw.id);
    const { generation: photo } = await createGeneration({
      requestOverrides: { kind: 'import', status: 'done', parameters: { kind: 'photo' }, idempotency_key: crypto.randomUUID() },
    });
    await rate(raw.id, 'good');
    await postJson(`/api/v1/generations/${raw.id}/tags`, { name });

    const list = await getJson<{ items: { id: string; lora_train: { id: string; on: boolean; good: boolean } | null }[] }>('/api/v1/generations?limit=200');
    const byId = new Map(list.body.items.map((i) => [i.id, i.lora_train]));
    expect(byId.get(raw.id)).toEqual({ id: raw.id, on: true, good: true });
    expect(byId.get(tip.id)).toEqual({ id: raw.id, on: true, good: true });
    expect(byId.get(photo.id)).toBeNull();
  });

  it('offers the button for an unrated chain with its original kept, and when the tag is already on', async () => {
    const { generation: raw } = await createGeneration();
    const tip = await refinedFrom(raw.id);
    const listed = async () =>
      (await getJson<{ items: { id: string; lora_train: { id: string; on: boolean; good: boolean } | null }[] }>('/api/v1/generations?limit=200')).body.items.find((i) => i.id === tip.id)!.lora_train;
    expect(await listed()).toEqual({ id: raw.id, on: false, good: false });
    expect(await (await req(`/g/${tip.short_id}`)).text()).toContain(`data-pressed="false" aria-pressed="false" data-good="false" data-generation-id="${tip.id}"`);

    await rate(tip.id, 'good');
    expect(await listed()).toEqual({ id: raw.id, on: false, good: true });
    await postJson(`/api/v1/generations/${raw.id}/tags`, { name });
    await rate(tip.id, null);
    expect(await listed()).toEqual({ id: raw.id, on: true, good: false });
    expect(await (await req(`/g/${tip.short_id}`)).text()).toContain(`lora-train-btn" data-id="${raw.id}" data-pressed="true"`);
  });

  it('offers no button for an unrated chain whose original was purged, unless tagged', async () => {
    const { generation: raw } = await createGeneration();
    await rate(raw.id, 'good');
    await postJson(`/api/v1/generations/${raw.id}/tags`, { name });
    await rate(raw.id, null);
    await env.DB.prepare('UPDATE generations SET original_purged_at = ? WHERE id = ?').bind('2026-01-01T00:00:00.000Z', raw.id).run();
    const listed = async () =>
      (await getJson<{ items: { id: string; lora_train: { id: string; on: boolean; good: boolean } | null }[] }>('/api/v1/generations?limit=200')).body.items.find((i) => i.id === raw.id)!.lora_train;
    expect(await listed()).toEqual({ id: raw.id, on: true, good: false });
    await del(`/api/v1/generations/${raw.id}/tags/by-name/${encodeURIComponent(name)}`);
    expect(await listed()).toBeNull();
  });

  it('renders the button on gallery cards and detail pages with the root id', async () => {
    const { generation: raw } = await createGeneration();
    const tip = await refinedFrom(raw.id);
    await rate(raw.id, 'good');
    const gallery = await (await req('/gallery?limit=200')).text();
    expect(gallery).toContain(`class="lora-train-btn card-train-btn" data-id="${raw.id}"`);
    expect(gallery).toContain(`data-good="true" data-generation-id="${raw.id}"`);
    const detail = await (await req(`/g/${tip.short_id}`)).text();
    expect(detail).toContain(`lora-train-btn" data-id="${raw.id}" data-pressed="false"`);
  });
});
