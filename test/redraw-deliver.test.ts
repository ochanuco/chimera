import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { isDeliveredRequest } from '../src/lib/requests';
import { clearRequests, createGeneration, createRequest, getJson, mcpToolCall, postJson, req, TINY_PNG } from './helpers';

beforeEach(async () => {
  await clearRequests();
});

interface RequestBody {
  id: string;
  kind: string;
  status: string;
  payload: Record<string, unknown>;
}

function create(kind: string, payload: unknown) {
  return postJson<RequestBody & { error?: unknown }>('/api/v1/requests', {
    kind,
    payload,
    idempotency_key: crypto.randomUUID(),
    created_by: 'gui',
  });
}

describe('redraw request', () => {
  it.each([
    ['hires', { method: 'hires', hires: 3072, denoise: 0.45 }],
    ['hires with cut', { method: 'hires', hires: 2048, cut: true }],
  ])('accepts method %s', async (_name, options) => {
    const { generation } = await createGeneration();
    const res = await create('redraw', { generation_id: generation.short_id, options });
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe('redraw');
    expect(res.body.status).toBe('queued');
    expect(res.body.payload).toEqual({ generation_id: generation.short_id, options });
  });

  it.each([
    ['canvas', { method: 'canvas', denoise: 0.5 }],
    ['light', { method: 'light', scene: 'sunset' }],
    ['hires without hires', { method: 'hires' }],
    ['hires with a null hires', { method: 'hires', hires: null }],
  ])('rejects method %s', async (_name, options) => {
    const { generation } = await createGeneration();
    expect((await create('redraw', { generation_id: generation.id, options })).status).toBe(400);
  });

  it('rejects a missing method, a missing options and an unknown method', async () => {
    const { generation } = await createGeneration();
    expect((await create('redraw', { generation_id: generation.id, options: { denoise: 0.5 } })).status).toBe(400);
    expect((await create('redraw', { generation_id: generation.id })).status).toBe(400);
    expect((await create('redraw', { generation_id: generation.id, options: { method: 'repin' } })).status).toBe(400);
  });

  it('rejects unknown keys and options of another method', async () => {
    const { generation } = await createGeneration();
    expect((await create('redraw', { generation_id: generation.id, options: { method: 'hires', hires: 2048, bogus: 1 } })).status).toBe(400);
    expect((await create('redraw', { generation_id: generation.id, options: { method: 'hires', hires: 2048, denoise: 'light' } })).status).toBe(400);
    expect((await create('redraw', { generation_id: generation.id, options: { method: 'hires', hires: 2048 }, profile: { name: 'x' } })).status).toBe(400);
  });
});

describe('deliver request', () => {
  it('accepts every option and no options at all', async () => {
    const { generation } = await createGeneration();
    const options = {
      keep_scene: true,
      transparent: true,
      backdrop: 'dots',
      stroke_light: 'n',
      outlines: [{ color: '#ffffff', width: 0.4 }, { color: '#885b80', width: 1.04 }],
      light: { scene: 'moon', from: 'w' },
      see_through: 3,
      saturation: 0.5,
    };
    const full = await create('deliver', { generation_id: generation.id, options });
    expect(full.status).toBe(201);
    expect(full.body.kind).toBe('deliver');
    expect(full.body.payload).toEqual({ generation_id: generation.id, options });
    expect((await create('deliver', { generation_id: generation.id })).status).toBe(201);
  });

  it('accepts side away on an outline band and rejects any other side', async () => {
    const { generation } = await createGeneration();
    const bands = [{ color: '#ffffff', width: 0.4 }, { color: '#4f3d58', width: 1.872, side: 'away' }];
    const ok = await create('deliver', { generation_id: generation.id, options: { outlines: bands, stroke_light: 'n' } });
    expect(ok.status).toBe(201);
    expect(ok.body.payload).toEqual({ generation_id: generation.id, options: { outlines: bands, stroke_light: 'n' } });
    for (const side of ['toward', 'AWAY', '', null]) {
      const bad = await create('deliver', { generation_id: generation.id, options: { outlines: [{ color: '#ffffff', width: 1, side }] } });
      expect(bad.status).toBe(400);
    }
  });

  it('accepts lean on an outline band within 0 <= lean < 1', async () => {
    const { generation } = await createGeneration();
    const bands = [{ color: '#ffffff', width: 0.4, lean: 0 }, { color: '#4f3d58', width: 1.25, lean: 0.5 }];
    const ok = await create('deliver', { generation_id: generation.id, options: { outlines: bands, stroke_light: 'n' } });
    expect(ok.status).toBe(201);
    expect(ok.body.payload).toEqual({ generation_id: generation.id, options: { outlines: bands, stroke_light: 'n' } });
    for (const lean of [1, -0.1, '0.5', null]) {
      const bad = await create('deliver', { generation_id: generation.id, options: { outlines: [{ color: '#ffffff', width: 1, lean }] } });
      expect(bad.status).toBe(400);
    }
  });

  it('rejects the removed options recolor, skin, keep_legwear, deliver_size and repin', async () => {
    const { generation } = await createGeneration();
    for (const options of [{ recolor: true }, { skin: true }, { keep_legwear: 0.5 }, { keep_legwear: true }, { deliver_size: 1536 }, { repin: true }]) {
      expect((await create('deliver', { generation_id: generation.id, options })).status).toBe(400);
    }
  });

  it('rejects unknown keys, including finalize-only and redraw-only options', async () => {
    const { generation } = await createGeneration();
    for (const options of [{ bogus: true }, { denoise: 0.5 }, { method: 'canvas' }, { deliver_only: true }, { repair: ['hands'] }, { hires: 3072 }, { see_through: 0.5 }, { see_through: 6 }, { saturation: -0.1 }, { saturation: 1.5 }, { saturation: null }]) {
      expect((await create('deliver', { generation_id: generation.id, options })).status).toBe(400);
    }
  });
});

describe('dof request', () => {
  it('accepts focus alone and every option, and queues it', async () => {
    const { generation } = await createGeneration();
    const minimal = await create('dof', { generation_id: generation.short_id, options: { focus: [0.5, 0.3] } });
    expect(minimal.status).toBe(201);
    expect(minimal.body.kind).toBe('dof');
    expect(minimal.body.status).toBe('queued');
    const options = { focus: [0, 1], f_number: 1.4, scope: { figure: true, backdrop: false }, viewfinder: 'both' };
    const full = await create('dof', { generation_id: generation.id, options });
    expect(full.status).toBe(201);
    expect(full.body.payload).toEqual({ generation_id: generation.id, options });
  });

  it.each([
    ['no options', {}],
    ['no focus', { options: { f_number: 2.8 } }],
    ['focus outside 0..1', { options: { focus: [1.2, 0.5] } }],
    ['focus with 3 elements', { options: { focus: [0.5, 0.5, 0.5] } }],
    ['f_number below 1.4', { options: { focus: [0.5, 0.5], f_number: 1.3 } }],
    ['f_number above 22', { options: { focus: [0.5, 0.5], f_number: 23 } }],
    ['a string scope', { options: { focus: [0.5, 0.5], scope: 'figure' } }],
    ['an all-false scope', { options: { focus: [0.5, 0.5], scope: { figure: false, outline: false, backdrop: false } } }],
    ['an unknown scope key', { options: { focus: [0.5, 0.5], scope: { sky: true } } }],
    ['an unknown viewfinder', { options: { focus: [0.5, 0.5], viewfinder: 'grid' } }],
    ['an unknown option key', { options: { focus: [0.5, 0.5], strength: 1 } }],
    ['a profile', { options: { focus: [0.5, 0.5] }, profile: { name: 'x' } }],
  ])('rejects %s', async (_label, rest) => {
    const { generation } = await createGeneration();
    expect((await create('dof', { generation_id: generation.id, ...rest })).status).toBe(400);
  });

  it('is claimed by kinds filter, requires source_generation_id on its job, and counts as delivered', async () => {
    const source = await createGeneration();
    const dof = await create('dof', { generation_id: source.generation.id, options: { focus: [0.5, 0.5] } });
    const claim = await req('/api/v1/requests/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ worker_id: 'w', kinds: ['dof'] }) });
    expect(((await claim.json()) as RequestBody).id).toBe(dof.body.id);

    const running = await createRequest({ kind: 'dof', status: 'running' });
    const missing = await postJson(`/api/v1/requests/${running.body.id}/jobs`, { idempotency_key: crypto.randomUUID(), seed: 1, index: 0 });
    expect(missing.status).toBe(400);
    const job = await postJson<{ id: string }>(`/api/v1/requests/${running.body.id}/jobs`, {
      idempotency_key: crypto.randomUUID(),
      seed: 1,
      index: 0,
      source_generation_id: source.generation.short_id,
    });
    expect(job.status).toBe(201);
    expect(isDeliveredRequest({ kind: 'dof', parameters_json: null })).toBe(true);
  });
});

describe('lens request', () => {
  it('accepts no options and every option, and queues it', async () => {
    const { generation } = await createGeneration();
    const minimal = await create('lens', { generation_id: generation.short_id });
    expect(minimal.status).toBe(201);
    expect(minimal.body.kind).toBe('lens');
    expect(minimal.body.status).toBe('queued');
    const options = { center: [0.5, 0.9], strength: -0.6 };
    const full = await create('lens', { generation_id: generation.id, options });
    expect(full.status).toBe(201);
    expect(full.body.payload).toEqual({ generation_id: generation.id, options });
    const sphere = { center: [0.5, 0.7], strength: 0.8, shape: 'sphere', radius: 0.35 };
    expect((await create('lens', { generation_id: generation.id, options: sphere })).status).toBe(201);
  });

  it.each([
    ['center outside 0..1', { options: { center: [1.2, 0.5] } }],
    ['center with 1 element', { options: { center: [0.5] } }],
    ['strength above 1', { options: { strength: 1.5 } }],
    ['strength below -1', { options: { strength: -1.1 } }],
    ['strength 0', { options: { strength: 0 } }],
    ['an unknown shape', { options: { shape: 'ball' } }],
    ['a radius without sphere', { options: { radius: 0.3 } }],
    ['a radius below 0.05', { options: { shape: 'sphere', radius: 0.01 } }],
    ['an unknown option key', { options: { focus: [0.5, 0.5] } }],
    ['a profile', { profile: { name: 'x' } }],
  ])('rejects %s', async (_label, rest) => {
    const { generation } = await createGeneration();
    expect((await create('lens', { generation_id: generation.id, ...rest })).status).toBe(400);
  });

  it('is claimed by kinds filter, requires source_generation_id on its job, and counts as delivered', async () => {
    const source = await createGeneration();
    const lens = await create('lens', { generation_id: source.generation.id, options: { strength: 0.5 } });
    const claim = await req('/api/v1/requests/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ worker_id: 'w', kinds: ['lens'] }) });
    expect(((await claim.json()) as RequestBody).id).toBe(lens.body.id);

    const running = await createRequest({ kind: 'lens', status: 'running' });
    const missing = await postJson(`/api/v1/requests/${running.body.id}/jobs`, { idempotency_key: crypto.randomUUID(), seed: 1, index: 0 });
    expect(missing.status).toBe(400);
    expect(isDeliveredRequest({ kind: 'lens', parameters_json: null })).toBe(true);
  });
});

describe('photo request', () => {
  it('accepts the photo alone and every option, and queues it', async () => {
    const { generation } = await createGeneration();
    const minimal = await create('photo', { generation_id: generation.short_id, options: { photo: 'abc123' } });
    expect(minimal.status).toBe(201);
    expect(minimal.body.kind).toBe('photo');
    const options = { photo: 'abc123', place: [0.3, 0.9], height: 0.5, stand_at: [0.8, 0.4], nearer: 0.2, tilt: 0.4, bokeh: 0.6, focus: [0.8, 0.35], f_number: 2, focal_length: '85mm' };
    const full = await create('photo', { generation_id: generation.id, options });
    expect(full.status).toBe(201);
    expect(full.body.payload).toEqual({ generation_id: generation.id, options });
    expect((await create('photo', { generation_id: generation.id, options: { photo: 'abc123', focus: 'subject', stand_at: null } })).status).toBe(201);
    expect((await create('photo', { generation_id: generation.id, options: { photo: 'abc123', place: [0.3, 1.4] } })).status).toBe(201);
  });

  it.each([
    ['no options', {}],
    ['no photo', { options: { height: 0.5 } }],
    ['place x outside 0..1', { options: { photo: 'p', place: [1.2, 0.5] } }],
    ['place y above 1.5', { options: { photo: 'p', place: [0.5, 1.6] } }],
    ['height above 1.5', { options: { photo: 'p', height: 2 } }],
    ['nearer below 0', { options: { photo: 'p', nearer: -0.1 } }],
    ['a word focus other than subject', { options: { photo: 'p', focus: 'sign' } }],
    ['f_number above 22', { options: { photo: 'p', f_number: 30 } }],
    ['tilt above 1', { options: { photo: 'p', tilt: 1.5 } }],
    ['bokeh above 1', { options: { photo: 'p', bokeh: 1.5 } }],
    ['an empty focal_length', { options: { photo: 'p', focal_length: '' } }],
    ['an unknown option key', { options: { photo: 'p', blur: 1 } }],
  ])('rejects %s', async (_label, rest) => {
    const { generation } = await createGeneration();
    expect((await create('photo', { generation_id: generation.id, ...rest })).status).toBe(400);
  });

  it('is claimed by kinds filter and counts as delivered', async () => {
    const source = await createGeneration();
    const photo = await create('photo', { generation_id: source.generation.id, options: { photo: 'p' } });
    const claim = await req('/api/v1/requests/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ worker_id: 'w', kinds: ['photo'] }) });
    expect(((await claim.json()) as RequestBody).id).toBe(photo.body.id);
    expect(isDeliveredRequest({ kind: 'photo', parameters_json: null })).toBe(true);
  });
});

describe('saturation request', () => {
  it.each([
    ['no options', undefined],
    ['empty options', {}],
    ['strength 0', { strength: 0 }],
    ['strength 1', { strength: 1 }],
    ['strength 0.35', { strength: 0.35 }],
  ])('accepts %s', async (_label, options) => {
    const { generation } = await createGeneration();
    const res = await create('saturation', { generation_id: generation.id, ...(options === undefined ? {} : { options }) });
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe('saturation');
  });

  it.each([
    ['strength above 1', { options: { strength: 1.1 } }],
    ['strength below 0', { options: { strength: -0.1 } }],
    ['a non-numeric strength', { options: { strength: 'full' } }],
    ['an unknown option key', { options: { strength: 1, repin: true } }],
    ['an unknown payload key', { options: {}, bogus: 1 }],
  ])('rejects %s', async (_label, rest) => {
    const { generation } = await createGeneration();
    expect((await create('saturation', { generation_id: generation.id, ...rest })).status).toBe(400);
  });

  it('is claimed by kinds filter and counts as delivered', async () => {
    const source = await createGeneration();
    const saturation = await create('saturation', { generation_id: source.generation.id });
    const claim = await req('/api/v1/requests/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ worker_id: 'w', kinds: ['saturation'] }) });
    expect(((await claim.json()) as RequestBody).id).toBe(saturation.body.id);
    expect(isDeliveredRequest({ kind: 'saturation', parameters_json: null })).toBe(true);
  });
});

describe('claim', () => {
  it('claims redraw and deliver by kinds filter and leaves other kinds queued', async () => {
    const { generation } = await createGeneration();
    const finalize = await createRequest({ kind: 'finalize', status: 'queued', payload: { generation_id: generation.id, options: { keep_scene: true } } });
    const redraw = await create('redraw', { generation_id: generation.id, options: { method: 'hires', hires: 2048 } });
    const deliver = await create('deliver', { generation_id: generation.id });

    const claim = async (kinds: string[]) => {
      const res = await req('/api/v1/requests/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ worker_id: 'w', kinds }),
      });
      return res.status === 204 ? null : ((await res.json()) as RequestBody);
    };
    expect((await claim(['redraw', 'deliver']))?.id).toBe(redraw.body.id);
    expect((await claim(['redraw', 'deliver']))?.id).toBe(deliver.body.id);
    expect(await claim(['redraw', 'deliver'])).toBeNull();
    const stillQueued = await getJson<RequestBody>(`/api/v1/requests/${finalize.body.id}`);
    expect(stillQueued.body.status).toBe('queued');
    expect((await req('/api/v1/requests/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ worker_id: 'w', kinds: ['finalize'] }) })).status).toBe(400);
  });

  it('rejects creating a finalize request and names redraw and deliver', async () => {
    const { generation } = await createGeneration();
    const res = await create('finalize', { generation_id: generation.id, options: { keep_scene: true } });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/redraw.*deliver|deliver.*redraw/);
  });
});

describe('jobs and ingest', () => {
  it.each(['redraw', 'deliver'] as const)('%s job requires source_generation_id and its output refines the source', async (kind) => {
    const source = await createGeneration();
    const request = await createRequest({ kind, status: 'running' });

    const missing = await postJson(`/api/v1/requests/${request.body.id}/jobs`, { idempotency_key: crypto.randomUUID(), seed: 1, index: 0 });
    expect(missing.status).toBe(400);

    const job = await postJson<{ id: string }>(`/api/v1/requests/${request.body.id}/jobs`, {
      idempotency_key: crypto.randomUUID(),
      seed: 1,
      index: 0,
      source_generation_id: source.generation.short_id,
    });
    expect(job.status).toBe(201);

    const form = new FormData();
    form.set('metadata', JSON.stringify({ seed: 1, original_filename: 'out.png', comfy_output_index: 0 }));
    form.set('image', new File([TINY_PNG], 'out.png', { type: 'image/png' }));
    const ingested = await req(`/api/v1/jobs/${job.body.id}/generations`, { method: 'POST', body: form });
    expect(ingested.status).toBe(201);
    const out = (await ingested.json()) as { id: string };
    const row = await env.DB.prepare('SELECT refines_generation_id FROM generations WHERE id = ?')
      .bind(out.id)
      .first<{ refines_generation_id: string }>();
    expect(row?.refines_generation_id).toBe(source.generation.id);
  });
});

describe('derive_request through a redraw -> deliver chain', () => {
  it('resolves to the generate Generation across several hops', async () => {
    const raw = await createGeneration({ requestOverrides: { recipe: 'yukari', parameters: { pose: 'lounge' } } });
    const redrawn = await createGeneration({
      requestOverrides: { kind: 'redraw', parameters: { kind: 'redraw' } },
      jobOverrides: { source_generation_id: raw.generation.id },
    });
    const delivered = await createGeneration({
      requestOverrides: { kind: 'deliver', parameters: { kind: 'deliver' } },
      jobOverrides: { source_generation_id: redrawn.generation.id },
    });

    const call = await mcpToolCall<{ payload: { generation: Record<string, unknown>; references: Record<string, unknown>[] } }>('derive_request', {
      from_generation_id: delivered.generation.id,
      instruction: 'again',
      count: 1,
      semantic: { summary: 'x' },
      idempotency_key: crypto.randomUUID(),
    });
    expect(call.isError).toBe(false);
    expect(call.data?.payload.generation).toMatchObject({ recipe: 'yukari', parameters: { pose: 'lounge' } });
    expect(call.data?.payload.references[0]).toMatchObject({ generation_id: raw.generation.id });
  });
});

describe('MCP create_request', () => {
  it('queues redraw and deliver and enforces the same payload schema', async () => {
    const { generation } = await createGeneration();
    const redraw = await mcpToolCall<{ created: boolean; request: { kind: string } }>('create_request', {
      kind: 'redraw',
      payload: { generation_id: generation.id, options: { method: 'hires', hires: 2048 } },
      idempotency_key: crypto.randomUUID(),
    });
    expect(redraw.isError).toBe(false);
    expect(redraw.data?.request.kind).toBe('redraw');

    const deliver = await mcpToolCall<{ created: boolean; request: { kind: string } }>('create_request', {
      kind: 'deliver',
      payload: { generation_id: generation.id, options: { keep_scene: true } },
      idempotency_key: crypto.randomUUID(),
    });
    expect(deliver.isError).toBe(false);
    expect(deliver.data?.request.kind).toBe('deliver');

    const bad = await mcpToolCall('create_request', {
      kind: 'redraw',
      payload: { generation_id: generation.id, options: { denoise: 0.5 } },
      idempotency_key: crypto.randomUUID(),
    });
    expect(bad.isError).toBe(true);
  });
});

describe('worker asset read', () => {
  it('serves an asset at /g/{uuid}/assets/{role} with its content type', async () => {
    const { generation } = await createGeneration();
    const form = new FormData();
    form.set('metadata', JSON.stringify({ role: 'alpha' }));
    form.set('file', new File([TINY_PNG], 'alpha.png', { type: 'image/png' }));
    const put = await req(`/api/v1/generations/${generation.id}/assets`, { method: 'POST', body: form });
    expect(put.status).toBe(201);

    const res = await req(`/g/${generation.id}/assets/alpha`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/png');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(TINY_PNG);

    const json = new File([JSON.stringify({ model: 'm' })], 'cut.json', { type: 'application/json' });
    const form2 = new FormData();
    form2.set('metadata', JSON.stringify({ role: 'cut' }));
    form2.set('file', json);
    expect((await req(`/api/v1/generations/${generation.id}/assets`, { method: 'POST', body: form2 })).status).toBe(201);
    const cut = await req(`/g/${generation.id}/assets/cut`);
    expect(cut.status).toBe(200);
    expect(cut.headers.get('Content-Type')).toContain('application/json');
  });
});

describe('requests table rebuild', () => {
  it('accepts the new kinds and keeps the indexes', async () => {
    const indexes = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'requests'").all<{ name: string }>();
    const names = indexes.results.map((r) => r.name);
    for (const name of ['idx_requests_status_created_at', 'idx_requests_run_id', 'idx_requests_worker_id', 'idx_requests_short_id']) {
      expect(names).toContain(name);
    }
    for (const kind of ['redraw', 'deliver', 'dof', 'lens']) {
      expect((await createRequest({ kind: kind as 'redraw' | 'deliver' | 'dof' | 'lens' })).status).toBe(201);
    }
  });
});
