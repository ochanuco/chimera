const RATINGS = ['bad', 'neutral', 'good'] as const;

/** Generation Detail の評価・学習候補・ブックマークの行。ブックマークは線の図形で、済みは塗り（CSS が data-bookmarked で切り替える）。
 * 学習候補は元絵のボタンで、`loraTrain` が null の連鎖には出さない。 */
export function RatingBookmark({
  id,
  rating,
  bookmark,
  loraTrain,
  loraTrainTotal,
  trainPlan,
}: {
  id: string;
  rating: 'bad' | 'neutral' | 'good' | null;
  bookmark: boolean;
  loraTrain: { id: string; on: boolean } | null;
  loraTrainTotal: number;
  trainPlan: TrainPlanView;
}) {
  return (
    <>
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
          >
            学習候補
          </button>
          <span class="lora-train-count">{loraTrainTotal}</span>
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
    {loraTrain ? <TrainGo plan={trainPlan} /> : null}
    </>
  );
}

export interface TrainPlanView {
  pending: { request_id: string; name: string; status: 'queued' | 'running' } | null;
  total: number;
  parent: { request_id: string; name: string } | null;
  added: number;
  removed: number;
  default_mode: 'incremental' | 'scratch';
  default_epochs: { incremental: number; scratch: number };
}

/** 学習を積む操作。差分は最後に終わった学習との比較（親が無ければ出さない）。選べるのは mode と epochs だけ。 */
function TrainGo({ plan }: { plan: TrainPlanView }) {
  return (
    <div
      class="gd-train-go"
      data-epochs-incremental={String(plan.default_epochs.incremental)}
      data-epochs-scratch={String(plan.default_epochs.scratch)}
    >
      <span class="lora-train-pending">{plan.pending ? plan.pending.name : ''}</span>
      <span class="lora-train-diff">{plan.parent ? `+${plan.added} −${plan.removed}` : ''}</span>
      <select class="lora-go-mode" aria-label="学習の方式">
        <option value="incremental" selected={plan.default_mode === 'incremental'} disabled={!plan.parent}>
          差分
        </option>
        <option value="scratch" selected={plan.default_mode === 'scratch'}>
          一から
        </option>
      </select>
      <input class="lora-go-epochs" type="number" min="1" max="100" value={String(plan.default_epochs[plan.default_mode])} aria-label="epochs" />
      <button type="button" class="gd-btn gd-btn-secondary lora-go-btn" disabled={plan.total === 0 || plan.pending !== null}>
        学習
      </button>
    </div>
  );
}
