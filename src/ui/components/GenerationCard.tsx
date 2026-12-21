import { slotKeyOf } from '../../lib/timeline';
import { SafetyBadge, SafetyStrip, type SafetyView } from './SafetyBadge';
import { REQUEST_KIND_LABELS } from './OptionControls';
import type { RefiningKind } from '../../lib/kinds';

export interface RequestBadgeData {
  id: string;
  kind: RefiningKind;
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  result_short_id: string | null;
}

export interface GenerationCardData {
  id: string;
  short_id: string;
  image_url: string;
  thumbnail_url: string;
  rating: 'bad' | 'neutral' | 'good' | null;
  bookmark: boolean;
  tags?: string[];
  /** `timeline` のカードはここから `data-slot` (JST 15 分枠のキー) を作る。 */
  created_at?: string;
  image_width?: number | null;
  image_height?: number | null;
  image_size?: number | null;
  /** short_id of the raw Generation this card's Generation refines (redraw/deliver/repair/masked_redraw output), or null/absent for a raw Generation. */
  refines_generation_short_id?: string | null;
  /** 少なくとも1件の Publication を持つか (docs/domain-model.md#publication)。 */
  published?: boolean;
  /** WD tagger の判定 (docs/ui-gallery.md「Gallery」安全性ピル)。未採点/未対応の一覧は null/undefined。 */
  safety?: SafetyView | null;
  /** このGenerationを対象にした最新のredraw/deliver/repair/masked_redraw request (docs/ui-gallery.md「Gallery」進捗ピル)。無い/未対応の一覧はundefined。 */
  refinement_request?: RequestBadgeData | null;
  /** このGenerationが pose の基準 render として pin されているか (docs/ui-gallery.md「Gallery」基準ピル)。無い/未対応の一覧はundefined。 */
  reference?: { recipe: string; pose: string } | null;
  /** 学習候補のタグを付け外しする元絵 (docs/ui-gallery.md「GenerationCard」)。無い/未対応の一覧と元絵が render でない連鎖は null/undefined でボタンを出さない。 */
  lora_train?: { id: string; on: boolean; good: boolean } | null;
}

/** カードを出すのに要る最小限。ほかの項目は、渡されたぶんだけバッジとして出す。 */
export type GenerationTileData = Pick<GenerationCardData, 'id' | 'short_id' | 'rating' | 'bookmark'> &
  Partial<Omit<GenerationCardData, 'id' | 'short_id' | 'rating' | 'bookmark'>>;

const RATINGS = ['bad', 'neutral', 'good'] as const;

/** Small send-arrow icon for the 公開済み pill. Mirrors src/ui/pages/GenerationDetail.tsx's PublishIcon at a smaller size. */
function SendIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M14 2L2 7.5L7 9L9 14L14 2Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
      <path d="M14 2L7 9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
  );
}

/** kind の表示ラベル。static.ts の requestKindLabel と同じ規則。 */
function refinementKindLabel(kind: RequestBadgeData['kind']): string {
  return REQUEST_KIND_LABELS[kind] ?? kind;
}

/** サムネイル左上の進捗ピル (docs/ui-gallery.md「Gallery」)。live更新 (`[data-request-id]`) の対象なので、
 * app.js の setRequestBadgeText が再現するのと同じ DOM 構造 (`kind · status` + done 時は `.card-request-result` の子span) で組む。 */
function RequestBadge({ r }: { r: RequestBadgeData }) {
  const label = refinementKindLabel(r.kind);
  return (
    <span
      class={`card-request-badge request-status-${r.status}`}
      data-request-id={r.id}
      data-request-status={r.status}
      data-request-kind={r.kind}
    >
      {label} ·{' '}
      {r.status === 'done' ? (
        <>
          done → <span class="card-request-result">{r.result_short_id ?? ''}</span>
        </>
      ) : (
        r.status
      )}
    </span>
  );
}

/** 線のブックマーク。済みは塗り（CSS が data-bookmarked で切り替える）。 */
function BookmarkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  );
}

/** Generation のサムネイルを出す全ページ共通のカード（docs/ui-gallery.md「GenerationCard」）: バッジ・short_id・ワークベンチ / リロールを重ねたサムネイル +
 * rating と bookmark の 1 行。rating / bookmark / short_id コピーはページ共通の委譲ハンドラが class と data 属性で拾う。
 * `compact` は帯やリストに並べる小さい版、`href` はサムネイルの行き先（既定は Generation Detail）、`children` はカードの下端に足す行。 */
export function GenerationCard({
  g,
  compact = false,
  href,
  timeline = false,
  children,
}: {
  g: GenerationTileData;
  compact?: boolean;
  href?: string;
  /** Gallery のタイムラインに並べるカード。`data-slot` を付け、クライアントがそれを見て日付 / 15 分枠の見出しを差し込む。 */
  timeline?: boolean;
  children?: unknown;
}) {
  const hasTopBadges = Boolean(g.refines_generation_short_id) || Boolean(g.refinement_request);
  const hasBottomBadges = Boolean(g.published) || Boolean(g.reference) || Boolean(g.safety && g.safety.verdict !== 'none');
  const slot = timeline && g.created_at ? slotKeyOf(g.created_at) : null;
  return (
    <div class={compact ? 'card card-compact' : 'card'} data-slot={slot ?? undefined}>
      <div class="card-media">
        <a class="thumb-link" href={href ?? `/g/${g.short_id}`} data-short-id={g.short_id}>
          <img class="thumb-fg" src={g.thumbnail_url ?? `/g/${g.short_id}/preview`} alt={g.short_id} loading="lazy" />
          {hasTopBadges || hasBottomBadges ? (
            <div class="thumb-badges">
              {hasTopBadges ? (
                <div class="thumb-badges-top">
                  {g.refines_generation_short_id ? (
                    <span
                      class="card-from-badge copy-id-btn copy-id-text"
                      role="button"
                      tabindex={0}
                      data-copy-id={g.refines_generation_short_id}
                      title={`Copy ${g.refines_generation_short_id}`}
                      aria-label={`Copy ${g.refines_generation_short_id}`}
                    >
                      元 <span class="card-from-badge-id">{g.refines_generation_short_id}</span>
                    </span>
                  ) : null}
                  {g.refinement_request ? <RequestBadge r={g.refinement_request} /> : null}
                </div>
              ) : null}
              {hasBottomBadges ? (
                <div class="thumb-badges-bottom">
                  <SafetyBadge safety={g.safety} />
                  {g.published ? (
                    <span class="card-published-pill">
                      <SendIcon /> 公開済み
                    </span>
                  ) : null}
                  {g.reference ? (
                    <span class="card-reference-pill" title={`${g.reference.recipe} の ${g.reference.pose} の基準 render`}>
                      基準 {g.reference.pose}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          <SafetyStrip safety={g.safety} />
        </a>
        <button
          type="button"
          class="copy-id-btn copy-id-text card-id"
          data-copy-id={g.short_id}
          title={`Copy ${g.short_id}`}
          aria-label={`Copy ${g.short_id}`}
        >
          {g.short_id}
        </button>
        <span class="card-id-actions">
          <a class="card-id-link" data-card-link="work" href={`/work/${g.short_id}`} title="ワークベンチで開く" aria-label={`Open ${g.short_id} in workbench`}>
            ✎
          </a>
          {g.refines_generation_short_id ? null : (
            <a class="card-id-link" data-card-link="reroll" href={`/reroll/${g.short_id}`} title="リロール" aria-label={`Reroll ${g.short_id}`}>
              ↻
            </a>
          )}
        </span>
      </div>
      <div class="card-row">
        <div class="rating-group" data-generation-id={g.id} data-current={g.rating ?? ''} role="group" aria-label="評価">
          {RATINGS.map((r) => (
            <button type="button" class={`rate-btn${g.rating === r ? ' active' : ''}`} data-rating={r}>
              {r}
            </button>
          ))}
        </div>
        {g.lora_train ? (
          <button
            type="button"
            class="lora-train-btn card-train-btn"
            data-id={g.lora_train.id}
            data-pressed={g.lora_train.on ? 'true' : 'false'}
            aria-pressed={g.lora_train.on ? 'true' : 'false'}
            data-good={g.lora_train.good ? 'true' : 'false'}
            data-generation-id={g.id}
            title="学習候補"
            aria-label="学習候補"
          >
            学
          </button>
        ) : null}
        <button
          type="button"
          class="bookmark-btn card-bookmark-btn"
          data-kind="generations"
          data-id={g.id}
          data-bookmarked={g.bookmark ? 'true' : 'false'}
          title="ブックマーク"
          aria-label="ブックマーク"
        >
          <BookmarkIcon />
        </button>
      </div>
      {children ? <div class="card-extra">{children}</div> : null}
    </div>
  );
}

/** JS が組み立てるカード（ワークベンチの帯・絵柄チェックの結果）の型。`buildGenerationCard`（static.ts）が複製して値を埋める。 */
export function GenerationCardTemplate() {
  return (
    <template data-generation-card-template>
      <GenerationCard g={{ id: '', short_id: '', rating: null, bookmark: false }} />
    </template>
  );
}
