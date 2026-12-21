import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearGenerationData, createGeneration, del, getJson, postJson, req } from './helpers';

beforeEach(async () => {
  await clearGenerationData();
});

interface RequestBody {
  id: string;
  short_id: string;
  kind: string;
  status: string;
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
}

interface Plan {
  pending: { request_id: string; name: string; status: string } | null;
  lora: string;
  name: string;
  total: number;
  parent: { request_id: string; name: string } | null;
  added: number;
  removed: number;
  default_mode: 'incremental' | 'scratch';
  default_epochs: { incremental: number; scratch: number };
}

const RESULT = {
  name: 'yukari-style-v2',
  hf_repo: 'ochanuco/yukari-style',
  hf_branch: 'main',
  hf_revision: 'c5db85bc858d2818962b32820642d8fac793a586',
  sha256: '77ea040363ecf112ae842ad05a527b44b097e874c1b05754383d709b1f894163',
  comparison_request_ids: [] as string[],
};

const key = () => crypto.randomUUID();
const cancel = (id: string) => postJson(`/api/v1/requests/${id}`, { status: 'cancelled' }, 'PATCH');

const rate = (id: string, rating: string | null) => postJson(`/api/v1/generations/${id}/rating`, { rating }, 'PUT');

async function tagRaw(): Promise<string> {
  const { generation } = await createGeneration();
  await rate(generation.id, 'good');
  await postJson(`/api/v1/generations/${generation.id}/tags`, { name: 'lora:train', created_by: 'human' });
  return generation.id;
}

async function seedDone(overrides: { name?: string; ids: string[]; mode?: string; parent?: unknown }) {
  return postJson<RequestBody>('/api/v1/requests', {
    kind: 'train',
    status: 'done',
    idempotency_key: key(),
    created_by: 'brain',
    payload: { lora: 'yukari-style', name: overrides.name ?? 'yukari-style-v2', mode: overrides.mode ?? 'scratch', parent: overrides.parent ?? null, generation_ids: overrides.ids, epochs: 10 },
    result: { ...RESULT, name: overrides.name ?? 'yukari-style-v2' },
  });
}

async function claim(kinds?: string[]) {
  const res = await req('/api/v1/requests/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ worker_id: 'w', ...(kinds ? { kinds } : {}) }),
  });
  return { status: res.status, body: res.status === 204 ? null : ((await res.json()) as RequestBody) };
}

describe('train payload', () => {
  const base = { lora: 'yukari-style', name: 'yukari-style-20261221', mode: 'scratch', parent: null, generation_ids: ['a', 'b'] };
  const create = (payload: unknown) => postJson<RequestBody>('/api/v1/requests', { kind: 'train', payload, idempotency_key: key(), created_by: 'brain' });

  it('accepts a scratch train and fills the epochs default of its mode', async () => {
    const res = await create(base);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('queued');
    expect(res.body.payload.epochs).toBe(10);
    const incremental = await create({ ...base, mode: 'incremental', parent: { request_id: 'r', name: 'yukari-style-v2' } });
    expect(incremental.body.payload.epochs).toBe(4);
  });

  it('rejects the mode and parent combinations that contradict each other', async () => {
    expect((await create({ ...base, mode: 'incremental' })).status).toBe(400);
    expect((await create({ ...base, parent: { request_id: 'r', name: 'n' } })).status).toBe(400);
  });

  it('rejects an empty or repeating generation_ids, an unknown key and a bad epochs', async () => {
    expect((await create({ ...base, generation_ids: [] })).status).toBe(400);
    expect((await create({ ...base, generation_ids: ['a', 'a'] })).status).toBe(400);
    expect((await create({ ...base, extra: 1 })).status).toBe(400);
    expect((await create({ ...base, epochs: 0 })).status).toBe(400);
  });
});

describe('train claim and completion', () => {
  const queue = () =>
    postJson<RequestBody>('/api/v1/requests', {
      kind: 'train',
      payload: { lora: 'yukari-style', name: 'yukari-style-20261221', mode: 'scratch', parent: null, generation_ids: ['a'] },
      idempotency_key: key(),
      created_by: 'brain',
    });

  it('is not handed to a worker that omits kinds or does not list train', async () => {
    await queue();
    expect((await claim()).status).toBe(204);
    expect((await claim(['generate', 'deliver'])).status).toBe(204);
  });

  it('is handed to a worker that lists train, and only a train result completes it', async () => {
    const queued = await queue();
    const claimed = await claim(['train']);
    expect(claimed.body?.id).toBe(queued.body.id);

    const patch = (result: unknown) =>
      postJson(`/api/v1/requests/${queued.body.id}`, { status: 'done', worker_id: 'w', result }, 'PATCH');
    expect((await patch({ generation_ids: [] })).status).toBe(400);
    expect((await patch({ ...RESULT, sha256: 'xyz' })).status).toBe(400);
    const { comparison_request_ids: _ids, ...withoutIds } = RESULT;
    expect((await patch({ ...withoutIds, comparison_request_id: null })).status).toBe(400);
    expect((await patch({ ...RESULT, comparison_request_ids: ['a', 'a'] })).status).toBe(400);
    const ids = ['req-1', 'req-2', 'req-3'];
    const done = await patch({ ...RESULT, comparison_request_ids: ids });
    expect(done.status).toBe(200);
    expect((done.body as RequestBody).result).toMatchObject({ hf_revision: RESULT.hf_revision, comparison_request_ids: ids });
  });

  it('does not take a train result for a non-train request', async () => {
    const { generation } = await createGeneration();
    await postJson('/api/v1/requests', { kind: 'deliver', payload: { generation_id: generation.id }, idempotency_key: key(), created_by: 'gui' });
    const request = (await claim(['deliver'])).body!;
    const res = await postJson(`/api/v1/requests/${request.id}`, { status: 'done', worker_id: 'w', result: RESULT }, 'PATCH');
    expect(res.status).toBe(400);
  });
});

describe('train seed (done record)', () => {
  it('records a finished train once and replays by key', async () => {
    const id = await tagRaw();
    const body = {
      kind: 'train',
      status: 'done',
      idempotency_key: 'seed:train:test',
      created_by: 'brain',
      payload: { lora: 'yukari-style', name: 'yukari-style-v2', mode: 'scratch', parent: null, generation_ids: [id], epochs: 10 },
      result: RESULT,
    };
    const first = await postJson<RequestBody>('/api/v1/requests', body);
    expect(first.status).toBe(201);
    expect(first.body.status).toBe('done');
    expect(first.body.result).toMatchObject({ hf_revision: RESULT.hf_revision });
    const again = await postJson<RequestBody>('/api/v1/requests', body);
    expect(again.status).toBe(200);
    expect(again.body.id).toBe(first.body.id);
  });

  it('refuses a done train without a result, a result on a queued train, and a result on another kind', async () => {
    const payload = { lora: 'yukari-style', name: 'n', mode: 'scratch', parent: null, generation_ids: ['a'] };
    const post = (extra: Record<string, unknown>) => postJson('/api/v1/requests', { kind: 'train', payload, idempotency_key: key(), created_by: 'brain', ...extra });
    expect((await post({ status: 'done' })).status).toBe(400);
    expect((await post({ result: RESULT })).status).toBe(400);
    expect((await post({ status: 'done', result: { ...RESULT, sha256: 'bad' } })).status).toBe(400);
    const other = await postJson('/api/v1/requests', { kind: 'generate', payload: {}, result: RESULT, idempotency_key: key(), created_by: 'brain' });
    expect(other.status).toBe(400);
  });
});

describe('Go: POST /api/v1/trains', () => {
  const plan = async () => (await getJson<Plan>('/api/v1/trains/plan')).body;
  const go = (body: Record<string, unknown> = {}) => postJson<RequestBody>('/api/v1/trains', { idempotency_key: key(), ...body });

  it('with no finished train defaults to scratch and takes the tagged raw generations', async () => {
    const a = await tagRaw();
    const b = await tagRaw();
    const p = await plan();
    expect(p).toMatchObject({ lora: 'yukari-style', total: 2, parent: null, default_mode: 'scratch', default_epochs: { incremental: 4, scratch: 10 } });
    expect(p.name).toMatch(/^yukari-style-\d{8}$/);

    const res = await go();
    expect(res.status).toBe(201);
    expect(res.body.payload).toMatchObject({ lora: 'yukari-style', name: p.name, mode: 'scratch', parent: null, epochs: 10 });
    expect([...(res.body.payload.generation_ids as string[])].sort()).toEqual([a, b].sort());
    await cancel(res.body.id);
    expect((await go({ mode: 'incremental' })).status).toBe(400);
  });

  it('refuses to queue an empty learning set', async () => {
    expect((await go()).status).toBe(400);
  });

  it('continues from the last finished train when nothing was removed', async () => {
    const a = await tagRaw();
    const parent = await seedDone({ ids: [a] });
    const b = await tagRaw();
    const p = await plan();
    expect(p).toMatchObject({ total: 2, added: 1, removed: 0, default_mode: 'incremental', parent: { request_id: parent.body.id, name: 'yukari-style-v2' } });

    const res = await go({ epochs: 6 });
    expect(res.body.payload).toMatchObject({ mode: 'incremental', epochs: 6, parent: { request_id: parent.body.id, name: 'yukari-style-v2' } });
    expect((res.body.payload.generation_ids as string[]).sort()).toEqual([a, b].sort());
  });

  it('defaults to scratch once a tag was removed, and lets the owner pick incremental anyway', async () => {
    const a = await tagRaw();
    const gone = await tagRaw();
    await seedDone({ ids: [a, gone] });
    await del(`/api/v1/generations/${gone}/tags/by-name/${encodeURIComponent('lora:train')}`);
    await tagRaw();
    const p = await plan();
    expect(p).toMatchObject({ added: 1, removed: 1, default_mode: 'scratch' });

    const scratch = await go();
    expect(scratch.body.payload).toMatchObject({ mode: 'scratch', parent: null, epochs: 10 });
    await cancel(scratch.body.id);
    const incremental = await go({ mode: 'incremental' });
    expect(incremental.body.payload.mode).toBe('incremental');
  });

  it('ignores a queued or failed train when choosing the parent, and suffixes a taken name', async () => {
    const a = await tagRaw();
    const first = await go();
    expect(first.status).toBe(201);
    const p = await plan();
    expect(p.parent).toBeNull();
    expect(p.name).toBe(`${first.body.payload.name}-2`);
    await cancel(first.body.id);
    const second = await go();
    expect(second.body.payload.name).toBe(`${first.body.payload.name}-2`);
    expect(a).toBeTruthy();
  });

  it('refuses a second train while one is queued or running, and exposes it on the plan', async () => {
    await tagRaw();
    const first = await go();
    expect(first.status).toBe(201);
    const pending = (await plan()).pending;
    expect(pending).toEqual({ request_id: first.body.id, name: first.body.payload.name, status: 'queued' });
    const blocked = await postJson<{ error: { message: string } }>('/api/v1/trains', { idempotency_key: key() });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.message).toContain('待機中');

    await claim(['train']);
    expect((await plan()).pending?.status).toBe('running');
    expect((await postJson('/api/v1/trains', { idempotency_key: key() })).status).toBe(409);

    await postJson(`/api/v1/requests/${first.body.id}`, { status: 'done', worker_id: 'w', result: RESULT }, 'PATCH');
    expect((await plan()).pending).toBeNull();
    expect((await go()).status).toBe(201);
  });

  it('replays the same idempotency_key without recomputing the set', async () => {
    await tagRaw();
    const k = key();
    const first = await go({ idempotency_key: k });
    await tagRaw();
    const again = await go({ idempotency_key: k });
    expect(again.status).toBe(200);
    expect(again.body.id).toBe(first.body.id);
    expect(again.body.payload.generation_ids).toHaveLength(1);
  });

  it('does not take generations whose chain root is not a render', async () => {
    const { generation: photo } = await createGeneration({
      requestOverrides: { kind: 'import', status: 'done', parameters: { kind: 'photo' }, idempotency_key: key() },
    });
    expect((await postJson(`/api/v1/generations/${photo.id}/tags`, { name: 'lora:train' })).status).toBe(400);
    expect((await plan()).total).toBe(0);
  });

  it('leaves out a tagged root whose rating was cleared or whose original was purged', async () => {
    const kept = await tagRaw();
    const unrated = await tagRaw();
    const purged = await tagRaw();
    await rate(unrated, null);
    await env.DB.prepare('UPDATE generations SET original_purged_at = ? WHERE id = ?').bind('2026-01-01T00:00:00.000Z', purged).run();
    await seedDone({ ids: [kept, unrated, purged] });
    expect(await plan()).toMatchObject({ total: 1, added: 0, removed: 2 });
    const res = await go();
    expect(res.body.payload.generation_ids).toEqual([kept]);
  });

  it('rejects keys the GUI may not choose', async () => {
    expect((await go({ generation_ids: ['x'] })).status).toBe(400);
    expect((await go({ mode: 'mixed' })).status).toBe(400);
  });
});

describe('GET /trains page', () => {
  it('renders the controls, the diff and the candidate thumbnails', async () => {
    const a = await tagRaw();
    await seedDone({ ids: [a] });
    const b = await tagRaw();
    const res = await req('/trains');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('lora-go-mode');
    expect(html).toContain('周回数');
    expect(html).toContain('最初から');
    expect(html).toContain('train-diff-add');
    expect(html).toContain('+1');
    expect(html).toContain('−0');
    expect(html).toContain('train-thumb-added');
    expect(html).toContain('yukari-style-v2');
    const row = await env.DB.prepare('SELECT short_id FROM generations WHERE id = ?').bind(b).first<{ short_id: string }>();
    expect(html).toContain(`/g/${row!.short_id}`);
  });

  it('is linked from the nav, and the detail page keeps only the toggle', async () => {
    const a = await tagRaw();
    const nav = await (await req('/trains')).text();
    expect(nav).toContain('href="/trains"');
    const row = await env.DB.prepare('SELECT short_id FROM generations WHERE id = ?').bind(a).first<{ short_id: string }>();
    const html = await (await req(`/g/${row!.short_id}`)).text();
    expect(html).toContain('lora-train-btn');
    expect(html).not.toContain('lora-go-btn');
  });
});
