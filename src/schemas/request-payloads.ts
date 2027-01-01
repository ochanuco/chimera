import { z } from 'zod';
import { DEFAULT_FRAME, HEX_COLOR_RE, REFERENCE_RENDER_POSE, REFERENCE_POSE_FOLLOWS, MAX_FRAME_STROKES, MAX_FRAME_STROKE_POINTS, MAX_OUTLINES, dofScopeIssues, lensOptionsIssues, stageOptionsIssues } from '../lib/request-rules';
import { addIssues } from './issues';

/** worker に渡す payload の語彙 (docs/worker-protocol.md)。kind ごとの封筒の検証は lib/request-payload.ts が引く。 */
export const jsonObject = z.record(z.string(), z.unknown());

/** redraw / deliver の options は worker の引数に 1 対 1 で写す (docs/worker-protocol-payload.md「redraw」「deliver」)。
 * 組み合わせの妥当性は worker が判定して failed にする — chimera は型だけ見る。 */
const hiresField = z.number().int().min(64);
const hiresDenoiseField = z.number().gt(0).lte(1).nullable().optional();
const keepSceneField = z.boolean().optional();
const transparentField = z.boolean().nullable().optional();
const backdropField = z.string().nullable().optional();
const strokeLightField = z.enum(['even', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']).nullable().optional();
const outlineStyleField = z.enum(['extruded', 'stitch', 'double', 'flat']).nullable().optional();
const shadowLengthField = z.union([z.literal(1), z.literal(1.5), z.literal(2), z.literal(3)]).nullable().optional();
const seeThroughField = z.number().min(1).max(5).nullable().optional();
const deliverSaturationField = z.number().min(0).max(1).optional();
const outlineSchema = z
  .object({ color: z.string().regex(/^#[0-9a-f]{6}$/i), width: z.number().gt(0).lte(5) })
  .strict();
const outlinesField = z.array(outlineSchema).max(MAX_OUTLINES).nullable().optional();
const cutField = z.boolean().optional();
const matteField = z.enum(['rmbg3', 'birefnet']).nullable().optional();
const lightSceneField = z.enum(['sunset', 'moon']);
const lightFromField = z.enum(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']).optional();
const lightField = z
  .object({ scene: lightSceneField, from: lightFromField })
  .strict()
  .nullable()
  .optional();

/** redraw の options は hires だけ (docs/worker-protocol-payload.md「redraw」)。hires は worker に既定が無いので必須。 */
export const redrawOptionsSchema = z
  .object({ method: z.literal('hires'), hires: hiresField, denoise: hiresDenoiseField, cut: cutField, matte: matteField, white_band: z.boolean().optional() })
  .strict();

/** 廃止した deliver option とフチの行のキー。保存済みの payload / profile 本文には残っているので、読み直すときは `stripRemovedDeliverOptions` で落とす。 */
export const REMOVED_DELIVER_OPTIONS = ['recolor', 'skin', 'keep_legwear', 'deliver_size', 'repin', 'stroke_shadow'] as const;
const REMOVED_OUTLINE_KEYS = ['side', 'lean'] as const;

export function stripRemovedDeliverOptions(options: unknown): unknown {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) return options;
  const kept = { ...(options as Record<string, unknown>) };
  for (const key of REMOVED_DELIVER_OPTIONS) delete kept[key];
  if (Array.isArray(kept.outlines)) {
    kept.outlines = kept.outlines.map((row) => {
      if (typeof row !== 'object' || row === null || Array.isArray(row)) return row;
      const band = { ...(row as Record<string, unknown>) };
      for (const key of REMOVED_OUTLINE_KEYS) delete band[key];
      return band;
    });
  }
  return kept;
}

/** deliver の options は切り抜き後の飾りだけ (docs/worker-protocol-payload.md「deliver」)。 */
export const deliverOptionsSchema = z
  .object({
    keep_scene: keepSceneField,
    transparent: transparentField,
    backdrop: backdropField,
    stroke_light: strokeLightField,
    outline_style: outlineStyleField,
    shadow_length: shadowLengthField,
    matte: matteField,
    outlines: outlinesField,
    light: lightField,
    see_through: seeThroughField,
    saturation: deliverSaturationField,
  })
  .strict();

/** deliver payload の `profile` — a deliver preset の参照 (docs/worker-protocol-payload.md「deliver profile」)。version 省略は最新 active 版。 */
export const deliverProfileRefSchema = z
  .object({
    name: z.string().min(1),
    version: z.number().int().positive().optional(),
  })
  .strict();

export const redrawPayloadSchema = z
  .object({
    generation_id: z.string().min(1),
    options: redrawOptionsSchema,
  })
  .strict();

export const deliverPayloadSchema = z
  .object({
    generation_id: z.string().min(1),
    options: deliverOptionsSchema.optional(),
    profile: deliverProfileRefSchema.optional(),
  })
  .strict();

/** dof の options (docs/worker-protocol-payload-finish.md「dof」)。入力は deliver の出力だけで、worker が判定する。 */
const unitPoint = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]);

/** dof の options。stand_at / nearer / tilt / bokeh / focal_length は写真に置いた絵（stage の photo）だけが受け、ほかの絵では worker が拒む。 */
export const dofOptionsSchema = z
  .object({
    focus: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]),
    f_number: z.number().min(1.4).max(22).optional(),
    scope: z
      .object({ figure: z.boolean().optional(), outline: z.boolean().optional(), backdrop: z.boolean().optional() })
      .strict()
      .superRefine((scope, ctx) => addIssues(ctx, dofScopeIssues(scope)))
      .optional(),
    viewfinder: z.enum(['off', 'on', 'both']).optional(),
    stand_at: unitPoint.nullable().optional(),
    nearer: z.number().min(0).max(1).optional(),
    tilt: z.number().min(-1).max(1).optional(),
    bokeh: z.number().min(0).max(1).optional(),
    // A lens name from the catalog's photo.focal_length values; the worker checks it, so a lens added there needs no change here.
    focal_length: z.string().min(1).optional(),
  })
  .strict();

export const dofPayloadSchema = z
  .object({
    generation_id: z.string().min(1),
    options: dofOptionsSchema,
  })
  .strict();

/** lens の options (docs/worker-protocol-payload-finish.md「lens」)。入力は納品された絵で、worker が判定する。strength は正で魚眼 / 膨らみ、負で逆魚眼 / すぼまり、0 は不可。
 * radius は shape = sphere のときだけ受ける。 */
export const lensOptionsSchema = z
  .object({
    center: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).optional(),
    strength: z
      .number()
      .min(-1)
      .max(1)
      .refine((strength) => strength !== 0, { message: 'strength must not be 0' })
      .optional(),
    shape: z.enum(['fisheye', 'sphere']).optional(),
    radius: z.number().min(0.05).max(1).optional(),
  })
  .strict()
  .superRefine((options, ctx) => addIssues(ctx, lensOptionsIssues(options)));

export const lensPayloadSchema = z
  .object({
    generation_id: z.string().min(1),
    options: lensOptionsSchema.optional(),
  })
  .strict();

/** photo の options (docs/worker-protocol-payload-finish.md「photo」)。入力は層 asset を持つ deliver の出力で、photo は背景にする写真の Generation。worker が判定する。 */
export const photoOptionsSchema = z
  .object({
    photo: z.string().min(1),
    // y may go below the frame (up to 1.5) to crop the card's feet.
    place: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1.5)]).optional(),
    height: z.number().min(0.05).max(1.5).optional(),
    stand_at: unitPoint.nullable().optional(),
    nearer: z.number().min(0).max(1).optional(),
    focus: z.union([z.literal('subject'), unitPoint]).optional(),
    f_number: z.number().min(1.4).max(22).optional(),
    tilt: z.number().min(-1).max(1).optional(),
    bokeh: z.number().min(0).max(1).optional(),
    // A lens name from the catalog's photo.focal_length values; the worker checks it, so a lens added there needs no change here.
    focal_length: z.string().min(1).optional(),
  })
  .strict();

export const photoPayloadSchema = z
  .object({
    generation_id: z.string().min(1),
    options: photoOptionsSchema,
  })
  .strict();

const COMPASS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;

const frameCoord = z.number().min(-1).max(2);
const frameRect = z.tuple([frameCoord, frameCoord, frameCoord, frameCoord]);
const frameColor = z.string().regex(HEX_COLOR_RE);
const frameSide = z.enum(['cut', 'out', 'behind']);

/** stage の frame (docs/worker-protocol-payload-finish.md「stage」)。座標は納品画像のキャンバスに対する分数。x0<x1 などの組み合わせは stageOptionsIssues が見る。 */
const frameSchema = z
  .object({
    box: frameRect,
    sides: z
      .object({ top: frameSide.optional(), right: frameSide.optional(), bottom: frameSide.optional(), left: frameSide.optional() })
      .strict()
      .optional(),
    line: z
      .object({ color: frameColor.optional(), width: z.number().min(0).max(5).optional(), pattern: z.enum(['solid', 'slash']).optional() })
      .strict()
      .nullable()
      .optional(),
    rim: z
      .object({ color: frameColor.optional(), width: z.number().min(0).max(5).optional() })
      .strict()
      .nullable()
      .optional(),
    paper: frameColor.optional(),
    canvas: z.tuple([frameCoord.nullable(), frameCoord.nullable(), frameCoord.nullable(), frameCoord.nullable()]).optional(),
    expand: z
      .union([
        z.boolean(),
        z.object({ top: z.boolean().optional(), right: z.boolean().optional(), bottom: z.boolean().optional(), left: z.boolean().optional() }).strict(),
      ])
      .optional(),
    strokes: z
      .array(
        z
          .object({
            mode: z.enum(['erase', 'restore']),
            width: z.number().gt(0).max(20),
            points: z.array(z.tuple([frameCoord, frameCoord])).min(1).max(MAX_FRAME_STROKE_POINTS),
          })
          .strict(),
      )
      .max(MAX_FRAME_STROKES)
      .optional(),
  })
  .strict();

/** stage（背景）の options (docs/worker-protocol-payload-finish.md「stage」)。photo があれば写真に place / height で置き、無ければ backdrop（柄名か #RRGGBB、"random" は作成時に柄名へ）に
 * shadow_from の影で置く（frame は柄の組で、人物を枠に入れる）。二組は混ぜない。入力は層 asset を持つ deliver の出力で、worker が判定する。 */
export const stageOptionsSchema = z
  .object({
    photo: z.string().min(1).optional(),
    place: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1.5)]).optional(),
    height: z.number().min(0.05).max(1.5).optional(),
    backdrop: z.string().min(1).optional(),
    shadow_from: z.enum(COMPASS).nullable().optional(),
    // "default" は作成時に既定の枠 (DEFAULT_STAGE_FRAME) に展開され、保存される payload には残らない。
    frame: z.union([z.literal(DEFAULT_FRAME), frameSchema]).optional(),
    // 背景を染めるシーン。省略は系譜の light redraw を引き継ぎ、null はなし。
    light: z
      .object({ scene: z.enum(['sunset', 'moon']), from: z.enum(COMPASS).optional() })
      .strict()
      .nullable()
      .optional(),
  })
  .strict()
  .superRefine((options, ctx) => addIssues(ctx, stageOptionsIssues(options)));

export const stagePayloadSchema = z
  .object({
    generation_id: z.string().min(1),
    options: stageOptionsSchema.optional(),
  })
  .strict();

/** lighting（光）の options (docs/worker-protocol-payload-finish.md「lighting」)。入力は stage の出力か背景ありの納品で、worker が判定する。 */
export const lightingOptionsSchema = z
  .object({
    direction: z.enum(COMPASS).nullable().optional(),
    strength: z.number().min(0).max(1).optional(),
    // 夕日・月明かりのシーンで照らす。柄の背景もそのシーンに染め、写真の背景は変えない。
    scene: z.enum(['sunset', 'moon']).nullable().optional(),
  })
  .strict();

export const lightingPayloadSchema = z
  .object({
    generation_id: z.string().min(1),
    options: lightingOptionsSchema.optional(),
  })
  .strict();

/** trail（軌跡）の options (docs/worker-protocol-payload-finish.md「trail」)。points は stage の絵の幅・高さに対する割合で、枠の外にも置ける。入力は stage の出力で、worker が判定する。 */
const trailCoord = z.number().min(-1).max(2);
export const trailOptionsSchema = z
  .object({
    template: z.string().min(1).optional(),
    points: z.tuple([z.tuple([trailCoord, trailCoord]), z.tuple([trailCoord, trailCoord]), z.tuple([trailCoord, trailCoord]), z.tuple([trailCoord, trailCoord])]).optional(),
    front: z.tuple([z.boolean(), z.boolean(), z.boolean(), z.boolean()]).optional(),
    path: z.enum(['curve', 'line']).optional(),
    rule: z.enum(['both', 'split', 'start']).optional(),
    width: z.number().min(1).max(15).optional(),
    color: z.string().regex(HEX_COLOR_RE).optional(),
    head: z.enum(['light', 'sparkle']).optional(),
    head_at_end: z.boolean().optional(),
    in_frame: z.boolean().optional(),
    seed: z.number().int().min(0).max(2147483647).optional(),
  })
  .strict();

export const trailPayloadSchema = z
  .object({
    generation_id: z.string().min(1),
    options: trailOptionsSchema.optional(),
  })
  .strict();

/** saturation（彩度）の options (docs/worker-protocol-payload-finish.md「saturation」)。strength は元の彩度と圧縮後の彩度の混ぜ具合。入力は deliver の出力で、deliver の saturation で圧縮済みの絵を含め worker が判定する。 */
export const saturationOptionsSchema = z
  .object({
    strength: z.number().min(0).max(1).optional(),
    matte: matteField,
  })
  .strict();

export const saturationPayloadSchema = z
  .object({
    generation_id: z.string().min(1),
    options: saturationOptionsSchema.optional(),
  })
  .strict();

/** reference（参考画像の解析）の payload (docs/worker-protocol-payload-reference.md「reference」)。画像は R2 の `references/{request_id}` にあり、payload は持たない。 */
export const referencePayloadSchema = z
  .object({
    recipe: z.string().min(1),
    seed: z.number().int().min(0).optional(),
  })
  .strict();

/** reference_render（解析結果から選んだタグで描く）の payload (docs/worker-protocol-payload-reference.md「reference_render」)。applied は part 名 → タグ。 */
export const referenceRenderPayloadSchema = z
  .object({
    reference_request_id: z.string().min(1),
    pose: z.literal(REFERENCE_RENDER_POSE),
    seed: z.number().int().min(0).optional(),
    applied: z.record(z.string().min(1), z.array(z.string().min(1))),
    pose_follow: z.enum(REFERENCE_POSE_FOLLOWS).optional(),
  })
  .strict();

/** POST /api/v1/references/{id}/renders の本体。 */
export const createReferenceRenderSchema = z
  .object({
    applied: z.record(z.string().min(1), z.array(z.string().min(1))),
    seed: z.number().int().min(0).optional(),
    pose_follow: z.enum(REFERENCE_POSE_FOLLOWS).optional(),
    idempotency_key: z.string().min(1),
  })
  .strict();

/** worker が読む `request` の欄。欠けると worker が受け取った直後に落ちるので、積む前に弾く。 */
const generateRequestBlockSchema = z
  .looseObject({
    instruction: z.string().min(1),
    count: z.number().int().min(1),
    seeds: z.array(z.number().int()).optional(),
  })
  .refine((request) => request.seeds === undefined || request.seeds.length === request.count, {
    message: 'request.seeds must have exactly request.count entries',
    path: ['seeds'],
  });

/** generate の payload は request.json v1 をそのまま包む (generation-request.md)。この schema が検証するのは封筒と `request` の欄だけで、`generation` の語彙は見ない (`generation.patches` の文法だけは作成時に lib/patch-grammar.ts が見る)。 */
export const generatePayloadSchema = z
  .object({
    schema_version: z.literal(1),
    request: generateRequestBlockSchema,
    generation: jsonObject,
  })
  .passthrough();

export const TRAIN_MODES = ['incremental', 'scratch'] as const;
/** 周回数の既定。差分学習は短く、一からは長く回す (docs/adr/0002)。 */
export const TRAIN_DEFAULT_EPOCHS = { incremental: 4, scratch: 10 } as const;
const TRAIN_MAX_EPOCHS = 100;

/** train（画風 LoRA の学習）の payload (docs/worker-protocol-payload-train.md)。generation_ids は積んだ時点の学習セット。 */
export const trainPayloadSchema = z
  .object({
    lora: z.string().min(1),
    name: z.string().min(1),
    mode: z.enum(TRAIN_MODES),
    parent: z.object({ request_id: z.string().min(1), name: z.string().min(1) }).strict().nullable(),
    generation_ids: z.array(z.string().min(1)).min(1),
    epochs: z.number().int().min(1).max(TRAIN_MAX_EPOCHS).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.mode === 'incremental' && value.parent === null) {
      ctx.addIssue({ code: 'custom', message: 'parent is required for mode incremental', path: ['parent'] });
    }
    if (value.mode === 'scratch' && value.parent !== null) {
      ctx.addIssue({ code: 'custom', message: 'parent must be null for mode scratch', path: ['parent'] });
    }
    if (new Set(value.generation_ids).size !== value.generation_ids.length) {
      ctx.addIssue({ code: 'custom', message: 'generation_ids must not repeat', path: ['generation_ids'] });
    }
  });

/** worker が train の done に添える result。train は Generation を産まないので generation_ids を持たない。 */
export const trainResultSchema = z
  .object({
    name: z.string().min(1),
    hf_repo: z.string().min(1),
    hf_branch: z.string().min(1),
    hf_revision: z.string().min(1),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    comparison_request_ids: z.array(z.string().min(1)).refine((ids) => new Set(ids).size === ids.length, 'duplicate request id'),
  })
  .passthrough();

export type TrainPayload = z.infer<typeof trainPayloadSchema>;
export type TrainResult = z.infer<typeof trainResultSchema>;

/** POST /api/v1/trains の本体。GUI が選ぶのは mode と epochs だけで、学習セットと親と名前はサーバーが決める。 */
export const createTrainSchema = z
  .object({
    mode: z.enum(TRAIN_MODES).optional(),
    epochs: z.number().int().min(1).max(TRAIN_MAX_EPOCHS).optional(),
    idempotency_key: z.string().min(1),
  })
  .strict();
