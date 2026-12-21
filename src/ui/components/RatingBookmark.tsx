const RATINGS = ['bad', 'neutral', 'good'] as const;

/** Generation Detail の評価・学習候補・ブックマークの行。ブックマークは線の図形で、済みは塗り（CSS が data-bookmarked で切り替える）。
 * 学習候補は元絵のボタンで、`loraTrain` が null の連鎖には出さない。 */
export function RatingBookmark({
  id,
  rating,
  bookmark,
  loraTrain,
  loraTrainTotal,
}: {
  id: string;
  rating: 'bad' | 'neutral' | 'good' | null;
  bookmark: boolean;
  loraTrain: { id: string; on: boolean; good: boolean } | null;
  loraTrainTotal: number;
}) {
  return (
    <div class="gd-marks">
      <div class="rating-group" role="group" aria-label="評価" data-generation-id={id} data-current={rating ?? ''}>
        {RATINGS.map((r) => (
          <button type="button" class={`rate-btn${rating === r ? ' active' : ''}`} data-rating={r}>
            {r}
          </button>
        ))}
      </div>
      {loraTrain ? (
        <div class="gd-train">
          <button
            type="button"
            class="gd-btn gd-btn-secondary lora-train-btn"
            data-id={loraTrain.id}
            data-pressed={loraTrain.on ? 'true' : 'false'}
            aria-pressed={loraTrain.on ? 'true' : 'false'}
            data-good={loraTrain.good ? 'true' : 'false'}
            data-generation-id={id}
          >
            学習候補
          </button>
          <a class="lora-train-count" href="/trains">
            {loraTrainTotal}
          </a>
        </div>
      ) : null}
      <button
        type="button"
        class="bookmark-btn gd-icon-btn"
        data-kind="generations"
        data-id={id}
        data-bookmarked={bookmark ? 'true' : 'false'}
        aria-label="ブックマーク"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 3h12v18l-6-4-6 4z" />
        </svg>
      </button>
    </div>
  );
}
