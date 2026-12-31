import { Hono } from 'hono';
import { recipeCatalogEnvelopeSchema } from '../schemas/catalogs';
import { RECIPE_REF_RE } from '../lib/request-rules';
import { findBackdrops, getCatalog, listCatalogs, putCatalog, summarizeCatalog } from '../lib/catalogs';
import { PREVIEW_ASPECTS, readCatalogImage, withImageUrls, type CatalogImageType } from '../lib/catalog-images';
import { badRequest, notFound } from '../lib/errors';
import { parseOrThrow } from '../lib/validate';
import type { AppEnv } from '../types';

export const catalogs = new Hono<AppEnv>();

function requireRecipeRef(raw: string): string {
  if (!RECIPE_REF_RE.test(raw)) throw badRequest(`invalid recipe_ref '${raw}'`);
  return raw;
}

catalogs.get('/', async (c) => {
  const items = await listCatalogs(c.env.DB);
  return c.json({ items });
});

catalogs.put('/:recipe_ref', async (c) => {
  const recipeRef = requireRecipeRef(c.req.param('recipe_ref'));
  const doc = parseOrThrow(recipeCatalogEnvelopeSchema, await c.req.json());
  const row = await putCatalog(c.env.DB, c.env.IMAGES, recipeRef, doc);
  return c.json({
    recipe_ref: row.recipe_ref,
    published_at: row.published_at,
    updated_at: row.updated_at,
    ...summarizeCatalog(doc),
  });
});

catalogs.get('/:recipe_ref', async (c) => {
  const recipeRef = requireRecipeRef(c.req.param('recipe_ref'));
  const found = await getCatalog(c.env.DB, recipeRef);
  if (!found) throw notFound('recipe catalog');
  return c.json({
    recipe_ref: found.row.recipe_ref,
    published_at: found.row.published_at,
    updated_at: found.row.updated_at,
    ...withImageUrls(found.doc, recipeRef, found.row.updated_at),
  });
});

function imageResponse(body: BodyInit, type: CatalogImageType): Response {
  return new Response(body, { headers: { 'Content-Type': `image/${type}`, 'Cache-Control': 'public, max-age=31536000, immutable' } });
}

async function findBackdrop(db: D1Database, rawRecipeRef: string, name: string, recipe: string | undefined) {
  const found = await getCatalog(db, requireRecipeRef(rawRecipeRef));
  if (!found) throw notFound('recipe catalog');
  return findBackdrops(found.doc, recipe).find((b) => b.name === name);
}

// `?recipe=` picks that recipe's `deliver.backdrops` (same names, different colours). Callers cache-bust these
// otherwise-immutable URLs with a `?v=<catalog updated_at>` query.
catalogs.get('/:recipe_ref/backdrops/:file', async (c) => {
  const file = c.req.param('file');
  if (!file.endsWith('.png')) throw notFound('backdrop thumbnail');
  const backdrop = await findBackdrop(c.env.DB, c.req.param('recipe_ref'), file.slice(0, -'.png'.length), c.req.query('recipe'));
  const body = backdrop ? await readCatalogImage(c.env.IMAGES, backdrop.thumbnail, 'png') : null;
  if (!body) throw notFound('backdrop thumbnail');
  return imageResponse(body, 'png');
});

catalogs.get('/:recipe_ref/backdrops/:name/:file', async (c) => {
  const file = c.req.param('file');
  const aspect = PREVIEW_ASPECTS.find((a) => file === `${a}.webp`);
  if (!aspect) throw notFound('backdrop preview');
  const backdrop = await findBackdrop(c.env.DB, c.req.param('recipe_ref'), c.req.param('name'), c.req.query('recipe'));
  const value = backdrop?.previews?.[aspect];
  const body = value ? await readCatalogImage(c.env.IMAGES, value, 'webp') : null;
  if (!body) throw notFound('backdrop preview');
  return imageResponse(body, 'webp');
});
