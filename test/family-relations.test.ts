import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { getGenerationFamily } from '../src/lib/generation-family';
import { getGenerationByIdOrShortId } from '../src/lib/db';
import { createRequest, createGeneration, getJson, postJson } from './helpers';

function uniqueName(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

async function familyOf(generationId: string) {
  const generation = (await getGenerationByIdOrShortId(env.DB, generationId))!;
  return { generation, family: await getGenerationFamily(env.DB, generation) };
}

describe('Generation family: 素材参照 (request_references)', () => {
  it('lists the Generation referenced by this Generation\'s Request as a parent, and the consumer as a child', async () => {
    const { generation: source } = await createGeneration();
    const { generation: consumer, request: consumerRequest } = await createGeneration({
      requestOverrides: { references: [{ source_generation_id: source.id, purpose: 'composition', aspect: 'pose' }] },
    });

    const parent = await familyOf(consumer.id);
    expect(parent.family.parents).toHaveLength(1);
    expect(parent.family.parents[0]).toMatchObject({
      kind: 'reference',
      href: `/g/${source.short_id}`,
      detail: 'purpose: composition / aspect: pose',
    });
    expect(parent.family.parents[0]!.caption).toBeUndefined();

    const child = await familyOf(source.id);
    expect(child.family.children).toHaveLength(1);
    expect(child.family.children[0]).toMatchObject({
      kind: 'reference',
      href: `/g/${consumer.short_id}`,
      caption: 'via request',
      detail: 'purpose: composition / aspect: pose',
    });
    expect(consumerRequest.id).toBeTruthy();
  });

  it('skips a consumer Request that has no Generation yet', async () => {
    const { generation: source } = await createGeneration();
    await createRequest({ references: [{ source_generation_id: source.id }] });

    const { family } = await familyOf(source.id);
    expect(family.children).toEqual([]);
  });

  it('is empty when nothing is related', async () => {
    const { generation } = await createGeneration();
    const { family } = await familyOf(generation.id);
    expect(family).toEqual({ parents: [], children: [] });
  });
});

describe('Generation family: 仕上げ元 (refines_generation_id)', () => {
  it('shows the source as a Refinement parent and the refined Generation as a Refinement child, without a retry relation family', async () => {
    const raw = await createGeneration();
    const refined = await createGeneration({
      jobOverrides: { source_generation_id: raw.generation.id },
    });

    const parent = await familyOf(refined.generation.id);
    expect(parent.family.parents).toHaveLength(1);
    expect(parent.family.parents[0]).toMatchObject({ kind: 'refinement', href: `/g/${raw.generation.short_id}` });

    const child = await familyOf(raw.generation.id);
    expect(child.family.children).toHaveLength(1);
    expect(child.family.children[0]).toMatchObject({ kind: 'refinement', href: `/g/${refined.generation.short_id}` });
  });
});

describe('Generation detail: references / used_by (request ids)', () => {
  it('lists Requests that used this Generation as reference material', async () => {
    const { generation } = await createGeneration();
    const consumer = await createRequest({
      references: [{ source_generation_id: generation.id, purpose: 'composition', aspect: 'outfit' }],
    });

    const detail = await getJson<{
      references: { target_request_id: string; purpose: string | null }[];
      used_by: { request_id: string; purpose: string | null; aspect: string | null }[];
    }>(`/api/v1/generations/${generation.id}`);
    expect(detail.body.used_by).toHaveLength(1);
    expect(detail.body.used_by[0]).toMatchObject({ request_id: consumer.body.id, purpose: 'composition', aspect: 'outfit' });
    expect(detail.body.used_by[0]).not.toHaveProperty('batch_id');
    expect(detail.body.references[0]).toMatchObject({ target_request_id: consumer.body.id, purpose: 'composition' });
    expect(detail.body.references[0]).not.toHaveProperty('target_batch_id');
  });

  it('is also present on the /context endpoint and empty when unused', async () => {
    const { generation } = await createGeneration();
    const context = await getJson<{ used_by: unknown[]; references: unknown[] }>(
      `/api/v1/generations/${generation.id}/context`,
    );
    expect(context.body.used_by).toEqual([]);
    expect(context.body.references).toEqual([]);
  });
});
