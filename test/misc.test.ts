import { describe, expect, it } from 'vitest';
import { createGeneration, req } from './helpers';

describe('Canonical /g/{short_id} page', () => {
  it('renders the HTML Generation Detail page by default', async () => {
    const { generation } = await createGeneration();
    const res = await req(`/g/${generation.short_id}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const body = await res.text();
    expect(body).toContain(generation.short_id);
  });

  it('returns JSON pointers when ?format=json is requested', async () => {
    const { generation } = await createGeneration();
    const res = await req(`/g/${generation.short_id}?format=json`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ canonical_url: generation.canonical_url });
  });

  it('404s for an unknown short_id', async () => {
    const res = await req('/g/zzzzzz');
    expect(res.status).toBe(404);
  });
});
