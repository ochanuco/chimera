import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { getJson, mcpToolCall, postJson, req } from './helpers';

const PNG_A = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const PNG_B = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const png = (b64: string) => `data:image/png;base64,${b64}`;
// 配信は bytes を素通しするので、RIFF....WEBP の見出しがあれば中身は問わない。
const webp = (tag: string) => `data:image/webp;base64,${btoa(`RIFF0000WEBP${tag}`)}`;
const previews = (tag: string) => ({ portrait: webp(`${tag}p`), square: webp(`${tag}s`), landscape: webp(`${tag}l`) });

const SETS = [{ name: 'drawn', label: '薄紫と桃', lines: [{ line: '#4a3152', rim: '#2e2236' }], papers: ['#ffffff', '#e9dff5'] }];

function catalog(tag: string, thumb = PNG_A) {
  const backdrop = { name: 'crayon', label: 'クレヨン', night: false, set: 'drawn', paper: '#e9dff5', thumbnail: png(thumb) };
  return {
    schema_version: 3,
    recipes: [
      { name: 'yukari', poses: [], deliver: { backdrop_sets: SETS, backdrops: [{ ...backdrop, previews: previews(tag) }] } },
      { name: 'akari', poses: [], deliver: { backdrop_sets: SETS, backdrops: [{ ...backdrop, previews: previews(tag) }] } },
    ],
    patches: {},
    backdrops: [backdrop],
  };
}

const ref = () => `ref-${crypto.randomUUID()}`;

async function stored(recipeRef: string) {
  const row = await env.DB.prepare('SELECT catalog_json FROM recipe_catalogs WHERE recipe_ref = ?').bind(recipeRef).first<{ catalog_json: string }>();
  return row!.catalog_json;
}

const keysIn = (json: string) => [...new Set([...json.matchAll(/r2:(catalog-images\/[0-9a-f]{64}\.(?:png|webp))/g)].map((m) => m[1]!))];
const exists = async (key: string) => (await env.IMAGES.head(key)) !== null;

async function publish(recipeRef: string, doc: unknown) {
  return postJson(`/api/v1/catalogs/${recipeRef}`, doc, 'PUT');
}

describe('catalog backdrop images in R2', () => {
  it('stores references only, one object per distinct image', async () => {
    const recipeRef = ref();
    expect((await publish(recipeRef, catalog(recipeRef))).status).toBe(200);
    const json = await stored(recipeRef);
    expect(json).not.toContain('data:image');
    const keys = keysIn(json);
    expect(keys).toHaveLength(4);
    for (const key of keys) expect(await exists(key)).toBe(true);
  });

  it('does not put an object the previous document of the ref already references', async () => {
    const recipeRef = ref();
    await publish(recipeRef, catalog(recipeRef));
    const keys = keysIn(await stored(recipeRef));
    await env.IMAGES.delete(keys);
    await publish(recipeRef, catalog(recipeRef));
    for (const key of keys) expect(await exists(key)).toBe(false);
  });

  it('deletes what a republish drops, except what another catalog still references', async () => {
    const first = ref();
    const second = ref();
    const tag = crypto.randomUUID();
    await publish(first, catalog(tag));
    await publish(second, catalog(tag));
    const before = keysIn(await stored(first));
    await publish(first, catalog(`${tag}-next`));
    for (const key of before) expect(await exists(key)).toBe(true);
    await publish(second, catalog(`${tag}-next`));
    for (const key of before) expect(await exists(key)).toBe(key.endsWith('.png'));
  });

  it('keeps the publish when the cleanup fails', async () => {
    const recipeRef = ref();
    const broken = ref();
    await publish(recipeRef, catalog(recipeRef));
    await env.DB.prepare('INSERT INTO recipe_catalogs (recipe_ref, catalog_json, published_at, updated_at) VALUES (?, ?, ?, ?)')
      .bind(broken, '{', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
      .run();
    try {
      expect((await publish(recipeRef, catalog(`${recipeRef}-next`))).status).toBe(200);
    } finally {
      await env.DB.prepare('DELETE FROM recipe_catalogs WHERE recipe_ref = ?').bind(broken).run();
    }
  });

  it('serves thumbnails and previews from R2 with an immutable cache header', async () => {
    const recipeRef = ref();
    await publish(recipeRef, catalog(recipeRef));
    const thumb = await req(`/api/v1/catalogs/${recipeRef}/backdrops/crayon.png?recipe=akari`);
    expect(thumb.status).toBe(200);
    expect(thumb.headers.get('content-type')).toBe('image/png');
    const preview = await req(`/api/v1/catalogs/${recipeRef}/backdrops/crayon/square.webp?recipe=yukari&v=1`);
    expect(preview.status).toBe(200);
    expect(preview.headers.get('content-type')).toBe('image/webp');
    expect(preview.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(await preview.text()).toBe(`RIFF0000WEBP${recipeRef}s`);
    expect((await req(`/api/v1/catalogs/${recipeRef}/backdrops/crayon/wide.webp?recipe=yukari`)).status).toBe(404);
    // the top-level list carries no previews
    expect((await req(`/api/v1/catalogs/${recipeRef}/backdrops/crayon/square.webp`)).status).toBe(404);
  });

  it('serves a document stored with inline data URIs', async () => {
    const recipeRef = ref();
    await env.DB.prepare('INSERT INTO recipe_catalogs (recipe_ref, catalog_json, published_at, updated_at) VALUES (?, ?, ?, ?)')
      .bind(recipeRef, JSON.stringify(catalog('inline')), '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
      .run();
    expect((await req(`/api/v1/catalogs/${recipeRef}/backdrops/crayon.png`)).status).toBe(200);
    const preview = await req(`/api/v1/catalogs/${recipeRef}/backdrops/crayon/portrait.webp?recipe=yukari`);
    expect(await preview.text()).toBe('RIFF0000WEBPinlinep');
    const full = await getJson<{ backdrops: { thumbnail: string }[] }>(`/api/v1/catalogs/${recipeRef}`);
    expect(full.body.backdrops[0]!.thumbnail).toBe(png(PNG_A));
    await publish(recipeRef, catalog('inline', PNG_B));
    expect(await stored(recipeRef)).not.toContain('data:image');
  });

  it('returns image route URLs, not R2 keys, in the full document', async () => {
    const recipeRef = ref();
    await publish(recipeRef, catalog(recipeRef));
    const full = await getJson<{ recipes: { deliver: { backdrops: { thumbnail: string; previews: Record<string, string> }[] } }[] }>(
      `/api/v1/catalogs/${recipeRef}`,
    );
    const own = full.body.recipes[0]!.deliver.backdrops[0]!;
    expect(own.thumbnail).toMatch(new RegExp(`^/api/v1/catalogs/${recipeRef}/backdrops/crayon\\.png\\?recipe=yukari&v=`));
    expect(own.previews.landscape).toContain('/backdrops/crayon/landscape.webp?recipe=yukari&v=');
    expect((await req(own.previews.landscape!)).status).toBe(200);
    expect(JSON.stringify(full.body)).not.toContain('r2:');
  });

  it('keeps image data and references out of the summaries', async () => {
    const recipeRef = ref();
    const put = await publish(recipeRef, catalog(recipeRef));
    const list = await getJson<{ items: { recipe_ref: string }[] }>('/api/v1/catalogs');
    const tool = await mcpToolCall('list_catalog', { recipe_ref: recipeRef });
    for (const summary of [put.body, list.body.items.find((i) => i.recipe_ref === recipeRef), tool.data]) {
      expect(JSON.stringify(summary)).not.toMatch(/data:image|r2:|catalog-images|previews|thumbnail/);
      expect(summary).toMatchObject({
        backdrops: [{ name: 'crayon', label: 'クレヨン', night: false, set: 'drawn', paper: '#e9dff5' }],
        recipes: [{ deliver: { backdrop_sets: SETS, backdrops: [{ set: 'drawn', paper: '#e9dff5' }] } }, {}],
      });
    }
  });

  it.each([
    ['a broken base64 thumbnail', { thumbnail: 'data:image/png;base64,@@@' }],
    ['a thumbnail that is not a PNG', { thumbnail: `data:image/png;base64,${btoa('not a png')}` }],
    ['a reference in place of an image', { thumbnail: `r2:catalog-images/${'a'.repeat(64)}.png` }],
    ['an R2 key in place of an image', { thumbnail: 'r2:generations/abc/original.png' }],
    ['a preview that is not WebP', { thumbnail: png(PNG_A), previews: { portrait: png(PNG_A) } }],
    ['previews that is not an object', { thumbnail: png(PNG_A), previews: 'x' }],
  ])('rejects %s with 400 and writes nothing', async (_name, fields) => {
    const recipeRef = ref();
    const doc = { schema_version: 3, recipes: [], patches: {}, backdrops: [{ name: 'crayon', label: 'クレヨン', ...fields }] };
    expect((await publish(recipeRef, doc)).status).toBe(400);
    expect((await req(`/api/v1/catalogs/${recipeRef}`)).status).toBe(404);
  });
});
