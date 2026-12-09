import { SAFETY_LABELS, type SafetyView } from './SafetyBadge';

export interface PublicationData {
  id: string;
  generation_id: string;
  url: string | null;
  published_at: string;
  created_by: string;
  deleted: boolean;
  created_at: string;
  updated_at: string;
}

/** `MM-DD HH:mm`（UTC）。src/ui/static.ts の formatPublishedAt と同じ書式を保つこと。 */
function formatPublishedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** src/ui/static.ts の updatePublicationStatus が同じ markup を JS 側で組み立てる。 */
export function PublishIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M14 2L2 7.5L7 9L9 14L14 2Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" />
      <path d="M14 2L7 9" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
    </svg>
  );
}

/** Generation Detail の見出しと値の表の `公開` 行 (docs/ui-generation-detail.md「Generation Detail」)。記録の欄を先に、記録済みを後に置く。
 * JS側の書き換え (initPublicationAdd 等, src/ui/static.ts) はこの markup と同じ形を組み立てる。 */
export function PublicationSection({
  generationId,
  publications,
  safety,
}: {
  generationId: string;
  publications: PublicationData[];
  safety?: SafetyView | null;
}) {
  const risky = safety && (safety.verdict === 'block' || safety.verdict === 'sensitive') ? safety : null;
  return (
    <div
      class="kv-row publication-section"
      data-generation-id={generationId}
      data-safety-verdict={risky?.verdict}
      data-safety-label={risky ? SAFETY_LABELS[risky.verdict as 'block' | 'sensitive'] : undefined}
    >
      <dt class="kv-k">公開</dt>
      <dd class="kv-v">
        <form class="publication-add-form">
          <input type="text" name="url" placeholder="投稿 URL" aria-label="投稿 URL" />
          <button type="submit" class="publication-add-btn">
            記録
          </button>
        </form>
        <p class={`publication-status${publications.length > 0 ? ' published' : ''}`}>
          {publications.length > 0 ? (
            <>
              <PublishIcon /> {`公開済み（${publications.length}）`}
            </>
          ) : (
            '未公開'
          )}
        </p>
        <ul class="publication-list">
          {publications.map((p) => (
            <li class={`publication-row${p.deleted ? ' deleted' : ''}`} data-publication-id={p.id}>
              <span class="publication-time">{formatPublishedAt(p.published_at)}</span>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noopener noreferrer">
                  {p.url}
                </a>
              ) : (
                <>
                  <span class="publication-nourl">URL なし</span>
                  <input type="text" class="publication-url-input" placeholder="投稿 URL" />
                </>
              )}
              {p.deleted ? <span class="publication-deleted-label">削除済み</span> : null}
              <button type="button" class="publication-deleted-btn">
                {p.deleted ? '戻す' : '削除済みにする'}
              </button>
              <button type="button" class="publication-remove-btn" aria-label="この記録を消す">
                ×
              </button>
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}
