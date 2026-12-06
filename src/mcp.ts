// chimera ドメインへの MCP インターフェース。docs/experiment-agent.md 参照。
// tool ハンドラは REST routes と同じ src/lib/*.ts の関数を呼び、guardrails (404/409) を二重に持たない。
// ApiError は握りつぶさず投げる: McpServer の tools/call ハンドラが catch してそのまま tool error のメッセージにする。

// 読み取り tool には readOnlyHint を付ける（annotation が無いと副作用ありとみなし、承認待ちで結果を返さない client がある）。
import { McpServer } from '@modelcontextprotocol/server';
import { badRequest, notFound } from './lib/errors';
import { generatePayloadPatches } from './lib/patch-grammar';
import {
  createExperimentRun,
  createExperimentWithArms,
  createPoseSweep,
  getExperimentDetail,
  getExperimentOr404,
  getRunOr404,
  getRunWithExperimentContext,
  latestRunByExperiment,
  listGenerationsLightForRun,
  queryExperiments,
  resolveGenerationOr404,
  updateExperimentRun,
  evaluationOverall,
} from './lib/experiments';
import {
  createRequest,
  getRequestOr404,
  listRequests,
  defaultRecipeRef,
  buildDerivedRequestPayload,
  resolveDerivationSource,
} from './lib/requests';
import { getGenerationDetail, queryGenerations } from './lib/generations';
import { getGenerationLineage } from './lib/lineage';
import { getCatalog, summarizeCatalog, findCatalogPose } from './lib/catalogs';
import { getPresetRow, listPresets, recipeHasPresets, resolvePreset, serializeResolvedPreset } from './lib/presets';
import { promoteGenerationToPreset, promoteGenerationToProfile } from './lib/promote';
import { attachReferences, getCurrentReference, referenceView, setPoseReference } from './lib/preset-references';
import { buildPlainRenderRequest } from './lib/plain-render';
import { withDraftCanvas } from './lib/draft-canvas';
import { createObservation, getObservation, listObservations } from './lib/observations';
import { TEMPORARY_RECORD_RETENTION_DAYS } from './lib/temporary-records';
import { createPublication, serializePublication } from './lib/publications';
import { getReferenceSafety, isReadableReference, referenceImageKey, referenceVerdict } from './lib/reference-images';
import { getReferenceByIdOrShortId } from './lib/reference-renders';
import { computeSafetyVerdict, getSafetyForGeneration, publishWarningFor, type SafetyRating } from './lib/safety';
import { getGpuStatus } from './lib/gpu-wake';
import { notifyHub, type Waitable } from './lib/hub-notify';
import { canonicalExperimentUrl, canonicalGenerationUrl, serializeExperimentRun, serializeRequest } from './lib/serialize';
import { mcpOutputs } from './schemas/mcp-output';
import { presetPromoteRequestSchema, presetPromoteProfileRequestSchema } from './schemas/presets';
import {
  attachGenerationInputSchema,
  createExperimentInputSchema,
  sweepPatchInputSchema,
  createRequestInputSchema,
  createRunInputSchema,
  deliverGenerationInputSchema,
  deriveRequestInputSchema,
  dofGenerationInputSchema,
  emptyInputSchema,
  generationLineageInputSchema,
  getCatalogPoseInputSchema,
  getGenerationImageInputSchema,
  getReferenceImageInputSchema,
  getGenerationInputSchema,
  getPresetInputSchema,
  getRequestInputSchema,
  getRunInputSchema,
  idInputSchema,
  lensGenerationInputSchema,
  lightingGenerationInputSchema,
  trailGenerationInputSchema,
  saturationGenerationInputSchema,
  listCatalogInputSchema,
  listExperimentsInputSchema,
  listGenerationsInputSchema,
  listObservationsInputSchema,
  listPresetsInputSchema,
  listRequestsInputSchema,
  photoGenerationInputSchema,
  plainRenderInputSchema,
  recordObservationInputSchema,
  recordPublicationInputSchema,
  redrawGenerationInputSchema,
  setDecisionInputSchema,
  setEvaluationInputSchema,
  setPoseReferenceInputSchema,
  stageGenerationInputSchema,
} from './schemas/mcp-input';
import { parseJsonObjectOrNull } from './lib/overrides';
import { mergedBaseParameters } from './lib/experiment-rules';
import type { StandardSchemaV1 } from './lib/standard-schema';
import { foldGenerationDetailPrompts, foldRequestPayloadPrompts } from './lib/prompt-fold';
import { MAX_TRANSFORM_INPUT_BYTES, generationPreviewR2Key } from './lib/generation-preview';
import type { Bindings, RequestRow } from './types';
import { enqueueWaitMs, settleRequest } from './lib/request-settle';

/** MCP client の 1 MiB レスポンス上限に合わせる。base64 化で 4/3 に膨れる分と JSON-RPC envelope の余裕を見て 700 KiB に切り詰める。 */
const MAX_RETURNED_IMAGE_BYTES = 700 * 1024;

/** 透過 PNG を JPEG に落とすときの下地。alpha=0 が黒にならないようにする。 */
const JPEG_FLATTEN_BACKGROUND = '#f2f2f2';

const DEFAULT_IMAGE_WIDTH = 768;
const MIN_IMAGE_WIDTH = 256;
const MAX_IMAGE_WIDTH = 1024;

function clampImageWidth(width: number | undefined): number {
  if (width === undefined) return DEFAULT_IMAGE_WIDTH;
  return Math.min(MAX_IMAGE_WIDTH, Math.max(MIN_IMAGE_WIDTH, Math.round(width)));
}

/** looseObject が付ける string index signature を落とす。これが残ると interface 由来の戻り値が構造的に代入不能になる。 */
type Declared<T> = T extends readonly (infer U)[]
  ? Declared<U>[]
  : T extends object
    ? { [K in keyof T as string extends K ? never : K]: Declared<T[K]> }
    : T;

/** MCP で返す画像を JPEG に縮める。変換に失敗したら元のまま返す（呼び手が大きさで判断する）。 */
async function downscaleForInline(env: Bindings, object: R2ObjectBody, width: number | undefined): Promise<{ bytes: Uint8Array; mimeType: string }> {
  // transform 用と失敗時フォールバック用に body を分ける（成功すればフォールバック側は読まれず捨てられる）。
  const [forTransform, forFallback] = object.body.tee();
  try {
    const result = await env.IMAGE_TRANSFORM.input(forTransform)
      .transform({ width: clampImageWidth(width), background: JPEG_FLATTEN_BACKGROUND })
      .output({ format: 'image/jpeg', quality: 72 });
    return { bytes: new Uint8Array(await result.response().arrayBuffer()), mimeType: 'image/jpeg' };
  } catch {
    // 変換失敗（壊れた画像、binding 未提供など）でも tool call 自体は失敗させない。
    return { bytes: new Uint8Array(await new Response(forFallback).arrayBuffer()), mimeType: object.httpMetadata?.contentType ?? 'image/png' };
  }
}

/** get_generation_image だけは image block を返すため jsonResult を通らず、structuredContent を直に組む。 */
type ImageResult = Declared<StandardSchemaV1.InferOutput<typeof mcpOutputs.get_generation_image>>;
type ReferenceImageResult = Declared<StandardSchemaV1.InferOutput<typeof mcpOutputs.get_reference_image>>;

// content と structuredContent の両方を返す: outputSchema 宣言時は structuredContent が無いと SDK が
// ProtocolError にし、outputSchema 未対応の client のため text も要る（MCP SEP-2106 §4.3）。
// schema 引数は型の witness（実行時には使わない）。値で受けないと型引数の指定漏れが unknown に潰れて
// tsc で検出できなくなる。
function jsonResult<S extends StandardSchemaV1>(_schema: S, data: Declared<StandardSchemaV1.InferOutput<S>>) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data as Record<string, unknown>,
  };
}

/** Parses a stored JSON array column (`patches_json` / `preset_versions_json`); NULL や非配列は `[]`。 */
function parseJsonArray(raw: string | null): unknown[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Uint8Array -> base64。`btoa(String.fromCharCode(...bytes))` は引数展開でスタック上限に当たるため chunk に分けて畳み込む。 */
function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// 新しい絵の大きさは chagama の AGENTS.md（draft）と同じ規定。instructions と create_request / derive_request で同じ文を出す。
const DRAFT_CANVAS_GUIDANCE =
  'A new picture is a draft: patch render.width / render.height to about 1.3 megapixels at the aspect ratio of the ' +
  "pose's default canvas (get_catalog_pose `canvas`), each side a multiple of 8 — 896x1440 for a 1024x1640 or " +
  '1280x2048 canvas, ' +
  '1024x1280 for a 1024x1280 one. The aspect carries the look, so never take it from the pose\'s kind. A request ' +
  "that sets parameters.framing renders at that framing's canvas instead (close is 1152x1152, already a draft; a " +
  'framing without one takes the recipe default). Every pose and framing drafts this way, bust included. ' +
  'Only a picture the user picks goes up with redraw_generation ' +
  'method hires (2048). create_request (generate) and derive_request enforce this: a request that would render above ' +
  'about 1.4 MP only because of the default canvas or a size carried from the parent gets the draft patches appended, ' +
  'and a larger size patched in the request itself is rejected — unless canvas_override (derive_request) or ' +
  'generation.canvas_override (create_request) gives the reason, which is recorded in semantic.attributes.canvas_override. ' +
  'plain_render is not checked: it reproduces a pin at the default canvas. ';

// prompt.positive の丸ごと replace は identity 指定を消す事故のもと。create_request と derive_request で同じ案内を出す。
function promptPartGuidance(identityOverrideField: string): string {
  return (
    'Prompt edits: to change only expression, background, pose or another single aspect, patch that part alone with ' +
    'target "prompt.positive.<part>" (op append/prepend/replace/remove, as for any patch); part names are the pose\'s ' +
    '`parts` from get_catalog_pose (list_catalog lists each recipe\'s parts; a recipe with no parts has no part targets). ' +
    'Avoid replacing the whole "prompt.positive": it easily drops the recipe\'s identity_tags (hair and eye color, ' +
    'sidelocks, hair ornament, cardigan/hood — listed by list_catalog), and the worker fails any request whose patches or ' +
    `prompt override remove them. Only when changing identity on purpose, give the reason in ${identityOverrideField}; ` +
    'the worker then renders it and records identity_override and identity_removed in semantic.attributes. ' +
    'Never reuse render_facts prompts from get_generation where comfy_job.prompt_not_reusable is set. '
  );
}

// 絵を描いて渡すときの規定の流れ。WebUI ワークベンチのフェーズ順（描き直し › 彩度 › フチ › 背景）と同じ。
// instructions と redraw / saturation / deliver / stage の tool 説明で同じ文を出し、どの client も同じ所まで仕上げる。
const STANDARD_FINISH_GUIDANCE =
  'Standard flow for a picture someone asked for (the WebUI workbench order 描き直し › 彩度 › フチ › 背景; follow it unless ' +
  'the user asks for something else): (a) draw drafts (create_request generate / derive_request / plain_render at the draft ' +
  'canvas) and show them; (b) on the one the user picks, redraw_generation method hires 2048; (c) saturation_generation on ' +
  'that output; (d) deliver_generation on the saturation output with backdrop null (transparent) — the outlines; (e) ' +
  'stage_generation on the delivery with frame "default" and a backdrop (a pattern name or "random") — the framed backdrop. ' +
  'The stage output is the finished picture; a deliver output alone has outlines but no framed backdrop. trail / lighting / dof / ' +
  'lens / photo are extras only when asked. ';

/**
 * Server-level guidance in the initialize response: tool descriptions alone leave the client to guess the order
 * of operations, so a client seeing only a rating=good Generation re-invents a pose that already exists in the catalog.
 */
const TEMPORARY_RECORDS_NOTE =
  `Experiments (with their Runs) and Observations are temporary: a round's working memory, deleted ${TEMPORARY_RECORD_RETENTION_DAYS} days ` +
  'after they were last touched. The durable evidence of a trial is the Generation itself: its semantic (write the aim, the diff from ' +
  'the base and what the render tests there) and the human rating. Blind A/B judgments are kept too.';

const MCP_INSTRUCTIONS =
  'chimera manages ComfyUI generations for chagama. Order of operations:\n' +
  '1. Start from list_catalog: it names every pose (and costume / expression) each recipe already has. Check it before ' +
  'writing a prompt patch for a look — the pose you want may already exist by name. A picture no pose covers is drawn ' +
  "from the recipe's `base_pose` (yukari_persona: identity, costume and tights, no pose or expression): create_request " +
  'generate with parameters.pose set to its name and the free prompt as append patches on its `blank_parts` ' +
  '(framing_tags, action, mood, gesture, ...), at the draft canvas of step 3.\n' +
  '2. A named look is reproduced with plain_render(recipe, pose): it renders the recipe defaults at the seed of the ' +
  "pose's pinned basis render (set_pose_reference), at the pose's default canvas. Seed exploration for a new picture " +
  'goes through derive_request from the pin with replace_patches: true and the draft canvas patches of step 3.\n' +
  '3. ' + DRAFT_CANVAS_GUIDANCE + '\n' +
  "4. To derive from a look, start from the Generation in get_catalog_pose's `reference` (the current pin) and call " +
  'derive_request from it. A rating=good Generation found via list_generations may predate the pin — prefer the pin. ' +
  'get_generation reports which pose a Generation drew and that pose\'s current pin as request.drawn_pose.\n' +
  '5. Set the camera with generation.parameters.angle (and .framing) from list_catalog\'s `angles` / `framings`, not with ' +
  'camera words in a prompt patch: the recipe also adjusts what the camera sees. A back view is angle "from_behind" — ' +
  'it swaps garments that differ from behind (the standard costume\'s halter is only a bow at the nape there).\n' +
  '6. Change prompts per part: patch target "prompt.positive.<part>" (part names from get_catalog_pose `parts`). ' +
  'Replacing prompt.positive wholesale drops identity tags and trips the identity guard.\n' +
  '7. A redrawn / delivered (or older repaired / masked_redraw) Generation exposes the Generation it was made from as ' +
  '`refines_generation` ({id, short_id, rating}) in get_generation; it is null for a raw Generation. Change a picture ' +
  'with redraw_generation (one operation per request), then finish it with deliver_generation (cut-out, the figure\'s ' +
  'saturation compressed, then backdrop and a list of outlines in exactly their given colours) and, if wanted, blur the delivered picture with dof_generation (depth of field) and then bend it ' +
  'with lens_generation (fisheye / inverse fisheye). Blur first: dof refuses a lens picture. To shoot a delivered ' +
  'picture like an acrylic stand on location, stand it in an uploaded photo with photo_generation, or step by step: ' +
  'deliver transparent, stage_generation (a backdrop pattern or a photo), trail_generation (a light trail around the figure, ' +
  'optional), lighting_generation (light it by the backdrop), then dof_generation. The saturation can be its own step before the outlines, as the WebUI workbench does it ' +
  '(描き直し › 彩度 › フチ): saturation_generation on the raw or redrawn picture cuts the figure out with no outline and ' +
  'compresses it, and deliver_generation on that output draws the outlines at that strength, compressing nothing again. ' +
  'Without that step deliver compresses the figure itself (option saturation, default 1).\n' +
  '8. ' + STANDARD_FINISH_GUIDANCE + '\n' +
  '9. To compare variants, call create_experiment once per instruction: one arm per variant plus the control as an arm ' +
  'without patches, all sharing the same seeds. The experiment page shows every generation as a matrix: arms as rows, seeds as columns. ' +
  TEMPORARY_RECORDS_NOTE + '\n' +
  '10. To try one patch set on every pinned pose, call sweep_patch: one Run per pose at that pose\'s pin seed, no control (the pin is the baseline). ' +
  'Open the returned check_url to see each result next to its pin.\n' +
  '11. The tools that queue one request (create_request, derive_request, plain_render and the *_generation tools) wait up to 30 s ' +
  'and return `settled.outcome`: failed (read request.error, fix the input and queue again under a new idempotency_key), ' +
  'submitted (ComfyUI accepted the graph), done, cancelled, or pending (the worker has not reacted yet; follow it with get_request).';

export function createChimeraMcpServer(env: Bindings, origin: string, executionCtx?: Waitable): McpServer {
  const db = env.DB;
  const bucket = env.IMAGES;
  const server = new McpServer({ name: 'chimera', version: '1.0.0' }, { instructions: MCP_INSTRUCTIONS });

  async function draftGeneratePayload(payload: Record<string, unknown>, recipeRef: string | undefined) {
    const generation = (payload.generation ?? {}) as Record<string, unknown>;
    const override = generation.canvas_override;
    if (override !== undefined && (typeof override !== 'string' || override.trim() === '')) {
      throw badRequest('generation.canvas_override must be a non-empty string');
    }
    return withDraftCanvas(payload, {
      doc: (await getCatalog(db, recipeRef ?? defaultRecipeRef(env)))?.doc ?? null,
      inherited: [],
      own: Array.isArray(generation.patches) ? (generation.patches as Record<string, unknown>[]) : [],
      overrideField: 'generation.canvas_override',
      override: override as string | undefined,
    });
  }

  /** hub 通知はレスポンスを待たせない。ExecutionContext が無ければ (テスト等) その場の Promise に任せる。 */
  function notifyHubInBackground(...args: Parameters<typeof notifyHub>): void {
    const promise = notifyHub(...args);
    if (executionCtx) executionCtx.waitUntil(promise);
  }

  const enqueueWait = enqueueWaitMs(env.MCP_ENQUEUE_WAIT_MS);

  /** 作った行を worker に知らせ、worker が失敗するか ComfyUI が graph を受け取るまで待ってから返す。 */
  async function enqueued(row: RequestRow, created: boolean) {
    if (created) notifyHubInBackground(env, 'queued', row);
    const { row: latest, settled } = await settleRequest(db, row, enqueueWait);
    return { created, request: serializeRequest(latest), settled };
  }

  server.registerTool(
    'list_experiments',
    {
      outputSchema: mcpOutputs.list_experiments,
      description:
        'List Experiments, optionally filtered by status. Each item carries its base_recipe/base_parameters and latest Run. ' +
        'An Experiment ends by expiring, not by its status: nothing needs to move it to stabilized / promoted / abandoned. ' +
        TEMPORARY_RECORDS_NOTE,
      inputSchema: listExperimentsInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ status }) => {
      const rows = await queryExperiments(db, { status }, 200, 0);
      const latestRuns = await latestRunByExperiment(db, rows.map((r) => r.id));
      const items = rows.map((r) => {
        const latest = latestRuns.get(r.id);
        return {
          id: r.id,
          short_id: r.short_id,
          name: r.name,
          status: r.status,
          base_recipe: r.base_recipe,
          base_parameters: parseJsonObjectOrNull(r.base_parameters_json),
          base_generation_id: r.base_generation_id,
          run_count: r.run_count,
          latest_run: latest
            ? {
                id: latest.id,
                run_index: latest.run_index,
                created_at: latest.created_at,
                evaluation_overall: evaluationOverall(latest),
              }
            : null,
        };
      });
      return jsonResult(mcpOutputs.list_experiments, { items });
    },
  );

  server.registerTool(
    'get_experiment',
    {
      outputSchema: mcpOutputs.get_experiment,
      description: 'Get an Experiment (by id or short_id) with its runs, promotions and tags — same shape as GET /api/v1/experiments/{id}.',
      inputSchema: idInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const experiment = await getExperimentOr404(db, id);
      return jsonResult(mcpOutputs.get_experiment, await getExperimentDetail(db, experiment, origin));
    },
  );

  server.registerTool(
    'create_experiment',
    {
      outputSchema: mcpOutputs.create_experiment,
      description:
        'Non-destructive: only adds a new Experiment and its Runs. Never deletes or overwrites existing data. Idempotent by idempotency_key. ' +
        'This is the way to compare variants: one instruction = one Experiment. Each arm becomes one Run with its own generate request, ' +
        'and the experiment page (url) shows every generation as a matrix, arms as rows and seeds as columns. ' +
        'recipe and parameters (pose, costume, ... and optionally count) are shared by every arm; pass seeds so all arms render the same seeds ' +
        'and the columns are comparable (seeds sets the request count, so omit count when giving seeds). ' +
        'arms: 1-9 entries {label, instruction?, patches?}; label must be unique within the call and is the row header of the arm. ' +
        'Include the control as an arm without patches. patches is a diff against the recipe, each {target, op, reason, value/old by op}; ' +
        'change one aspect per arm with per-part targets "prompt.positive.<part>" (part names from get_catalog_pose `parts`) instead of replacing the whole prompt. ' +
        'instruction is the arm\'s instruction text (defaults to the label). ' +
        'Retrying with the same idempotency_key returns the original Experiment and Runs with created=false; the same key with different arms is a 409. ' +
        'Returns the Experiment (id, short_id, url, compare_url) and per arm the Run id, request_id and request_short_id. ' +
        TEMPORARY_RECORDS_NOTE,
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: createExperimentInputSchema,
    },
    async (input) => {
      const { experiment, runs, created } = await createExperimentWithArms(
        db,
        {
          experiment: {
            name: input.name,
            description: input.description,
            base_recipe: input.recipe,
            base_parameters: mergedBaseParameters(input),
            base_generation_id: input.base_generation_id,
          },
          arms: input.arms,
          idempotency_key: input.idempotency_key,
        },
        { recipeRef: defaultRecipeRef(env) },
      );
      const outRuns = [];
      for (const run of runs) {
        let requestShortId: string | null = null;
        if (run.request_id) {
          const requestRow = await getRequestOr404(db, run.request_id);
          requestShortId = requestRow.short_id;
          if (run.created) notifyHubInBackground(env, 'queued', requestRow);
        }
        outRuns.push({ id: run.row.id, arm: run.arm, request_id: run.request_id, request_short_id: requestShortId });
      }
      const url = canonicalExperimentUrl(origin, experiment.short_id);
      return jsonResult(mcpOutputs.create_experiment, {
        experiment: { id: experiment.id, short_id: experiment.short_id, url, compare_url: `${url}#experiment-compare` },
        runs: outRuns,
        created,
      });
    },
  );

  server.registerTool(
    'sweep_patch',
    {
      outputSchema: mcpOutputs.sweep_patch,
      description:
        'Non-destructive: only adds a new Experiment and its Runs. Never deletes or overwrites existing data. Idempotent by idempotency_key. ' +
        'Applies ONE patch set to every pinned pose of a recipe, each pose drawn at its own pin seed (set_pose_reference), so each result is comparable to its pin. ' +
        'One Experiment, one Run per pose; no control arm — the baseline is the pin itself. ' +
        'poses defaults to every pose of the recipe that has a current pin and a pose Preset; pinned poses without a Preset are left out and reported in skipped [{pose, reason}]. ' +
        'An explicit list is rejected if any of its poses has no pin or no pose Preset (the error lists them). ' +
        'All checks run before anything is written, so a rejected call leaves no Experiment, Run or Request behind. ' +
        'patches: same vocabulary and checks as create_experiment arm patches, each {target, op, reason, value/old by op}; ' +
        'use per-part targets "prompt.positive.<part>" (part names from get_catalog_pose `parts`). ' +
        'The results sit next to the pins in the /check compare viewer (check_url), and the experiment page shows them as a row with poses as columns. ' +
        'Retrying with the same idempotency_key returns the original Experiment and Runs with created=false; the same key with different poses is a 409. ' +
        'Returns the Experiment (id, short_id, url, compare_url, check_url) and per pose the Run id, seed, request_id and request_short_id, and skipped.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: sweepPatchInputSchema,
    },
    async (input) => {
      const { experiment, runs, created, skipped } = await createPoseSweep(db, input, { recipeRef: defaultRecipeRef(env) });
      const outRuns = [];
      for (const run of runs) {
        let requestShortId: string | null = null;
        if (run.request_id) {
          const requestRow = await getRequestOr404(db, run.request_id);
          requestShortId = requestRow.short_id;
          if (run.created) notifyHubInBackground(env, 'queued', requestRow);
        }
        outRuns.push({ id: run.row.id, pose: run.pose, seed: run.seed, request_id: run.request_id, request_short_id: requestShortId });
      }
      const url = canonicalExperimentUrl(origin, experiment.short_id);
      return jsonResult(mcpOutputs.sweep_patch, {
        experiment: {
          id: experiment.id,
          short_id: experiment.short_id,
          url,
          compare_url: `${url}#experiment-compare`,
          check_url: `${origin}/check?sweep=${experiment.short_id}`,
        },
        runs: outRuns,
        created,
        skipped,
      });
    },
  );

  server.registerTool(
    'create_run',
    {
      outputSchema: mcpOutputs.create_run,
      description:
        "Non-destructive: only adds a new Run record under an Experiment. Never deletes or overwrites existing data. Idempotent by idempotency_key. " +
        'Create a new Run under an Experiment with the given overrides. The Run starts unexecuted (no request result yet). ' +
        'overrides is a diff against the Experiment\'s base recipe, shaped {"patches": [...]}. Each patch is ' +
        '{target, op, reason, plus value and/or old depending on op} — reason is required on every patch. ' +
        "chimera does not define the target/op vocabulary; it's the recipe's, on the chagama side — read " +
        'existing Runs\' overrides (list_experiments / get_experiment / get_run) to learn what is in use. ' +
        'Generation parameters such as pose or costume are NOT overrides — they live in the Experiment\'s ' +
        'base_parameters and are fixed for the whole Experiment. ' +
        'Pass a stable idempotency_key (e.g. one generated per intended Run) so that if the response is lost, retrying ' +
        'with the same key returns the original Run instead of creating a duplicate — Runs cannot be deleted, so a duplicate is permanent. ' +
        'variables: optional flat map of factor names to values that the graph cannot express, e.g. {"prompt_variant": "socks-v2"}; ' +
        'shown as extra columns in the Experiment facts table.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: createRunInputSchema,
    },
    async ({ experiment_id, overrides, objective, parent_run_id, idempotency_key, variables }) => {
      const experiment = await getExperimentOr404(db, experiment_id);
      const { row, created, request_id } = await createExperimentRun(
        db,
        experiment,
        { overrides, objective, parent_run_id, idempotency_key, variables },
        { recipeRef: defaultRecipeRef(env) },
      );
      if (created && request_id) {
        const requestRow = await getRequestOr404(db, request_id);
        notifyHubInBackground(env, 'queued', requestRow);
      }
      return jsonResult(mcpOutputs.create_run, { created, run: { ...serializeExperimentRun(row), request_id } });
    },
  );

  server.registerTool(
    'get_run',
    {
      outputSchema: mcpOutputs.get_run,
      description: "Get a Run, its result request, and that request's generations (short_id, rating, image dimensions).",
      inputSchema: getRunInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ run_id }) => {
      const run = await getRunOr404(db, run_id);
      const { decorated, experiment } = await getRunWithExperimentContext(db, run, origin);
      const generations = await listGenerationsLightForRun(db, run.id, origin);
      return jsonResult(mcpOutputs.get_run, {
        ...decorated,
        experiment: {
          id: experiment.id,
          short_id: experiment.short_id,
          name: experiment.name,
          status: experiment.status,
          base_recipe: experiment.base_recipe,
          base_generation_id: experiment.base_generation_id,
        },
        generations,
      });
    },
  );

  server.registerTool(
    'get_generation_image',
    {
      outputSchema: mcpOutputs.get_generation_image,
      description:
        'Fetch a Generation image by short_id (or id). Returns it downscaled and re-encoded as JPEG — the MCP ' +
        "client caps a whole response at 1MB, which a full-size PNG blows past once base64-encoded — so it's for " +
        'judging composition, not pixel-level inspection. width (256-1024, default 768) trades detail for a ' +
        'smaller reply. Images too large to inline return the canonical URL instead. A Generation whose original ' +
        'was purged by the retention job is served from its 1024px preview instead. A Generation whose content-rating ' +
        'verdict is block never returns the image, only the canonical URL; get_generation still returns its data. ' +
        "By default a Generation that has a cutout asset (a redraw made with cut: true) returns the transparent cutout, " +
        'flattened onto light grey, instead of its opaque green-key original — same rule as the web UI. asset picks another ' +
        'one: a role listed in get_generation assets (cutout, alpha, depth, cut, ...) or "original" to force the original; ' +
        'structuredContent.asset says which was returned.',
      inputSchema: getGenerationImageInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ short_id, width, asset }) => {
      const generation = await resolveGenerationOr404(db, short_id);
      const safetyRow = await getSafetyForGeneration(db, generation.id);
      const verdict = safetyRow
        ? computeSafetyVerdict(JSON.parse(safetyRow.rating_json) as SafetyRating, JSON.parse(safetyRow.tags_json) as Record<string, number>)
            .verdict
        : null;
      const canonicalUrl = canonicalGenerationUrl(origin, generation.short_id);
      const findAsset = (role: string) =>
        db
          .prepare(`SELECT r2_object_key FROM generation_assets WHERE generation_id = ? AND role = ? AND region = ''`)
          .bind(generation.id, role)
          .first<{ r2_object_key: string }>();
      // 指定なしは web UI / preview と同じく cutout を優先する。
      let assetName = 'original';
      let assetKey: string | null = null;
      if (asset === undefined || asset === 'cutout') {
        const cutout = await findAsset('cutout');
        if (cutout) {
          assetName = 'cutout';
          assetKey = cutout.r2_object_key;
        } else if (asset === 'cutout') {
          throw notFound('asset cutout');
        }
      } else if (asset !== 'original') {
        const row = await findAsset(asset);
        if (!row) throw notFound(`asset ${asset}`);
        assetName = asset;
        assetKey = row.r2_object_key;
      }

      const pointer = (reason: string) => ({
        content: [{ type: 'text' as const, text: `${reason} See ${canonicalUrl}` }],
        structuredContent: {
          short_id: generation.short_id,
          canonical_url: canonicalUrl,
          asset: assetName,
          inlined: false,
          mime_type: null,
          reason,
          verdict,
        } satisfies ImageResult,
      });

      // 画像ブロックが client の内容分類器に当たると、会話ごとコネクタが止まることがある。
      if (verdict === 'block') return pointer('content-rating verdict is block; the image is not returned.');

      let sourceKey =
        assetKey ?? (generation.original_purged_at ? generationPreviewR2Key(generation.id) : generation.r2_object_key);
      let head = await bucket.head(sourceKey);
      // cutout の実体が R2 に無いときは original に落とす（preview と同じ扱い）。
      if (!head && assetName === 'cutout') {
        assetName = 'original';
        sourceKey = generation.original_purged_at ? generationPreviewR2Key(generation.id) : generation.r2_object_key;
        head = await bucket.head(sourceKey);
      }
      if (!head) throw notFound('image');

      if (head.size > MAX_TRANSFORM_INPUT_BYTES) {
        return pointer(`image is ${head.size} bytes, over the ${MAX_TRANSFORM_INPUT_BYTES} byte transform input limit.`);
      }

      const object = await bucket.get(sourceKey);
      if (!object) throw notFound('image');

      const { bytes, mimeType } = await downscaleForInline(env, object, width);

      if (bytes.length > MAX_RETURNED_IMAGE_BYTES) {
        return pointer(`image is ${bytes.length} bytes, over the ${MAX_RETURNED_IMAGE_BYTES} byte inline limit.`);
      }

      return {
        content: [{ type: 'image' as const, data: toBase64(bytes), mimeType }],
        structuredContent: {
          short_id: generation.short_id,
          canonical_url: canonicalUrl,
          asset: assetName,
          inlined: true,
          mime_type: mimeType,
          reason: null,
          verdict,
        } satisfies ImageResult,
      };
    },
  );

  server.registerTool(
    'get_reference_image',
    {
      outputSchema: mcpOutputs.get_reference_image,
      description:
        'Fetch the uploaded picture of a reference (the /references analysis input) by short_id (or id), downscaled to JPEG ' +
        'like get_generation_image (width 256-1024, default 768). A reference picture is normally deleted right after the ' +
        "worker analyses it; it is kept for 24 hours after upload only when the worker's content rating of it (WD tagger, " +
        'same thresholds as get_generation_image) is none or caution. Otherwise (sensitive, block, not rated, already deleted ' +
        'or not analysed yet) no image is returned, only the reason. Use it to check why an analysis (pose, cut-out, hair ' +
        'mask) went wrong; never repost the picture.',
      inputSchema: getReferenceImageInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ reference, width }) => {
      const row = await getReferenceByIdOrShortId(db, reference);
      const safety = await getReferenceSafety(db, row.id);
      const verdict = safety ? referenceVerdict(safety).verdict : null;
      const shortId = row.short_id ?? row.id;
      const canonicalUrl = `${origin}/references/${shortId}`;
      const base = { short_id: shortId, canonical_url: canonicalUrl, status: row.status, verdict };
      const pointer = (reason: string) => ({
        content: [{ type: 'text' as const, text: `${reason} See ${canonicalUrl}` }],
        structuredContent: { ...base, inlined: false, mime_type: null, reason } satisfies ReferenceImageResult,
      });
      const gone = 'the picture is gone (kept pictures are deleted 24 hours after upload).';
      if (row.status !== 'done') return pointer(`reference is ${row.status}; only an analysed (done) reference can be read.`);
      if (verdict === null) return pointer('the picture was not content-rated, so it was not kept.');
      if (!isReadableReference(safety)) return pointer(`content-rating verdict is ${verdict}; the picture was deleted.`);
      const key = referenceImageKey(row.id);
      const head = await bucket.head(key);
      if (!head) return pointer(gone);
      if (head.size > MAX_TRANSFORM_INPUT_BYTES) {
        return pointer(`image is ${head.size} bytes, over the ${MAX_TRANSFORM_INPUT_BYTES} byte transform input limit.`);
      }
      const object = await bucket.get(key);
      if (!object) return pointer(gone);
      const { bytes, mimeType } = await downscaleForInline(env, object, width);
      if (bytes.length > MAX_RETURNED_IMAGE_BYTES) {
        return pointer(`image is ${bytes.length} bytes, over the ${MAX_RETURNED_IMAGE_BYTES} byte inline limit.`);
      }
      return {
        content: [{ type: 'image' as const, data: toBase64(bytes), mimeType }],
        structuredContent: { ...base, inlined: true, mime_type: mimeType, reason: null } satisfies ReferenceImageResult,
      };
    },
  );

  server.registerTool(
    'attach_generation',
    {
      outputSchema: mcpOutputs.attach_generation,
      description:
        "Non-destructive: records which Generation represents a Run; it does not modify or delete the Generation or the Run's request. " +
        'Attach a Generation (the representative result) to a Run. The Run must already have a result request, and the Generation must belong to that request. 409s if the Run already has a different Generation attached, if the Run has no result request yet, or if the Generation belongs to a different request.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: attachGenerationInputSchema,
    },
    async ({ run_id, generation_id }) => {
      const run = await getRunOr404(db, run_id);
      const updated = await updateExperimentRun(db, run, { generation_id });
      return jsonResult(mcpOutputs.attach_generation, serializeExperimentRun(updated));
    },
  );

  server.registerTool(
    'set_evaluation',
    {
      outputSchema: mcpOutputs.set_evaluation,
      description:
        "Non-destructive: writes a note-like evaluation object on a Run; nothing is deleted, published or sent. " + 'Set (or clear with null) a Run’s evaluation. Arbitrary JSON object; chimera does not validate its shape.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: setEvaluationInputSchema,
    },
    async ({ run_id, evaluation }) => {
      const run = await getRunOr404(db, run_id);
      const updated = await updateExperimentRun(db, run, { evaluation });
      return jsonResult(mcpOutputs.set_evaluation, serializeExperimentRun(updated));
    },
  );

  server.registerTool(
    'set_decision',
    {
      outputSchema: mcpOutputs.set_decision,
      description:
        "Non-destructive: writes a note-like decision object on a Run; nothing is deleted, published or sent. " + 'Set (or clear with null) a Run’s decision. Arbitrary JSON object; chimera does not validate its shape.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: setDecisionInputSchema,
    },
    async ({ run_id, decision }) => {
      const run = await getRunOr404(db, run_id);
      const updated = await updateExperimentRun(db, run, { decision });
      return jsonResult(mcpOutputs.set_decision, serializeExperimentRun(updated));
    },
  );

  server.registerTool(
    'create_request',
    {
      outputSchema: mcpOutputs.create_request,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. " +
        'Enqueue a requests row for the worker (docs/worker-protocol.md). kind is "generate" (a request.json v1 payload, ' +
        'schema_version/request/generation required), "redraw" (payload {generation_id, options}; options is ' +
        '{method: "hires", hires, denoise?, cut?}; hires (long side in px, >= 64) is required), "deliver" (payload {generation_id, options?, profile?}), "dof" ' +
        '(payload {generation_id, options: {focus, ...}}), "lens" (payload {generation_id, options?: {center?, strength?, shape?, radius?}}), "photo" (payload {generation_id, options: {photo, ...}}), "stage" (payload {generation_id, options?: {photo?, place?, height?, backdrop?, shadow_from?, frame?, light?}}), "trail" (payload {generation_id, options?: {template?, points?, front?, path?, rule?, width?, color?, head?, head_at_end?, in_frame?, seed?}}), "lighting" (payload {generation_id, options?: {direction?, strength?, scene?}}), "saturation" (payload {generation_id, options?: {strength?}}), "reference" (payload {recipe, seed?}; its image is only uploaded by POST /api/v1/references, so a reference row made here has no image and fails). "finalize", "repair" and "masked_redraw" can no longer ' +
        'be created. redraw_generation / deliver_generation / dof_generation / lens_generation / photo_generation / stage_generation / trail_generation / lighting_generation / saturation_generation are the same requests with a typed input. created_by is ' +
        'forced to "mcp". ' +
        promptPartGuidance('generation.identity_override (a non-empty string) of the generate payload') +
        DRAFT_CANVAS_GUIDANCE +
        'Pass a stable idempotency_key: the same key with the same kind/payload replays the original ' +
        'row (created: false); the same key with a different kind/payload is a 409 tool error.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: createRequestInputSchema,
    },
    async ({ kind, payload: requested, recipe_ref, idempotency_key }) => {
      const payload = kind === 'generate' ? await draftGeneratePayload(requested, recipe_ref) : requested;
      const { row, created } = await createRequest(
        db,
        { kind, payload, recipe_ref, idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env), checkPatches: generatePayloadPatches(kind, payload) },
      );
      return jsonResult(mcpOutputs.create_request, await enqueued(row, created));
    },
  );

  server.registerTool(
    'redraw_generation',
    {
      outputSchema: mcpOutputs.redraw_generation,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. " +
        'Step (b) of the standard flow (server instructions step 8: drafts › hires › saturation › deliver transparent › stage with frame "default"). ' +
        'Enqueue a redraw request (docs/worker-protocol.md "redraw"): the worker redraws the source picture at a larger ' +
        'size. Its output Generations record ' +
        'the source Generation as the one they refine (refines_generation). generation_id accepts a short_id. ' +
        'Only method "hires" exists: it re-renders the stored ComfyUI graph at the same seed at a larger size. ' +
        'hires is required (integer >= 64, the long side in px; the Workbench offers 2048 / 2560 / 3072, 2048 by default; ' +
        'the pixel area is that of the standard 1024x1640 canvas at that long side, with the source\'s own aspect ratio); ' +
        'denoise is optional (above 0 up to 1, default 0.45; 0.35 keeps the composition). ' +
        'cut (boolean, default false): true also cuts the figure out and attaches a transparent "cutout" asset (plus alpha / depth / cut) to the output, so a later deliver reuses the cut. ' +
        'Source: an Anima generate output (not an import without a graph, not an older repair / masked_redraw / ' +
        'redraw output, not already hires-ed, not an already delivered or LayerDiffuse-derived picture); a picture ' +
        'from a non-Anima recipe cannot be redrawn. Follow status with get_request.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: redrawGenerationInputSchema,
    },
    async ({ generation_id, options, idempotency_key }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const { row, created } = await createRequest(
        db,
        { kind: 'redraw', payload: { generation_id: generation.short_id, options }, idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env) },
      );
      return jsonResult(mcpOutputs.redraw_generation, await enqueued(row, created));
    },
  );

  server.registerTool(
    'deliver_generation',
    {
      outputSchema: mcpOutputs.deliver_generation,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. " +
        'Step (d) of the standard flow (server instructions step 8: drafts › hires › saturation › deliver transparent › stage with frame "default"); a delivery is not finished until it is staged. ' +
        'Enqueue a deliver request (docs/worker-protocol.md "deliver"): cuts the figure out of the source picture and ' +
        'finishes it — backdrop, outlines and relight — without redrawing it. Its output ' +
        'Generations record the source Generation as the one they refine (refines_generation). generation_id accepts a ' +
        'short_id and takes a raw or redrawn picture, not an already delivered one; a LayerDiffuse-derived picture cannot be ' +
        'delivered. The cut assets (alpha, depth, cut) are made by the first deliver of a picture and reused by later ' +
        'delivers of it, so re-delivering with another backdrop or outlines is cheap. The delivered Generation carries ' +
        'layer assets (figure, outline, backdrop) that dof_generation blurs. ' +
        'options is optional; an omitted field resolves to the recipe\'s published deliver default — ' +
        'list_catalog\'s recipes[].deliver.defaults is where these are published, the same values the WebUI form presets ' +
        'from, so look them up per-recipe rather than hardcoding (stroke_light "n", outline_style "extruded", backdrop "dots", saturation and outlines across ' +
        'recipes). An explicit null keeps its own meaning rather than falling back to a default. Fields: ' +
        'keep_scene (keep background/scene), ' +
        'backdrop (a pattern name — list_catalog\'s top-level backdrops lists what\'s published, e.g. "stripes" — ' +
        'or a #RRGGBB color, or "random": chimera picks one of the picture\'s recipe patterns, night ones (night: true) excepted, when it creates the request, ' +
        'from the idempotency_key so a resend picks the same, and the request keeps the picked name; ' +
        'null delivers transparent unless transparent is false), ' +
        'transparent (true is the explicit form of an alpha-cut delivery with no backdrop; false keeps a backdrop even ' +
        'when backdrop is null), ' +
        'outline_style ("extruded", the default when outlines is omitted: a thin white band all round and the outer colour pushed away ' +
        'from the stroke_light direction, with inked edges and its own fading shadow, so stage adds none; "flat", the default when outlines ' +
        'is given: the outlines rows as given), ' +
        'outlines (array of up to 6 {color: "#rrggbb", width: percent of the long side, 0 < width <= 5, lean?: 0 <= lean < 1, side?: "away"}, innermost first; ' +
        'extruded takes only the colours of the first and last of two rows; under flat, with a stroke_light direction a band with lean is shifted ' +
        'lean x width away from the light, and side "away" (outermost band only) lies only away from the light; ' +
        'omitted or null = the catalog default, [] = no outline and no shadow), ' +
        'stroke_light (the light direction n/ne/e/se/s/sw/w/nw the outline is drawn from; "even" (null is accepted as the same) draws the ' +
        'recipe\'s bands flat and uniform), ' +
        'stroke_shadow (flat only: null, "deep", "offset", "hatch", "halftone" or "hatch_fade", the outermost outline\'s shadow away from the light; ' +
        'only with a stroke_light direction), ' +
        'see_through (1-5, default 1: scales how much of the backdrop shows through see-through clothing drawn over ' +
        'the green key — 1 is the cut as solved, 3 lets three times as much through; the stored alpha cut is unchanged), ' +
        'saturation (0-1, the catalog default is 1: compresses the cut figure\'s saturation before the outlines are drawn, ' +
        'so the outlines keep exactly their given colours; 0 leaves the figure as drawn; never applied with keep_scene; ' +
        'ignored when generation_id is a saturation_generation output of a raw or redrawn picture, which is delivered from that ' +
        'picture at the saturation\'s strength), ' +
        'light ({scene: "sunset" | "moon", from?: "n"|"ne"|"e"|"se"|"s"|"sw"|"w"|"nw"}: the scene and light direction ' +
        'the delivery follows; from is the direction the light comes from, default "nw"). When light is omitted it is inherited from the ' +
        'nearest redraw with method "light" among the source\'s ancestors, and stroke_light follows that direction; a ' +
        'stroke_light direction different from the light\'s from fails, "even" or null combine with it. ' +
        'profile {name, version?} resolves a deliver Preset (list_presets kind="deliver") for the source ' +
        "Generation's recipe (latest active version when version is omitted) and uses its options as the base — " +
        'any key also given in options overrides it, explicit null included. Follow status with get_request.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: deliverGenerationInputSchema,
    },
    async ({ generation_id, options, profile, idempotency_key }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const payload: Record<string, unknown> = { generation_id: generation.short_id };
      if (options) payload.options = options;
      if (profile) payload.profile = profile;
      const { row, created } = await createRequest(
        db,
        { kind: 'deliver', payload, idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env) },
      );
      return jsonResult(mcpOutputs.deliver_generation, await enqueued(row, created));
    },
  );

  server.registerTool(
    'dof_generation',
    {
      outputSchema: mcpOutputs.dof_generation,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. " +
        'Enqueue a dof request (docs/worker-protocol.md "dof"): depth-of-field blur of a delivered picture, made from its ' +
        'layer assets (figure, outline, backdrop). generation_id accepts a short_id and takes only a Generation produced ' +
        'by deliver that has layer assets; a picture delivered before layers existed must be delivered again, and a dof ' +
        'output cannot be blurred again. focus is [x, y], fractions 0-1 of the picture width/height (required). ' +
        'f_number is 1.4-22 (default 2.8), smaller = more blur. scope is {figure?, outline?, backdrop?} booleans naming ' +
        'the layers to blur (default all true, not all false). viewfinder: "off" (default), "on" draws a mirrorless ' +
        'viewfinder overlay (rule-of-thirds grid, a focus frame at focus, a shutter/F-number/ISO bar), "both" outputs the ' +
        'plain image and the overlaid one as two Generations. The output is a delivered picture that refines the source. ' +
        'A stage, trail or lighting output is blurred too (a trail\'s front part stays over the figure): a picture set in a photo blurs by the photo\'s depth like photo_generation, ' +
        'taking stand_at / nearer / tilt / bokeh / focal_length (same meanings and defaults; refused on other pictures) instead of scope. ' +
        "list_catalog's top-level dof section publishes the F-number range and defaults. Follow status with get_request.",
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: dofGenerationInputSchema,
    },
    async ({ generation_id, focus, f_number, scope, viewfinder, stand_at, nearer, tilt, bokeh, focal_length, idempotency_key }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const options: Record<string, unknown> = { focus };
      if (f_number !== undefined) options.f_number = f_number;
      if (scope !== undefined) options.scope = scope;
      if (viewfinder !== undefined) options.viewfinder = viewfinder;
      if (stand_at !== undefined) options.stand_at = stand_at;
      if (nearer !== undefined) options.nearer = nearer;
      if (tilt !== undefined) options.tilt = tilt;
      if (bokeh !== undefined) options.bokeh = bokeh;
      if (focal_length !== undefined) options.focal_length = focal_length;
      const { row, created } = await createRequest(
        db,
        { kind: 'dof', payload: { generation_id: generation.short_id, options }, idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env) },
      );
      return jsonResult(mcpOutputs.dof_generation, await enqueued(row, created));
    },
  );

  server.registerTool(
    'lens_generation',
    {
      outputSchema: mcpOutputs.lens_generation,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. " +
        'Enqueue a lens request (docs/worker-protocol.md "lens"): bend a delivered picture through a fisheye or its ' +
        'inverse, outline bands and backdrop with it. generation_id accepts a short_id and takes a delivered picture: a ' +
        'deliver output, a dof output without the viewfinder overlay, or another lens output (lenses stack). Blur first: ' +
        'a lens output cannot be given a dof. strength is -1 to 1 (default 0.7, not 0): positive is a fisheye that swells ' +
        'what sits at center and squeezes the rim (the farthest corner stays put; strength 1 is a 75° half angle there), ' +
        'negative is the exact inverse that shrinks center and stretches the rim, zoomed in just enough to keep the frame ' +
        'full. center is [x, y], fractions 0-1 of the picture width/height (default [0.5, 0.5]); put it on the feet to ' +
        'push the legs toward the viewer. shape "fisheye" (default) bends the whole frame as above; shape "sphere" is a ' +
        'spherize filter that bends only the disc of radius (0.05-1 of the shorter side, default 0.3; only with sphere) ' +
        'around center, bulging it like a ball (strength > 0) or pinching it (< 0), and leaves the rest untouched. ' +
        'The output is a delivered picture that refines the source. ' +
        "list_catalog's top-level lens section publishes the range and defaults. Follow status with get_request.",
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: lensGenerationInputSchema,
    },
    async ({ generation_id, center, strength, shape, radius, idempotency_key }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const options: Record<string, unknown> = {};
      if (center !== undefined) options.center = center;
      if (strength !== undefined) options.strength = strength;
      if (shape !== undefined) options.shape = shape;
      if (radius !== undefined) options.radius = radius;
      const { row, created } = await createRequest(
        db,
        { kind: 'lens', payload: { generation_id: generation.short_id, options }, idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env) },
      );
      return jsonResult(mcpOutputs.lens_generation, await enqueued(row, created));
    },
  );

  server.registerTool(
    'photo_generation',
    {
      outputSchema: mcpOutputs.photo_generation,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. " +
        'Enqueue a photo request (docs/worker-protocol.md "photo"): stand a delivered picture\'s figure and outline bands, ' +
        'one flat card like an acrylic stand, inside a photo and blur the scene by depth. generation_id accepts a short_id and ' +
        'takes a deliver output with layer assets (its backdrop is replaced). photo is the Generation (id or short_id) whose ' +
        'image is the scene, usually one uploaded on the /photos page (required). place is [x, y] of the photo where the middle ' +
        "of the card's bottom edge goes (default [0.5, 0.95]; y up to 1.5 puts the base below the frame, cropping the feet so the card can be larger); height is the card's height as a share of the photo's " +
        '(0.05-1.5, default 0.7). The card stands at one depth: the photo\'s depth at stand_at ([x, y], e.g. a signboard to ' +
        "share its focus; null = the card's own base, default), pulled toward the camera by nearer (0-1 of the scene depth, " +
        'default 0). tilt (-1 to 1, default 0) leans the card, its top that much farther than its base, so a focus on the ' +
        'face ([x, y] on it) blurs the body below. focus is "subject" (the card, its middle when tilted; default) or [x, y] ' +
        'of the picture; f_number is 1.4-22 (default 2.8). bokeh (0-1, default 0) opens the photo\'s out-of-focus ' +
        'highlights (street lamps at night) into bright discs. focal_length names the full-frame lens the photo is shot ' +
        'through (list_catalog photo.focal_length values, default "85mm"): the card stands for a 1.5 m figure, so a ' +
        'closer-up card (larger height) or a longer lens blurs the scene more. ' +
        'Coordinates are fractions 0-1 of the photo width/height, and the output has the photo\'s size. The photo\'s depth ' +
        'is built on first use and kept on the photo. The output is a delivered picture that refines the source; ' +
        "lens_generation may follow. list_catalog's top-level photo section publishes the defaults. Follow status with get_request.",
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: photoGenerationInputSchema,
    },
    async ({ generation_id, photo, place, height, stand_at, nearer, focus, f_number, tilt, bokeh, focal_length, idempotency_key }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const scene = await resolveGenerationOr404(db, photo);
      const options: Record<string, unknown> = { photo: scene.short_id };
      if (place !== undefined) options.place = place;
      if (height !== undefined) options.height = height;
      if (stand_at !== undefined) options.stand_at = stand_at;
      if (nearer !== undefined) options.nearer = nearer;
      if (focus !== undefined) options.focus = focus;
      if (f_number !== undefined) options.f_number = f_number;
      if (tilt !== undefined) options.tilt = tilt;
      if (bokeh !== undefined) options.bokeh = bokeh;
      if (focal_length !== undefined) options.focal_length = focal_length;
      const { row, created } = await createRequest(
        db,
        { kind: 'photo', payload: { generation_id: generation.short_id, options }, idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env) },
      );
      return jsonResult(mcpOutputs.photo_generation, await enqueued(row, created));
    },
  );

  server.registerTool(
    'stage_generation',
    {
      outputSchema: mcpOutputs.stage_generation,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. " +
        'Step (e), the last one, of the standard flow (server instructions step 8: drafts › hires › saturation › deliver transparent › stage with frame "default"). ' +
        'Enqueue a stage request (docs/worker-protocol.md "stage"): set a delivered picture\'s figure and outline layers on a ' +
        'backdrop of their own, unblurred, keeping the layers for trail_generation, lighting_generation and dof_generation after. generation_id ' +
        'accepts a short_id and takes a deliver output with layer assets, usually a transparent one. With photo (a Generation ' +
        "id or short_id, usually uploaded on /photos) the card goes into the photo: place is [x, y] where the middle of its " +
        'bottom edge goes (default [0.5, 0.95], y up to 1.5 crops the feet) and height its share of the photo height ' +
        '(0.05-1.5, default 0.7); the output has the photo\'s size. Without photo it stays at its canvas on backdrop (a ' +
        "list_catalog backdrops pattern name or #RRGGBB, or \"random\" for one of the picture's recipe patterns that is not a night one (night: true; those are named explicitly) picked from the idempotency_key when the request is created, so a resend picks the same; default the deliver default) with a drop shadow thrown away from " +
        'shadow_from (n/ne/e/se/s/sw/w/nw; null for none; omitted takes the delivery\'s own light, else the scene\'s), tinted to ' +
        'light ({scene: "sunset" | "moon", from?}; omitted inherits the nearest light redraw in the lineage, null for none) as a ' +
        'delivery in that scene. frame ({box: [x0, y0, x1, y1] as fractions of the picture\'s canvas, sides?: {top, right, bottom, left: "cut" | "out" | "behind"}, line?: {color?, width?} | null, rim?: {color?, width?} | null (a dark edge on both sides of the line, on by default), paper?, canvas? ([x0, y0, x1, y1], each a fraction or null; a null edge is automatic), expand? (boolean or {top?, right?, bottom?, left?: boolean}; a false side keeps the automatic canvas within the delivered picture on that side), strokes?}) puts the figure in a box of the backdrop: a "cut" side crops the figure at the box edge an "out" side lets it pop out over the frame, and a "behind" side lets it pass under the frame band (default top out, others cut); strokes erase or restore the figure with a brush. frame "default" is the WebUI workbench\'s framed default (box [0.05, 0.05, 0.95, 0.95], all four sides out, line / rim / paper from the catalog); backdrop "random" with frame "default" and shadow_from omitted is a random pattern, framed, with a shadow. frame belongs to the backdrop set and is not for photo. ' +
        'The two sets do not mix. ' +
        'The output is a delivered picture that refines the source. Follow status with get_request.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: stageGenerationInputSchema,
    },
    async ({ generation_id, photo, place, height, backdrop, shadow_from, frame, light, idempotency_key }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const options: Record<string, unknown> = {};
      if (photo !== undefined) options.photo = (await resolveGenerationOr404(db, photo)).short_id;
      if (place !== undefined) options.place = place;
      if (height !== undefined) options.height = height;
      if (backdrop !== undefined) options.backdrop = backdrop;
      if (shadow_from !== undefined) options.shadow_from = shadow_from;
      if (frame !== undefined) options.frame = frame;
      if (light !== undefined) options.light = light;
      const { row, created } = await createRequest(
        db,
        { kind: 'stage', payload: { generation_id: generation.short_id, options }, idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env) },
      );
      return jsonResult(mcpOutputs.stage_generation, await enqueued(row, created));
    },
  );

  server.registerTool(
    'saturation_generation',
    {
      outputSchema: mcpOutputs.saturation_generation,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. " +
        'Step (c) of the standard flow (server instructions step 8: drafts › hires › saturation › deliver transparent › stage with frame "default"). ' +
        'Enqueue a saturation request (docs/worker-protocol.md "saturation"). strength is 0-1 (default 1, the ' +
        'catalog\'s saturation.strength): how far the original saturation is blended toward the compressed one. generation_id ' +
        'accepts a short_id. On a raw or redrawn picture (the WebUI workbench\'s 2 彩度, before 3 フチ) it cuts the figure out ' +
        'transparent with no outline and compresses it exactly as deliver would; deliver_generation on the output then draws the ' +
        'outlines at that strength without compressing again (stage_generation / dof_generation may also take it as it is). ' +
        'On a deliver output with layer assets made with saturation 0 it compresses the figure and outline layers (outline colours ' +
        'included; the backdrop passes through). A delivery whose deliver already compressed its figure and stage / trail / lighting / dof / ' +
        'lens / photo / saturation outputs are refused. The output refines the source. Follow status with get_request.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: saturationGenerationInputSchema,
    },
    async ({ generation_id, strength, idempotency_key }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const options: Record<string, unknown> = {};
      if (strength !== undefined) options.strength = strength;
      const { row, created } = await createRequest(
        db,
        { kind: 'saturation', payload: { generation_id: generation.short_id, options }, idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env) },
      );
      return jsonResult(mcpOutputs.saturation_generation, await enqueued(row, created));
    },
  );

  server.registerTool(
    'trail_generation',
    {
      outputSchema: mcpOutputs.trail_generation,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. " +
        'Enqueue a trail request (docs/worker-protocol.md "trail"): draw a light trail that winds around the figure of a staged ' +
        'picture. generation_id accepts a short_id and must be a stage output (the worker refuses anything else, a trail output ' +
        "included). template names a shape from list_catalog's top-level trail.templates (default trail.default_template); " +
        'points (4 [x, y], each -1 to 2 as fractions of the stage picture\'s width / height, so a point may sit outside it) and ' +
        'front (4 booleans: whether each point is in front of the figure) override the template\'s. The parts in front cross ' +
        'over the figure; the rest passes behind it, painted into the backdrop. path "curve" (default, a smooth curve through ' +
        'the points) | "line"; rule decides which control segments are in front: "both" (default, only when both ends are front), ' +
        '"split" (a segment whose ends differ switches at its middle), "start" (follows its start point). width is 1-15 (percent ' +
        "of the picture's longest side, default 5); color #RRGGBB (default the recipe's trail.color in list_catalog); head " +
        '"light" (default) | "sparkle"; head_at_end (default true) puts the head at the last point instead of the first; ' +
        'in_frame (default true) keeps the back part inside the stage frame box when the stage has a frame; seed (0-2^31-1) is ' +
        'picked and recorded by the worker when omitted. The output is a delivered picture that refines the source, with a ' +
        'layer-front asset; lighting_generation and dof_generation may follow. Follow status with get_request.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: trailGenerationInputSchema,
    },
    async ({ generation_id, idempotency_key, ...rest }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const options: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(rest)) if (value !== undefined) options[key] = value;
      const { row, created } = await createRequest(
        db,
        { kind: 'trail', payload: { generation_id: generation.short_id, options }, idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env) },
      );
      return jsonResult(mcpOutputs.trail_generation, await enqueued(row, created));
    },
  );

  server.registerTool(
    'lighting_generation',
    {
      outputSchema: mcpOutputs.lighting_generation,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. " +
        'Enqueue a lighting request (docs/worker-protocol.md "lighting"): light a staged picture\'s figure and outline by its ' +
        'backdrop so they stop floating: exposure and colour cast pulled toward the ambient around the card, and with ' +
        'direction (n/ne/e/se/s/sw/w/nw; null = none, default) shading from that side tinted by the backdrop\'s brightest light. ' +
        'strength is 0-1 (default 0.7). scene ("sunset" | "moon"; null = none, default) lights the figure as that scene\'s light ' +
        'redraw does (direction default nw) and tints a pattern backdrop to it; a photo backdrop is never changed. generation_id accepts a short_id and takes a stage output, a trail output or a delivery with its ' +
        'backdrop; a lighting output is refused (light the stage output again). The backdrop is unchanged. The output is a ' +
        'delivered picture that refines the source; dof_generation may follow. Follow status with get_request.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: lightingGenerationInputSchema,
    },
    async ({ generation_id, direction, strength, scene, idempotency_key }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const options: Record<string, unknown> = {};
      if (direction !== undefined) options.direction = direction;
      if (strength !== undefined) options.strength = strength;
      if (scene !== undefined) options.scene = scene;
      const { row, created } = await createRequest(
        db,
        { kind: 'lighting', payload: { generation_id: generation.short_id, options }, idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env) },
      );
      return jsonResult(mcpOutputs.lighting_generation, await enqueued(row, created));
    },
  );

  server.registerTool(
    'get_request',
    {
      outputSchema: mcpOutputs.get_request,
      description:
        'Get a requests row by id, including its payload and (once done/failed) result/error. ' +
        'Prompt bodies (prompt overrides, prompt patches) in the payload are folded to a length marker by default; ' +
        'pass include_prompts: true only when you actually need the text.',
      inputSchema: getRequestInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ id, include_prompts }) => {
      const row = await getRequestOr404(db, id);
      const serialized = serializeRequest(row);
      const payload = include_prompts ? serialized.payload : foldRequestPayloadPrompts(serialized.payload);
      return jsonResult(mcpOutputs.get_request, { ...serialized, payload });
    },
  );

  server.registerTool(
    'list_requests',
    {
      outputSchema: mcpOutputs.list_requests,
      description:
        'List requests rows, optionally filtered by status, kind, or run_id. Read-only; does not claim. ' +
        'Prompt bodies (prompt overrides, prompt patches) in each payload are folded to a length marker by default; ' +
        'pass include_prompts: true only when you actually need the text.',
      inputSchema: listRequestsInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ status, kind, run_id, include_prompts }) => {
      const rows = await listRequests(db, { status, kind, run_id }, 200, 0);
      const items = rows.map((row) => {
        const serialized = serializeRequest(row);
        const payload = include_prompts ? serialized.payload : foldRequestPayloadPrompts(serialized.payload);
        return { ...serialized, payload };
      });
      return jsonResult(mcpOutputs.list_requests, { items });
    },
  );

  server.registerTool(
    'list_generations',
    {
      outputSchema: mcpOutputs.list_generations,
      description:
        'Find a Generation to start from when you do not already have a short_id — every other Generation tool ' +
        '(get_generation, get_generation_lineage, get_generation_image, redraw_generation, deliver_generation, ' +
        "derive_request) assumes you already have one. Filters mirror the gallery's own " +
        'filters (tag, rating, bookmark, model family, phase, created_at range) and combine freely; ' +
        'model (anima / il / moss / unknown) and phase (generate, import, redraw, deliver, saturation, stage, trail, lighting, dof, lens, photo) each take a list and match any of it; published=true is the ' +
        "delivered-look index — every look that was posted, each still carrying its look:<pose> tag; reference=true " +
        "is the pose basis-render index — every Generation currently pinned via set_pose_reference. rating is " +
        "written by the human only, never by an agent — read it as the human's verdict on the image, not something " +
        'to set. Results are newest-first (created_at desc), paginated via limit/offset (limit caps at 200, ' +
        'defaults to 50). Pick a short_id from the results and follow up with get_generation / ' +
        'get_generation_lineage / get_generation_image. ' +
        'q is a case-insensitive substring search over the semantic record (summary and every other semantic field) and the ' +
        "request's raw_instruction, patches and parameters; it combines with the other filters (AND). Use it to check whether a " +
        'parameter or word was already tried and how it was rated — pair it with rating: "bad" to see the rejected trials ' +
        'before repeating one.',
      inputSchema: listGenerationsInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ q, tag, published, reference, rating, bookmark, model, phase, from, to, limit, offset }) => {
      const query: Record<string, string | undefined> = {
        q,
        tag,
        model: model?.join(','),
        phase: phase?.join(','),
        rating,
        from,
        to,
        published: published === undefined ? undefined : published ? 'true' : 'false',
        reference: reference === undefined ? undefined : reference ? 'true' : 'false',
        bookmark: bookmark === undefined ? undefined : bookmark ? 'true' : 'false',
        limit: limit === undefined ? undefined : String(limit),
        offset: offset === undefined ? undefined : String(offset),
      };
      const { items, total } = await queryGenerations(db, query, origin);
      return jsonResult(mcpOutputs.list_generations, {
        items: items.map((item) => ({
          short_id: item.short_id,
          rating: item.rating,
          bookmark: item.bookmark,
          tags: item.tags,
          published: item.published,
          safety: item.safety,
          reference: item.reference,
          summary: item.summary,
          created_at: item.created_at,
          request_id: item.request_id,
          canonical_url: item.canonical_url,
        })),
        total,
      });
    },
  );

  server.registerTool(
    'get_generation',
    {
      outputSchema: mcpOutputs.get_generation,
      description:
        'Get a Generation (by id or short_id) with its request, comfy_job (graph/render_facts) and reference links — same shape as GET /api/v1/generations/{id}. ' +
        'request is the generation request this Generation belongs to: {id, short_id, kind, recipe, raw_instruction, prompt, ' +
        'negative_prompt, parameters, patches, preset_versions, git_commit, git_dirty, drawn_pose}; prompt and negative_prompt ' +
        "come from the request's first job. siblings lists the other Generations of the same request " +
        '({id, short_id, image_width, image_height, comfy_output_index}). ' +
        "request.drawn_pose is {recipe, pose, reference}: the pose this Generation drew and that pose's current basis-render pin " +
        '(same shape as get_catalog_pose reference, null if unpinned); null when the request names no pose. pose_reference, by ' +
        'contrast, says whether this Generation is itself a pin. ' +
        'comfy_job.prompt_not_reusable is non-null for repair and masked_redraw outputs (and older repair-carrying finalize outputs): their ' +
        'render_facts prompts were cut for a masked region (face, hair and hood tags dropped), so never pass them as a ' +
        'generate prompt — use derive_request from the Generation instead. ' +
        'Prompt bodies (request prompt/negative_prompt/parameters.prompt_patch/prompt patches, render_facts sampler prompts, the ComfyUI graph) are folded to a ' +
        'length marker by default (the graph becomes null with comfy_job.graph_omitted: true); pass include_prompts: true ' +
        'only when you actually need the text. ' +
        'assets lists the Generation\'s extra images as {role, region, url} (e.g. role cutout = the transparent version of a cut: true redraw); ' +
        'get_generation_image returns the cutout by default when one exists, or any listed role via its asset argument.',
      inputSchema: getGenerationInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ generation_id, include_prompts }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const detail = await getGenerationDetail(db, origin, generation);
      return jsonResult(mcpOutputs.get_generation, include_prompts ? detail : foldGenerationDetailPrompts(detail));
    },
  );

  server.registerTool(
    'get_generation_lineage',
    {
      outputSchema: mcpOutputs.get_generation_lineage,
      description:
        'Walk a Generation\'s request lineage: ancestors (material requests it referenced, and the request it was refined from) ' +
        'and descendants (requests that referenced or were refined from it), each annotated with how they connect ' +
        "(via 'reference' with the reference purpose, or 'refinement' with the refining request's kind) and its own Generations " +
        '(short_id/rating/semantic_summary). depth defaults to 5, capped at 10.',
      inputSchema: generationLineageInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ generation_id, depth }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      return jsonResult(mcpOutputs.get_generation_lineage, await getGenerationLineage(db, generation, depth));
    },
  );

  server.registerTool(
    'derive_request',
    {
      outputSchema: mcpOutputs.derive_request,
      description:
        "Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never deletes, overwrites, publishes or sends anything, and never modifies the parent Generation. Idempotent by idempotency_key. " +
        'Enqueue a generate request derived from an existing Generation: carries the parent request\'s recipe/parameters/patches ' +
        'forward, merging `parameters` over the parent\'s and appending (or, with replace_patches, replacing) `patches`. ' +
        'If from_generation_id is a redrawn, delivered or repaired Generation, it is resolved back to the raw Generation it was made ' +
        'from before deriving (redraw/deliver/repair payloads are not generate parameters). ' +
        '404s if from_generation_id does not resolve; 409s if the resolved source request has no single recipe (graph-mode) ' +
        'or if a refinement in the chain has no source generation to resolve through; ' +
        'or if the source request carries patches but no pinned preset version on a recipe that has presets — pass ' +
        'replace_patches: true (with patches restated against the current preset) or derive from a pinned request instead. ' +
        'seeds, if given, must have exactly `count` entries. reference is recorded as a purpose="derive" Reference back to the ' +
        'resolved source Generation (plus a second purpose="derive" aspect="delivered" reference to the requested Generation ' +
        'when it differs from the source). ' +
        promptPartGuidance('identity_override (written to generation.identity_override; not carried from the parent)') +
        DRAFT_CANVAS_GUIDANCE +
        'Pass a stable idempotency_key — the same key replays the original request ' +
        '(created: false) instead of creating a duplicate.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: deriveRequestInputSchema,
    },
    async ({
      from_generation_id,
      instruction,
      count,
      seeds,
      parameters,
      patches,
      replace_patches,
      semantic,
      reference,
      identity_override,
      canvas_override,
      idempotency_key,
      recipe_ref,
    }) => {
      const requestedGeneration = await resolveGenerationOr404(db, from_generation_id);
      const { generation: sourceGeneration, request: sourceRequest } = await resolveDerivationSource(db, requestedGeneration);

      const parentPatches = parseJsonArray(sourceRequest.patches_json);
      const parentPresets = parseJsonArray(sourceRequest.preset_versions_json) as { kind: string; name: string; version: number }[];
      const parentRecipeHasPresets = sourceRequest.recipe ? await recipeHasPresets(db, sourceRequest.recipe) : false;

      const derived = buildDerivedRequestPayload({
        parentGenerationId: sourceGeneration.id,
        requestedGenerationId: requestedGeneration.id,
        parentRecipe: sourceRequest.recipe,
        parentParameters: parseJsonObjectOrNull(sourceRequest.parameters_json) ?? {},
        parentPatches,
        parentPresets,
        parentRecipeHasPresets,
        instruction,
        count,
        seeds,
        parameters,
        patches,
        replacePatches: replace_patches,
        semantic,
        reference,
        identityOverride: identity_override,
      });
      const payload = withDraftCanvas(derived, {
        doc: (await getCatalog(db, recipe_ref ?? defaultRecipeRef(env)))?.doc ?? null,
        inherited: replace_patches ? [] : (parentPatches as Record<string, unknown>[]),
        own: (patches ?? []) as Record<string, unknown>[],
        overrideField: 'canvas_override',
        override: canvas_override,
      });

      const { row, created } = await createRequest(
        db,
        { kind: 'generate', payload, recipe_ref, idempotency_key, created_by: 'mcp' },
        // 検査するのはこの呼び出しで渡された patches だけで、親から引き継ぐ分は含めない。
        { defaultRecipeRef: defaultRecipeRef(env), checkPatches: { patches, basePath: ['patches'] } },
      );
      return jsonResult(mcpOutputs.derive_request, {
        ...(await enqueued(row, created)),
        payload,
        derived_from: {
          requested: { id: requestedGeneration.id, short_id: requestedGeneration.short_id },
          source: { id: sourceGeneration.id, short_id: sourceGeneration.short_id },
        },
      });
    },
  );

  server.registerTool(
    'list_catalog',
    {
      outputSchema: mcpOutputs.list_catalog,
      description:
        'Get the published recipe catalog summary for recipe_ref (default "production"): recipe names with their ' +
        'pose/costume/expression NAMES, `base_pose` (the pose-less base a free prompt is drawn on: name, canvas and ' +
        'the `blank_parts` to append the prompt to), prompt part names (`parts`, the <part> of a "prompt.positive.<part>" patch target) ' +
        'and `identity_tags` (the tags a request must not drop without generation.identity_override) where the recipe ' +
        'has them, per-recipe parameters, `angles` / `framings` (the words generation.parameters.angle / .framing ' +
        'accept, with Japanese `angle_labels` / `framing_labels`), the patches vocabulary, `dials` (word -> number maps for deliver ' +
        'dial-able options, keyed by the option name — the word vocabulary deliver_generation accepts ' +
        'in place of a number), `deliver` (defaults, outline_style, outlines, stroke_light, backdrop_color: what deliver_generation resolves ' +
        'omitted options to), the top-level `dof` section (F-number range, scope and viewfinder defaults), the top-level `lens` section (strength range and default, center default, shape choices, sphere radius range), the top-level `photo` section (placement, height, stand, nearer, focus, F-number and focal_length defaults) and `redraw` (the hires default denoise), the top-level `backdrops` ' +
        'name/label list (deliver_generation\'s backdrop pattern ' +
        'choices; omitted when the catalog has none), and git info. No prompt bodies — use get_catalog_pose for a ' +
        'single pose\'s full record.',
      inputSchema: listCatalogInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ recipe_ref }) => {
      const found = await getCatalog(db, recipe_ref);
      if (!found) throw notFound(`recipe catalog '${recipe_ref}'`);
      return jsonResult(mcpOutputs.list_catalog, {
        recipe_ref: found.row.recipe_ref,
        published_at: found.row.published_at,
        updated_at: found.row.updated_at,
        ...summarizeCatalog(found.doc),
      });
    },
  );

  server.registerTool(
    'get_gpu_status',
    {
      outputSchema: mcpOutputs.get_gpu_status,
      description:
        'Report the power state of the GPU machine whose worker claims queued requests: ' +
        'online / going_to_sleep / sleeping / offline / waking, with since, reason and last_seen. ' +
        'The machine sleeps after 10 idle minutes and every tool that queues a request wakes it (about 10 s from sleep), ' +
        'so a sleeping or waking state only means queued requests start a little later. ' +
        'state is null and error says why when the status could not be read.',
      inputSchema: emptyInputSchema,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async () => {
      const result = await getGpuStatus(env);
      return jsonResult(
        mcpOutputs.get_gpu_status,
        result.ok
          ? { ...result.status, error: null }
          : { state: null, since: null, reason: null, last_seen: null, error: result.error },
      );
    },
  );

  server.registerTool(
    'get_catalog_pose',
    {
      outputSchema: mcpOutputs.get_catalog_pose,
      description:
        'Get a single pose record (full body, prompts included) from the published catalog for recipe_ref (default "production"); ' +
        'a recipe\'s base_pose name returns that base. ' +
        'Where the recipe splits its prompt into parts, `parts` is [{name, text}] in order (the texts concatenate to the ' +
        'positive prompt); patch one of them with target "prompt.positive.<name>" instead of replacing the whole prompt. ' +
        'reference is the pose\'s current basis-render pin (set_pose_reference), or null if none has been set.',
      inputSchema: getCatalogPoseInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ recipe, pose, recipe_ref }) => {
      const found = await getCatalog(db, recipe_ref);
      if (!found) throw notFound(`recipe catalog '${recipe_ref}'`);
      const record = findCatalogPose(found.doc, recipe, pose);
      if (!record) throw notFound(`pose '${pose}' in recipe '${recipe}'`);
      const reference = await referenceView(db, await getCurrentReference(db, recipe, 'pose', pose));
      // catalog は本文を持たない pose を裸の名前文字列で書ける。structuredContent は object 必須なのでここで {name} に揃える。
      const recordObject = typeof record === 'string' ? { name: record } : (record as Record<string, unknown>);
      return jsonResult(mcpOutputs.get_catalog_pose, { ...recordObject, reference });
    },
  );

  server.registerTool(
    'list_presets',
    {
      outputSchema: mcpOutputs.list_presets,
      description:
        'List Presets (pose/costume/expression/deliver), one row per name at its latest version — no record body. ' +
        "Unlike list_catalog/get_catalog_pose, which read the chagama catalog snapshot, Presets are " +
        "chimera's own versioned source of truth for prompt bodies (docs/domain-model.md#preset). Defaults to " +
        'status=active only; include_deprecated also surfaces names whose latest version has been deprecated.',
      inputSchema: listPresetsInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ recipe, kind, include_deprecated }) => {
      const items = await attachReferences(db, await listPresets(db, { recipe, kind, includeDeprecated: include_deprecated }), {
        recipe,
        kind,
      });
      return jsonResult(mcpOutputs.list_presets, { items });
    },
  );

  server.registerTool(
    'get_preset',
    {
      outputSchema: mcpOutputs.get_preset,
      description:
        'Get a Preset resolved to its full body: record plus, for a promoted version, the patches accumulated ' +
        "from its base chain (oldest first). version defaults to the name's latest active version; an explicit " +
        'version can still be read once deprecated. Presets are chimera\'s own versioned source of truth for ' +
        'prompt bodies (docs/domain-model.md#preset) — unlike get_catalog_pose, which reads a chagama snapshot. ' +
        'kind "deliver" is a different shape: record is {options} (a deliver_generation options object, words ' +
        'preserved) and patches is always [] — it has no base chain.',
      inputSchema: getPresetInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ recipe, kind, name, version }) => {
      const row = await getPresetRow(db, recipe, kind, name, version);
      if (!row) throw notFound(`preset '${recipe}/${kind}/${name}'`);
      const resolved = await resolvePreset(db, row);
      const reference = await referenceView(db, await getCurrentReference(db, row.recipe, row.kind, row.name));
      return jsonResult(mcpOutputs.get_preset, { ...serializeResolvedPreset(row, resolved), reference });
    },
  );

  server.registerTool(
    'promote_to_pose',
    {
      outputSchema: mcpOutputs.promote_to_pose,
      description:
        'Non-destructive: only appends one new Preset version. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. ' +
        'Turn a rating=good Generation into a new Preset version (docs/worker-protocol-payload.md「preset の移行」段階 B). ' +
        'Never rewrites an existing version — always appends the next version of (recipe, kind, name); pass an ' +
        'existing name for a new version of it, or a new name to start it at version 1. base is the preset version ' +
        'the originating generate request pinned (generation.presets); if that request predates pinning and carries ' +
        'no pin, pass base_version explicitly — chimera never guesses a base. kind defaults to "pose". If ' +
        'generation_id is a redrawn/delivered/repaired Generation, it is resolved back to the raw Generation the same way ' +
        'derive_request does, and recipe/base/patches are taken from there — but rating is read from generation_id ' +
        'itself. 409s when rating is not good, when the resolved source request has no recipe (graph-mode), or when ' +
        'neither a pin nor base_version is available. idempotency_key replay returns the already-created version ' +
        'unchanged.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: presetPromoteRequestSchema,
    },
    async ({ generation_id, name, kind, base_version, note, idempotency_key }) => {
      const result = await promoteGenerationToPreset(db, {
        generation_id,
        name,
        kind,
        base_version,
        note,
        idempotency_key,
        created_by: 'mcp',
      });
      const reference = await referenceView(db, await getCurrentReference(db, result.recipe, result.kind, result.name));
      return jsonResult(mcpOutputs.promote_to_pose, { ...result, reference });
    },
  );

  server.registerTool(
    'set_pose_reference',
    {
      outputSchema: mcpOutputs.set_pose_reference,
      description:
        'Non-destructive: only appends one new preset_references row. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. ' +
        'Pins generation_id as the basis render for recipe/pose — the render plain_render reproduces (at its seed) as the ' +
        "pose's recipe-default look. The pin belongs to the (recipe, pose) name, not a version: a Preset version carries " +
        'patches, the pin says which render is the baseline the pose should look like. ' +
        'generation_id must carry rating=good. If it is a redrawn/delivered/repaired Generation, it is resolved back to the raw ' +
        'Generation the same way derive_request does — but rating is read from generation_id itself. The resolved request ' +
        'must then be a *plain render* of recipe/pose: same recipe, drew this pose, no patches, and the queued generate ' +
        'request (when one exists) did not override prompt/negative_prompt — every failing rule is named in one 409, not ' +
        'just the first. 404s when recipe/pose has no Preset yet, or generation_id does not resolve. 409s when rating is ' +
        "not good, the resolved request isn't a plain render, or the resolved Generation has no recorded seed. " +
        'Re-setting supersedes the previous pin rather than replacing it in place — every pin ever set stays in the ' +
        'history (superseded_at), never deleted; the response returns it as superseded. idempotency_key replay with the ' +
        'same recipe/pose/generation_id returns the existing pin (created: false, superseded: null); reused with ' +
        'different arguments, 409s.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: setPoseReferenceInputSchema,
    },
    async ({ recipe, pose, generation_id, idempotency_key }) => {
      const result = await setPoseReference(db, { recipe, pose, generation_id, idempotency_key, created_by: 'mcp' });
      return jsonResult(mcpOutputs.set_pose_reference, result);
    },
  );

  server.registerTool(
    'plain_render',
    {
      outputSchema: mcpOutputs.plain_render,
      description:
        'Non-destructive: only appends one new queued draft row to the requests table for the worker to pick up. Never ' +
        'deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. ' +
        'Enqueues one kind=generate request that renders recipe/pose at the recipe\'s defaults — no patches — at the seed ' +
        "set_pose_reference last pinned for that pose, or at seed when given (also how a pose that has no pin yet gets " +
        'bootstrapped). Works for promoted poses too — the pose must exist as a Preset (list_presets), not in the ' +
        'catalog. 404s when recipe/pose has no Preset, or when the recipe_ref catalog (default "production") is not ' +
        'published. 409s when neither a pin nor seed is available. ' +
        'Default idempotency_key is `plain:<recipe>:<pose>:<seed>:<catalog git_commit>`, so repeated calls at the same ' +
        'catalog commit replay (created: false) instead of duplicating; pass an explicit one to force a fresh request at ' +
        'the same seed and catalog.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: plainRenderInputSchema,
    },
    async ({ recipe, pose, seed, idempotency_key, recipe_ref }) => {
      const resolvedRecipeRef = recipe_ref ?? defaultRecipeRef(env);
      const built = await buildPlainRenderRequest(db, { recipe, pose, seed, idempotency_key, recipe_ref: resolvedRecipeRef });
      const { row, created } = await createRequest(
        db,
        { kind: 'generate', payload: built.payload, recipe_ref: resolvedRecipeRef, idempotency_key: built.idempotency_key, created_by: 'mcp' },
        { defaultRecipeRef: defaultRecipeRef(env) },
      );
      return jsonResult(mcpOutputs.plain_render, {
        ...(await enqueued(row, created)),
        payload: built.payload,
        seed: built.seed,
        reference: built.reference,
      });
    },
  );

  server.registerTool(
    'promote_to_profile',
    {
      outputSchema: mcpOutputs.promote_to_profile,
      description:
        'Non-destructive: only appends one new Preset version. Never deletes, overwrites, publishes or sends anything. Idempotent by idempotency_key. ' +
        'Turn a rating=good deliver-kind Generation into a new kind="deliver" Preset version (a reusable profile of ' +
        'deliver options, docs/worker-protocol-payload.md「deliver profile」). generation_id must be a Generation produced by a ' +
        'deliver request (any of its output Generations) — found via the deliver request whose result includes this ' +
        'Generation. 409s when rating is not good or when generation_id was not produced by a deliver request. The new ' +
        'version\'s body is that request\'s queued options verbatim (dial words preserved). Never rewrites an existing ' +
        'version — pass an existing name for a new version of it, or a new name to start it at version 1. ' +
        'idempotency_key replay returns the already-created version unchanged. Use the result with ' +
        'deliver_generation\'s profile input or list_presets kind="deliver".',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: presetPromoteProfileRequestSchema,
    },
    async ({ generation_id, name, note, idempotency_key }) => {
      const result = await promoteGenerationToProfile(db, { generation_id, name, note, idempotency_key, created_by: 'mcp' });
      const reference = await referenceView(db, await getCurrentReference(db, result.recipe, result.kind, result.name));
      return jsonResult(mcpOutputs.promote_to_profile, { ...result, reference });
    },
  );

  server.registerTool(
    'list_observations',
    {
      outputSchema: mcpOutputs.list_observations,
      description:
        'List Observations: notes of what was tried for one parameter and what happened (docs/domain-model.md#observation). ' +
        TEMPORARY_RECORDS_NOTE + ' Observation is history, not the current rule; ' +
        "the current rule lives in the pose recipe's own comments. Every reason is scoped to the pose/seed/tag block/canvas " +
        "it was observed under, not a general claim about the tag — treat a hit as one past data point, not a rule. " +
        'q matches parameter/value/reason by substring.',
      inputSchema: listObservationsInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ character, pose, component, parameter, outcome, q, limit }) => {
      const { items, total } = await listObservations(
        db,
        { character, pose, component, parameter, outcome, q },
        { limit: limit ?? 50, offset: 0 },
      );
      return jsonResult(mcpOutputs.list_observations, { items, total });
    },
  );

  server.registerTool(
    'get_observation',
    {
      outputSchema: mcpOutputs.get_observation,
      description:
        'Get one Observation by id (docs/domain-model.md#observation). 404s (as a tool error) when not found, ' +
        `which includes an Observation that expired ${TEMPORARY_RECORD_RETENTION_DAYS} days after it was recorded.`,
      inputSchema: idInputSchema,
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const row = await getObservation(db, id);
      if (!row) throw notFound('observation');
      return jsonResult(mcpOutputs.get_observation, row);
    },
  );

  server.registerTool(
    'record_observation',
    {
      outputSchema: mcpOutputs.record_observation,
      description:
        'Non-destructive: only appends one new Observation. Never deletes, overwrites, publishes or sends anything. ' +
        'Records what was tried for one parameter and what happened (docs/domain-model.md#observation). ' +
        TEMPORARY_RECORDS_NOTE + ' Requires pose and/or ' +
        "component (at least one). This is history, not the current rule — it does not change the pose recipe. The reason " +
        "you give is scoped to this pose/seed/tag block/canvas, not a general claim about the tag: don't write it as if it " +
        'settles the tag everywhere else in the project. Pass a fresh idempotency_key per observation you intend to record; ' +
        'resending the same key returns the row it already made. Measuring the same thing again and getting the same result ' +
        'is a separate observation, so give it its own key rather than reusing the first one. supersedes_id records that ' +
        'this Observation overturns an earlier one — the earlier row is never edited; when it expires, supersedes_id becomes null.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: recordObservationInputSchema,
    },
    async (input) => {
      const row = await createObservation(db, input, 'mcp');
      return jsonResult(mcpOutputs.record_observation, row);
    },
  );

  server.registerTool(
    'record_publication',
    {
      outputSchema: mcpOutputs.record_publication,
      description:
        'Non-destructive: only records that a Generation was posted (docs/domain-model.md#publication). Never deletes, ' +
        'overwrites, or sends anything — it does not post to X itself, it just records that a posting happened. The response carries `warning` (non-null when the Generation content-rating verdict is block or sensitive; the posting is still recorded, never rejected). url is ' +
        'optional and can be filled in later (PATCH /api/v1/publications/{id} or the Generation Detail page). Pass a ' +
        'fresh idempotency_key per posting you intend to record; resending the same key returns the row it already made.',
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
      inputSchema: recordPublicationInputSchema,
    },
    async ({ generation_id, url, published_at, idempotency_key }) => {
      const generation = await resolveGenerationOr404(db, generation_id);
      const { row } = await createPublication(db, generation.id, {
        url,
        publishedAt: published_at,
        createdBy: 'mcp',
        idempotencyKey: idempotency_key,
      });
      const warning = await publishWarningFor(db, generation.id);
      return jsonResult(mcpOutputs.record_publication, { ...serializePublication(row), warning });
    },
  );

  return server;
}
