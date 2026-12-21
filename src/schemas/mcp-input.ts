// MCP tool の inputSchema。SDK が引数の検証と tools/list の JSON Schema 生成に使うので、宣言の形はクライアントから見える契約になる。
// REST と同じ語彙は schemas/request-payloads.ts など既存の宣言を借り、ここに二重定義しない。

import { z } from 'zod';
import { MODEL_FILTER_VALUES } from '../lib/model-family';
import { PHASES } from '../lib/phases';
import { creatableRequestKindSchema, requestKindFilterSchema, requestStatusSchema } from './requests';
import { presetKindSchema } from './presets';
import { publicationUrlSchema } from './publications';
import { addIssues } from './issues';
import { requestPayloadIssues } from '../lib/request-payload';
import { RECIPE_REF_RE, deriveRequestIssues } from '../lib/request-rules';

const jsonObject = z.record(z.string(), z.unknown());

/** derive_request が受ける patches。object 型で書くのは、必須キーを tools/list の JSON Schema に `required` として載せ、enqueue 前に弾くため。
 * 語彙はここでは検証しない（作成時の文法検査は lib/patch-grammar.ts）。 */
const patchesSchema = z.array(
  z.object({ target: z.string().min(1), op: z.string().min(1), reason: z.string().min(1) }).passthrough(),
);

export const idInputSchema = z.object({ id: z.string().min(1) });

export const getGenerationImageInputSchema = z.object({ short_id: z.string().min(1), width: z.number().optional(), asset: z.string().min(1).optional() });

export const getReferenceImageInputSchema = z.object({ reference: z.string().min(1), width: z.number().optional() });

export const getRequestInputSchema = z.object({ id: z.string().min(1), include_prompts: z.boolean().default(false) });

export const listRequestsInputSchema = z.object({
  status: requestStatusSchema.optional(),
  kind: requestKindFilterSchema.optional(),
  include_prompts: z.boolean().default(false),
});

export const getGenerationInputSchema = z.object({ generation_id: z.string().min(1), include_prompts: z.boolean().default(false) });

export const emptyInputSchema = z.object({});

/** REST の createRequestSchema と同じ封筒検証だが、`created_by` は tool 側で 'mcp' に固定するため受け取らない。 */
export const createRequestInputSchema = z
  .object({
    kind: creatableRequestKindSchema,
    payload: jsonObject,
    recipe_ref: z.string().regex(RECIPE_REF_RE).optional(),
    idempotency_key: z.string().min(1),
  })
  .superRefine((value, ctx) => addIssues(ctx, requestPayloadIssues(value.kind, value.payload)));

/** `derive_request` の入力。count と seeds の対応は request.json v1 (docs/generation-request.md) の request.seeds が Job 数と一致する必要があるための整合チェック。 */
export const deriveRequestInputSchema = z
  .object({
    from_generation_id: z.string().min(1),
    instruction: z.string().min(1),
    count: z.number().int().min(1).default(1),
    seeds: z.array(z.number().int()).optional(),
    parameters: jsonObject.optional(),
    patches: patchesSchema.optional(),
    replace_patches: z.boolean().default(false),
    semantic: z.object({ summary: z.string().min(1) }).passthrough(),
    reference: z.object({ aspect: z.string().optional(), instruction: z.string().optional() }).optional(),
    identity_override: z.string().trim().min(1).optional(),
    canvas_override: z.string().trim().min(1).optional(),
    idempotency_key: z.string().min(1),
    recipe_ref: z.string().regex(RECIPE_REF_RE).optional(),
  })
  .superRefine((value, ctx) => addIssues(ctx, deriveRequestIssues(value)));

export const generationLineageInputSchema = z.object({
  generation_id: z.string().min(1),
  depth: z.number().int().min(0).max(10).optional(),
});

/** 1:1 with GET /api/v1/generations's filters (src/lib/generations.ts queryGenerations). */
export const listGenerationsInputSchema = z.object({
  q: z.string().min(1).optional(),
  tag: z.string().min(1).optional(),
  published: z.boolean().optional(),
  reference: z.boolean().optional(),
  rating: z.enum(['bad', 'neutral', 'good']).optional(),
  bookmark: z.boolean().optional(),
  model: z.array(z.enum(MODEL_FILTER_VALUES)).min(1).optional(),
  phase: z.array(z.enum(PHASES)).min(1).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.number().int().min(1).optional(),
  offset: z.number().int().min(0).optional(),
});

/** `create_publication` の入力。generation_id は short_id / UUID どちらでも受ける。 */
export const createPublicationInputSchema = z.object({
  generation_id: z.string().min(1),
  url: publicationUrlSchema.nullable().optional(),
  published_at: z.string().min(1).optional(),
  idempotency_key: z.string().min(1).optional(),
});

export const listCatalogInputSchema = z.object({ recipe_ref: z.string().regex(RECIPE_REF_RE).default('production') });

export const getPoseInputSchema = z.object({
  recipe: z.string().min(1),
  pose: z.string().min(1),
  recipe_ref: z.string().regex(RECIPE_REF_RE).default('production'),
});

export const listPresetsInputSchema = z.object({
  recipe: z.string().min(1).optional(),
  kind: presetKindSchema.optional(),
  include_deprecated: z.boolean().optional(),
});

export const getPresetInputSchema = z.object({
  recipe: z.string().min(1),
  kind: presetKindSchema,
  name: z.string().min(1),
  version: z.number().int().positive().optional(),
});

export const setPosePinInputSchema = z.object({
  recipe: z.string().min(1),
  pose: z.string().min(1),
  generation_id: z.string().min(1),
  idempotency_key: z.string().min(1),
});
