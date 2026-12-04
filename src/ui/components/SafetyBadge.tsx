import {
  BLOCK_TAG_THRESHOLD,
  CERTAIN_TAG_THRESHOLD,
  RISKY_TAGS,
  SENSITIVE_QUESTIONABLE_THRESHOLD,
  SUSPECT_TAG_THRESHOLD,
  TAG_X_RISK,
  type TagXRisk,
} from '../../lib/safety';

export type SafetyVerdictView = 'block' | 'sensitive' | 'caution' | 'none';

export type SafetyRatingView = { general: number; sensitive: number; questionable: number; explicit: number };

export interface SafetyView {
  verdict: SafetyVerdictView;
  reasons: string[];
  rating: SafetyRatingView;
}

export interface SafetyDetailData extends SafetyView {
  model: string;
  rated_at: string;
  tags?: Record<string, number>;
}

export const SAFETY_LABELS: Record<Exclude<SafetyVerdictView, 'none'>, string> = {
  block: '出さない',
  sensitive: 'センシティブ',
  caution: '注意',
};

/** サムネイル下のピルと詳細ページ共通。none / 未採点は何も出さない。色は static.ts の .safety-badge-*。 */
export function SafetyBadge({ safety }: { safety: SafetyView | null | undefined }) {
  if (!safety || safety.verdict === 'none') return null;
  return (
    <span class={`safety-badge safety-badge-${safety.verdict}`} title={safety.reasons.join(', ')}>
      {SAFETY_LABELS[safety.verdict]}
    </span>
  );
}

const RATING_LABELS: [keyof SafetyRatingView, string][] = [
  ['general', '全年齢'],
  ['sensitive', '少し際どい'],
  ['questionable', 'かなり際どい'],
  ['explicit', '成人向け'],
];

/** 色は static.ts の --r-*。 */
const RATING_COLOR_VARS: Record<keyof SafetyRatingView, string> = {
  general: '--r-general',
  sensitive: '--r-sensitive',
  questionable: '--r-questionable',
  explicit: '--r-explicit',
};

/** 一桁小数の %。0.1% 未満は 0%。 */
export const fmtPct = (value: number) => `${value < 0.001 ? '0' : (Math.round(value * 1000) / 10).toFixed(1)}%`;

const ratingText = (rating: SafetyRatingView) =>
  RATING_LABELS.map(([key, label]) => `${label} ${fmtPct(rating[key])}`).join('、');

/** 4 区分の積み上げ帯。サムネイル下の細帯 (`strip`) と比較の小帯 (`mini`) が共有する。 */
export function RatingBar({ rating, variant }: { rating: SafetyRatingView; variant: 'strip' | 'mini' }) {
  return (
    <div class={`rating-bar rating-bar-${variant}`} role="img" aria-label={ratingText(rating)}>
      {RATING_LABELS.map(([key]) => (
        <span style={`width:${rating[key] * 100}%;background:var(${RATING_COLOR_VARS[key]})`} />
      ))}
    </div>
  );
}

const pct = (value: number) => `${Math.round(value * 100)}%`;

/** reasons は API 互換のため `name 0.47` 形式のまま。表示だけ % に直す。 */
function reasonItems(reasons: string[]): string[] {
  return reasons.map((r) => {
    const [name, value] = r.split(' ');
    return `${name === 'questionable' ? 'かなり際どい' : name} ${pct(Number(value))}`;
  });
}

function reasonText(verdict: SafetyVerdictView, reasons: string[]): string | null {
  const items = reasonItems(reasons);
  if (verdict === 'block') return `露出タグ ${items.join(', ')}（${pct(BLOCK_TAG_THRESHOLD)} 以上で出さない）`;
  if (verdict === 'sensitive') {
    return `${items.join('、')}（かなり際どい ${pct(SENSITIVE_QUESTIONABLE_THRESHOLD)} 以上か、乳・股間のタグ ${pct(CERTAIN_TAG_THRESHOLD)} 以上でセンシティブ）`;
  }
  if (verdict === 'caution') return `${items.join('、')}（尻・下着のタグ ${pct(SUSPECT_TAG_THRESHOLD)} 以上で注意）`;
  return null;
}

const HOT_TAG_THRESHOLD = 0.5;

const RISK_ORDER: TagXRisk[] = ['exposure', 'certain', 'suspect', 'safe'];

/** 区分の色を残すのは見落とすと困る 2 つだけ。全年齢と少し際どいは無彩色 (docs/ui-components.md「色」)。 */
const BAR_COLOR_VARS: Record<keyof SafetyRatingView, string> = {
  general: '--text-dim',
  sensitive: '--text-dim',
  questionable: RATING_COLOR_VARS.questionable,
  explicit: RATING_COLOR_VARS.explicit,
};

/** 保存されたタグ全部。TAG_X_RISK のタグを区分順・確率順で先に、残りを確率順に並べる。 */
function detectedTags(tags: Record<string, number> | undefined): [string, number, TagXRisk | null][] {
  const entries = Object.entries(tags ?? {});
  const risky = entries
    .filter(([name]) => RISKY_TAGS.includes(name))
    .sort((a, b) => RISK_ORDER.indexOf(TAG_X_RISK[a[0]]!) - RISK_ORDER.indexOf(TAG_X_RISK[b[0]]!) || b[1] - a[1])
    .map(([name, value]): [string, number, TagXRisk | null] => [name, value, TAG_X_RISK[name]!]);
  const rest = entries
    .filter(([name]) => !RISKY_TAGS.includes(name))
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]): [string, number, TagXRisk | null] => [name, value, null]);
  return [...risky, ...rest];
}

const DETECTED_TAGS_VISIBLE = 12;

function tagChip([name, value, risk]: [string, number, TagXRisk | null]) {
  return (
    <span class={`safety-tag${risk ? ` risk-${risk}${value >= HOT_TAG_THRESHOLD ? ' hot' : ''}` : ''}`}>
      {name}
      <span class="safety-num">{Math.round(value * 100)}</span>
    </span>
  );
}

/** 詳細ページの見出しと値の表に入る `安全度` 行と `検出` 行。未採点は `安全度 未採点` の 1 行だけ。 */
export function SafetyRows({ safety }: { safety: SafetyDetailData | null | undefined }) {
  if (!safety) {
    return (
      <div class="kv-row safety-row">
        <dt class="kv-k">安全度</dt>
        <dd class="kv-v">
          <span class="safety-unrated">未採点</span>
        </dd>
      </div>
    );
  }
  const reason = reasonText(safety.verdict, safety.reasons);
  const tags = detectedTags(safety.tags);
  // tagger は 1 枚に 80 前後のタグを返す。全部並べると 公開 と タグ が画面の下へ押し出されるので、
  // 際どさの区分つきのタグは全部、それ以外は確率の高い順に枠まで出し、残りは押したときだけ広げる。
  const visible = Math.max(DETECTED_TAGS_VISIBLE, tags.filter(([, , risk]) => risk !== null).length);
  const shown = tags.slice(0, visible);
  const rest = tags.slice(visible);
  const top = RATING_LABELS.reduce((best, [key]) => (safety.rating[key] > safety.rating[best] ? key : best), 'general' as keyof SafetyRatingView);
  return (
    <>
      <div class="kv-row safety-section">
        <dt class="kv-k">安全度</dt>
        <dd class="kv-v">
          <div class="safety-head">
            {safety.verdict === 'none' ? <span class="safety-ok">問題なし</span> : <SafetyBadge safety={safety} />}
          </div>
          {reason ? <p class="safety-reasons">{reason}</p> : null}
          <div class="safety-cells">
            {RATING_LABELS.map(([key, label]) => {
              const limited = key === 'questionable';
              const over = limited && safety.rating[key] >= SENSITIVE_QUESTIONABLE_THRESHOLD;
              return (
                <div
                  class={`safety-cell${over ? ' over' : ''}${key === top ? ' top' : ''}`}
                  style={`--c:var(${BAR_COLOR_VARS[key]});--p:${safety.rating[key] * 100}%`}
                >
                  <span class="safety-cell-label">{label}</span>
                  <span class="safety-cell-bar">
                    {limited ? (
                      <span
                        class="safety-cell-tick"
                        style={`left:${SENSITIVE_QUESTIONABLE_THRESHOLD * 100}%`}
                        aria-label={`しきい値 ${pct(SENSITIVE_QUESTIONABLE_THRESHOLD)}`}
                      />
                    ) : null}
                  </span>
                  <span class="safety-cell-value safety-num">
                    {fmtPct(safety.rating[key])}
                    {limited ? <span class="safety-cell-limit"> / {pct(SENSITIVE_QUESTIONABLE_THRESHOLD)}</span> : null}
                  </span>
                </div>
              );
            })}
          </div>
        </dd>
      </div>
      {tags.length > 0 ? (
        <div class="kv-row">
          <dt class="kv-k">検出</dt>
          <dd class="kv-v">
            <div class="safety-tags">
              {shown.map(tagChip)}
              {rest.length > 0 ? (
                <>
                  <span class="safety-tags-rest" hidden>
                    {rest.map(tagChip)}
                  </span>
                  <button type="button" class="safety-tags-more">ほか {rest.length} 件</button>
                </>
              ) : null}
            </div>
          </dd>
        </div>
      ) : null}
    </>
  );
}

/** サムネイル下の細帯。判定が none のときだけ、ホバーで見える「際 93.1%」を添える。未採点は何も出さない。 */
export function SafetyStrip({ safety }: { safety: SafetyView | null | undefined }) {
  if (!safety) return null;
  return (
    <>
      <RatingBar rating={safety.rating} variant="strip" />
      {safety.verdict === 'none' ? <span class="card-safety-pct">際 {fmtPct(safety.rating.sensitive)}</span> : null}
    </>
  );
}

/** 比較ページの各画像の下に置く 1 行。先頭の画像（base）からの「少し際どい」の増減を pt で出す。 */
export function SafetyCompareCaption({
  safety,
  base,
  isBase,
}: {
  safety: SafetyView | null | undefined;
  base: SafetyView | null | undefined;
  isBase: boolean;
}) {
  if (!safety) return null;
  const delta = isBase || !base ? null : (safety.rating.sensitive - base.rating.sensitive) * 100;
  return (
    <div class="safety-compare">
      <RatingBar rating={safety.rating} variant="mini" />
      <span class="safety-num">{fmtPct(safety.rating.sensitive)}</span>
      {delta === null ? (
        <span class="safety-delta">—</span>
      ) : (
        <span class={`safety-delta ${delta < 0 ? 'down' : 'up'}`}>
          {delta > 0 ? '+' : ''}
          {delta.toFixed(1)}pt
        </span>
      )}
    </div>
  );
}
