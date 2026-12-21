import { Layout } from '../layout';
import type { TrainPlan } from '../../lib/train';

export interface TrainThumb {
  id: string;
  short_id: string;
}

export interface TrainHistoryItem {
  id: string;
  name: string;
  status: string;
  created_at: string;
}

const STATUS_LABELS: Record<string, string> = {
  queued: '待機中',
  running: '実行中',
  done: '完了',
  failed: '失敗',
  cancelled: '取消',
};

function Thumbs({ items, kind }: { items: TrainThumb[]; kind: 'added' | 'removed' }) {
  if (items.length === 0) return null;
  return (
    <div class="train-thumbs">
      {items.map((t) => (
        <a class={`train-thumb train-thumb-${kind}`} href={`/g/${t.short_id}`} title={t.short_id}>
          <img src={`/g/${t.short_id}/preview`} alt={t.short_id} loading="lazy" />
        </a>
      ))}
    </div>
  );
}

/** `/trains`: 画風 LoRA の学習を積む。学習セットは今の `lora:train` から決まり、ここで選べるのは方式と周回数だけ。 */
export function TrainsPage({
  path,
  plan,
  total,
  added,
  removed,
  history,
}: {
  path: string;
  plan: TrainPlan;
  total: number;
  added: TrainThumb[];
  removed: TrainThumb[];
  history: TrainHistoryItem[];
}) {
  const disabled = total === 0 || plan.pending !== null;
  return (
    <Layout title="学習" path={path}>
      <h1>学習</h1>
      <div
        class="train-go"
        data-epochs-incremental={String(plan.default_epochs.incremental)}
        data-epochs-scratch={String(plan.default_epochs.scratch)}
      >
        <div class="train-summary">
          <span class="train-total">{total}枚</span>
          {plan.parent ? (
            <>
              <span class="train-diff-add">+{plan.added}</span>
              <span class="train-diff-del">−{plan.removed}</span>
            </>
          ) : null}
          <span class="train-versions">
            {plan.parent ? `${plan.parent.name} → ` : ''}
            {plan.name}
          </span>
          {plan.pending ? (
            <span class="train-pending">
              {plan.pending.name} {STATUS_LABELS[plan.pending.status]}
            </span>
          ) : null}
        </div>
        <div class="train-controls">
          <label>
            方式
            <select class="lora-go-mode">
              <option value="incremental" selected={plan.default_mode === 'incremental'} disabled={!plan.parent}>
                差分
              </option>
              <option value="scratch" selected={plan.default_mode === 'scratch'}>
                最初から
              </option>
            </select>
          </label>
          <label>
            周回数
            <input class="lora-go-epochs" type="number" min="1" max="100" value={String(plan.default_epochs[plan.default_mode])} />
          </label>
          <button type="button" class="gd-btn gd-btn-secondary lora-go-btn" disabled={disabled}>
            学習
          </button>
        </div>
      </div>
      {added.length > 0 || removed.length > 0 ? (
        <section class="train-candidates">
          <Thumbs items={added} kind="added" />
          <Thumbs items={removed} kind="removed" />
        </section>
      ) : null}
      {history.length > 0 ? (
        <section class="train-history">
          <h2>履歴</h2>
          <table>
            <tbody>
              {history.map((h) => (
                <tr>
                  <td>{h.name}</td>
                  <td>{STATUS_LABELS[h.status] ?? h.status}</td>
                  <td>{h.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </Layout>
  );
}
