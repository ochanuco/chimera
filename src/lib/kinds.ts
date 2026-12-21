// request kind の性質の正本。表は外へ出さず、問いの形の関数だけを出す。新しい kind は表に 1 行足す。
// payload の語彙・既定値・handler のような kind 固有の処理はここに入れず、それぞれの場所に置く。

const PHASE_LABELS = {
  generate: '元絵',
  import: '取り込み',
  redraw: '描き直し',
  deliver: 'フチ',
  saturation: '彩度',
  stage: '背景',
  trail: '軌跡',
  lighting: '光',
  dof: 'ボケ',
  lens: 'レンズ',
  photo: '写真合成',
} as const;

/** Gallery の「フェーズ」絞り込み値。generate〜dof はワークベンチのフェーズ名に揃える（generate はワークベンチの元絵）。 */
export type Phase = keyof typeof PHASE_LABELS;

interface KindRow {
  /** payload の generation_id で仕上げ元の Generation を指すか。 */
  source: boolean;
  /** 出力が納品済みの絵か。 */
  delivered: boolean;
  /**
   * api: REST と MCP から作れる。import: REST だけが done で作る。
   * refusal を持つ kind は REST と MCP の入口で拒む。allowInternal の kind だけは、chimera 内部の経路からは作れる。
   */
  create: 'api' | 'import' | { refusal: string; allowInternal: boolean };
  /** default: claim の kinds を省略した worker も取る。announced: kinds に書いた worker だけが取る。never: 取らない。 */
  claim: 'default' | 'announced' | 'never';
  /** Gallery の絞り込みの段。無ければ null。 */
  phase: Phase | null;
  /** ワークベンチの段の番号。無ければ null。redraw の method や納品済みの入力による分岐は workbench.ts が持つ。 */
  step: number | null;
}

const FINALIZE_REFUSAL = "kind 'finalize' can no longer be created: use 'redraw' (change the picture) or 'deliver' (cut out and finish)";
const PARTIAL_FIX_REFUSAL = "kinds 'repair' and 'masked_redraw' can no longer be created: use 'redraw' to change the picture (the partial-fix feature was removed)";
const REFERENCE_RENDER_REFUSAL = "kind 'reference_render' is created only by POST /api/v1/references/{id}/renders, which checks the tags against the analysis";

// 行の順が、kind の一覧と phase 内の kind の順になる。import は最後に置く。
const KINDS = {
  generate: { source: false, delivered: false, create: 'api', claim: 'default', phase: 'generate', step: null },
  finalize: { source: true, delivered: true, create: { refusal: FINALIZE_REFUSAL, allowInternal: false }, claim: 'never', phase: 'generate', step: null },
  redraw: { source: true, delivered: false, create: 'api', claim: 'default', phase: 'redraw', step: 1 },
  repair: { source: true, delivered: false, create: { refusal: PARTIAL_FIX_REFUSAL, allowInternal: false }, claim: 'never', phase: 'redraw', step: 1 },
  masked_redraw: { source: true, delivered: false, create: { refusal: PARTIAL_FIX_REFUSAL, allowInternal: false }, claim: 'never', phase: 'redraw', step: 1 },
  deliver: { source: true, delivered: true, create: 'api', claim: 'default', phase: 'deliver', step: 3 },
  dof: { source: true, delivered: true, create: 'api', claim: 'default', phase: 'dof', step: 7 },
  lens: { source: true, delivered: true, create: 'api', claim: 'default', phase: 'lens', step: null },
  photo: { source: true, delivered: true, create: 'api', claim: 'default', phase: 'photo', step: null },
  stage: { source: true, delivered: true, create: 'api', claim: 'default', phase: 'stage', step: 4 },
  trail: { source: true, delivered: true, create: 'api', claim: 'default', phase: 'trail', step: 5 },
  lighting: { source: true, delivered: true, create: 'api', claim: 'default', phase: 'lighting', step: 6 },
  saturation: { source: true, delivered: true, create: 'api', claim: 'default', phase: 'saturation', step: 2 },
  reference: { source: false, delivered: false, create: 'api', claim: 'default', phase: null, step: null },
  reference_render: { source: false, delivered: false, create: { refusal: REFERENCE_RENDER_REFUSAL, allowInternal: true }, claim: 'default', phase: null, step: null },
  train: { source: false, delivered: false, create: 'api', claim: 'announced', phase: null, step: null },
  import: { source: false, delivered: false, create: 'import', claim: 'never', phase: 'import', step: null },
} as const satisfies Record<string, KindRow>;

type Table = typeof KINDS;
export type RequestKind = keyof Table;
type KindsWhere<Shape> = { [K in RequestKind]: Table[K] extends Shape ? K : never }[RequestKind];

/** payload の generation_id で仕上げ元を指す kind。 */
export type RefiningKind = KindsWhere<{ source: true }>;
/** payload の封筒を kind ごとに検証する kind。作成を断る kind と import は含まない。 */
export type PayloadKind = CreatableKind | KindsWhere<{ create: { allowInternal: true } }>;
/** REST と MCP の create_request が受ける kind。 */
export type CreatableKind = KindsWhere<{ create: 'api' }>;

const ROWS: Record<RequestKind, KindRow> = KINDS;
const ALL = Object.keys(KINDS) as RequestKind[];

function nonEmpty<K extends string>(kinds: K[]): [K, ...K[]] {
  return kinds as [K, ...K[]];
}

/** payload の generation_id で仕上げ元を指す kind の一覧。 */
export const REFINING_KINDS: RefiningKind[] = ALL.filter(refinesSource);
/** 出力と絞り込み用の全 kind。 */
export const REQUEST_KINDS = nonEmpty(ALL);
/** REST と MCP の create_request が受ける kind。 */
export const CREATABLE_KINDS = nonEmpty(ALL.filter((kind): kind is CreatableKind => ROWS[kind].create === 'api'));
/** claim の kinds に書ける kind。 */
export const CLAIM_KINDS = nonEmpty(ALL.filter((kind) => ROWS[kind].claim !== 'never'));
export const PHASES = Object.keys(PHASE_LABELS) as [Phase, ...Phase[]];

/** payload の封筒を kind ごとに検証する kind か。 */
export function isPayloadKind(kind: RequestKind): kind is PayloadKind {
  const create = ROWS[kind].create;
  return create === 'api' || (typeof create === 'object' && create.allowInternal);
}

export function isClaimKind(value: unknown): value is RequestKind {
  return typeof value === 'string' && (CLAIM_KINDS as readonly string[]).includes(value);
}

/** 仕上げ元の Generation を payload の generation_id で指す kind か。generate / import は指さない。 */
export function refinesSource(kind: RequestKind): kind is RefiningKind {
  return ROWS[kind].source;
}

/** 出力が納品済みの絵か。request を作るときに `delivered` 列へ入れる値。 */
export function producesDelivered(kind: RequestKind): boolean {
  return ROWS[kind].delivered;
}

/**
 * kind を作れないときの理由。作れるなら null。
 * via が 'api' なら REST と MCP の入口、'internal' なら chimera 内部の経路での判定。
 */
export function creationRefusal(kind: RequestKind, via: 'api' | 'internal'): string | null {
  const create = ROWS[kind].create;
  if (typeof create === 'string') return null;
  return via === 'internal' && create.allowInternal ? null : create.refusal;
}

/** workerKinds は worker が名乗った kind。null / undefined なら名乗っていない worker として既定で取る kind だけを答える。 */
export function claimable(kind: RequestKind, workerKinds: readonly RequestKind[] | null | undefined): boolean {
  const claim = ROWS[kind].claim;
  if (claim === 'never') return false;
  return workerKinds ? workerKinds.includes(kind) : claim === 'default';
}

export function isPhase(value: string): value is Phase {
  return Object.hasOwn(PHASE_LABELS, value);
}

export function phaseLabel(phase: Phase): string {
  return PHASE_LABELS[phase];
}

/** Gallery の絞り込み値が指す kind。 */
export function kindsOfPhase(phase: Phase): RequestKind[] {
  return ALL.filter((kind) => ROWS[kind].phase === phase);
}

/** kind が属する Gallery の段と、ワークベンチの段の番号。どちらにも属さない kind は phase が null。 */
export function phaseOf(kind: RequestKind): { phase: Phase | null; label: string | null; step: number | null } {
  const { phase, step } = ROWS[kind];
  return { phase, label: phase ? PHASE_LABELS[phase] : null, step };
}
