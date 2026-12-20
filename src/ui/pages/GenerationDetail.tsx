import { Layout } from '../layout';
import { formatImageMetaText, type ImageMeta } from '../../lib/image-meta';
import { CopyIdButton } from '../components/CopyIdButton';
import type { GenerationFamily } from '../../lib/generation-family';
import { FamilyStrip } from '../components/FamilyCard';
import { RequestSection, type RequestStatusLine } from '../components/RequestSection';
import { ResolvedOptionsTable } from '../components/ResolvedOptionsTable';
import { PoseReferenceRow, type PoseReferenceData } from '../components/PoseReferenceRow';
import { PromptChips } from '../components/PromptChips';
import { SafetyRows, type SafetyDetailData } from '../components/SafetyBadge';
import { PublicationSection, type PublicationData } from '../components/PublicationSection';
import { RatingBookmark } from '../components/RatingBookmark';
import { TagsEditor } from '../components/TagsEditor';
import type { RenderFacts, RenderLatentSource, RenderSampler } from '../../lib/render-facts';
import { formatDuration, formatJstMinute, type GenerationTiming } from '../../lib/generation-timing';

export type { PublicationData };

export interface GenerationDetailData {
  id: string;
  short_id: string;
  canonical_url: string;
  image: { url: string };
  /** original.png が過去の保持ジョブで削除された時刻。null なら未削除。 */
  original_purged_at: string | null;
  created_at: string;
  rating: 'bad' | 'neutral' | 'good' | null;
  bookmark: boolean;
  summary: string | null;
  semantic: {
    schema_version: number;
    core: Record<string, string | null>;
    strengths: string[];
    defects: string[];
    attributes: Record<string, unknown>;
  } | null;
  request: {
    id: string;
    short_id: string | null;
    kind: string;
    prompt: string | null;
    negative_prompt: string | null;
    recipe: string | null;
    raw_instruction: string | null;
    git_commit: string | null;
    git_dirty: boolean;
  } | null;
  siblings: { id: string; short_id: string; image_width: number | null; image_height: number | null; comfy_output_index: number | null }[];
  publications: PublicationData[];
  judgments: {
    id: string;
    winner: 'this' | 'other' | 'tie';
    other_generation: { id: string; short_id: string; rating: 'bad' | 'neutral' | 'good' | null };
    this_was_baseline: boolean;
    seed: number;
    judged_at: string;
    experiment: string | null;
  }[];
  safety: SafetyDetailData | null;
  pose_reference: PoseReferenceData | null;
  refines_generation: { id: string; short_id: string; rating: 'bad' | 'neutral' | 'good' | null } | null;
  root_generation: { id: string; short_id: string; rating: 'bad' | 'neutral' | 'good' | null } | null;
  comfy_job: {
    id: string;
    seed: number | null;
    comfy_prompt_id: string | null;
    status: string;
    graph: unknown;
    render_facts: RenderFacts | null;
  } | null;
  original_filename: string | null;
}

/** Latest requests of any kind targeting this Generation (GET /api/v1/requests?generation_id=). */
export interface RequestSummary {
  id: string;
  kind: string;
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  created_at: string;
  error: string | null;
  /** done の場合の納品 Generation の short_id（resolveGenerationShortIds で解決済み）。 */
  resultShortId: string | null;
  /** worker が done の `result` に書く解決済みの値 (docs/worker-protocol-payload.md「deliver profile」)。opaque。 */
  resolvedOptions: Record<string, unknown> | null;
}

/** `options` が requested のまま、`result.resolved_options` が worker の解決値 — このGenerationを産んだ redraw/deliver/repair/masked_redraw (または古い finalize) request から。 */
export interface ProducedByOptions {
  requested: Record<string, unknown> | null;
  resolved: Record<string, unknown>;
}

/** /compare が受け取る上限（それ以上は先頭だけを出して警告する）。 */
const COMPARE_MAX = 9;

/** 並べた順に列を作る /compare への直リンク。compare set（sessionStorage）は触らない。 */
function compareHref(shortIds: string[]): string {
  return `/compare?ids=${shortIds.map(encodeURIComponent).join(',')}`;
}

/** `LoRA name @strength_model (clip strength_clip)`, omitting the clip part when absent or equal to strength_model. */
function formatLoraLine(l: RenderFacts['loras'][number]): string {
  let s = `${l.lora_name} @${l.strength_model ?? '?'}`;
  if (l.strength_clip !== null && l.strength_clip !== l.strength_model) s += ` (clip ${l.strength_clip})`;
  return s;
}

/** `ControlNet name @strength · start–end`, omitting the range when the apply node carries none. */
function formatControlNetLine(cn: RenderFacts['controlnets'][number]): string {
  let s = `${cn.control_net_name} @${cn.strength ?? '?'}`;
  if (cn.start_percent !== null && cn.end_percent !== null) s += ` · ${cn.start_percent}–${cn.end_percent}`;
  return s;
}

/** How a pass's canvas came to be: an empty latent's size, an upscale (literal size or *By scale factor), or an unrecognized upstream node. */
function formatLatentLine(latent: RenderLatentSource | null): string {
  if (!latent) return '(unknown latent source)';
  if (latent.kind === 'empty') return `${latent.width ?? '?'}×${latent.height ?? '?'} · empty latent`;
  if (latent.kind === 'other') return '(unrecognized latent source)';
  const label = latent.kind === 'latent_upscale' ? 'latent upscale' : 'image upscale';
  if (latent.width !== null && latent.height !== null) {
    return `${label} ${latent.upscale_method ?? '?'} → ${latent.width}×${latent.height}`;
  }
  if (latent.scale_by !== null) return `×${latent.scale_by} (${latent.upscale_method ?? '?'})`;
  return label;
}

function formatSamplerLine(s: RenderSampler): string {
  return `${s.sampler_name ?? '?'} / ${s.scheduler ?? '?'} · ${s.steps ?? '?'} steps · cfg ${s.cfg ?? '?'} · denoise ${s.denoise ?? '?'} · seed ${s.seed ?? '?'}`;
}

/** Pass n's "continues pass k" label: matches latent.from_node_id against an earlier sampler's node_id. */
function findContinuesPassIndex(samplers: RenderSampler[], index: number): number | null {
  const fromNodeId = samplers[index]?.latent?.from_node_id ?? null;
  if (!fromNodeId) return null;
  const i = samplers.findIndex((s) => s.node_id === fromNodeId);
  return i >= 0 ? i : null;
}

function renderPromptField(label: string, text: string | null, parentText: string | null | undefined, variant: 'positive' | 'negative') {
  return (
    <div class="prompt-field">
      <div class="prompt-field-label">
        {label} {text ? <CopyIdButton value={text} /> : null}
      </div>
      <PromptChips text={text} parentText={parentText} variant={variant} />
    </div>
  );
}

/** A pass-2+ prompt field: collapses to "same as pass N" when identical (trimmed) to the previous pass, else diffs against it via PromptChips. */
function renderPassPromptField(
  label: string,
  text: string | null,
  prevText: string | null,
  prevPassNumber: number,
  variant: 'positive' | 'negative',
) {
  if (prevPassNumber === 0) return renderPromptField(label, text, null, variant);
  if (text !== null && prevText !== null && text.trim() === prevText.trim()) {
    return (
      <div class="prompt-field">
        <div class="prompt-field-label">{label}</div>
        <p class="workflow-line">same as pass {prevPassNumber}</p>
      </div>
    );
  }
  return renderPromptField(label, text, prevText, variant);
}

const JUDGMENT_RESULT_LABELS = { this: '勝ち', other: '負け', tie: '引き分け' } as const;

export function GenerationDetailPage({
  path,
  data,
  tags,
  family,
  imageMeta,
  requests,
  canPromoteToProfile,
  producedByOptions,
  hasCutout,
  timing,
  outputIndex,
  loraTrainTotal,
}: {
  path: string;
  data: GenerationDetailData;
  tags: { id: string; name: string }[];
  /** 親 / 子 / 兄弟カード (素材参照・仕上げ元・Experiment Run)。 */
  family: GenerationFamily;
  imageMeta: ImageMeta | null;
  /** 最新の request 一覧 (最大5件、新しい順)。GUI はここに積むだけで進捗もここで見る。 */
  requests: RequestSummary[];
  canPromoteToProfile: boolean;
  /** このGeneration自身を産んだ redraw/deliver/repair/masked_redraw request の options。resolved_options を worker がまだ書かない行は null。 */
  producedByOptions: ProducedByOptions | null;
  /** cutout asset (透過 PNG) がある。主画像は original (緑背景の絵) でなく cutout を出す。 */
  hasCutout: boolean;
  /** 描画時間と待ち。分からない Generation (import など) は null で、描画の行を出さない。 */
  timing: GenerationTiming | null;
  /** 表示中の Generation の comfy_output_index (同じ指示の帯の title 用)。 */
  outputIndex?: number | null;
  /** タグ `lora:train` が付いた Generation の総数。 */
  loraTrainTotal: number;
}) {
  // A refined Generation rerolls its raw source; a raw one needs a recipe-driven generate request.
  const rerollable = data.refines_generation !== null || (data.request?.kind === 'generate' && Boolean(data.request.recipe));
  const parentCards = family.parents;
  const childCards = family.children;
  const siblingCards = family.siblings;
  const rootGeneration = data.root_generation && data.root_generation.id !== data.refines_generation?.id ? data.root_generation : null;
  const checkpoints = data.comfy_job?.render_facts?.checkpoints ?? [];
  const imageMetaText = formatImageMetaText(imageMeta);
  const imageMetaParts = [
    imageMetaText ? <>{imageMetaText}</> : null,
    hasCutout && !data.original_purged_at ? (
      <>
        切り抜き表示 · <a href={data.image.url}>元画像（緑背景）</a>
      </>
    ) : null,
    data.original_purged_at ? <>原寸は破棄済み（preview のみ）</> : null,
  ].filter((x) => x !== null);
  // 同じ Request の Generation と自分を、作られた順 (uuidv7 の id 順) に並べる。どれを開いても並びが変わらない。
  const sameRequest = data.siblings.length > 0
    ? [...data.siblings, { id: data.id, short_id: data.short_id, comfy_output_index: outputIndex ?? null }].sort((a, b) =>
        a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
      )
    : [];
  const sameRequestCompare = sameRequest.slice(0, COMPARE_MAX).map((g) => g.short_id);

  return (
    <Layout title={`${data.short_id} · 詳細`} fullBleed path={path}>
      <div class="gd">
        <div class="gd-image">
          <div class="gd-hero">
            <img
              src={
                hasCutout
                  ? `/g/${data.short_id}/assets/cutout`
                  : data.original_purged_at
                    ? `/g/${data.short_id}/preview`
                    : data.image.url
              }
              alt={data.short_id}
            />
          </div>
          {imageMetaParts.length > 0 ? (
            <p class="image-meta">
              {imageMetaParts.map((part, i) => (
                <>
                  {i > 0 ? ' · ' : null}
                  {part}
                </>
              ))}
            </p>
          ) : null}
        </div>
        <aside class="gd-side">
          <div class="gd-head">
            <h1 class="gd-id">{data.short_id}</h1>
            <CopyIdButton value={data.short_id} />
            <time class="gd-date" datetime={data.created_at}>
              {formatJstMinute(data.created_at)}
            </time>
          </div>
          {data.refines_generation || rootGeneration ? (
            <nav class="gd-lineage" aria-label="系譜">
              {data.refines_generation ? (
                <span class="detail-from">
                  元 <a href={`/g/${data.refines_generation.short_id}`}>{data.refines_generation.short_id}</a>
                  <CopyIdButton value={data.refines_generation.short_id} />
                </span>
              ) : null}
              {rootGeneration ? (
                <span class="detail-from">
                  元絵 <a href={`/g/${rootGeneration.short_id}`}>{rootGeneration.short_id}</a>
                  <CopyIdButton value={rootGeneration.short_id} />
                </span>
              ) : null}
              {data.refines_generation ? (
                <a class="gd-lineage-compare" href={compareHref([data.refines_generation.short_id, data.short_id])}>
                  元と比べる
                </a>
              ) : null}
            </nav>
          ) : null}

          <div class="gd-actions">
            <a class="gd-btn gd-btn-primary workbench-open-link" href={`/work/${data.short_id}`}>
              ワークベンチで開く
            </a>
            {rerollable ? (
              <a class="gd-btn gd-btn-secondary reroll-open-link" href={`/reroll/${data.short_id}`}>
                リロール
              </a>
            ) : null}
            <details class="gd-more">
              <summary class="gd-icon-btn" aria-label="ほかの操作" title="ほかの操作">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="5" cy="12" r="1.6" />
                  <circle cx="12" cy="12" r="1.6" />
                  <circle cx="19" cy="12" r="1.6" />
                </svg>
              </summary>
              <div class="gd-more-panel">
                <PoseReferenceRow generationId={data.id} poseReference={data.pose_reference} />
              </div>
            </details>
          </div>

          <RatingBookmark id={data.id} rating={data.rating} bookmark={data.bookmark} />
          <div class="gd-train">
            <button
              type="button"
              class="gd-btn gd-btn-secondary lora-train-btn"
              data-id={data.id}
              data-pressed={tags.some((t) => t.name === 'lora:train') ? 'true' : 'false'}
              aria-pressed={tags.some((t) => t.name === 'lora:train') ? 'true' : 'false'}
            >
              学習候補
            </button>
            <span class="lora-train-count">{loraTrainTotal}</span>
          </div>

          <dl class="kv-list">
            {timing ? (
              <div class="kv-row">
                <dt class="kv-k">描画</dt>
                <dd class="kv-v gd-timing">
                  {formatDuration(timing.renderMs)}
                  {timing.waitMs !== null ? <span class="kv-dim">（待ち {formatDuration(timing.waitMs)}）</span> : null}
                </dd>
              </div>
            ) : null}
            {checkpoints.length > 0 ? (
              <div class="kv-row">
                <dt class="kv-k">モデル</dt>
                <dd class="kv-v">{checkpoints.join(' + ')}</dd>
              </div>
            ) : null}
            <SafetyRows safety={data.safety} />
            <PublicationSection generationId={data.id} publications={data.publications} safety={data.safety} />
            <div class="kv-row">
              <dt class="kv-k">タグ</dt>
              <dd class="kv-v">
                <datalist id="tag-suggestions"></datalist>
                <TagsEditor kind="generations" id={data.id} tags={tags} />
              </dd>
            </div>
          </dl>

          {data.judgments.length > 0 ? (
            <details class="section gd-fold gd-judgments" open>
              <summary>判定 ({data.judgments.length})</summary>
              <div class="section-body">
                <table class="kv-table">
                  {data.judgments.map((j) => (
                    <tr>
                      <td>{JUDGMENT_RESULT_LABELS[j.winner]}</td>
                      <td>
                        <a href={`/g/${j.other_generation.short_id}`}>{j.other_generation.short_id}</a>
                        {j.other_generation.rating ? ` (${j.other_generation.rating})` : ''} · seed {j.seed}
                        {j.this_was_baseline ? ' · 基準側' : ''} · {j.judged_at.slice(0, 10)}
                        {j.experiment ? (
                          <>
                            {' · '}
                            <a href={`/experiments/${j.experiment}`}>実験</a>
                          </>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </table>
              </div>
            </details>
          ) : null}

          {sameRequest.length > 0 ? (
            <nav class="gd-same" aria-label={`同じ指示の ${sameRequest.length} 枚`}>
              <div class="gd-same-head">
                <span class="kv-k">同じ指示の {sameRequest.length} 枚</span>
                <a class="gd-same-compare" href={compareHref(sameRequestCompare)}>
                  {sameRequestCompare.length} 枚を並べて比べる
                </a>
              </div>
              <div class="gd-same-strip">
                {sameRequest.map((g) => {
                  const current = g.id === data.id;
                  const title = g.comfy_output_index !== null ? `${g.short_id} · output ${g.comfy_output_index}` : g.short_id;
                  return current ? (
                    <span class="gd-same-thumb" aria-current="true" title={`${title}（表示中）`}>
                      <img src={`/g/${g.short_id}/preview`} alt={g.short_id} loading="lazy" />
                    </span>
                  ) : (
                    <a class="gd-same-thumb" href={`/g/${g.short_id}`} title={title}>
                      <img src={`/g/${g.short_id}/preview`} alt={g.short_id} loading="lazy" />
                    </a>
                  );
                })}
              </div>
            </nav>
          ) : null}

          <div class="gd-folds">
            <details class="section gd-fold">
              <summary>prompt と指示文</summary>
              <div class="section-body">
                {data.request?.raw_instruction ? (
                  <div class="prompt-field">
                    <div class="prompt-field-label">
                      指示文 <CopyIdButton value={data.request.raw_instruction} />
                    </div>
                    <p class="prompt-raw">{data.request.raw_instruction}</p>
                  </div>
                ) : null}
                <h3 class="gd-fold-head">Workflow</h3>
          <div class="workflow">
            {(() => {
              const facts = data.comfy_job?.render_facts ?? null;
              const graph = data.comfy_job?.graph ?? null;
              const requestPrompt = data.request?.prompt ?? null;
              const requestNegative = data.request?.negative_prompt ?? null;

              if (!facts) {
                return (
                  <>
                    <p>(no graph)</p>
                    {renderPromptField('positive', requestPrompt, null, 'positive')}
                    {renderPromptField('negative', requestNegative, null, 'negative')}
                    <table class="kv-table">
                      <tr>
                        <td>seed</td>
                        <td>{data.comfy_job?.seed ?? '-'}</td>
                      </tr>
                    </table>
                  </>
                );
              }

              const modelsLine = (() => {
                const parts: string[] = [];
                if (facts.models.clip.length > 0) parts.push(`clip: ${facts.models.clip.join(', ')}`);
                if (facts.models.vae) parts.push(`vae: ${facts.models.vae}`);
                return parts.length > 0 ? parts.join(' · ') : null;
              })();

              const headerRows: { label: string; value: unknown }[] = [
                {
                  label: 'Model',
                  value: (
                    <>
                      {facts.checkpoints.length > 0 ? facts.checkpoints.join('  +  ') : '-'}
                      {modelsLine ? <div class="workflow-line">{modelsLine}</div> : null}
                    </>
                  ),
                },
                ...facts.loras.map((l) => ({ label: 'LoRA', value: formatLoraLine(l) })),
                ...facts.controlnets.map((cn) => ({ label: 'ControlNet', value: formatControlNetLine(cn) })),
              ];

              const pass1 = facts.samplers[0] ?? null;
              const requestDiffers =
                pass1 !== null && requestPrompt !== null && requestPrompt.trim() !== (pass1.prompt.positive ?? '').trim();

              return (
                <>
                  <table class="kv-table">
                    {headerRows.map((r) => (
                      <tr>
                        <td>{r.label}</td>
                        <td>{r.value}</td>
                      </tr>
                    ))}
                  </table>

                  {facts.samplers.map((s, i) => {
                    const continuesIdx = findContinuesPassIndex(facts.samplers, i);
                    const prev = i > 0 ? facts.samplers[i - 1]! : null;
                    return (
                      <div class="workflow-pass">
                        <div class="workflow-pass-head">
                          Pass {i + 1} · node {s.node_id}
                          {continuesIdx !== null ? ` · continues pass ${continuesIdx + 1}` : ''}
                        </div>
                        <p class="workflow-line">{formatLatentLine(s.latent)}</p>
                        <p class="workflow-line">{formatSamplerLine(s)}</p>
                        {renderPassPromptField('positive', s.prompt.positive, prev?.prompt.positive ?? null, i, 'positive')}
                        {renderPassPromptField('negative', s.prompt.negative, prev?.prompt.negative ?? null, i, 'negative')}
                      </div>
                    );
                  })}

                  <table class="kv-table">
                    <tr>
                      <td>Output</td>
                      <td>{facts.output.filename_prefix ?? '-'}</td>
                    </tr>
                  </table>

                  {requestDiffers ? (
                    <>
                      <p class="workflow-line">request prompt differs</p>
                      <details class="section-sub">
                        <summary>Request prompt</summary>
                        <div class="section-body">
                          {renderPromptField('positive', requestPrompt, pass1!.prompt.positive, 'positive')}
                        </div>
                      </details>
                    </>
                  ) : null}

                  <details class="section-sub">
                    <summary>Raw graph</summary>
                    <pre>{JSON.stringify(graph, null, 2)}</pre>
                  </details>
                </>
              );
            })()}
          </div>
              </div>
            </details>

            <details class="section gd-fold">
              <summary>系譜</summary>
              <div class="section-body">
                <details class="section-sub" open>
                  <summary>親 ({parentCards.length})</summary>
                  <FamilyStrip items={parentCards} />
                </details>
                <details class="section-sub" open>
                  <summary>子 ({childCards.length})</summary>
                  <FamilyStrip items={childCards} />
                </details>
                <details class="section-sub" open>
                  <summary>兄弟 ({siblingCards.length})</summary>
                  <FamilyStrip items={siblingCards} />
                </details>
              </div>
            </details>

            <details class="section gd-fold">
              <summary>記録</summary>
              <div class="section-body">
                {producedByOptions ? (
                  <details class="section-sub" open>
                    <summary>仕上げの解決値</summary>
                    <ResolvedOptionsTable requested={producedByOptions.requested} resolved={producedByOptions.resolved} />
                  </details>
                ) : null}

                <details class="section-sub" open>
                  <summary>要約</summary>
                  <p>{data.summary ?? '要約なし'}</p>
                </details>

                <details class="section-sub" open>
                  <summary>Semantic</summary>
                  {data.semantic ? (
                    <>
                      <table class="kv-table">
                        {Object.entries(data.semantic.core).map(([k, v]) => (
                          <tr>
                            <td>{k}</td>
                            <td>{v ?? '-'}</td>
                          </tr>
                        ))}
                      </table>
                      <p>強み: {data.semantic.strengths.length ? data.semantic.strengths.join(', ') : '-'}</p>
                      <p>欠点: {data.semantic.defects.length ? data.semantic.defects.join(', ') : '-'}</p>
                      <details class="section-sub">
                        <summary>Raw JSON</summary>
                        <pre>{JSON.stringify(data.semantic.attributes, null, 2)}</pre>
                      </details>
                    </>
                  ) : (
                    <p>未解析</p>
                  )}
                </details>

                <details class="section-sub" open>
                  <summary>ComfyUI Job</summary>
                  <table class="kv-table">
                    <tr>
                      <td>prompt_id</td>
                      <td>{data.comfy_job?.comfy_prompt_id ?? '-'}</td>
                    </tr>
                    <tr>
                      <td>status</td>
                      <td>{data.comfy_job?.status ?? '-'}</td>
                    </tr>
                    <tr>
                      <td>original_filename</td>
                      <td>{data.original_filename ?? '-'}</td>
                    </tr>
                  </table>
                </details>

                <details class="section-sub" open>
                  <summary>Git</summary>
                  <table class="kv-table">
                    <tr>
                      <td>commit</td>
                      <td>{data.request?.git_commit ?? '-'}</td>
                    </tr>
                    <tr>
                      <td>dirty</td>
                      <td>{data.request?.git_dirty ? 'yes' : 'no'}</td>
                    </tr>
                  </table>
                </details>

                <RequestSection requests={requests as RequestStatusLine[]} canPromoteToProfile={canPromoteToProfile} shortId={data.short_id} />
              </div>
            </details>
          </div>
        </aside>
      </div>
    </Layout>
  );
}
