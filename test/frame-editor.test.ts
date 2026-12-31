import { describe, expect, it } from 'vitest';
import { findStageFrameDefaults } from '../src/lib/catalogs';
import { groupBackdrops, type FrameBackdrop } from '../src/lib/frame-catalog';
import { DEFAULT_STAGE_FRAME } from '../src/lib/request-rules';
import { frameJs } from '../src/ui/frame-editor';
import { createGeneration, postJson, req, TINY_PNG } from './helpers';

// クライアントの DOM を持たない部分を、ページ無し (getElementById が null) で読み込んで呼ぶ。
function client(): Record<string, any> {
  const window: Record<string, any> = {};
  new Function('window', 'document', frameJs)(window, { getElementById: () => null });
  return window.ChimeraFrame;
}

const SETS = [
  { name: 'drawn', label: '薄紫と桃', lines: [{ line: '#4a3152', rim: '#2e2236' }, { line: '#d9889f', rim: '#8d5968' }], papers: ['#ffffff', '#fbf5ea'] },
  { name: 'cream', label: '生成りと紫', lines: [{ line: '#5b4a7a', rim: '#3b3050' }, { line: '#b9a37c', rim: '#786a51' }], papers: ['#fdf8ee', '#f2ead8'] },
];
const DATA = {
  backdrops: [
    { name: 'dots', set: 'drawn', paper: '#fff0f5' },
    { name: 'dots-cream', set: 'cream', paper: '#fdf8ee' },
  ],
  sets: SETS,
  defaults: { sides: { top: 'out', right: 'cut', bottom: 'cut', left: 'cut' }, line: { color: '#4a3152', width: 0.6, pattern: 'solid' }, rim: { color: '#2e2236', width: 0.25 }, paper: null, expand: true },
};

function workbenchState(frame = client()) {
  const d = frame.baseDefaults(DATA.defaults);
  const state = frame.initialState(d);
  state.box = [...DEFAULT_STAGE_FRAME.box];
  state.sides = { ...DEFAULT_STAGE_FRAME.sides };
  state.backdrop = { kind: 'pattern', name: 'dots' };
  return { frame, d, state };
}

const DEFAULT_OPTIONS = {
  backdrop: 'dots',
  shadow_from: null,
  frame: { box: [0.05, 0.05, 0.95, 0.95], sides: { top: 'out', right: 'out', bottom: 'out', left: 'out' } },
};

async function accepted(options: unknown) {
  const { generation } = await createGeneration();
  const res = await postJson<{ payload: unknown }>('/api/v1/requests', {
    kind: 'stage',
    payload: { generation_id: generation.id, options },
    idempotency_key: crypto.randomUUID(),
    created_by: 'gui',
  });
  expect(res.status).toBe(201);
  expect(res.body.payload).toEqual({ generation_id: generation.id, options });
}

describe('frame editor payload', () => {
  it('leaves line, rim and paper to the worker for the default choice on the workbench', async () => {
    const { frame, d, state } = workbenchState();
    const options = frame.buildOptions(state, true, d);
    expect(options).toEqual(DEFAULT_OPTIONS);
    await accepted(options);
  });

  it('sends what differs from the recipe defaults', async () => {
    const { frame, d, state } = workbenchState();
    Object.assign(state, { lineColor: '#d9889f', rimColor: '#8d5968', paper: '#fbf5ea' });
    state.sides.bottom = 'behind';
    const options = frame.buildOptions(state, true, d);
    expect(options.frame).toEqual({
      box: DEFAULT_OPTIONS.frame.box,
      sides: { top: 'out', right: 'out', bottom: 'behind', left: 'out' },
      line: { color: '#d9889f', width: 0.6 },
      rim: { color: '#8d5968', width: 0.25 },
      paper: '#fbf5ea',
    });
    await accepted(options);
  });

  it('sends line and rim as null for なし, and no frame for 枠なし', async () => {
    const { frame, d, state } = workbenchState();
    state.lineOn = false;
    const none = frame.buildOptions(state, true, d);
    expect(none.frame).toMatchObject({ line: null, rim: null });
    expect(none.frame).not.toHaveProperty('paper');
    await accepted(none);
    state.framed = false;
    const unframed = frame.buildOptions(state, true, d);
    expect(unframed).toEqual({ backdrop: 'dots', shadow_from: null });
    await accepted(unframed);
  });

  it('keeps sending line, rim, expand and canvas from /frame', async () => {
    const { frame, d, state } = workbenchState();
    const options = frame.buildOptions(state, false, d);
    expect(options.frame).toEqual({
      ...DEFAULT_OPTIONS.frame,
      line: { color: '#4a3152', width: 0.6, pattern: 'solid' },
      rim: { color: '#2e2236', width: 0.25 },
      expand: { top: true, right: true, bottom: true, left: true },
      canvas: [null, null, null, null],
    });
    await accepted(options);
  });

  it('carries the chosen line and paper to the same position of another set', () => {
    const { frame, d, state } = workbenchState();
    Object.assign(state, { lineColor: '#d9889f', rimColor: '#8d5968', paper: '#fbf5ea' });
    const moved = frame.withBackdrop(state, 'dots-cream', DATA, d, 'drawn');
    expect([moved.lineColor, moved.rimColor, moved.paper, moved.backdrop.name]).toEqual(['#b9a37c', '#786a51', '#f2ead8', 'dots-cream']);
    // おまかせと、見本に無い色は動かさない。
    const custom = frame.withBackdrop({ ...state, lineColor: '#123456', paper: null }, 'dots-cream', DATA, d, 'drawn');
    expect([custom.lineColor, custom.paper]).toEqual(['#123456', null]);
  });

  it('picks the preview aspect from the box shape', () => {
    const { previewAspect } = client();
    expect([previewAspect(700, 1000), previewAspect(1000, 1000), previewAspect(1300, 1000)]).toEqual(['portrait', 'square', 'landscape']);
  });
});

const bd = (name: string, set: string | null, night = false) => ({ name, label: name, night, set, paper: null, thumbnail: null, previews: null }) as FrameBackdrop;

describe('groupBackdrops', () => {
  it('splits by set, with night patterns and unknown sets apart', () => {
    const groups = groupBackdrops([bd('a', 'drawn'), bd('a-night', 'drawn', true), bd('b', 'cream'), bd('c', 'gone')], SETS);
    expect(groups.map((g) => [g.key, g.label, g.backdrops.map((b) => b.name)])).toEqual([
      ['set:drawn', '薄紫と桃', ['a']],
      ['set:cream', '生成りと紫', ['b']],
      ['night', '夜', ['a-night']],
      ['other', 'その他', ['c']],
    ]);
  });

  it('keeps one ungrouped list for a catalog without sets', () => {
    expect(groupBackdrops([bd('a', null), bd('a-night', null, true)], []).map((g) => [g.key, g.backdrops.length])).toEqual([['all', 2]]);
  });
});

const DATA_URI = `data:image/png;base64,${btoa(String.fromCharCode(...TINY_PNG))}`;
const WEBP_URI = `data:image/webp;base64,${btoa('RIFF\x04\x00\x00\x00WEBP')}`;

function attribute(html: string, name: string): any {
  const raw = html.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? '';
  return JSON.parse(raw.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
}

describe('workbench and /frame with a catalog that has sets and previews', () => {
  it('hands both pages the same grouped backdrops by URL, never image data', async () => {
    const recipe = `fr-sets-${crypto.randomUUID()}`;
    const catalog = {
      schema_version: 3 as const,
      recipes: [
        {
          name: recipe,
          poses: [],
          stage: { frame: { line: { color: '#4a3152', width: 0.6 }, rim: { color: '#2e2236', width: 0.25 } } },
          deliver: {
            backdrop_sets: SETS,
            backdrops: [
              { name: 'dots', label: '水玉', thumbnail: DATA_URI, set: 'drawn', paper: '#fff0f5', previews: { portrait: WEBP_URI, square: WEBP_URI, landscape: WEBP_URI } },
              { name: 'dots-night', label: '水玉（夜）', thumbnail: DATA_URI, night: true, set: 'drawn', paper: '#ffffff' },
              { name: 'dots-cream', label: '水玉（生成り）', thumbnail: DATA_URI, set: 'cream', paper: '#fdf8ee' },
            ],
          },
        },
      ],
      patches: {},
    };
    expect((await postJson('/api/v1/catalogs/production', catalog, 'PUT')).status).toBe(200);
    const { generation: root } = await createGeneration({ requestOverrides: { recipe } });

    const work = await (await req(`/work/${root.short_id}`)).text();
    expect(work).not.toContain('data:image/');
    for (const group of ['set:drawn', 'set:cream', 'night']) expect(work).toContain(`data-fr-group="${group}"`);
    const data = attribute(work, 'data-frame');
    expect(data.sets).toEqual(SETS);
    expect(data.defaults).toEqual(findStageFrameDefaults(catalog, recipe));
    expect(data.backdrops[0]).toMatchObject({ name: 'dots', set: 'drawn', paper: '#fff0f5' });
    expect(data.backdrops[0].previews.portrait).toContain('/backdrops/dots/portrait.webp?recipe=');
    expect(data.backdrops[1].previews).toBeNull();

    for (const role of ['layer-figure', 'layer-outline']) {
      const form = new FormData();
      form.set('metadata', JSON.stringify({ role }));
      form.set('file', new File([TINY_PNG], 'layer.png', { type: 'image/png' }));
      expect((await req(`/api/v1/generations/${root.id}/assets`, { method: 'POST', body: form })).status).toBe(201);
    }
    const frame = await (await req(`/frame/${root.short_id}`)).text();
    expect(frame).not.toContain('data:image/');
    expect(attribute(frame, 'data-initial').frame).toEqual(data);
    for (const part of ['data-fr-group="set:cream"', 'data-fr-backdrop="dots-cream"', 'data-fr-shelf', 'data-fr-keep', 'data-fr-tool="erase"']) {
      expect(frame).toContain(part);
    }
  });
});

describe('workbench and /frame with a catalog without sets, papers or previews', () => {
  it('offers one ungrouped list that still marks the night patterns', async () => {
    const recipe = `fr-old-${crypto.randomUUID()}`;
    const catalog = {
      schema_version: 3 as const,
      recipes: [
        {
          name: recipe,
          poses: [],
          deliver: {
            backdrops: [
              { name: 'stickers', label: 'ステッカー', thumbnail: DATA_URI, night: false },
              { name: 'stickers-night', label: 'ステッカー（夜）', thumbnail: DATA_URI, night: true },
            ],
          },
        },
      ],
      patches: {},
    };
    expect((await postJson('/api/v1/catalogs/production', catalog, 'PUT')).status).toBe(200);
    const { generation: root } = await createGeneration({ requestOverrides: { recipe } });
    for (const role of ['layer-figure', 'layer-outline']) {
      const form = new FormData();
      form.set('metadata', JSON.stringify({ role }));
      form.set('file', new File([TINY_PNG], 'layer.png', { type: 'image/png' }));
      expect((await req(`/api/v1/generations/${root.id}/assets`, { method: 'POST', body: form })).status).toBe(201);
    }

    const work = await (await req(`/work/${root.short_id}`)).text();
    const frame = await (await req(`/frame/${root.short_id}`)).text();
    for (const html of [work, frame]) {
      expect(html).not.toContain('data-fr-group');
      expect(html).toMatch(/data-fr-backdrop="stickers" data-fr-in="all" aria-pressed="false">/);
      expect(html).toMatch(/data-fr-backdrop="stickers-night" data-fr-in="all" data-fr-night=""/);
    }
    for (const data of [attribute(work, 'data-frame'), attribute(frame, 'data-initial').frame]) {
      expect(data.sets).toEqual([]);
      expect(data.backdrops.map((b: FrameBackdrop) => [b.name, b.set, b.paper, b.previews])).toEqual([
        ['stickers', null, null, null],
        ['stickers-night', null, null, null],
      ]);
    }
  });
});
