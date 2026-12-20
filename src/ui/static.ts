// Static CSS/JS served by src/routes/assets.ts. Kept as plain strings (no
// bundler asset pipeline) per the "no external CDN" constraint in docs/ui.md.

import { DEFAULT_STAGE_FRAME } from '../lib/request-rules';

export const styleCss = `
:root {
  color-scheme: dark;
  /* 色・文字・余白・角丸・高さのトークン（docs/ui-components.md「部品とトークン」）。UI は無彩色で、色は絵と rating だけが持つ */
  --bg: #151517;
  --bg-elevated: #1e1e21;
  --raised: #26262a;
  --border: #303036;
  --text: #ecebe7;
  --text-dim: #a3a29d;
  --accent: #ecebe7;
  --on-accent: #151517;
  --link: #7fa0f0;
  --good: #6cc48a;
  --neutral: #c9b860;
  --bad: #e07466;
  --r-general: #4f8f6a;
  --r-sensitive: #f2c94c;
  --r-questionable: #ff7b80;
  --r-explicit: #d6383f;
  --graph-reference: #6fa8fd;
  --graph-relation: #e2914f;
  --graph-experiment: #c77dff;
  --fs-xs: 12px;
  --fs-sm: 13px;
  --fs-md: 15px;
  --fs-lg: 17px;
  --fs-xl: 22px;
  --radius-badge: 4px;
  --radius-ctl: 8px;
  --radius-panel: 12px;
  --ctl-h: 36px;
  --shadow-pop: 0 12px 32px rgba(0, 0, 0, 0.5);
  --nav-h: 3rem;
  /* 浮かせた比較バーが下端から占める高さ（バー 56px + 下の余白 20px） */
  --compare-bar-h: 76px;
  --rail-w: 56px;
  --thumb-ar: 2 / 3;
  /* card-row（評価とブックマークの 1 行）の高さは固定（スケルトンと実カードを同じ寸法にするため。docs/ui-gallery.md「Gallery timeline」） */
  --card-rate-h: var(--ctl-h);
  --card-row-h: calc(var(--card-rate-h) + 16px);
  /* 透過/余白を判別するための市松（img 自体は変更しない） */
  --checker:
    linear-gradient(45deg, #2a2a2e 25%, transparent 25%, transparent 75%, #2a2a2e 75%) 0 0 / 16px 16px,
    #222225 linear-gradient(45deg, #2a2a2e 25%, transparent 25%, transparent 75%, #2a2a2e 75%) 8px 8px / 16px 16px;
}
@media (pointer: coarse) {
  :root { --ctl-h: 44px; }
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Segoe UI", Helvetica, Arial, sans-serif;
  line-height: 1.5;
}

:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }

a { color: var(--link); text-decoration: none; }
a:hover { text-decoration: underline; }

.nav {
  height: var(--nav-h);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 16px 0 24px;
  border-bottom: 1px solid var(--border);
  background: var(--bg);
  position: sticky;
  top: 0;
  z-index: 10;
  font-size: 14px;
}
.nav a,
.nav-more summary {
  height: var(--ctl-h);
  padding: 0 12px;
  border-radius: var(--radius-ctl);
  display: inline-flex;
  align-items: center;
  color: var(--text-dim);
  white-space: nowrap;
}
.nav a:hover,
.nav-more summary:hover { color: var(--text); text-decoration: none; }
.nav a.brand { color: var(--text); font-weight: 700; padding: 0; margin-right: 20px; }
.nav a[aria-current="page"],
.nav-more summary[aria-current="page"] { color: var(--text); background: var(--raised); }

.nav-more { position: relative; }
.nav-more summary {
  list-style: none;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}
.nav-more summary::-webkit-details-marker { display: none; }
.nav-more summary::after {
  content: '';
  width: 0.4rem;
  height: 0.4rem;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg);
  margin-top: -0.2rem;
}
.nav-more-panel {
  position: absolute;
  top: calc(100% + 0.4rem);
  right: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  min-width: 160px;
  background: var(--raised);
  border-radius: var(--radius-panel);
  box-shadow: var(--shadow-pop);
  padding: 6px;
}
.nav-more-panel a { color: var(--text); }
.nav-more-panel a:hover { background: var(--border); }

.nav-queue { margin-left: auto; position: relative; }
.nav-queue-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4375rem;
  height: var(--ctl-h);
  padding: 0 12px;
  border-radius: var(--radius-ctl);
  font-size: var(--fs-sm);
  color: var(--text-dim);
  white-space: nowrap;
  list-style: none;
  cursor: pointer;
}
.nav-queue-pill::-webkit-details-marker { display: none; }
.nav-queue-text { display: inline-flex; align-items: center; gap: 0.4375rem; }
.nav-queue-text:empty { display: none; }
.nav-queue-pill.nav-queue-empty { padding: 0 0.5625rem; }
.nav-queue[open] .nav-queue-pill,
.nav-queue-pill:hover { background: var(--raised); color: var(--text); }
.nav-queue-dot { width: 0.5rem; height: 0.5rem; border-radius: 999px; background: var(--text-dim); flex: none; }
.nav-queue-dot.online { background: var(--good); }
.nav-queue-dot.warn { background: var(--neutral); }
.nav-queue-sep { color: var(--text-dim); font-weight: 400; }
.nav-queue-running { color: var(--neutral); }
.nav-queue-queued { color: var(--link); }
.nav-queue-failed { color: var(--bad); }
.nav-queue-offline { color: var(--text-dim); }

.nav-queue-panel {
  position: absolute;
  top: calc(100% + 0.4rem);
  right: 0;
  z-index: 20;
  display: flex;
  flex-direction: column;
  width: 380px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  padding: 0.3rem;
}
.nav-queue-empty-panel { padding: 0.6rem; font-size: 0.85rem; color: var(--text-dim); }
.nav-queue-row {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.5rem 0.6rem;
  border-radius: 5px;
  font-size: 0.85rem;
  color: var(--text);
}
a.nav-queue-row:hover { background: var(--bg); text-decoration: none; }
.nav-queue-row-thumb { width: 28px; height: 42px; border-radius: 3px; flex: none; background: var(--checker); border: 1px solid var(--border); overflow: hidden; }
.nav-queue-row-thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
.nav-queue-row-meta { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.nav-queue-row-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 600; }
.nav-queue-row-kinds { font-size: 0.75rem; color: var(--text-dim); }
.nav-queue-row-counts { margin-left: auto; display: inline-flex; gap: 0.5rem; font-size: 0.8rem; font-weight: 600; white-space: nowrap; }
.nav-queue-divider { border-top: 1px solid var(--border); margin: 0.25rem 0; }
.nav-queue-foot { display: flex; flex-direction: column; gap: 0.125rem; padding: 0.5rem 0.6rem 0.375rem; font-size: 0.75rem; color: var(--text-dim); }

@media (max-width: 600px) {
  .nav {
    padding: 0 4px;
    gap: 0;
    font-size: 0.8rem;
  }
  .nav a.brand { display: none; }
  .nav a,
  .nav-more summary { padding: 0 8px; }
  .nav > a,
  .nav-more > summary {
    min-height: 2.75rem;
    display: flex;
    align-items: center;
  }
  .nav-queue-label,
  .nav-queue-sep {
    display: none;
  }
  .nav-queue-panel {
    width: calc(100vw - 2rem);
  }
}

.container { padding: 1.25rem; max-width: 1600px; margin: 0 auto; }
.container-full { max-width: none; }

h1, h2, h3 { font-weight: 600; }
h1 { font-size: 1.4rem; }
h2 { font-size: 1.1rem; margin-top: 2rem; }

.filter-form {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: end;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.9rem;
  margin-bottom: 1.25rem;
}
.filter-form label {
  display: flex;
  flex-direction: column;
  font-size: 0.75rem;
  color: var(--text-dim);
  gap: 0.25rem;
}
.filter-form input, .filter-form select {
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 6px;
  padding: 0.4rem 0.5rem;
  font-size: 0.85rem;
}
.filter-form .checkbox-field { flex-direction: row; align-items: center; gap: 0.4rem; }
.filter-form .checkbox-group { display: flex; flex-wrap: wrap; gap: 0.25rem 0.75rem; border: 0; margin: 0; padding: 0; min-width: 0; }
.filter-form .checkbox-group legend { font-size: 0.75rem; color: var(--text-dim); padding: 0; margin-bottom: 0.25rem; }
.filter-form-lookup {
  flex-basis: 100%;
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 0.5rem;
  padding-top: 0.65rem;
  border-top: 1px dashed var(--border);
  opacity: 0.8;
}
.filter-form-lookup label {
  display: flex;
  flex-direction: column;
  font-size: 0.7rem;
  color: var(--text-dim);
  gap: 0.25rem;
}
.filter-form-lookup input {
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 6px;
  padding: 0.35rem 0.5rem;
  font-size: 0.8rem;
}
.filter-form button {
  background: var(--accent);
  color: var(--on-accent);
  border: none;
  border-radius: 6px;
  padding: 0.5rem 1rem;
  font-weight: 600;
  cursor: pointer;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 1rem;
}
/* Gallery / Bookmarks は 1 行 6 枚 */
.grid.grid-gallery { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 16px 12px; }
@media (max-width: 1100px) {
  .grid.grid-gallery { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@media (max-width: 800px) {
  .grid.grid-gallery { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
}

/* 枠は透明の 1px（帯の選択や実験の空きマスが色を付ける）。絵の角だけを丸める */
.card {
  position: relative;
  border: 1px solid transparent;
  border-radius: var(--radius-ctl);
  display: flex;
  flex-direction: column;
}
/* バッジの z-index をカードの中に閉じ込め、sticky な日付の見出しの上に出さない */
.card-media { position: relative; isolation: isolate; border-radius: var(--radius-ctl); overflow: hidden; }
.card .thumb-link { display: block; position: relative; aspect-ratio: var(--thumb-ar); overflow: hidden; background: var(--checker); }
.card .thumb-link img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.card .thumb-link .thumb-fg { object-fit: contain; }
/* short_id の下に敷く暗いぼかし */
.card-media::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 44px;
  background: linear-gradient(rgba(21, 21, 23, 0), rgba(21, 21, 23, 0.85));
  pointer-events: none;
  z-index: 1;
}
.card-media .rating-bar-strip, .card-media .card-safety-pct { z-index: 2; }
.card-row { box-sizing: border-box; height: var(--card-row-h); padding: 8px 0; display: flex; gap: 6px; }
/* 読み込み前の枠。子要素を持たず、実カードと同じ外寸（サムネ + 固定高の card-row）を擬似要素で作る */
.card.card-skeleton::before { content: ''; display: block; aspect-ratio: var(--thumb-ar); border-radius: var(--radius-ctl); background: var(--bg-elevated); }
.card.card-skeleton::after { content: ''; display: block; height: var(--card-row-h); }

/* position は .thumb-link 内でのみ絶対配置 (docs/ui-gallery.md「Gallery」) */
.card-from-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  border-radius: 4px;
  padding: 0.05rem 0.4rem;
  font-size: 0.75rem;
  font-weight: 600;
  background: #402e21;
  color: var(--graph-relation);
}
.card-from-badge.copy-id-text { font-family: inherit; color: var(--graph-relation); padding: 0.05rem 0.4rem; }
.card-from-badge.copy-id-text:hover { color: var(--graph-relation); opacity: 0.85; }
.card-from-badge.copy-id-text.copied { color: var(--good); }
.card-from-badge-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.card-from-badge-link { text-decoration: none; }
.card-from-badge-link:hover { text-decoration: none; opacity: 0.85; }

/* バッジはすべてサムネイルの左上に積む。上の段が元絵と進捗、下の段が安全度・公開済み・基準 (docs/ui-gallery.md「GenerationCard」) */
.card .thumb-link .thumb-badges {
  position: absolute;
  top: 6px;
  left: 6px;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  max-width: calc(100% - 12px);
}
.thumb-badges .thumb-badges-top { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; max-width: 100%; }
.thumb-badges .thumb-badges-bottom { display: flex; flex-wrap: wrap; gap: 4px; max-width: 100%; }
.thumb-badges .card-from-badge,
.thumb-badges .card-request-badge,
.thumb-badges .card-published-pill,
.thumb-badges .card-reference-pill,
.thumb-badges .safety-badge {
  height: 20px;
  padding: 0 6px;
  border: 0;
  border-radius: var(--radius-badge);
  background: rgba(21, 21, 23, 0.85);
  font-size: var(--fs-xs);
  font-weight: 400;
  line-height: 20px;
}
.thumb-badges .card-from-badge.copy-id-text,
.thumb-badges .card-from-badge.copy-id-text:hover,
.thumb-badges .card-published-pill,
.thumb-badges .card-reference-pill { color: var(--text-dim); }
.thumb-badges .card-from-badge.copy-id-text:hover { opacity: 1; color: var(--text); }
.thumb-badges .card-from-badge.copy-id-text.copied { color: var(--good); }
.thumb-badges .safety-badge-block { background: var(--r-explicit); color: #fff; }

/* request-status-* は .request-status-list と共通の色クラス（本ファイル下方） */
.card-request-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  border-radius: 999px;
  padding: 0.1rem 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  background: rgba(18, 18, 20, 0.86);
  border: 1px solid var(--border);
  white-space: nowrap;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.card-request-result { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }

.card-published-pill,
.card-reference-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border-radius: 999px;
  padding: 0.1rem 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  background: rgba(18, 18, 20, 0.86);
  border: 1px solid var(--border);
  white-space: nowrap;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.card-published-pill { color: #4fd8a4; }
.safety-badge {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 0.1rem 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  background: rgba(18, 18, 20, 0.86);
  border: 1px solid var(--border);
  white-space: nowrap;
}
.safety-badge-block { color: #fff; background: var(--r-explicit); border-color: var(--r-explicit); }
.safety-badge-sensitive { color: var(--r-questionable); border-color: var(--r-questionable); }
.safety-badge-caution { color: var(--r-sensitive); border-color: var(--r-sensitive); }
.safety-ok { color: var(--text-dim); }
.safety-label { color: var(--text-dim); }
.safety-unrated { color: var(--text-dim); }
.safety-num { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
.rating-bar { display: flex; overflow: hidden; }
.rating-bar span { display: block; height: 100%; }
.rating-bar-strip { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; z-index: 1; }
.rating-bar-mini { width: 6rem; height: 8px; border-radius: 3px; background: var(--bg); border: 1px solid var(--border); flex: none; }
.card-safety-pct {
  position: absolute;
  right: 0.4rem;
  bottom: 0.4rem;
  z-index: 1;
  padding: 0.05rem 0.4rem;
  border-radius: 999px;
  font-size: 0.7rem;
  color: var(--text-dim);
  background: rgba(18, 18, 20, 0.86);
  opacity: 0;
  transition: opacity 0.15s;
  pointer-events: none;
}
.card:hover .card-safety-pct { opacity: 1; }
@media (hover: none) { .card-safety-pct { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .card-safety-pct { transition: none; } }
.safety-compare { display: flex; align-items: center; flex-wrap: wrap; gap: 0.4rem 0.6rem; margin-top: 0.4rem; font-size: 0.78rem; }
.safety-delta { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--text-dim); }
.safety-delta.down { color: var(--r-general); }
.safety-delta.up { color: var(--r-questionable); }
.card-reference-pill { color: #b39bf5; }


#thumb-preview {
  position: fixed;
  display: none;
  pointer-events: none;
  z-index: 100;
  padding: 4px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
}
/* 親が height:auto だと max-height:100% が効かないため viewport 基準で上限を課す。26px = margin 8px×2 + padding 4px×2 + border 1px×2 */
#thumb-preview img { display: block; max-width: calc(100vw - 26px); max-height: calc(100vh - 26px); border-radius: 6px; background: var(--checker); }
#thumb-preview.visible { display: block; }
.short-id-link { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; color: var(--text); }

.copy-id-btn {
  background: none;
  border: none;
  color: var(--text-dim);
  font-size: 0.8rem;
  line-height: 1;
  padding: 0.1rem 0.15rem;
  cursor: pointer;
}
.copy-id-btn:hover { color: var(--text); }
/* ID 文字そのものがコピー操作（copy-id-btn とは別）。コピー後は文字を置き換えず色と ✓ で知らせる */
.copy-id-text { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--text); padding: 0; cursor: copy; }
.copy-id-text:hover { color: var(--link); }
.copy-id-text.copied { color: var(--good); }
.copy-id-text.copied::after { content: ' ✓'; }
/* short_id はサムネイルの左下、ぼかしの上に重ねる。押すとコピー */
.card-media .card-id {
  position: absolute;
  left: 0;
  bottom: 0;
  z-index: 2;
  height: var(--ctl-h);
  max-width: 100%;
  padding: 0 10px;
  display: flex;
  align-items: center;
  font-size: var(--fs-sm);
  line-height: 1;
}
/* 絵の上の ID は青にすると色の絵に沈むので、ホバーでも白のまま下線で示す */
.card-media .card-id:hover { color: var(--text); text-decoration: underline; }
/* ワークベンチとリロールはサムネイルの右上。ポインタを載せるかフォーカスで出し、指で触る端末では常に出す */
.card-id-actions {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 3;
  display: flex;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.15s;
}
.card:hover .card-id-actions, .card:focus-within .card-id-actions { opacity: 1; }
@media (hover: none) { .card-id-actions { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .card-id-actions { transition: none; } }
.card-id-link {
  width: var(--ctl-h);
  height: var(--ctl-h);
  border-radius: var(--radius-ctl);
  background: rgba(21, 21, 23, 0.85);
  color: var(--text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--fs-md);
  line-height: 1;
}
.card-id-link:hover { background: var(--raised); text-decoration: none; }
@media (hover: none) {
  .card:not(.card-compact) .thumb-badges { max-width: calc(100% - 2 * var(--ctl-h) - 22px); }
}
.card-row .card-bookmark-btn {
  flex: none;
  width: var(--card-rate-h);
  height: var(--card-rate-h);
  padding: 0;
  border-radius: var(--radius-ctl);
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-dim);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.card-row .card-train-btn {
  flex: none;
  height: var(--card-rate-h);
  min-width: var(--card-rate-h);
  padding: 0 4px;
  border-radius: var(--radius-ctl);
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-dim);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.card-row .card-train-btn:hover { color: var(--text); }
.card-row .card-train-btn[data-pressed="true"] { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
.card-compact .card-row .card-train-btn { height: 28px; min-width: 28px; }
.card-row .bookmark-btn { opacity: 1; filter: none; font-size: inherit; }
.card-row .bookmark-btn:hover { color: var(--text); }
.card-row .bookmark-btn[data-bookmarked="true"] { color: var(--text); }
.card-row .bookmark-btn[data-bookmarked="true"] svg { fill: currentColor; }
.card-extra { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 0 0 8px; font-size: var(--fs-xs); color: var(--text-dim); }
/* 帯・行に並べる小さい版。幅は置く側が決める。面と線の箱に入れ、ワークベンチ / リロールへのリンクは省く。
 * 幅が 7rem 前後なので、評価は頭文字だけを出す（文字は読み上げ用に残す）。 */
.card-compact { background: var(--bg-elevated); border-color: var(--border); overflow: hidden; }
.card-compact .card-media { border-radius: 0; }
.card-compact .card-media::after { height: 28px; }
.card-compact .card-media .card-id { height: 24px; padding: 0 6px; font-size: var(--fs-xs); }
.card-compact .card-id-actions { display: none; }
.card-compact .card-row { height: auto; padding: 4px; gap: 4px; }
.card-compact .card-row .rating-group { height: 28px; }
.card-compact .card-row .card-bookmark-btn { width: 28px; height: 28px; }
.card-compact .rate-btn::before { font-size: var(--fs-xs); }
.card-compact .rate-btn[data-rating="bad"]::before { content: 'b'; }
.card-compact .rate-btn[data-rating="neutral"]::before { content: 'n'; }
.card-compact .rate-btn[data-rating="good"]::before { content: 'g'; }
.card-compact .card-extra { padding: 0 4px 4px; }
@media (pointer: coarse) {
  .card-compact .card-row .rating-group { height: 36px; }
  .card-compact .card-row .card-bookmark-btn { width: 36px; height: 36px; }
  .card-compact .card-row .card-train-btn { height: 36px; min-width: 36px; }
}

.rating-group { display: flex; gap: 0.25rem; }
.rate-btn {
  border: 1px solid var(--border);
  background: transparent;
  color: var(--text-dim);
  border-radius: 5px;
  font-size: 0.7rem;
  padding: 0.15rem 0.4rem;
  cursor: pointer;
}
.rate-btn[data-rating="good"].active { background: var(--good); color: #0c1a10; border-color: var(--good); }
.rate-btn[data-rating="neutral"].active { background: var(--neutral); color: #1c1808; border-color: var(--neutral); }
.rate-btn[data-rating="bad"].active { background: var(--bad); color: #200a08; border-color: var(--bad); }

.bookmark-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  font-size: 1rem;
  opacity: 0.35;
  filter: grayscale(1);
}
.bookmark-btn[data-bookmarked="true"] { opacity: 1; filter: none; }

.tag-chips { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.tag-chip {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 0.1rem 0.55rem;
  font-size: 0.7rem;
  color: var(--text-dim);
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
.tag-remove-btn { background: none; border: none; color: var(--text-dim); cursor: pointer; padding: 0; font-size: 0.75rem; }

.rel-badge {
  display: inline-block;
  border-radius: 4px;
  padding: 0.05rem 0.4rem;
  font-size: 0.68rem;
  font-weight: 600;
  white-space: nowrap;
}
.rel-badge.rel-reference { background: color-mix(in srgb, var(--graph-reference) 22%, transparent); color: var(--graph-reference); }
.rel-badge.rel-refinement { background: color-mix(in srgb, var(--graph-relation) 22%, transparent); color: var(--graph-relation); }
.rel-badge.rel-request { background: color-mix(in srgb, var(--text-dim) 22%, transparent); color: var(--text-dim); }
.rel-badge.rel-experiment { background: color-mix(in srgb, var(--graph-experiment) 22%, transparent); color: var(--graph-experiment); }

/* FamilyCard: GenerationCard/.card より軽量で横並びに畳められる */
.family-strip { display: flex; flex-wrap: wrap; gap: 0.6rem; }
.family-card {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  width: 220px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.4rem 0.55rem;
  text-decoration: none;
  color: inherit;
}
.family-card:hover { border-color: var(--accent); }
.family-card-thumb { flex: none; width: 44px; height: 44px; border-radius: 6px; overflow: hidden; background: var(--checker); }
.family-card-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.family-card-thumb-empty { width: 100%; height: 100%; background: var(--bg); }
.family-card-body { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.family-card-top { display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
.family-card-caption { font-size: 0.65rem; color: var(--text-dim); }
.family-card-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.78rem; color: var(--text); }
.family-card-detail {
  font-size: 0.7rem;
  color: var(--text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tag-add-form { display: flex; gap: 0.3rem; }
.tag-add-form input {
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 6px;
  padding: 0.2rem 0.4rem;
  font-size: 0.72rem;
  width: 7rem;
}
.tag-add-form button {
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.72rem;
}



/* 下端の中央に浮かせるパネル。main の末尾を隠さないよう --compare-bar-h 分の余白を足す */
.compare-bar {
  position: fixed;
  left: 50%;
  bottom: 20px;
  transform: translateX(-50%);
  height: 56px;
  width: max-content;
  max-width: calc(100vw - 32px);
  background: var(--raised);
  border-radius: var(--radius-panel);
  box-shadow: var(--shadow-pop);
  padding: 0 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  z-index: 20;
}
.compare-bar.hidden { display: none; }
body:has(#compare-bar:not(.hidden)) main { padding-bottom: calc(1.25rem + var(--compare-bar-h)); }
.compare-count {
  flex: 0 1 auto;
  min-width: 0;
  padding-left: 12px;
  margin-right: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  color: var(--text-dim);
}
.compare-clear {
  flex: none;
  height: var(--ctl-h);
  background: none;
  border: 0;
  color: var(--text-dim);
  border-radius: var(--radius-ctl);
  padding: 0 12px;
  font-size: var(--fs-sm);
  cursor: pointer;
}
.compare-clear:hover { color: var(--text); }
.compare-bar a.compare-go {
  flex: none;
  display: flex;
  align-items: center;
  height: max(40px, var(--ctl-h));
  background: var(--accent);
  color: var(--on-accent);
  border-radius: var(--radius-ctl);
  padding: 0 20px;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}
.compare-bar a.compare-go:hover { text-decoration: none; filter: brightness(0.92); }
/* 2 枚に満たない間は href を外して押せなくする */
.compare-bar a.compare-go[aria-disabled="true"] { opacity: 0.4; cursor: default; }
.compare-bar a.compare-go[aria-disabled="true"]:hover { filter: none; }
@media (max-width: 600px) {
  .compare-bar { bottom: 12px; }
}

/* 1 行のツールバー（高さ 60px）。狭い幅では折り返す */
.gallery-toolbar {
  position: sticky;
  top: var(--nav-h);
  z-index: 9;
  background: var(--bg);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 12px 0;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--border);
}
.toolbar-divider { width: 1px; height: 20px; margin: 0 8px; background: var(--border); }
.gallery-count { margin-left: auto; font-size: var(--fs-sm); color: var(--text-dim); white-space: nowrap; }
/* 枚数の右。枚数が無い一覧（ids 指定）ではこれが右端へ寄る */
.gallery-select-btn {
  flex: none;
  margin-left: auto;
  height: var(--ctl-h);
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-ctl);
  background: var(--bg-elevated);
  color: var(--text);
  font: inherit;
  font-size: var(--fs-sm);
  white-space: nowrap;
  cursor: pointer;
}
.gallery-count ~ .gallery-select-btn { margin-left: 0; }
.gallery-select-btn:hover { background: var(--raised); }
.gallery-select-btn[aria-pressed="true"] { border-color: var(--accent); background: var(--accent); color: var(--on-accent); font-weight: 600; }
.gallery-select-btn[aria-pressed="true"]:hover { filter: brightness(0.92); }

/* 選択モード（body[data-compare-select]）: カードは比較の set のトグルだけになる。評価・ブックマーク・✎ ↻ は
   場所を残して隠し、サムネイルに重なる ID とバッジは押せなくしてサムネイルへ通す */
[data-compare-select="true"] [data-gallery-grid] .card-row,
[data-compare-select="true"] [data-gallery-grid] .card-id-actions { visibility: hidden; }
[data-compare-select="true"] [data-gallery-grid] .card-id,
[data-compare-select="true"] [data-gallery-grid] .thumb-badges { pointer-events: none; }
[data-compare-select="true"] [data-gallery-grid] .card-media[data-compare-order] { cursor: pointer; }
[data-compare-select="true"] [data-gallery-grid] .card-media[data-compare-order=""] { opacity: 0.75; }
[data-compare-select="true"] [data-gallery-grid] .card-media[data-compare-order]:not([data-compare-order=""]) { box-shadow: 0 0 0 3px var(--text); }
/* 右上の丸に選んだ順。選んでいないカードは輪だけ */
[data-compare-select="true"] [data-gallery-grid] .card-media[data-compare-order]::before {
  content: attr(data-compare-order);
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 4;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--fs-sm);
  font-weight: 700;
  background: rgba(21, 21, 23, 0.6);
  box-shadow: inset 0 0 0 1.5px var(--text);
  color: var(--on-accent);
  pointer-events: none;
}
[data-compare-select="true"] [data-gallery-grid] .card-media[data-compare-order]:not([data-compare-order=""])::before { background: var(--text); }

.view-switch {
  display: inline-grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  width: 264px;
  max-width: 100%;
  height: var(--ctl-h);
  padding: 3px;
  border-radius: var(--radius-ctl);
  background: var(--bg-elevated);
}
.view-switch-item {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  font-size: var(--fs-sm);
  color: var(--text-dim);
  white-space: nowrap;
}
.view-switch-item:hover { text-decoration: none; color: var(--text); }
.view-switch-item[aria-current="true"] { background: var(--border); color: var(--text); font-weight: 600; }

/* チップ: on は明るい枠と文字（塗らない） */
.bad-toggle,
.phase-menu > summary,
.filter-panel summary {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: var(--ctl-h);
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: var(--fs-sm);
  color: var(--text-dim);
  white-space: nowrap;
  list-style: none;
  cursor: pointer;
}
.bad-toggle:hover,
.phase-menu > summary:hover,
.filter-panel summary:hover { text-decoration: none; color: var(--text); }
.bad-toggle[aria-pressed="true"],
.phase-menu > summary[aria-pressed="true"],
.phase-menu[open] > summary,
.filter-panel[open] summary { border-color: var(--text); color: var(--text); }
.phase-menu > summary::-webkit-details-marker { display: none; }

.phase-menu { position: relative; }
.phase-menu-panel {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 20;
  width: max-content;
  max-width: min(560px, calc(100vw - 32px));
  padding: 12px;
  background: var(--raised);
  border-radius: var(--radius-panel);
  box-shadow: var(--shadow-pop);
}
/* フェーズの複数選択。並びはワークベンチのフェーズ列 (.wb-steps) に揃える。 */
.phase-bar { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
.phase-chain { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.phase-chain li { display: flex; align-items: center; gap: 4px; }
.phase-sep { color: var(--text-dim); font-size: var(--fs-xs); }
.phase-extra { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding-top: 12px; border-top: 1px solid var(--border); align-self: stretch; }
.phase-chip {
  display: inline-flex; align-items: center; justify-content: center; height: var(--ctl-h); padding: 0 12px;
  border-radius: 999px; border: 1px solid var(--border); font-size: var(--fs-sm); color: var(--text-dim); white-space: nowrap;
}
.phase-chip:hover { text-decoration: none; color: var(--text); }
.phase-chip[aria-pressed="true"] { border-color: var(--text); color: var(--text); }
.phase-clear { font-size: var(--fs-sm); color: var(--text-dim); }

.filter-panel { position: relative; }
.filter-panel summary::-webkit-details-marker { display: none; }
.filter-panel .filter-form {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 20;
  min-width: 260px;
  max-width: calc(100vw - 32px);
  box-shadow: var(--shadow-pop);
}
.filter-form textarea[name="ids"] {
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 6px;
  padding: 0.4rem 0.5rem;
  font-size: 0.8rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  resize: vertical;
  min-height: 2rem;
}

/* 帯はグリッド直前、ピルは帯がスクロールアウトしている間だけ sticky ツールバー直下に浮かぶ (docs/ui-gallery.md「Gallery pending changes」) */
.gallery-pending-strip {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 2.75rem;
  margin-bottom: 0.75rem;
  background: none;
  border: 1px solid var(--border);
  border-radius: 10px;
  color: var(--accent);
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
}
.gallery-pending-strip:hover { background: var(--bg-elevated); border-color: var(--accent); }
.gallery-pending-strip.hidden { display: none; }
.card.card-pending-hide { opacity: 0.4; }
.card.card-pending-hide:hover { opacity: 0.75; }
.gallery-pending-pill {
  position: fixed;
  top: calc(var(--nav-h) + 0.6rem);
  left: 50%;
  transform: translateX(-50%);
  z-index: 15;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  background: var(--accent);
  color: var(--on-accent);
  border: none;
  border-radius: 999px;
  padding: 0.4rem 1rem;
  font-size: 0.85rem;
  font-weight: 600;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  cursor: pointer;
}
.gallery-pending-pill { white-space: nowrap; }
.gallery-pending-pill.hidden { display: none; }
@media (max-width: 600px) {
  .gallery-pending-pill { min-height: 2.75rem; }
}

.load-more,
.load-newer {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 120px;
  border: 1px dashed var(--border);
  border-radius: 10px;
  color: var(--text-dim);
  font-size: 0.85rem;
}
.load-more:hover,
.load-newer:hover { border-color: var(--accent); color: var(--accent); text-decoration: none; }

/* Gallery タイムライン: 15 分枠の見出しはグリッドの全幅アイテム、右端に固定のレール (docs/ui-gallery.md「Gallery」) */
.container:has([data-gallery-grid]) { padding-right: calc(var(--rail-w) + 1rem); }
/* キュー状態をレールの列の左に寄せる。スマホは nav の幅に余裕が無いので寄せない */
@media (min-width: 601px) {
  body:has(.gallery-rail) .nav { padding-right: calc(var(--rail-w) + 16px); }
}
.gallery-date-header {
  grid-column: 1 / -1;
  position: sticky;
  top: var(--gallery-sticky-top, calc(var(--nav-h) + 3.5rem));
  z-index: 2;
  margin: 0 -4px;
  padding: 8px 4px;
  background: var(--bg);
  font-size: 0.95rem;
  font-weight: 700;
  display: flex;
  gap: 10px;
  align-items: baseline;
}
.gallery-date-header small {
  color: var(--text-dim);
  font-weight: 400;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  font-size: 0.78rem;
}
.gallery-slot-header {
  grid-column: 1 / -1;
  margin-bottom: -0.4rem;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--text-dim);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}
.gallery-slot-header b { color: var(--text); font-weight: 600; }

.gallery-rail {
  position: fixed;
  right: 0;
  top: var(--nav-h);
  bottom: 0;
  width: var(--rail-w);
  z-index: 12;
  touch-action: none;
  cursor: ns-resize;
  user-select: none;
}
body:has(#compare-bar:not(.hidden)) .gallery-rail { bottom: var(--compare-bar-h); }
/* レールがスクロールバーの役を持つので、ブラウザのスクロールバーは隠す（ホイール・キー・タッチのスクロールは残る） */
html:has(.gallery-rail) { scrollbar-width: none; }
html:has(.gallery-rail)::-webkit-scrollbar { display: none; }
.gallery-rail-track { position: absolute; inset: 14px 0; }
.gallery-rail-line { position: absolute; top: 0; bottom: 0; right: 14px; width: 2px; background: var(--border); border-radius: 1px; }
.gallery-rail-label {
  position: absolute;
  right: 22px;
  transform: translateY(-50%);
  font-size: 0.72rem;
  color: var(--text-dim);
  white-space: nowrap;
}
.gallery-rail-dot { position: absolute; right: 13px; width: 4px; height: 4px; border-radius: 50%; background: #4a4a55; transform: translateY(-50%); }
.gallery-rail-thumb {
  position: absolute;
  right: 6px;
  width: 18px;
  height: 32px;
  transform: translateY(-50%);
  border-radius: 9px;
  background: var(--accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent);
  opacity: 0.55;
  transition: opacity 0.15s;
}
.gallery-rail:hover .gallery-rail-thumb, .gallery-rail.dragging .gallery-rail-thumb { opacity: 1; }
.gallery-rail-bubble {
  position: absolute;
  right: calc(var(--rail-w) - 4px);
  transform: translateY(-50%);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 6px 10px;
  white-space: nowrap;
  display: none;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
}
.gallery-rail-bubble b { display: block; font-size: 0.9rem; }
.gallery-rail-bubble span { color: var(--text-dim); font-size: 0.75rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.gallery-rail:hover .gallery-rail-bubble, .gallery-rail.dragging .gallery-rail-bubble { display: block; }
.gallery-rail:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
@media (prefers-reduced-motion: reduce) { .gallery-rail-thumb { transition: none; } }
@media (max-width: 480px) {
  :root { --rail-w: 44px; }
  .gallery-rail-label { font-size: 0.65rem; }
}

/* スマホ: ツールバーは固定せず流す。ポップオーバーはツールバーの左端から開く */
@media (max-width: 600px) {
  .gallery-toolbar { position: relative; top: auto; }
  .gallery-toolbar .view-switch { width: 100%; }
  .gallery-toolbar .toolbar-divider { display: none; }
  .phase-menu, .filter-panel { position: static; }
  /* ツールバーの幅に収め、右のレールの下に潜らせない */
  .phase-menu-panel, .filter-panel .filter-form { left: 0; right: 0; width: auto; min-width: 0; max-width: none; }
}

details.section {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.6rem 0.9rem;
  margin-bottom: 0.6rem;
}
details.section summary { cursor: pointer; font-weight: 600; }
details.section .section-body { margin-top: 0.6rem; }

.section-sub { margin-top: 0.4rem; }
.section-sub summary { cursor: pointer; color: var(--text-dim); font-size: 0.8rem; }

.kv-table { border-collapse: collapse; width: 100%; }
.kv-table td { padding: 0.2rem 0.5rem 0.2rem 0; vertical-align: top; font-size: 0.85rem; }
.kv-table td:first-child { color: var(--text-dim); white-space: nowrap; }

.prompt-diff-base { font-size: 0.75rem; color: var(--text-dim); margin: 0 0 0.5rem; }
.prompt-field { margin-bottom: 0.7rem; }
.prompt-field:last-of-type { margin-bottom: 0; }
.prompt-field-label {
  font-size: 0.72rem;
  color: var(--text-dim);
  display: flex;
  align-items: center;
  gap: 0.3rem;
  margin-bottom: 0.3rem;
}
.prompt-chips { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.prompt-chip {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 0.1rem 0.55rem;
  font-size: 0.75rem;
  color: var(--text);
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}
.prompt-chips.negative .prompt-chip { color: var(--text-dim); border-color: var(--border); background: color-mix(in srgb, var(--bg-elevated) 60%, transparent); }
.prompt-chip.chip-lora { border-color: color-mix(in srgb, var(--link) 60%, var(--border)); color: var(--link); }
.prompt-chip.chip-break { border-style: dashed; color: var(--text-dim); }
.prompt-chip.diff-added { border-color: var(--good); box-shadow: inset 0 0 0 1px var(--good); }
.prompt-chip.diff-weight { border-color: var(--neutral); box-shadow: inset 0 0 0 1px var(--neutral); }
.prompt-chip.diff-removed { border-color: var(--bad); color: var(--text-dim); text-decoration: line-through; }
.prompt-removed { display: flex; flex-wrap: wrap; gap: 0.3rem; margin-top: 0.4rem; }
.w-badge { font-size: 0.65rem; border-radius: 4px; padding: 0 0.3rem; background: var(--bg-elevated); color: var(--text-dim); }
.w-badge.w-up { color: var(--good); background: color-mix(in srgb, var(--good) 18%, transparent); }
.w-badge.w-down { color: var(--text-dim); background: color-mix(in srgb, var(--border) 60%, transparent); }
.prompt-raw { white-space: pre-wrap; font-size: 0.85rem; margin: 0; }

.workflow-pass { border-left: 2px solid var(--border); padding-left: 0.6rem; margin: 0.6rem 0; }
.workflow-pass-head { font-weight: 600; }
.workflow-line { color: var(--text-dim); font-size: 0.85rem; }



/* Generation Detail (docs/ui-generation-detail.md「Generation Detail」)。左に絵だけ、右の列に操作と情報 */
main:has(> .gd) { padding: 0; }
body:has(#compare-bar:not(.hidden)) main:has(> .gd) { padding-bottom: var(--compare-bar-h); }
.gd-image { padding: 16px 16px 0; display: flex; flex-direction: column; align-items: center; min-width: 0; }
.gd-hero { width: 100%; display: flex; justify-content: center; }
.gd-hero img { display: block; max-width: 100%; max-height: 80vh; border-radius: var(--radius-ctl); background: var(--checker); }
.image-meta { margin: 8px 0 0; font-size: var(--fs-xs); color: var(--text-dim); text-align: center; overflow-wrap: anywhere; }
.gd-side { padding: 20px 16px 24px; display: flex; flex-direction: column; gap: 16px; min-width: 0; font-size: var(--fs-sm); }
.gd-side .copy-id-btn { width: 28px; height: 28px; padding: 0; border-radius: var(--radius-ctl); display: inline-flex; align-items: center; justify-content: center; font-size: var(--fs-md); }
.gd-side .copy-id-btn:hover { background: var(--bg-elevated); }
@media (pointer: coarse) {
  .gd-side .copy-id-btn { width: 36px; height: 36px; }
  .gd-lineage a { padding: 8px 0; }
  .gd-side .tag-remove-btn { width: 32px; height: 32px; }
}

.gd-head { display: flex; align-items: center; gap: 4px; }
.gd-id { margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: var(--fs-lg); font-weight: 600; }
.gd-date { margin-left: auto; color: var(--text-dim); font-variant-numeric: tabular-nums; white-space: nowrap; }
.gd-lineage { margin-top: -8px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; color: var(--text-dim); }
.gd-lineage .detail-from { display: inline-flex; align-items: center; gap: 4px; }
.gd-lineage a { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.gd-lineage a.gd-lineage-compare { margin-left: auto; font-family: inherit; font-size: var(--fs-xs); color: var(--text); }

.gd-actions { display: flex; gap: 8px; }
.gd-btn { height: max(40px, var(--ctl-h)); padding: 0 14px; border-radius: var(--radius-ctl); display: inline-flex; align-items: center; justify-content: center; white-space: nowrap; font-size: var(--fs-sm); }
.gd-btn:hover { text-decoration: none; }
.gd-btn-primary { flex: 1; min-width: 0; background: var(--accent); color: var(--on-accent); font-weight: 600; font-size: 14px; }
.gd-btn-primary:hover { filter: brightness(0.92); }
.gd-btn-secondary { flex: none; border: 1px solid var(--border); background: var(--bg-elevated); color: var(--text); }
.gd-btn-secondary:hover { background: var(--raised); }
.gd-icon-btn {
  flex: none;
  width: max(40px, var(--ctl-h));
  height: max(40px, var(--ctl-h));
  padding: 0;
  border-radius: var(--radius-ctl);
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-dim);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.gd-icon-btn:hover { color: var(--text); }
.gd-more { position: relative; flex: none; }
.gd-more > summary { list-style: none; }
.gd-more > summary::-webkit-details-marker { display: none; }
.gd-more[open] > summary { color: var(--text); background: var(--raised); }
.gd-more-panel {
  position: absolute;
  right: 0;
  top: calc(100% + 4px);
  z-index: 20;
  min-width: 180px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  background: var(--raised);
  border: 1px solid var(--border);
  border-radius: var(--radius-panel);
  box-shadow: var(--shadow-pop);
}
.gd-more-panel .pose-reference-btn,
.gd-more-panel .card-reference-pill {
  width: 100%;
  height: var(--ctl-h);
  padding: 0 12px;
  border: 0;
  border-radius: var(--radius-ctl);
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: var(--fs-sm);
  text-align: left;
  display: flex;
  align-items: center;
  white-space: nowrap;
  cursor: pointer;
}
.gd-more-panel .card-reference-pill { color: var(--text-dim); cursor: default; }
.gd-more-panel .pose-reference-btn:hover { background: var(--bg-elevated); }

.gd-marks { display: flex; gap: 8px; }
.gd-marks .rating-group { height: max(40px, var(--ctl-h)); }
.card-row .rating-group { height: var(--card-rate-h); }
.gd-marks .rating-group,
.card-row .rating-group {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-ctl);
  overflow: hidden;
}
:is(.gd-marks, .card-row) .rate-btn { border: 0; border-right: 1px solid var(--border); border-radius: 0; padding: 0; background: var(--bg-elevated); color: var(--text-dim); font-size: var(--fs-sm); }
:is(.gd-marks, .card-row) .rate-btn:last-child { border-right: 0; }
:is(.gd-marks, .card-row) .rate-btn:hover { color: var(--text); }
:is(.gd-marks, .card-row) .rate-btn.active { font-weight: 600; }
:is(.gd-marks, .card-row) .rate-btn[data-rating="good"].active { background: var(--good); color: var(--on-accent); }
:is(.gd-marks, .card-row) .rate-btn[data-rating="neutral"].active { background: var(--neutral); color: var(--on-accent); }
:is(.gd-marks, .card-row) .rate-btn[data-rating="bad"].active { background: var(--bad); color: var(--on-accent); }
.card-row .rate-btn { font-size: var(--fs-xs); }
.card-compact .card-row .rate-btn { font-size: 0; }
.gd-marks .bookmark-btn { opacity: 1; filter: none; font-size: inherit; }
.gd-train { flex: none; display: inline-flex; align-items: center; gap: 8px; }
.lora-train-btn[data-pressed="true"] { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
.gd-train .lora-train-count { font-size: var(--fs-sm); color: var(--text-dim); font-variant-numeric: tabular-nums; }
.gd-train-go { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: var(--fs-sm); }
.gd-train-go .lora-train-pending { color: var(--text-dim); }
.gd-train-go .lora-train-diff { color: var(--text-dim); font-variant-numeric: tabular-nums; }
.gd-train-go .lora-go-epochs { width: 56px; }
.gd-marks .bookmark-btn[data-bookmarked="true"] { color: var(--text); }
.gd-marks .bookmark-btn[data-bookmarked="true"] svg { fill: currentColor; }

/* 見出しと値の表: 44px の見出しの列と値の列、1 項目 1 行 */
.kv-list { margin: 0; padding-top: 4px; display: flex; flex-direction: column; gap: 12px; }
.kv-row { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 10px; align-items: baseline; }
.kv-k { margin: 0; font-size: var(--fs-xs); color: var(--text-dim); }
.kv-v { margin: 0; min-width: 0; overflow-wrap: anywhere; }
.kv-dim { color: var(--text-dim); font-size: var(--fs-xs); margin-left: 4px; }

.safety-section .kv-v { display: flex; flex-direction: column; gap: 6px; }
.safety-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.safety-reasons { margin: 0; color: var(--r-questionable); font-size: var(--fs-xs); }
.safety-cells { display: grid; grid-template-columns: 72px minmax(0, 1fr) auto; gap: 4px 8px; align-items: center; font-size: var(--fs-xs); color: var(--text-dim); }
.safety-cell { display: contents; }
.safety-cell.top .safety-cell-label, .safety-cell.top .safety-cell-value { color: var(--text); }
.safety-cell-bar { position: relative; height: 6px; border-radius: 3px; background: var(--raised); }
.safety-cell-bar::before { content: ""; position: absolute; inset: 0 auto 0 0; width: var(--p); border-radius: 3px; background: var(--c); }
.safety-cell-tick { position: absolute; top: -3px; bottom: -3px; width: 2px; margin-left: -1px; background: var(--text); }
.safety-cell-value { text-align: right; white-space: nowrap; }
.safety-cell-limit { color: var(--text-dim); }
.safety-cell.over .safety-cell-label, .safety-cell.over .safety-cell-value { color: var(--r-questionable); font-weight: 600; }
.safety-tags { display: flex; flex-wrap: wrap; gap: 4px; }
.safety-tag { height: 22px; padding: 0 8px; display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--border); border-radius: 999px; font-size: var(--fs-xs); color: var(--text-dim); white-space: nowrap; }
.safety-tag.hot { font-weight: 600; }
.safety-tags-rest:not([hidden]) { display: contents; }
.safety-tags-more { height: 22px; padding: 0 6px; border: 0; background: none; color: var(--text); font: inherit; font-size: var(--fs-xs); cursor: pointer; }
.safety-tags-more:hover { text-decoration: underline; }
.safety-tag.risk-exposure, .safety-tag.risk-certain { border-color: var(--r-explicit); color: var(--text); }
.safety-tag.risk-suspect { border-color: var(--r-questionable); color: var(--text); }

.publication-section .kv-v { display: flex; flex-direction: column; gap: 8px; }
.publication-add-form { display: flex; gap: 8px; margin: 0; }
.publication-add-form input,
.publication-url-input {
  flex: 1;
  min-width: 0;
  height: var(--ctl-h);
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-ctl);
  background: var(--bg);
  color: var(--text);
  font: inherit;
  font-size: var(--fs-sm);
}
.publication-add-btn { flex: none; height: var(--ctl-h); padding: 0 12px; border: 1px solid var(--border); border-radius: var(--radius-ctl); background: var(--bg-elevated); color: var(--text); font: inherit; font-size: var(--fs-sm); white-space: nowrap; cursor: pointer; }
.publication-add-btn:hover { background: var(--raised); }
.publication-status { margin: 0; display: flex; align-items: center; gap: 4px; font-size: var(--fs-xs); color: var(--text-dim); }
.publication-status.published { color: var(--text); }
.publication-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.publication-list:empty { display: none; }
.publication-row { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; overflow-wrap: anywhere; }
.publication-row a { min-width: 0; flex: 1; }
.publication-time { font-size: var(--fs-xs); color: var(--text-dim); white-space: nowrap; }
.publication-nourl { color: var(--text-dim); }
.publication-row.deleted a { text-decoration: line-through; color: var(--text-dim); }
.publication-deleted-label { font-size: var(--fs-xs); color: var(--text-dim); white-space: nowrap; }
.publication-deleted-btn { flex: none; margin-left: auto; padding: 0 4px; border: 0; background: none; color: var(--text-dim); cursor: pointer; font: inherit; font-size: var(--fs-xs); white-space: nowrap; }
.publication-deleted-btn:hover { color: var(--text); }
.publication-remove-btn { flex: none; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--radius-ctl); background: none; color: var(--text-dim); cursor: pointer; font-size: var(--fs-md); }
.publication-remove-btn:hover { color: var(--text); background: var(--bg-elevated); }
@media (pointer: coarse) { .publication-remove-btn { width: 36px; height: 36px; } }

.gd-side .tag-chips:empty { display: none; }
.gd-side .tag-chips { margin-bottom: 8px; }
.gd-side .tag-chip { height: 24px; padding: 0 4px 0 8px; font-size: var(--fs-xs); background: transparent; }
.gd-side .tag-remove-btn { width: 20px; height: 20px; font-size: var(--fs-sm); }
.gd-side .tag-add-form { gap: 8px; margin: 0; }
.gd-side .tag-add-form input { flex: 1; min-width: 0; width: auto; height: var(--ctl-h); padding: 0 12px; border-radius: var(--radius-ctl); background: var(--bg); font: inherit; font-size: var(--fs-sm); }
.gd-side .tag-add-form button { width: var(--ctl-h); height: var(--ctl-h); border-radius: var(--radius-ctl); background: var(--bg-elevated); font-size: var(--fs-md); }

.gd-same { margin-top: auto; display: flex; flex-direction: column; gap: 8px; }
.gd-same + .gd-folds { margin-top: 0; }
.gd-same-head { display: flex; align-items: center; gap: 8px; }
.gd-same-head .kv-k { flex: 1; min-width: 0; }
.gd-same-compare {
  flex: none;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-ctl);
  display: inline-flex;
  align-items: center;
  font-size: var(--fs-xs);
  color: var(--text);
  white-space: nowrap;
}
.gd-same-compare:hover { text-decoration: none; background: var(--bg-elevated); }
@media (pointer: coarse) { .gd-same-compare { height: var(--ctl-h); } }
.gd-same-strip { display: flex; flex-wrap: wrap; gap: 8px; }
.gd-same-thumb { display: block; width: 72px; aspect-ratio: 8 / 9; border-radius: var(--radius-ctl); overflow: hidden; background: var(--checker); }
.gd-same-thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
/* 白い絵でも輪が絵に溶けないよう、地の色の隙間を挟む */
.gd-same-thumb[aria-current="true"] { box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--text); }

.gd-folds { margin-top: auto; }
.gd-side details.gd-fold { margin: 0; padding: 0; background: none; border: 0; border-top: 1px solid var(--border); border-radius: 0; }
.gd-folds details.gd-fold:last-child { border-bottom: 1px solid var(--border); }
.gd-side details.gd-fold > summary { padding: 12px 0; min-height: var(--ctl-h); box-sizing: border-box; color: var(--text-dim); font-weight: 400; }
.gd-side details.gd-fold > summary:hover { color: var(--text); }
.gd-side details.gd-fold > .section-body { margin: 0 0 14px; }
.gd-fold-head { margin: 12px 0 4px; font-size: var(--fs-sm); font-weight: 600; }
.gd-fold .section-sub { margin-top: 8px; }
.gd-fold .section-sub > summary { font-size: var(--fs-xs); }
.gd-fold details.section { margin: 8px 0 0; padding: 0; background: none; border: 0; }
.gd-fold details.section > summary { font-size: var(--fs-xs); font-weight: 400; color: var(--text-dim); }
.gd-fold pre { overflow-x: auto; font-size: var(--fs-xs); }
.gd-fold .kv-table td { font-size: var(--fs-sm); overflow-wrap: anywhere; }

@media (min-width: 1100px) {
  .gd { display: flex; height: calc(100vh - var(--nav-h)); overflow: hidden; }
  .gd-image { flex: 1; min-height: 0; padding: 24px; }
  .gd-hero { flex: 1; min-height: 0; align-items: center; }
  .gd-hero img { max-height: 100%; object-fit: contain; }
  .gd-side { width: 440px; flex: none; overflow-y: auto; border-left: 1px solid var(--border); padding: 20px 24px; }
  /* compare バー表示中はバーの分だけ縮め、ページ全体をスクロールさせない */
  body:has(#compare-bar:not(.hidden)) .gd { height: calc(100vh - var(--nav-h) - var(--compare-bar-h)); }
}

.dial-label { font-size: 0.8rem; color: var(--text-dim); margin-right: 0.2rem; }
.dof-tools { display: flex; align-items: center; gap: 0.5rem; flex-basis: 100%; font-size: 0.8rem; color: var(--text-dim); }
.dof-f-row { display: flex; align-items: center; gap: 0.4rem; }
/* The guide circle sits in a clip box so it never draws outside the picture. */
.dof-guide-clip { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.dof-guide-circle {
  position: absolute; box-sizing: border-box; border: 1px solid rgba(255, 255, 255, 0.9); border-radius: 50%;
  background: rgba(255, 255, 255, 0.06); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(0, 0, 0, 0.55);
  pointer-events: none;
}
/* White ring with a dark halo so the marker reads on both light and dark pictures. */
.dof-focus-marker {
  position: absolute;
  width: 18px;
  height: 18px;
  margin: -9px 0 0 -9px;
  box-sizing: border-box;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.75), inset 0 0 0 1.5px rgba(0, 0, 0, 0.75);
  pointer-events: none;
}
.dof-focus-marker::before, .dof-focus-marker::after { content: ""; position: absolute; background: #fff; box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.75); }
.dof-focus-marker::before { left: 50%; top: -5px; bottom: -5px; width: 1px; margin-left: -0.5px; }
.dof-focus-marker::after { top: 50%; left: -5px; right: -5px; height: 1px; margin-top: -0.5px; }

.backdrop-picker {
  flex-basis: 100%;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(4.5rem, 1fr));
  gap: 0.4rem;
}
.backdrop-picker > .dial-label { grid-column: 1 / -1; }
.backdrop-option {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.25rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  cursor: pointer;
  text-align: center;
}
.backdrop-option input[type="radio"] { position: absolute; opacity: 0; pointer-events: none; }
.backdrop-option:hover { border-color: var(--accent); }
.backdrop-option:has(input:checked) {
  border-color: var(--accent);
  box-shadow: inset 0 0 0 1px var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, transparent);
}
.backdrop-option:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
.backdrop-option:has(input:checked) .backdrop-option-label { color: var(--text); }
.backdrop-option-plain { grid-column: span 2; align-self: start; justify-content: center; padding: 0.45rem 0.25rem; }
.backdrop-option-plain[data-backdrop-value="transparent"] { grid-column: 1 / span 2; }
.backdrop-thumb { display: block; width: 100%; height: auto; aspect-ratio: 5 / 8; object-fit: cover; border-radius: 4px; }
.backdrop-option-label { font-size: 0.7rem; color: var(--text-dim); line-height: 1.25; }

.promote-profile-form { display: flex; align-items: center; gap: 0.5rem; margin-top: 0.6rem; }
.promote-profile-status { font-size: 0.8rem; color: var(--text-dim); }
.promote-profile-form input { flex: 1; min-width: 0; height: var(--ctl-h); padding: 0 12px; border: 1px solid var(--border); border-radius: var(--radius-ctl); background: var(--bg); color: var(--text); font: inherit; font-size: var(--fs-sm); }
.promote-profile-form button { flex: none; height: var(--ctl-h); padding: 0 12px; border: 1px solid var(--border); border-radius: var(--radius-ctl); background: var(--bg-elevated); color: var(--text); font: inherit; font-size: var(--fs-sm); white-space: nowrap; cursor: pointer; }
.promote-profile-form button:hover { background: var(--raised); }

.request-status-list { list-style: none; margin: 0.6rem 0 0; padding: 0; font-size: 0.85rem; }
.request-status-queued { color: var(--link); }
.request-status-running { color: var(--neutral); }
.request-status-done { color: var(--good); }
.request-status-failed { color: var(--bad); }
.request-status-cancelled { color: var(--text-dim); }
.request-progress { color: var(--text-dim); margin-left: 0.4rem; font-variant-numeric: tabular-nums; }

.style-check-render-btn {
  background: var(--accent);
  color: var(--on-accent);
  border: none;
  border-radius: 6px;
  padding: 0.5rem 1rem;
  font-weight: 600;
  cursor: pointer;
}
.style-check-render-btn:disabled { opacity: 0.6; cursor: default; }
.style-check-title { margin: 0; font-size: 1.1rem; }
.style-check-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.sc-list { display: flex; flex-direction: column; gap: 0.5rem; margin-top: 0.75rem; }
.sc-row { display: grid; grid-template-columns: 10rem 9rem 12rem 1fr; gap: 0.75rem; align-items: start; padding: 0.6rem; background: var(--bg-elevated); border: 1px solid var(--border); border-radius: 6px; }
.sc-raw { color: var(--text-dim); font-size: 0.75em; }
.sc-name { display: flex; flex-direction: column; gap: 0.3rem; }
.sc-pin .card, .sc-result .card { width: 7.5rem; }
.sc-empty { color: var(--text-dim); font-size: 0.85rem; }
.sc-result { display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.8rem; }
.sc-actions { display: flex; gap: 0.4rem; flex-wrap: wrap; }
.sc-drift { font-size: 0.75rem; padding: 0.1rem 0.4rem; border-radius: 4px; border: 1px solid var(--border); width: fit-content; }
.sc-drift-match { color: var(--good); }
.sc-drift-drift { color: var(--bad); }
.sc-drift-unknown { color: var(--text-dim); }
.sc-sweep { margin: 0.5rem 0; font-size: 0.85rem; }
.sc-sweep pre { white-space: pre-wrap; margin: 0.2rem 0; }
.sc-diff { grid-column: 1 / -1; font-size: 0.8rem; }
.sc-diff pre { white-space: pre-wrap; margin: 0.2rem 0; }
.sc-row { cursor: pointer; }
.sc-viewer { position: fixed; inset: 0; z-index: 100; overflow: auto; background: var(--bg); padding: 0.75rem 1rem; --wb-pane-h: calc(100vh - 11rem); }
.sc-viewer[hidden], .sc-viewer [hidden] { display: none !important; }
.sc-viewer-actions { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-left: auto; }
.sc-matrix { margin-top: 1.25rem; }
.sc-matrix-title { margin: 0 0 0.4rem; font-size: 1rem; }
.sc-matrix-scroll { overflow-x: auto; }
.sc-matrix-table { border-collapse: separate; border-spacing: 0.4rem; }
.sc-matrix-table th { font-size: 0.8rem; font-weight: normal; text-align: left; vertical-align: top; }
.sc-matrix-table thead th .wb-pill { display: block; margin-top: 0.25rem; }
.sc-matrix-table tbody th { position: sticky; left: 0; background: var(--bg); padding-right: 0.4rem; vertical-align: middle; }
.sc-cell { width: 7.5rem; height: calc(7.5rem * 3 / 2); padding: 0; vertical-align: middle; text-align: center; background: var(--bg-elevated); border: 1px solid var(--border); border-radius: 6px; font-size: 0.8rem; }
.sc-wipe { position: relative; display: block; width: 7.5rem; aspect-ratio: var(--thumb-ar); overflow: hidden; border-radius: 6px; touch-action: pan-y; --sc-wipe: 50%; }
.sc-wipe:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.sc-wipe-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; pointer-events: none; user-select: none; }
.sc-wipe-pin { clip-path: inset(0 calc(100% - var(--sc-wipe)) 0 0); }
.sc-wipe-bar { position: absolute; top: 0; bottom: 0; left: var(--sc-wipe); width: 2px; margin-left: -1px; background: var(--text); opacity: 0.8; pointer-events: none; }
.sc-wipe-rating { position: absolute; right: 0.25rem; bottom: 0.25rem; padding: 0 0.3rem; border-radius: 4px; background: var(--bg); font-size: 0.7rem; line-height: 1.3; }
.sc-wipe-rating-bad { color: var(--bad); }
.sc-wipe-rating-neutral { color: var(--neutral); }
.sc-wipe-rating-good { color: var(--good); }
.sc-cell-bad { border-color: var(--bad); }
.sc-wipe-tag { position: absolute; left: 0.25rem; bottom: 0.25rem; padding: 0 0.3rem; border-radius: 4px; background: var(--bg); color: var(--text-dim); font-size: 0.7rem; line-height: 1.3; }
@media (max-width: 800px) { .sc-row { grid-template-columns: 1fr 1fr; } }


.hidden { display: none !important; }

.compare-cols-picker { display: flex; align-items: center; gap: 0.4rem; margin-bottom: 0.75rem; font-size: 0.8rem; color: var(--text-dim); }
.compare-cols-picker select {
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 6px;
  padding: 0.25rem 0.4rem;
  font-size: 0.8rem;
}
/* auto-fill で列幅を全行共通に（flex-wrap だと折り返し後の行だけ伸びる）。列数指定時は
   initCompareCols が grid-template-columns をインラインで上書きする */
.compare-columns { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 320px)); gap: 1rem; }

.compare-table-wrap { overflow: auto; max-height: 80vh; margin-top: 1.25rem; }
.compare-table { border-collapse: collapse; width: 100%; min-width: 480px; }
.compare-table th, .compare-table td {
  padding: 0.4rem 0.7rem;
  border-bottom: 1px solid var(--border);
  font-size: 0.85rem;
  text-align: left;
  vertical-align: top;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: normal;
}
.compare-table th { color: var(--text-dim); font-weight: 600; white-space: nowrap; }
.compare-table td:first-child { color: var(--text-dim); white-space: nowrap; }
/* 固定ヘッダ行・固定ラベル列。不透明背景がないとスクロール下のセルが透ける */
.compare-table thead th { position: sticky; top: 0; z-index: 2; background: var(--bg); box-shadow: inset 0 -1px 0 var(--border); }
.compare-table tbody td:first-child { position: sticky; left: 0; z-index: 1; background: var(--bg); box-shadow: inset -1px 0 0 var(--border); }
.compare-table thead th:first-child { left: 0; z-index: 3; }
#compare-main-wrap:not(.show-same) .compare-table tr.compare-same { display: none; }
.compare-change td { background: var(--bg-elevated); }
.compare-change td:first-child { color: var(--text); background: var(--bg-elevated); }
.compare-table .tok-del { background: rgba(212, 105, 95, 0.3); text-decoration: line-through; border-radius: 2px; }
.compare-table .tok-add { background: rgba(95, 191, 123, 0.3); border-radius: 2px; }
.cmp-patch + .cmp-patch { margin-top: 0.35rem; }
.cmp-patch-part { font-weight: 600; }
.cmp-patch-reason { color: var(--text-dim); font-size: 0.75rem; }
.compare-same-bar { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; align-items: center; margin-top: 0.75rem; font-size: 0.8rem; color: var(--text-dim); }
.compare-same-items { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; gap: 0.25rem 0.6rem; align-items: baseline; }
.compare-same-chip { font-family: ui-monospace, monospace; font-size: 0.75rem; white-space: nowrap; }
.compare-same-bar label { display: inline-flex; align-items: center; gap: 0.3rem; cursor: pointer; }
.compare-prompts { margin-top: 1rem; }
.compare-prompts summary { cursor: pointer; font-size: 0.85rem; color: var(--text-dim); }
.compare-table td.diff {
  border-left: 3px solid var(--neutral);
  background: rgba(184, 171, 95, 0.07);
}
.compare-table .tok-uniq { background: rgba(95, 191, 123, 0.3); border-radius: 2px; }
.compare-table .tok-partial { background: rgba(184, 171, 95, 0.35); border-radius: 2px; }
.compare-legend { font-size: 0.75rem; color: var(--text-dim); margin: 0.75rem 0 0.25rem; }
/* Experiment Detail の Compare セクション（Run を列にした Compare 表、docs/ui-experiment.md「Experiment View」） */
.exp-compare { margin-bottom: 1.5rem; }
.exp-matrix-scroll { overflow-x: auto; }
.exp-matrix { border-collapse: separate; border-spacing: 0.5rem; }
.exp-matrix th { font-weight: 600; text-align: left; vertical-align: top; white-space: nowrap; }
.exp-matrix-seed { font-family: ui-monospace, monospace; color: var(--text-dim); font-size: 0.8rem; }
.exp-matrix-cell { width: 180px; min-width: 180px; vertical-align: top; }
.exp-matrix-empty .card { border-style: dashed; border-color: var(--border); background: transparent; }
.exp-matrix-empty .exp-matrix-wait { display: flex; align-items: center; justify-content: center; aspect-ratio: var(--thumb-ar); color: var(--text-dim); }
.exp-matrix-empty .exp-matrix-wait-row { height: var(--card-row-h); }
.exp-compare-seeds { display: flex; flex-wrap: wrap; gap: 0.4rem 0.75rem; align-items: baseline; font-size: 0.85rem; color: var(--text-dim); }
.exp-compare-seed { font-family: ui-monospace, monospace; }
.exp-compare-seed.current { color: var(--text); }
.compare-col-label, .compare-head-label { font-weight: 600; margin-bottom: 0.25rem; }
.compare-head-pending { color: var(--text-dim); font-weight: 400; }
.compare-placeholder {
  display: flex; align-items: center; justify-content: center; aspect-ratio: 1; color: var(--text-dim);
  border: 1px dashed var(--border); border-radius: 6px;
}
.compare-legend .tok-uniq, .compare-legend .tok-partial { padding: 0 0.25rem; }

.empty-state { color: var(--text-dim); padding: 2rem 0; }
.bookmark-section { margin-bottom: 2rem; }

.status-badge {
  display: inline-block;
  border-radius: 4px;
  padding: 0.05rem 0.4rem;
  font-size: 0.7rem;
  font-weight: 600;
  white-space: nowrap;
  background: color-mix(in srgb, var(--neutral) 22%, transparent);
  color: var(--neutral);
}
.status-badge[data-value="active"] { background: color-mix(in srgb, var(--link) 22%, transparent); color: var(--link); }
.status-badge[data-value="stabilized"] { background: color-mix(in srgb, var(--good) 22%, transparent); color: var(--good); }
.status-badge[data-value="promoted"] { background: color-mix(in srgb, var(--good) 22%, transparent); color: var(--good); }
.status-badge[data-value="abandoned"] { background: color-mix(in srgb, var(--text-dim) 22%, transparent); color: var(--text-dim); }
.status-badge[data-value="pass"] { background: color-mix(in srgb, var(--good) 22%, transparent); color: var(--good); }
.status-badge[data-value="fail"] { background: color-mix(in srgb, var(--bad) 22%, transparent); color: var(--bad); }
.status-badge[data-value="proposed"] { background: color-mix(in srgb, var(--neutral) 22%, transparent); color: var(--neutral); }
.status-badge[data-value="applied"] { background: color-mix(in srgb, var(--good) 22%, transparent); color: var(--good); }
.status-badge[data-value="rejected"] { background: color-mix(in srgb, var(--bad) 22%, transparent); color: var(--bad); }

.exp-short-id { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.85rem; color: var(--text-dim); }
.exp-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.82rem; }

.exp-status-row { margin: 0.5rem 0 1rem; }
.exp-status-select {
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 6px;
  padding: 0.25rem 0.5rem;
  font-size: 0.85rem;
}

.exp-run {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.8rem 1rem;
  margin-bottom: 0.9rem;
  background: var(--bg-elevated);
}
.exp-run-head { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.5rem; }
.exp-run-index { font-weight: 600; }
.exp-run-objective { color: var(--text-dim); font-size: 0.85rem; }

.exp-delta { font-size: 0.8rem; margin-bottom: 0.5rem; }
.exp-delta-label { color: var(--text-dim); margin-bottom: 0.2rem; }
.exp-delta-line { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.exp-delta-path { color: var(--text-dim); }
.exp-delta-added { color: var(--good); }
.exp-delta-removed { color: var(--bad); }
.exp-delta-changed { color: var(--link); }
.exp-delta-kept { color: var(--text-dim); }
.exp-delta-reason { color: var(--text-dim); font-style: italic; }
.exp-delta-empty { color: var(--text-dim); font-style: italic; }

.exp-run-thumb { display: flex; align-items: center; gap: 0.6rem; margin: 0.6rem 0; }
.exp-run-thumb .card { width: 7.5rem; }
.exp-run-thumb > a img { width: 84px; height: 84px; object-fit: cover; border-radius: 6px; background: var(--checker); }
.exp-run-request-link { font-size: 0.82rem; }

.exp-base-generation { display: inline-flex; align-items: center; gap: 0.5rem; }
.exp-base-generation-thumb { width: 40px; height: 40px; object-fit: cover; border-radius: 4px; background: var(--checker); }

.exp-evaluation, .exp-decision { margin-top: 0.6rem; font-size: 0.85rem; }
.exp-evaluation-head, .exp-decision-head { display: flex; align-items: center; gap: 0.4rem; font-weight: 600; margin-bottom: 0.3rem; }
.exp-aspects { margin-bottom: 0.3rem; }
.exp-notes { margin: 0.2rem 0; padding-left: 1.2rem; color: var(--text-dim); }
.exp-decision-action {
  display: inline-block;
  border-radius: 4px;
  padding: 0.05rem 0.4rem;
  font-size: 0.7rem;
  font-weight: 600;
  background: var(--bg);
  border: 1px solid var(--border);
  color: var(--text);
}
.exp-decision-reason { color: var(--text-dim); margin: 0.2rem 0; }

.exp-promotion {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.8rem 1rem;
  margin-bottom: 0.9rem;
  background: var(--bg-elevated);
}
.exp-promotion-head { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.4rem; }
.exp-promotion-target { font-weight: 600; }
.exp-promotion-meta { color: var(--text-dim); font-size: 0.78rem; }

.exp-run-ab-link { margin-left: 0.6rem; font-size: 0.8rem; }

.exp-ab-pairs, .exp-ab-ratings { margin-top: 0.6rem; margin-bottom: 1.5rem; }
.exp-ab-pairs th, .exp-ab-ratings th {
  text-align: left;
  padding: 0.2rem 0.8rem 0.2rem 0;
  font-size: 0.78rem;
  color: var(--text-dim);
  font-weight: 600;
}
.exp-ab-pairs td, .exp-ab-ratings td { padding: 0.2rem 0.8rem 0.2rem 0; font-size: 0.85rem; }

.ab-warning { color: var(--bad); font-weight: 600; }
.ab-subtitle { color: var(--text-dim); }
.ab-progress { font-weight: 600; }
.ab-seed { color: var(--text-dim); font-size: 0.85rem; margin-bottom: 0.5rem; }
.ab-hint { color: var(--text-dim); font-size: 0.78rem; margin-top: 0.75rem; text-align: center; }
.ab-done { font-weight: 600; }

.ab-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}
.ab-side {
  position: relative;
  display: block;
}
.ab-side img {
  display: block;
  width: 100%;
  height: auto;
  max-height: calc(100vh - 12rem);
  object-fit: contain;
  background: var(--checker);
  border: 1px solid var(--border);
  border-radius: 8px;
}
.ab-side-label {
  position: absolute;
  top: 0.5rem;
  left: 0.5rem;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0.1rem 0.5rem;
  font-weight: 600;
  font-size: 0.85rem;
}

.ab-votes {
  display: flex;
  justify-content: center;
  gap: 1rem;
  margin-top: 1.25rem;
}
.ab-vote {
  background: var(--bg-elevated);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 1.1rem;
  padding: 0.7rem 2rem;
  font-weight: 600;
  cursor: pointer;
}
.ab-vote:hover:not(:disabled) { border-color: var(--accent); color: var(--accent); }
.ab-vote:disabled { opacity: 0.5; cursor: default; }

.ab-reveal {
  margin-top: 1.25rem;
  text-align: center;
}
.ab-reveal-line { color: var(--text); font-size: 0.9rem; margin-bottom: 0.75rem; }
.ab-next {
  background: var(--accent);
  color: var(--on-accent);
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  padding: 0.6rem 2.2rem;
  font-weight: 600;
  cursor: pointer;
}

.exp-facts { margin-bottom: 0.4rem; }
.exp-facts th { text-align: left; padding: 0.2rem 0.8rem 0.2rem 0; font-size: 0.78rem; color: var(--text-dim); font-weight: 600; }
.exp-facts td { padding: 0.2rem 0.8rem 0.2rem 0; font-size: 0.85rem; }
.exp-facts-diff { background: color-mix(in srgb, var(--link) 18%, transparent); }
.exp-facts-legend { color: var(--text-dim); font-size: 0.78rem; margin-bottom: 1rem; }
.exp-facts-patches td { color: var(--text-dim); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.8rem; }

/* ---- 枠エディタ (/frame/:shortId, docs/ui-workbench.md「枠」) ---- */
.fr [hidden] { display: none !important; }
.fr { padding: 0.8rem 1rem 2rem; max-width: 100%; box-sizing: border-box; }
.fr-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.4rem 1rem; margin-bottom: 0.6rem; }
.fr-head h1 { margin: 0; font-size: 1.2rem; }
.fr-body { display: grid; grid-template-columns: minmax(0, 1fr) 20rem; gap: 1rem; align-items: start; }
@media (max-width: 860px) { .fr-body { grid-template-columns: minmax(0, 1fr); } }
.fr-stage { min-width: 0; overflow: hidden; background: var(--bg-elevated); border: 1px solid var(--border); border-radius: 6px; padding: 0.5rem; display: flex; flex-direction: column; align-items: center; }
.fr-canvas { display: block; max-width: 100%; touch-action: none; user-select: none; -webkit-user-select: none; }
.fr-panel { min-width: 0; display: flex; flex-direction: column; gap: 0.8rem; }
.fr-section h2 { margin: 0 0 0.35rem; font-size: 0.85rem; color: var(--text-dim); font-weight: 600; }
.fr-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.6rem; margin: 0.35rem 0; font-size: 0.85rem; }
.fr-row input[type=range] { flex: 1 1 8rem; min-width: 0; }
.fr-side-label { width: 1.5rem; }
.fr-backdrops { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.fr-backdrop { font: inherit; font-size: 0.75rem; display: flex; flex-direction: column; align-items: center; gap: 0.2rem; padding: 0.3rem; min-width: 3.4rem; border-radius: 6px; border: 1px solid var(--border); background: var(--bg-elevated); color: var(--text); cursor: pointer; }
.fr-backdrop img { display: block; object-fit: cover; border-radius: 3px; }
.fr-backdrop-on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.fr-note { margin: 0.3rem 0; font-size: 0.8rem; color: var(--text-dim); }
.fr-over { color: var(--bad); }
.fr-submit { width: 100%; }

/* ---- ワークベンチ (/work, docs/ui-workbench.md「Workbench」) と フチ / ボケの共通部品 ---- */
.wb [hidden], .outline-editor [hidden], .dof-viewfinder [hidden] { display: none !important; }
.wb-pill {
  font: inherit;
  font-size: 0.85rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  min-height: 2.25rem;
  padding: 0.3rem 0.8rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text);
  cursor: pointer;
  text-decoration: none;
}
.wb-pill:hover:not(:disabled) { border-color: var(--accent); text-decoration: none; }
.wb-pill:disabled { opacity: 0.4; cursor: default; }
.wb-pill-on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.wb-radio-pill { position: relative; display: inline-flex; }
.wb-radio-pill input { position: absolute; opacity: 0; pointer-events: none; }
.wb-radio-pill span {
  display: inline-flex; align-items: center; min-height: 2.25rem; padding: 0.3rem 0.8rem;
  border-radius: 999px; border: 1px solid var(--border); background: var(--bg-elevated); cursor: pointer; font-size: 0.85rem;
}
.wb-radio-pill input:checked + span { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.wb-radio-pill input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: 2px; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.icon-btn {
  flex: none; width: 1.75rem; height: 1.75rem; display: inline-flex; align-items: center; justify-content: center; padding: 0;
  border: 1px solid var(--border); border-radius: 6px; background: var(--bg-elevated); color: var(--text); cursor: pointer;
}
.icon-btn:disabled { opacity: 0.35; cursor: default; }

.compass { display: grid; grid-template-columns: repeat(3, 2.75rem); gap: 0.35rem; }
.compass-btn { width: 2.75rem; height: 2.75rem; min-height: 0; padding: 0; border-radius: 8px; font-family: ui-monospace, monospace; font-size: 0.75rem; }
.compass-centre { display: flex; align-items: center; justify-content: center; font-size: 0.7rem; color: var(--text-dim); }
.outline-stroke .compass { grid-template-columns: repeat(3, 2.25rem); gap: 0.25rem; }
.outline-stroke .compass-btn { width: 2.25rem; height: 2.25rem; }

.outline-editor { display: flex; flex-direction: column; gap: 0.5rem; }
.outline-actions { display: flex; gap: 0.4rem; }
.outline-actions .wb-pill { flex: 1 1 0; }
.outline-stroke { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; font-size: 0.85rem; color: var(--text-dim); }
.outline-stroke-compass { flex-basis: 100%; }
.dof-scope { display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.9rem; margin: 0.3rem 0; padding: 0; border: 0; font-size: 0.85rem; }
.dof-scope legend { float: left; padding: 0; margin-right: 0.5rem; color: var(--text-dim); }
.dof-viewfinder, .ref-pose-follow { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; margin: 0.3rem 0; font-size: 0.85rem; }

.work-filters { display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 1rem; }
.work-filter-group { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.work-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 0.9rem; }
.work-grid .card-extra { justify-content: space-between; }
.work-source {
  display: flex; flex-direction: column; gap: 0.35rem; padding: 0.5rem; border-radius: 10px;
  border: 1px solid var(--border); background: var(--bg-elevated); color: var(--text);
}
.work-source:hover { border-color: var(--accent); text-decoration: none; }
.work-source img { width: 100%; aspect-ratio: 2 / 3; object-fit: contain; border-radius: 6px; background: #000; }
.photo-lead { color: var(--text-dim); margin: 0 0 1rem; }
.photo-upload { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; margin-bottom: 1.2rem; }
.photo-upload-status { color: var(--text-dim); font-size: 0.85rem; }
.photo-grid .work-source img { aspect-ratio: 4 / 3; object-fit: cover; }
.photo-name { color: var(--text-dim); font-size: 0.75rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ref-preview img { max-width: 100%; max-height: 24rem; object-fit: contain; align-self: flex-start; border-radius: 6px; }
.ref-chip-dim { opacity: 0.55; border-style: dashed; }
.ref-chip-score { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.7rem; }
.ref-chip:disabled { opacity: 0.25; }
.ref-render-tile { aspect-ratio: 1; display: flex; align-items: center; justify-content: center; color: var(--text-dim); border: 1px dashed var(--border); border-radius: 6px; }
.ref-render-meta { display: block; overflow-wrap: anywhere; }
.reference-preview { max-width: 160px; max-height: 160px; object-fit: contain; border-radius: 4px; }
.reference-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.5rem; }
.work-source-meta { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
.work-source-id { font-family: ui-monospace, monospace; font-weight: 600; }
.work-state { font-size: 0.75rem; padding: 0.05rem 0.5rem; border-radius: 999px; border: 1px solid var(--border); color: var(--text-dim); }
.work-state-done { border-color: var(--good); color: var(--good); }
.work-source-recipe { font-size: 0.75rem; color: var(--text-dim); font-family: ui-monospace, monospace; }
.work-pager { display: flex; gap: 0.5rem; margin-top: 1.25rem; }

.wb { display: flex; flex-direction: column; gap: 0.6rem; }
.wb-head { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; }
.wb-back { font-size: 0.85rem; }
.wb-steps-nav { flex: 1 1 24rem; min-width: 0; overflow-x: auto; }
.wb-steps { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; gap: 0.25rem; }
.wb-steps li { display: flex; align-items: center; gap: 0.25rem; flex: none; }
.wb-step-sep { color: var(--text-dim); font-size: 0.8rem; }
.wb-step {
  font: inherit; display: flex; flex-direction: column; align-items: flex-start; padding: 0.15rem 0.6rem; min-height: 2.25rem;
  border-radius: 8px; border: 1px solid var(--border); background: transparent; color: var(--text); cursor: pointer;
}
.wb-step:disabled { cursor: default; opacity: 0.5; }
.wb-step-label { font-size: 0.78rem; }
.wb-step-kind { font-size: 0.68rem; opacity: 0.75; }
.wb-steps-fixed .wb-step { width: 7rem; min-height: 2rem; align-items: center; justify-content: center; }
.wb-steps-fixed .wb-step-label { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wb-step-on { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
.wb-step-open:not(.wb-step-on) { border-style: dashed; }

.wb-main { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: flex-start; }
.wb-compare { flex: 999 1 35rem; min-width: 0; display: flex; flex-direction: column; gap: 0.5rem; }
.wb-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
.wb-fig { margin: 0; display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
.wb-cap { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.25rem 0.5rem; min-height: 2.25rem; font-size: 0.78rem; color: var(--text-dim); }
.wb-cap-actions { display: flex; align-items: center; gap: 0.4rem; margin-left: auto; }
.wb-cap-link { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--text-dim); text-decoration: none; }
.wb-cap-link:hover { color: var(--accent); }
.wb-pane {
  position: relative; width: 100%; height: var(--wb-pane-h, calc(100vh - 18rem)); min-height: 14rem; border-radius: 8px;
  border: 1px solid var(--border); background: var(--bg-elevated); overflow: hidden; user-select: none;
  display: flex; align-items: center; justify-content: center;
}
.wb-pane img, .wb-tile-pane img { width: 100%; height: 100%; object-fit: contain; display: block; -webkit-user-drag: none; }
.wb-checker { background: var(--checker); }
.wb-pane-active { cursor: crosshair; touch-action: none; }
.wb-empty, .wb-pending-note { padding: 1.5rem; text-align: center; font-size: 0.9rem; color: var(--text-dim); }
.wb-overlay { position: absolute; pointer-events: none; }
.wb-card-clip { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.wb-card { position: absolute; overflow: hidden; outline: 1px dashed rgba(255, 0, 140, 0.85); }
.wb-card img { position: absolute; max-width: none; }
.wb-photo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 0.35rem; max-height: 14rem; overflow-y: auto; }
.wb-photo { padding: 0; border: 2px solid transparent; border-radius: 6px; background: none; cursor: pointer; aspect-ratio: 1; overflow: hidden; }
.wb-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
.wb-photo-on { border-color: var(--accent, #c084fc); }
.wb-cross-x { position: absolute; top: 0; bottom: 0; width: 0; border-left: 1px solid rgba(255, 0, 140, 0.85); }
.wb-cross-y { position: absolute; left: 0; right: 0; height: 0; border-top: 1px solid rgba(255, 0, 140, 0.85); }
.wb-loupe {
  position: absolute; box-sizing: border-box; overflow: hidden; border-radius: 12px;
  border: 1.5px solid var(--border); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
  background-repeat: no-repeat; pointer-events: none;
}
.wb-loupe-pixel { image-rendering: pixelated; }
.wb-loupe-cross { position: absolute; inset: 0; }
.wb-loupe-canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.wb-loupe-cross::before { content: ''; position: absolute; top: 0; bottom: 0; left: 50%; border-left: 1px solid rgba(255, 0, 140, 0.85); }
.wb-loupe-cross::after { content: ''; position: absolute; left: 0; right: 0; top: 50%; border-top: 1px solid rgba(255, 0, 140, 0.85); }
.wb-focus { z-index: 1; }
.wb-trail-preview { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; }
.wb-trail-guide { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; z-index: 1; }
.wb-trail-guide polyline { fill: none; stroke-width: 2; stroke-dasharray: 6 4; stroke-linecap: round; filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.8)); }
.wb-trail-pt {
  position: absolute; z-index: 2; width: 20px; height: 20px; margin: -10px 0 0 -10px; box-sizing: border-box; border-radius: 50%;
  border: 2px solid #fff; background: #ffb347; color: var(--on-accent); font-size: 11px; font-weight: 700; line-height: 16px; text-align: center;
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.75); pointer-events: none;
}
.wb-trail-pt-back { background: #6fa8fd; }
.wb-trail-templates { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.wb-trail-template {
  display: flex; flex-direction: column; align-items: center; gap: 0.15rem; padding: 0.25rem; font: inherit; font-size: 0.75rem;
  border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text-dim); cursor: pointer;
}
.wb-trail-template:hover { border-color: var(--accent); }
.wb-trail-template-on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); color: var(--text); }
.wb-trail-template canvas { width: 40px; height: 60px; display: block; }
.wb-trail-fronts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.4rem; }
.wb-trail-front { display: flex; align-items: center; gap: 0.4rem; }
.wb-trail-front .wb-pill { min-width: 3rem; }
.wb-trail-no { font-weight: 700; font-size: 0.8rem; color: var(--text-dim); min-width: 1em; }

.wb-all { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 0.5rem; }
.wb-tile {
  margin: 0; font: inherit; text-align: left; display: flex; flex-direction: column; gap: 0.25rem; padding: 0.35rem;
  border-radius: 10px; border: 1px solid var(--border); background: var(--bg-elevated); color: var(--text); cursor: pointer;
}
.wb-tile-input { outline: 2px solid var(--text-dim); cursor: default; }
.wb-tile-on { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
.wb-tile-pane { position: relative; width: 100%; aspect-ratio: 4 / 5; border-radius: 6px; overflow: hidden; display: flex; align-items: center; justify-content: center; }
.wb-tile-cap { font-size: 0.75rem; }
.wb-meta { color: var(--text-dim); font-size: 0.75rem; }

.wb-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.wb-strip { display: flex; gap: 0.25rem; overflow-x: auto; flex: 1 1 14rem; min-width: 0; padding: 0.15rem; }
/* 候補の帯は共通カード（compact）を横に並べる。サムネイルは高さを詰める。 */
.wb-strip .card { flex: none; width: 6.5rem; }
.wb-strip .card .thumb-link { aspect-ratio: auto; height: 4.5rem; }
.wb-strip .wb-mini-on { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
.wb-mini-pending { position: relative; min-height: 4.5rem; padding: 0; cursor: pointer; color: inherit; font: inherit; }
.wb-mini-adopted { position: absolute; z-index: 2; top: 2px; right: 2px; width: 10px; height: 10px; border-radius: 50%; background: var(--accent); border: 2px solid var(--bg); }
.wb-mini-running { position: absolute; inset: 0; z-index: 3; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, 0.6); font-size: 0.8rem; color: var(--neutral); }
.wb-adopt {
  font: inherit; font-size: 0.9rem; font-weight: 700; min-height: 2.5rem; padding: 0 1rem; border: 0; border-radius: 10px;
  background: var(--accent); color: var(--on-accent); cursor: pointer;
}
.wb-adopt:disabled { background: var(--border); color: var(--text-dim); cursor: not-allowed; }
.wb-done { margin: 0; padding: 0.5rem 0.8rem; border-radius: 8px; background: color-mix(in srgb, var(--link) 15%, transparent); font-size: 0.85rem; }

.wb-panel {
  flex: 1 1 18rem; min-width: 0; max-width: 380px; height: calc(100dvh - var(--wb-panel-top, 6rem) - 1.5rem); overflow: hidden;
  background: var(--bg-elevated); border: 1px solid var(--border); border-radius: 12px;
  display: flex; flex-direction: column;
}
.wb-panel-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 0.8rem; display: flex; flex-direction: column; gap: 0.8rem; }
/* The run button stays on the panel's bottom edge whichever phase scrolls above it. */
.wb-panel-foot {
  flex: none; position: sticky; bottom: 0; padding: 0.6rem 0.8rem; border-top: 1px solid var(--border);
  background: var(--bg-elevated); border-radius: 0 0 12px 12px; display: flex; flex-direction: column; gap: 0.5rem;
}
.wb-panel-title { margin: 0 0 0.15rem; font-size: 1.1rem; }
.wb-note { margin: 0; font-size: 0.8rem; color: var(--text-dim); }
.wb-unavailable { padding: 0.7rem; border-radius: 8px; background: rgba(184, 171, 95, 0.15); color: var(--text); font-size: 0.85rem; }
.wb-error { margin: 0; color: var(--bad); font-size: 0.85rem; }
.wb-form, .wb-form > [data-wb-form-body] { display: flex; flex-direction: column; gap: 0.7rem; }
.wb-pills, .wb-words { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.wb-field { display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.85rem; color: var(--text-dim); }
.wb-field select, .wb-field input[type="text"] {
  font: inherit; font-size: 0.9rem; min-height: 2.4rem; padding: 0 0.6rem; border: 1px solid var(--border);
  border-radius: 8px; background: var(--bg); color: var(--text);
}
.wb-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.wb-inline-field { display: flex; align-items: center; gap: 0.4rem; margin-left: auto; font-size: 0.85rem; color: var(--text-dim); }
.wb-inline-field select { font: inherit; min-height: 2.4rem; padding: 0 0.5rem; border: 1px solid var(--border); border-radius: 8px; background: var(--bg); color: var(--text); }
.wb-acc { border: 1px solid var(--border); border-radius: 10px; }
.wb-acc > summary { cursor: pointer; min-height: 2.5rem; padding: 0.5rem 0.7rem; font-weight: 700; font-size: 0.9rem; display: flex; align-items: center; gap: 0.5rem; }
.wb-acc-sub { margin-left: auto; font-weight: 400; font-size: 0.75rem; color: var(--text-dim); font-family: ui-monospace, monospace; }
.wb-acc .outline-editor, .wb-acc-body { padding: 0 0.7rem 0.7rem; }
.wb-acc-body { display: flex; flex-direction: column; gap: 0.4rem; font-size: 0.85rem; }
.wb-run {
  font: inherit; font-size: 0.95rem; font-weight: 700; align-self: flex-end; min-width: 8rem; max-width: 100%; min-height: 3rem; padding: 0 1.2rem; border: 0; border-radius: 10px;
  background: var(--accent); color: var(--on-accent); cursor: pointer;
}
.wb-run:disabled { background: var(--border); color: var(--text-dim); cursor: not-allowed; }

@media (max-width: 900px) {
  .wb-main { flex-direction: column; align-items: stretch; }
  .wb-compare, .wb-panel { flex: none; max-width: none; width: 100%; }
  .wb-panel { height: auto; overflow: visible; }
  .wb-panel-body { overflow: visible; padding-bottom: 6rem; }
  /* Stacked under the compare panes, a sticky foot would only appear after scrolling past them. */
  .wb-panel-foot {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; border-radius: 0;
    padding: 0.6rem 1rem calc(0.6rem + env(safe-area-inset-bottom));
    box-shadow: 0 -4px 16px rgba(0, 0, 0, 0.25);
  }
  .wb-run { align-self: stretch; }
  .wb-pane { height: auto; aspect-ratio: 4 / 5; min-height: 0; }
}
@media (max-width: 600px) {
  .wb-pair { grid-template-columns: minmax(0, 1fr); }
}

/* リロール: 左に元絵、右に候補 2x2。デスクトップでは盤全体の高さを JS (fitBoard) がビューポート下端に合わせる。 */
.reroll-board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 0.5rem; height: calc(100vh - 12rem); min-height: 20rem; }
.reroll-original { grid-row: 1 / span 2; }
.reroll .wb-compare { flex: none; }
.reroll-tabs { margin-bottom: 0.5rem; }
.reroll-board .wb-fig { min-height: 0; }
.reroll-board .wb-cap { min-height: 2.25rem; }
.reroll-board .wb-cap-actions { flex-wrap: wrap; }
.reroll-board .wb-pane { flex: 1 1 0; height: auto; min-height: 0; }
.reroll-board .wb-rating .rate-btn { padding: 0 0.35rem; }
@media (max-width: 900px) {
  .reroll-board { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: none; height: auto; min-height: 0; }
  .reroll-original { grid-column: 1 / -1; grid-row: auto; }
  .reroll-board .wb-pane { flex: none; height: auto; aspect-ratio: 4 / 5; }
}

.stats-controls a { margin-right: 0.6rem; color: var(--text-dim); }
.stats-controls a[aria-current="true"] { color: var(--accent); font-weight: 600; }
.stats-sep { display: inline-block; width: 1.5rem; }
.stats-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1rem; }
.stats-table-wrap { overflow-x: auto; }
.stats-table { border-collapse: collapse; font-size: 0.85rem; }
.stats-table th, .stats-table td { padding: 0.25rem 0.75rem 0.25rem 0; border-bottom: 1px solid var(--border); text-align: left; }
.stats-table th { color: var(--text-dim); font-weight: 600; white-space: nowrap; }
.stats-table .num { text-align: right; font-variant-numeric: tabular-nums; }
.stats-chart { width: 100%; max-width: 640px; height: auto; display: block; }
.stats-chart-block { margin-bottom: 0.75rem; }
.stats-chart-block h3 { margin: 0.5rem 0 0.2rem; font-size: 0.95rem; }
.stats-axis { stroke: var(--border); stroke-width: 1; }
.stats-tick { fill: var(--text-dim); font-size: 10px; }
.stats-legend { display: flex; gap: 1rem; flex-wrap: wrap; font-size: 0.8rem; color: var(--text-dim); }
.stats-swatch { display: inline-block; width: 0.8rem; height: 0.25rem; margin-right: 0.3rem; vertical-align: middle; }
`;

export const appJs = `
(function () {
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  async function api(url, method, body) {
    const res = await fetch(url, {
      method: method || 'GET',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      let message = res.statusText;
      try {
        const data = await res.json();
        if (data && data.error && data.error.message) message = data.error.message;
      } catch (e) {}
      const err = new Error(message || ('request failed: ' + res.status));
      err.status = res.status;
      throw err;
    }
    if (res.status === 204) return null;
    const ct = res.headers.get('content-type') || '';
    return ct.indexOf('application/json') !== -1 ? res.json() : null;
  }

  // docs/ui.md「Telemetry」。posthog 未初期化時は no-op。呼び出し元の多くが capture 直後に
  // reload/遷移するため、バッチに乗せず即時 beacon で送る。
  function track(event, props) {
    try {
      if (window.posthog && typeof window.posthog.capture === 'function') {
        window.posthog.capture(event, props || {}, { transport: 'sendBeacon', send_instantly: true });
      }
    } catch (e) {}
  }
  function trackError(action, e, props) {
    track('ui.error', Object.assign({ action: action, message: e && e.message ? e.message : String(e), status: e && e.status ? e.status : null }, props || {}));
  }

  function flashCopied(btn, text) {
    const original = btn.textContent;
    btn.textContent = text || 'Copied';
    setTimeout(function () { btn.textContent = original; }, 900);
  }

  function copyText(text, btn, flashText) {
    try {
      navigator.clipboard.writeText(text).then(function () {
        flashCopied(btn, flashText);
      }).catch(function () {});
    } catch (e) {}
  }

  // 連続コピー時に前回のタイマーが ✓ を早く消さないよう、ボタンごとに保持する
  var copyIdTextTimers = new WeakMap();

  function initSafetyTagsMore() {
    document.addEventListener('click', function (ev) {
      const btn = ev.target.closest('.safety-tags-more');
      if (!btn) return;
      const rest = btn.parentElement.querySelector('.safety-tags-rest');
      if (rest) rest.hidden = false;
      btn.remove();
    });
  }

  function initCopyIdButtons() {
    document.addEventListener('click', function (ev) {
      const btn = ev.target.closest('.copy-id-btn');
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      const value = btn.getAttribute('data-copy-id');
      if (!value) return;
      if (!btn.classList.contains('copy-id-text')) {
        copyText(value, btn, '✓');
        return;
      }
      try {
        navigator.clipboard.writeText(value).then(function () {
          clearTimeout(copyIdTextTimers.get(btn));
          btn.classList.add('copied');
          copyIdTextTimers.set(btn, setTimeout(function () { btn.classList.remove('copied'); }, 900));
        }).catch(function () {});
      } catch (e) {}
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      const el = ev.target.closest ? ev.target.closest('span.copy-id-btn[role="button"]') : null;
      if (!el) return;
      ev.preventDefault();
      el.click();
    });
  }

  function initCompareCols() {
    const select = document.getElementById('compare-cols');
    const grid = document.querySelector('.compare-columns');
    if (!select || !grid) return;
    const STORE_KEY = 'chimera-compare-cols';
    function apply(value) {
      grid.style.gridTemplateColumns = value === 'auto' ? '' : 'repeat(' + value + ', minmax(0, 1fr))';
    }
    let stored = null;
    try { stored = localStorage.getItem(STORE_KEY); } catch (e) { /* localStorage unavailable */ }
    if (stored && select.querySelector('option[value="' + stored + '"]')) {
      select.value = stored;
      apply(stored);
    }
    select.addEventListener('change', function () {
      apply(select.value);
      try { localStorage.setItem(STORE_KEY, select.value); } catch (e) { /* localStorage unavailable */ }
    });
  }

  function initCompareSame() {
    const toggle = document.getElementById('compare-show-same');
    const wrap = document.getElementById('compare-main-wrap');
    if (!toggle || !wrap) return;
    const STORE_KEY = 'chimera-compare-show-same';
    function apply(show) {
      toggle.checked = show;
      wrap.classList.toggle('show-same', show);
    }
    let stored = null;
    try { stored = localStorage.getItem(STORE_KEY); } catch (e) { /* localStorage unavailable */ }
    apply(stored === '1');
    toggle.addEventListener('change', function () {
      apply(toggle.checked);
      try { localStorage.setItem(STORE_KEY, toggle.checked ? '1' : '0'); } catch (e) { /* localStorage unavailable */ }
    });
  }

  // data-generation-id が一致する全要素に反映する（同じ Generation の rating-group が複数あっても揃える）
  function applyRatingToGroups(id, rating) {
    qsa('.rating-group[data-generation-id="' + id + '"]').forEach(function (group) {
      group.setAttribute('data-current', rating || '');
      qsa('.rate-btn', group).forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-rating') === rating);
      });
    });
  }

  function initRating() {
    document.addEventListener('click', async function (ev) {
      const btn = ev.target.closest('.rate-btn');
      if (!btn) return;
      const group = btn.closest('.rating-group');
      const id = group.getAttribute('data-generation-id');
      const current = group.getAttribute('data-current') || '';
      const clicked = btn.getAttribute('data-rating');
      const next = current === clicked ? null : clicked;
      try {
        await api('/api/v1/generations/' + id + '/rating', 'PUT', { rating: next });
        applyRatingToGroups(id, next);
        document.dispatchEvent(new CustomEvent('chimera:rating', { detail: { id: id, rating: next } }));
        track('rating.set', { generation_id: id, rating: next, previous: current || null });
        markGalleryPendingBad(id, next === 'bad');
      } catch (e) {
        trackError('rating.set', e, { generation_id: id });
        alert('rating update failed: ' + e.message);
      }
    });
  }

  function initLoraTrain() {
    document.addEventListener('click', async function (ev) {
      const btn = ev.target.closest('.lora-train-btn');
      if (!btn) return;
      const id = btn.getAttribute('data-id');
      const pressed = btn.getAttribute('data-pressed') === 'true';
      const base = '/api/v1/generations/' + id + '/tags';
      try {
        if (pressed) await api(base + '/by-name/' + encodeURIComponent('lora:train'), 'DELETE');
        else await api(base, 'POST', { name: 'lora:train', created_by: 'human' });
        // 同じ元絵を指すボタンが複数あっても揃える（bookmark と同じ）
        qsa('.lora-train-btn[data-id="' + id + '"]').forEach(function (b) {
          b.setAttribute('data-pressed', pressed ? 'false' : 'true');
          b.setAttribute('aria-pressed', pressed ? 'false' : 'true');
        });
        const count = qs('.lora-train-count');
        if (count) {
          const list = await api('/api/v1/generations?tag=' + encodeURIComponent('lora:train') + '&limit=1');
          if (list) count.textContent = String(list.total);
        }
        await refreshTrainPlan();
        track('lora_train.toggle', { id: id, on: !pressed });
      } catch (e) {
        trackError('lora_train.toggle', e, { id: id });
        alert('lora:train update failed: ' + e.message);
      }
    });

    // 学習の Go: 選べるのは方式と epochs だけ。学習セット・親・名前はサーバーが今のタグから決める。
    async function refreshTrainPlan() {
      const box = qs('.gd-train-go');
      if (!box) return;
      const plan = await api('/api/v1/trains/plan');
      if (!plan) return;
      box.querySelector('.lora-train-diff').textContent = plan.parent ? '+' + plan.added + ' \u2212' + plan.removed : '';
      box.setAttribute('data-epochs-incremental', String(plan.default_epochs.incremental));
      box.setAttribute('data-epochs-scratch', String(plan.default_epochs.scratch));
      const mode = box.querySelector('.lora-go-mode');
      mode.querySelector('option[value="incremental"]').disabled = !plan.parent;
      mode.value = plan.default_mode;
      box.querySelector('.lora-go-epochs').value = String(plan.default_epochs[plan.default_mode]);
      box.querySelector('.lora-train-pending').textContent = plan.pending ? plan.pending.name : '';
      box.querySelector('.lora-go-btn').disabled = plan.total === 0 || plan.pending !== null;
    }

    document.addEventListener('change', function (ev) {
      const mode = ev.target.closest('.lora-go-mode');
      if (!mode) return;
      const box = mode.closest('.gd-train-go');
      box.querySelector('.lora-go-epochs').value = box.getAttribute('data-epochs-' + mode.value);
    });

    document.addEventListener('click', async function (ev) {
      const btn = ev.target.closest('.lora-go-btn');
      if (!btn) return;
      const box = btn.closest('.gd-train-go');
      const mode = box.querySelector('.lora-go-mode').value;
      const epochs = Number(box.querySelector('.lora-go-epochs').value);
      if (!confirm('学習を積む（' + mode + ', epochs ' + epochs + '）')) return;
      btn.disabled = true;
      try {
        const row = await api('/api/v1/trains', 'POST', { mode: mode, epochs: epochs, idempotency_key: 'gui:train:' + crypto.randomUUID() });
        track('lora_train.go', { mode: mode, epochs: epochs });
        btn.textContent = '積んだ';
        return row;
      } catch (e) {
        trackError('lora_train.go', e);
        alert('train failed: ' + e.message);
        btn.disabled = false;
      }
    });
  }

  function initBookmark() {
    document.addEventListener('click', async function (ev) {
      const btn = ev.target.closest('.bookmark-btn');
      if (!btn) return;
      const kind = btn.getAttribute('data-kind');
      const id = btn.getAttribute('data-id');
      const bookmarked = btn.getAttribute('data-bookmarked') === 'true';
      const method = bookmarked ? 'DELETE' : 'PUT';
      try {
        await api('/api/v1/' + kind + '/' + id + '/bookmark', method);
        // 同じ対象のボタンが複数あっても揃える（rating と同じ）
        qsa('.bookmark-btn[data-kind="' + kind + '"][data-id="' + id + '"]').forEach(function (b) {
          b.setAttribute('data-bookmarked', bookmarked ? 'false' : 'true');
        });
        document.dispatchEvent(new CustomEvent('chimera:bookmark', { detail: { kind: kind, id: id, bookmarked: !bookmarked } }));
        track('bookmark.toggle', { kind: kind, id: id, bookmarked: !bookmarked });
      } catch (e) {
        trackError('bookmark.toggle', e, { kind: kind, id: id });
        alert('bookmark update failed: ' + e.message);
      }
    });
  }

  // <template data-generation-card-template>（GenerationCardTemplate）を複製して値を埋める。マークアップの正は JSX の GenerationCard だけ。
  // g は { id, short_id, rating, bookmark, refines_generation_short_id か refines_generation_id }。opts.compact で小さい版、opts.href でサムネイルの行き先。
  function buildGenerationCard(g, opts) {
    opts = opts || {};
    const tpl = qs('template[data-generation-card-template]');
    if (!tpl) return null;
    const card = tpl.content.firstElementChild.cloneNode(true);
    if (opts.compact) card.classList.add('card-compact');
    const link = qs('.thumb-link', card);
    link.href = opts.href || '/g/' + g.short_id;
    link.setAttribute('data-short-id', g.short_id);
    const img = qs('img.thumb-fg', card);
    img.src = '/g/' + g.short_id + '/preview';
    img.alt = g.short_id;
    const idBtn = qs('.card-id', card);
    idBtn.textContent = g.short_id;
    idBtn.setAttribute('data-copy-id', g.short_id);
    idBtn.title = 'Copy ' + g.short_id;
    idBtn.setAttribute('aria-label', 'Copy ' + g.short_id);
    const work = qs('[data-card-link="work"]', card);
    work.href = '/work/' + g.short_id;
    work.setAttribute('aria-label', 'Open ' + g.short_id + ' in workbench');
    const reroll = qs('[data-card-link="reroll"]', card);
    if (g.refines_generation_short_id || g.refines_generation_id) {
      reroll.remove();
    } else {
      reroll.href = '/reroll/' + g.short_id;
      reroll.setAttribute('aria-label', 'Reroll ' + g.short_id);
    }
    const bm = qs('.bookmark-btn', card);
    bm.setAttribute('data-id', g.id);
    bm.setAttribute('data-bookmarked', g.bookmark ? 'true' : 'false');
    const group = qs('.rating-group', card);
    group.setAttribute('data-generation-id', g.id);
    group.setAttribute('data-current', g.rating || '');
    qsa('.rate-btn', group).forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-rating') === g.rating);
    });
    return card;
  }

  function initExperimentStatus() {
    document.addEventListener('change', async function (ev) {
      const select = ev.target.closest('.exp-status-select');
      if (!select) return;
      const id = select.getAttribute('data-id');
      const previous = select.getAttribute('data-current');
      const next = select.value;
      try {
        await api('/api/v1/experiments/' + id, 'PATCH', { status: next });
        select.setAttribute('data-current', next);
        track('experiment.status', { experiment_id: id, from: previous, to: next });
        location.reload();
      } catch (e) {
        trackError('experiment.status', e, { experiment_id: id, from: previous, to: next });
        alert('status update failed: ' + e.message);
        select.value = previous;
      }
    });
  }

  function initThumbPreview() {
    if (!window.matchMedia || !window.matchMedia('(hover: hover)').matches) return;

    const preview = document.createElement('div');
    preview.id = 'thumb-preview';
    const previewImg = document.createElement('img');
    preview.appendChild(previewImg);
    document.body.appendChild(preview);

    let timer = null;
    let currentLink = null;
    let mouseX = 0;
    let mouseY = 0;

    function hide() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      preview.classList.remove('visible');
      currentLink = null;
    }

    function show(link) {
      const fg = link.querySelector('.thumb-fg');
      if (!fg || !fg.src) return;
      previewImg.src = fg.src;
      preview.classList.add('visible');
      position();
      // 未キャッシュ画像は load 後にサイズが確定するため再配置する
      previewImg.onload = function () {
        if (currentLink === link) position();
      };
    }

    function position() {
      const margin = 8;
      const offset = 16;
      const pw = preview.offsetWidth;
      const ph = preview.offsetHeight;
      let left = mouseX + offset;
      if (left + pw > window.innerWidth - margin) left = mouseX - offset - pw;
      if (left < margin) left = margin;
      let top = mouseY + offset;
      if (top + ph > window.innerHeight - margin) top = mouseY - offset - ph;
      if (top < margin) top = margin;
      preview.style.left = left + 'px';
      preview.style.top = top + 'px';
    }

    document.addEventListener('mousemove', function (ev) {
      mouseX = ev.clientX;
      mouseY = ev.clientY;
      if (preview.classList.contains('visible')) position();
    });

    document.addEventListener('mouseover', function (ev) {
      const link = ev.target.closest ? ev.target.closest('.thumb-link') : null;
      if (!link || link === currentLink) return;
      if (timer) clearTimeout(timer);
      currentLink = link;
      timer = setTimeout(function () {
        timer = null;
        show(link);
      }, 200);
    });

    document.addEventListener('mouseout', function (ev) {
      const link = ev.target.closest ? ev.target.closest('.thumb-link') : null;
      if (!link) return;
      const related = ev.relatedTarget;
      if (related && link.contains(related)) return;
      hide();
    });

    document.addEventListener('click', hide);
    window.addEventListener('scroll', hide, true);
  }

  function initTagAdd() {
    document.addEventListener('submit', async function (ev) {
      const form = ev.target.closest('.tag-add-form');
      if (!form) return;
      ev.preventDefault();
      const kind = form.getAttribute('data-kind');
      const id = form.getAttribute('data-id');
      const input = qs('input[name="name"]', form);
      const name = (input.value || '').trim();
      if (!name) return;
      try {
        const tag = await api('/api/v1/' + kind + '/' + id + '/tags', 'POST', { name: name, created_by: 'human' });
        const container = form.parentElement.querySelector('.tag-chips');
        if (container) {
          const existingChip = container.querySelector('[data-tag-id="' + tag.id + '"]');
          if (!existingChip) {
            const chip = document.createElement('span');
            chip.className = 'tag-chip';
            chip.setAttribute('data-tag-id', tag.id);
            const label = document.createElement('span');
            label.textContent = '#' + tag.name;
            chip.appendChild(label);
            if (form.hasAttribute('data-removable')) {
              const removeBtn = document.createElement('button');
              removeBtn.type = 'button';
              removeBtn.className = 'tag-remove-btn';
              removeBtn.setAttribute('data-kind', kind);
              removeBtn.setAttribute('data-id', id);
              removeBtn.setAttribute('data-tag-id', tag.id);
              removeBtn.textContent = '\\u00d7';
              chip.appendChild(removeBtn);
            }
            container.appendChild(chip);
          }
        }
        input.value = '';
        track('tag.add', { kind: kind, id: id, tag: tag.name });
      } catch (e) {
        trackError('tag.add', e, { kind: kind, id: id });
        alert('タグを追加できません: ' + e.message);
      }
    });
  }

  function initTagRemove() {
    document.addEventListener('click', async function (ev) {
      const btn = ev.target.closest('.tag-remove-btn');
      if (!btn) return;
      const kind = btn.getAttribute('data-kind');
      const id = btn.getAttribute('data-id');
      const tagId = btn.getAttribute('data-tag-id');
      try {
        await api('/api/v1/' + kind + '/' + id + '/tags/' + tagId, 'DELETE');
        btn.closest('.tag-chip').remove();
        track('tag.remove', { kind: kind, id: id, tag_id: tagId });
      } catch (e) {
        trackError('tag.remove', e, { kind: kind, id: id, tag_id: tagId });
        alert('タグを外せません: ' + e.message);
      }
    });
  }

  function initTagSuggestions() {
    let debounceTimer = null;
    let abortController = null;
    document.addEventListener('input', async function (ev) {
      const input = ev.target.closest('.tag-add-form input[name="name"]');
      if (!input) return;
      const q = input.value.trim();

      if (debounceTimer) clearTimeout(debounceTimer);
      if (abortController) abortController.abort();

      if (!q) return;

      debounceTimer = setTimeout(async function () {
        abortController = new AbortController();
        try {
          const res = await fetch('/api/v1/tags?q=' + encodeURIComponent(q), {
            signal: abortController.signal
          });
          if (!res.ok) return;
          const data = await res.json();
          const listId = input.getAttribute('list');
          const list = listId ? document.getElementById(listId) : null;
          if (list) {
            list.innerHTML = '';
            (data.items || []).forEach(function (t) {
              const opt = document.createElement('option');
              opt.value = t.name;
              list.appendChild(opt);
            });
          }
        } catch (e) {
          if (e.name !== 'AbortError') {
          }
        }
      }, 200);
    });
  }

  // 'MM-DD HH:mm'（UTC）。src/ui/pages/GenerationDetail.tsx の formatPublishedAt と同じ書式。
  function formatPublishedAt(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
  }

  // src/ui/pages/GenerationDetail.tsx の PublishIcon と同じ markup。
  var PUBLICATION_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
    '<path d="M14 2L2 7.5L7 9L9 14L14 2Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"></path>' +
    '<path d="M14 2L7 9" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"></path></svg>';

  function updatePublicationStatus(section, count) {
    var status = qs('.publication-status', section);
    if (!status) return;
    status.classList.toggle('published', count > 0);
    status.innerHTML = count > 0 ? (PUBLICATION_ICON_SVG + ' 公開済み（' + count + '）') : '未公開';
  }

  function publicationRow(p) {
    var li = document.createElement('li');
    li.className = 'publication-row' + (p.deleted ? ' deleted' : '');
    li.setAttribute('data-publication-id', p.id);

    var time = document.createElement('span');
    time.className = 'publication-time';
    time.textContent = formatPublishedAt(p.published_at);
    li.appendChild(time);

    if (p.url) {
      var a = document.createElement('a');
      a.href = p.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = p.url;
      li.appendChild(a);
    } else {
      var noUrl = document.createElement('span');
      noUrl.className = 'publication-nourl';
      noUrl.textContent = 'URL なし';
      li.appendChild(noUrl);

      var input = document.createElement('input');
      input.type = 'text';
      input.className = 'publication-url-input';
      input.placeholder = '投稿 URL';
      li.appendChild(input);
    }

    var deletedBtn = document.createElement('button');
    deletedBtn.type = 'button';
    deletedBtn.className = 'publication-deleted-btn';
    li.appendChild(deletedBtn);
    setPublicationRowDeleted(li, Boolean(p.deleted));

    var removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'publication-remove-btn';
    removeBtn.textContent = '×';
    li.appendChild(removeBtn);

    return li;
  }

  // src/ui/components/PublicationSection.tsx の行と同じ形にする。
  function setPublicationRowDeleted(row, deleted) {
    row.classList.toggle('deleted', deleted);
    var btn = qs('.publication-deleted-btn', row);
    if (btn) btn.textContent = deleted ? '戻す' : '削除済みにする';
    var label = qs('.publication-deleted-label', row);
    if (deleted && !label) {
      label = document.createElement('span');
      label.className = 'publication-deleted-label';
      label.textContent = '削除済み';
      row.insertBefore(label, btn);
    } else if (!deleted && label) {
      label.remove();
    }
  }

  function initPublicationDeleted() {
    document.addEventListener('click', async function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.publication-deleted-btn') : null;
      if (!btn) return;
      var row = btn.closest('.publication-row');
      var section = btn.closest('.publication-section');
      var generationId = section ? section.getAttribute('data-generation-id') : null;
      var publicationId = row ? row.getAttribute('data-publication-id') : null;
      var deleted = !row.classList.contains('deleted');
      try {
        var publication = await api('/api/v1/publications/' + publicationId, 'PATCH', { deleted: deleted });
        setPublicationRowDeleted(row, Boolean(publication.deleted));
        track('publication.deleted', { generation_id: generationId, deleted: deleted });
      } catch (e) {
        trackError('publication.deleted', e, { generation_id: generationId });
        alert('削除済みの印を変えられません: ' + e.message);
      }
    });
  }

  function initPublicationAdd() {
    document.addEventListener('submit', async function (ev) {
      var form = ev.target.closest('.publication-add-form');
      if (!form) return;
      ev.preventDefault();
      var section = form.closest('.publication-section');
      var generationId = section ? section.getAttribute('data-generation-id') : null;
      var input = qs('input[name="url"]', form);
      var url = (input.value || '').trim();
      var safetyVerdict = section ? section.getAttribute('data-safety-verdict') : null;
      if (safetyVerdict === 'block' && !confirm('この画像は「出さない」判定です（露出表現の疑い）。それでも公開を記録しますか？')) return;
      try {
        var publication = await api('/api/v1/generations/' + generationId + '/publications', 'POST', { url: url || null });
        var list = qs('.publication-list', section);
        if (list && !list.querySelector('[data-publication-id="' + publication.id + '"]')) {
          list.insertBefore(publicationRow(publication), list.firstChild);
        }
        updatePublicationStatus(section, list ? list.children.length : 1);
        input.value = '';
        if (publication.warning && publication.warning.verdict === 'sensitive') {
          alert('センシティブ判定です。X では「センシティブな内容を含む」設定を付けて投稿してください。');
        }
        track('publication.add', { generation_id: generationId, has_url: Boolean(url) });
      } catch (e) {
        trackError('publication.add', e, { generation_id: generationId });
        alert('公開を記録できません: ' + e.message);
      }
    });
  }

  function initPublicationUrlSave() {
    document.addEventListener('change', async function (ev) {
      var input = ev.target.closest ? ev.target.closest('.publication-url-input') : null;
      if (!input) return;
      var row = input.closest('.publication-row');
      var section = input.closest('.publication-section');
      var generationId = section ? section.getAttribute('data-generation-id') : null;
      var publicationId = row ? row.getAttribute('data-publication-id') : null;
      var url = (input.value || '').trim();
      if (!url) return;
      try {
        await api('/api/v1/publications/' + publicationId, 'PATCH', { url: url });
        input.replaceWith((function () {
          var a = document.createElement('a');
          a.href = url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = url;
          return a;
        })());
        var noUrl = qs('.publication-nourl', row);
        if (noUrl) noUrl.remove();
        track('publication.url', { generation_id: generationId, has_url: true });
      } catch (e) {
        trackError('publication.url', e, { generation_id: generationId });
        alert('URL を保存できません: ' + e.message);
      }
    });
  }

  function initPublicationRemove() {
    document.addEventListener('click', async function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.publication-remove-btn') : null;
      if (!btn) return;
      var row = btn.closest('.publication-row');
      var section = btn.closest('.publication-section');
      var generationId = section ? section.getAttribute('data-generation-id') : null;
      var publicationId = row ? row.getAttribute('data-publication-id') : null;
      try {
        await api('/api/v1/publications/' + publicationId, 'DELETE');
        row.remove();
        var list = qs('.publication-list', section);
        updatePublicationStatus(section, list ? list.children.length : 0);
        track('publication.remove', { generation_id: generationId, has_url: Boolean(row.querySelector('a')) });
      } catch (e) {
        trackError('publication.remove', e, { generation_id: generationId });
        alert('公開記録を削除できません: ' + e.message);
      }
    });
  }

  function poseReferencePill(recipe, pose) {
    var span = document.createElement('span');
    span.className = 'card-reference-pill';
    span.title = recipe + ' の ' + pose;
    span.textContent = '基準 ' + pose;
    return span;
  }

  function initPoseReference() {
    document.addEventListener('click', async function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.pose-reference-btn') : null;
      if (!btn) return;
      var generationId = btn.getAttribute('data-generation-id');
      try {
        var result = await api('/api/v1/generations/' + generationId + '/pose-reference', 'POST', {});
        qsa('.pose-reference-row[data-generation-id="' + generationId + '"]').forEach(function (row) {
          row.innerHTML = '';
          row.appendChild(poseReferencePill(result.recipe, result.name));
        });
        track('pose_reference.set', { generation_id: generationId });
      } catch (e) {
        trackError('pose_reference.set', e, { generation_id: generationId });
        alert('基準にできません: ' + e.message);
      }
    });
  }

  // ---- フチ editor: the outline style and the light direction ----
  function outlineStyleValue(editor) {
    return qs('[data-outline-style]', editor).getAttribute('data-value') || 'extruded';
  }

  function outlineStrokeValue(editor) {
    return qs('[data-compass="stroke"]', editor).getAttribute('data-value') || 'n';
  }

  // e.g. 「立体 · 光 n」 or 「平ら」.
  function outlineSummaryText(editor) {
    return outlineStyleValue(editor) === 'flat' ? '平ら' : '立体 · 光 ' + outlineStrokeValue(editor);
  }

  function refreshOutlineEditor(editor) {
    var style = outlineStyleValue(editor);
    qsa('[data-style-value]', editor).forEach(function (b) {
      b.classList.toggle('wb-pill-on', b.getAttribute('data-style-value') === style);
    });
    qs('[data-outline-stroke]', editor).hidden = style === 'flat';
    var summary = editor.closest('details') ? qs('[data-wb-outline-summary]', editor.closest('details')) : null;
    if (summary) summary.textContent = outlineSummaryText(editor);
  }

  function setOutlineStyle(editor, value) {
    qs('[data-outline-style]', editor).setAttribute('data-value', value);
    refreshOutlineEditor(editor);
  }

  function setOutlineStroke(editor, value) {
    setCompassValue(qs('[data-compass="stroke"]', editor), value);
    refreshOutlineEditor(editor);
  }

  // The deliver options the editor stands for: extruded from a light direction, or the recipe's rows flat.
  function outlineOptionsFrom(editor) {
    if (outlineStyleValue(editor) === 'flat') return { outline_style: 'flat', stroke_light: 'even' };
    return { outline_style: 'extruded', stroke_light: outlineStrokeValue(editor) };
  }

  function setCompassValue(compass, value) {
    compass.setAttribute('data-value', value);
    qsa('[data-compass-dir]', compass).forEach(function (b) {
      var on = b.getAttribute('data-compass-dir') === value;
      b.classList.toggle('wb-pill-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function initOutlineEditors() {
    qsa('[data-outline-editor]').forEach(refreshOutlineEditor);
    document.addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target : null;
      if (!t) return;
      var editor = t.closest('[data-outline-editor]');
      if (!editor) return;
      if (t.closest('[data-outline-reset]')) {
        setOutlineStyle(editor, editor.getAttribute('data-outline-style-default') || 'extruded');
        setOutlineStroke(editor, editor.getAttribute('data-stroke-default') || 'n');
      } else if (t.closest('[data-style-value]')) {
        setOutlineStyle(editor, t.closest('[data-style-value]').getAttribute('data-style-value'));
      } else if (t.closest('[data-compass="stroke"] [data-compass-dir]')) {
        setOutlineStroke(editor, t.closest('[data-compass-dir]').getAttribute('data-compass-dir'));
      }
    });
  }

  function dofSlider(form) {
    return qs('input[name="dof_f_stop"]', form);
  }

  function dofScopeFrom(root) {
    return {
      figure: qs('input[name="dof_scope_figure"]', root).checked,
      outline: qs('input[name="dof_scope_outline"]', root).checked,
      backdrop: qs('input[name="dof_scope_backdrop"]', root).checked,
    };
  }

  function dofViewfinderFrom(root) {
    var checked = qs('input[name="dof_viewfinder"]:checked', root);
    return checked ? checked.value : 'off';
  }

  function lightSceneSelect(form) {
    return qs('select[name="light_scene"]', form);
  }

  function lightFromSelect(form) {
    return qs('select[name="light_from"]', form);
  }

  function dofStopsFor(form) {
    var slider = dofSlider(form);
    if (!slider) return [];
    try { return JSON.parse(slider.getAttribute('data-dof-stops') || '[]'); } catch (e) { return []; }
  }

  function dofFNumber(form) {
    var slider = dofSlider(form);
    var stops = dofStopsFor(form);
    return slider && stops.length > 0 ? stops[Number(slider.value)] : undefined;
  }

  // worker-protocol-payload.md「deliver」. Returns null when the form can't become options; quiet mode
  // (used by the preview) silences the alert on a malformed backdrop colour. Every control is optional
  // so the workbench's slimmer deliver form can share it.
  function deliverOptionsFrom(form, quiet) {
    var checkbox = function (name) { var el = qs('input[name="' + name + '"]', form); return el ? el.checked : false; };
    var backdropChecked = qs('input[name="backdrop"]:checked', form);
    var backdropMode = backdropChecked ? backdropChecked.value : 'stripes';
    var backdrop = backdropMode === 'transparent' ? null : backdropMode;
    // ランダムは送る時点で柄を 1 つに決める。Request には実際に使った柄が残る。
    if (backdropMode === 'random') {
      var patternNames = qsa('input[name="backdrop"][data-backdrop-pattern]:not([data-backdrop-night])', form).map(function (r) { return r.value; });
      backdrop = patternNames[Math.floor(Math.random() * patternNames.length)];
    }
    if (backdropMode === 'color') {
      backdrop = qs('input[name="backdrop_color"]', form).value.trim();
      if (!/^#[0-9a-fA-F]{6}$/.test(backdrop)) {
        if (!quiet) alert('背景色は #RRGGBB で指定してください');
        return null;
      }
    }

    var options = {
      backdrop: backdrop,
    };
    if (qs('input[name="keep_scene"]', form)) options.keep_scene = checkbox('keep_scene');

    var editor = qs('[data-outline-editor]', form);
    if (editor) {
      var outlineOptions = outlineOptionsFrom(editor);
      options.outline_style = outlineOptions.outline_style;
      options.stroke_light = outlineOptions.stroke_light;
    }

    // A light scene given here carries its own direction.
    var lightScene = lightSceneSelect(form);
    if (lightScene && lightScene.value !== '') options.light = { scene: lightScene.value, from: lightFromSelect(form).value };
    return options;
  }

  // The color input stays disabled while hidden so the browser's pattern check
  // cannot block submit on a control it has no way to show.
  function syncBackdropSummary(form) {
    var summary = qs('[data-wb-backdrop-summary]', form);
    var checked = qs('input[name="backdrop"]:checked', form);
    var label = checked ? qs('.backdrop-option-label', checked.closest('label')) : null;
    if (summary) summary.textContent = label ? label.textContent : '';
  }

  function syncBackdropColor(form) {
    var checked = qs('input[name="backdrop"]:checked', form);
    var color = qs('input[name="backdrop_color"]', form);
    if (!color) return;
    var on = !!checked && checked.value === 'color';
    color.hidden = !on;
    color.disabled = !on;
    syncBackdropSummary(form);
  }

  function postOptionRequest(kind, generationShortId, options, profile, idempotencyKey) {
    var payload = { generation_id: generationShortId, options: options };
    if (profile) payload.profile = profile;
    return api('/api/v1/requests', 'POST', {
      kind: kind,
      payload: payload,
      idempotency_key: idempotencyKey || ('gui:' + kind + ':' + generationShortId + ':' + crypto.randomUUID()),
      created_by: 'gui',
    });
  }

  // Same <li> markup RequestSection (src/ui/components/RequestSection.tsx) renders server-side.
  function requestStatusRow(request, showCreatedAt) {
    var li = document.createElement('li');
    li.className = 'request-status-' + request.status;
    li.setAttribute('data-request-id', request.id);
    li.setAttribute('data-request-status', request.status);
    var kind = document.createElement('span');
    kind.className = 'request-kind';
    kind.textContent = requestKindLabel(request.kind);
    li.appendChild(kind);
    li.appendChild(document.createTextNode(' ' + request.status + ' '));
    var progress = document.createElement('span');
    progress.className = 'request-progress';
    li.appendChild(progress);
    if (showCreatedAt && request.created_at) li.appendChild(document.createTextNode(' · ' + request.created_at));
    return li;
  }

  function initPromoteToProfile() {
    document.addEventListener('submit', async function (ev) {
      var form = ev.target.closest('.promote-profile-form');
      if (!form) return;
      ev.preventDefault();
      var generationId = form.getAttribute('data-generation-id');
      var nameInput = qs('input[name="name"]', form);
      var name = nameInput.value.trim();
      if (!name) return;
      var status = qs('.promote-profile-status', form);
      try {
        var result = await api('/api/v1/presets/promote-profile', 'POST', {
          generation_id: generationId,
          name: name,
          idempotency_key: 'gui:promote-profile:' + generationId + ':' + crypto.randomUUID(),
        });
        if (status) status.textContent = 'registered: ' + result.name + ' v' + result.version;
        track('promote_profile.submit', { generation_id: generationId, name: result.name, version: result.version });
      } catch (e) {
        trackError('promote_profile.submit', e, { generation_id: generationId });
        alert('昇格できません: ' + e.message);
      }
    });
  }

  // 絵柄チェック (/check): recipe の全 pose を 1 行ずつ並べる。左の pin と、そのポーズの最新の plain render (右) を見比べ、
  // 描き直しと「good にして基準にする」(rating good → pose-reference) だけを呼ぶ。実行中の request は 3 秒ごとに取り直す。
  // 行を押すとワークベンチと同じ比較ペイン (wbViewer) の大きな 2 枚並びを開く。開いている pose は ?pose= に載せる。
  // ?sweep= のときは右を sweep の結果に替える。sweep の結果は plain render ではないので、描き直しと「good にして基準にする」は出さない。
  function initStyleCheck() {
    var root = qs('[data-style-check]');
    if (!root) return;
    var initial = {};
    try { initial = JSON.parse(root.getAttribute('data-initial') || '{}'); } catch (e) { initial = {}; }
    var recipe = root.getAttribute('data-recipe');
    var sc = { poses: initial.poses || [], sweep: initial.sweep || null, timer: null, active: null, cursor: null, loupe: { on: true, zoom: 3 } };
    var viewerEl = qs('[data-sc-viewer]', root);
    var viewer = wbViewer(viewerEl, sc);
    viewer.trackCursor();

    function poseOf(name) {
      return sc.poses.find(function (p) { return p.pose === name; }) || null;
    }

    function nodeOf(g) {
      return { id: g.id, short_id: g.short_id, seed: g.seed == null ? null : g.seed, rating: g.rating || null, bookmark: Boolean(g.bookmark), delivered: false, image_width: g.image_width, image_height: g.image_height, image_size: g.image_size };
    }

    function seedText(n) {
      return n.short_id + ' · seed ' + (n.seed == null ? '-' : n.seed);
    }

    function emptyPane(pane, text) {
      pane.setAttribute('data-wb-key', 'none');
      pane.removeAttribute('data-wb-imgpane');
      pane.textContent = '';
      pane.classList.remove('wb-checker');
      pane.appendChild(wbEl('div', 'wb-empty', text));
    }

    function resultMessage(p) {
      return !p.pin ? '' : p.excluded ? '対象外' : !p.request ? '未描画'
        : p.request.status === 'queued' ? '待機中…' : p.request.status === 'running' ? '処理中…'
        : p.request.status === 'failed' ? '失敗: ' + (p.request.error || '') : p.request.status;
    }

    function renderViewer() {
      var p = sc.active ? poseOf(sc.active) : null;
      viewerEl.hidden = !p;
      document.body.style.overflow = p ? 'hidden' : '';
      if (!p) return;
      var scvName = qs('[data-scv-name]', viewerEl);
      scvName.textContent = p.label || p.pose;
      scvName.title = p.label ? p.pose : '';
      var rowDrift = qsa('[data-sc-pose]', root).filter(function (el) { return el.getAttribute('data-sc-pose') === p.pose; }).map(function (el) { return qs('[data-sc-drift]', el); })[0];
      var drift = qs('[data-scv-drift]', viewerEl);
      drift.className = rowDrift.className;
      drift.textContent = rowDrift.textContent;

      var leftPane = qs('[data-wb-input-pane]', viewerEl);
      if (p.pin) viewer.fillPane(leftPane, p.pin.id, 'input', p.pin, null);
      else emptyPane(leftPane, 'pin なし');
      qs('[data-scv-left-cap]', viewerEl).textContent = p.pin ? captionWithMeta('pin ' + seedText(p.pin), p.pin) : 'pin';
      var latestLabel = sc.sweep ? 'sweep' : '最新';

      var rightPane = qs('[data-wb-cmp-pane]', viewerEl);
      var rating = qs('[data-wb-rating]', viewerEl);
      if (p.result) {
        viewer.fillPane(rightPane, p.result.id, 'cmp', p.result, null);
        qs('[data-scv-right-cap]', viewerEl).textContent = captionWithMeta(latestLabel + ' ' + seedText(p.result), p.result);
        rating.setAttribute('data-generation-id', p.result.id);
        applyRatingToGroups(p.result.id, p.result.rating);
      } else {
        emptyPane(rightPane, resultMessage(p));
        qs('[data-scv-right-cap]', viewerEl).textContent = latestLabel + (p.excluded ? ' 対象外' : p.request ? ' ' + p.request.status : '');
      }
      rating.hidden = !p.result;

      qs('[data-scv-render]', viewerEl).disabled = !p.pin;
      qs('[data-scv-adopt]', viewerEl).disabled = sc.sweep !== null || !(p.pin && p.result && p.pin.id !== p.result.id);
      var link = qs('[data-scv-compare-link]', viewerEl);
      link.hidden = !(p.pin && p.result);
      if (!link.hidden) link.href = '/compare?ids=' + encodeURIComponent(p.pin.short_id) + ',' + encodeURIComponent(p.result.short_id);
      viewer.updateCrosshair();
    }

    function writeUrl(name, push) {
      var url = new URL(location.href);
      if (name) url.searchParams.set('pose', name);
      else url.searchParams.delete('pose');
      if (push) history.pushState({ scViewer: true }, '', url);
      else history.replaceState(history.state, '', url);
    }

    function openViewer(name) {
      var opening = !sc.active;
      sc.active = name;
      writeUrl(name, opening);
      renderViewer();
    }

    function closeViewer() {
      if (!sc.active) return;
      if (history.state && history.state.scViewer) {
        history.back();
        return;
      }
      sc.active = null;
      writeUrl(null, false);
      renderViewer();
    }

    function stepViewer(delta) {
      var i = sc.poses.findIndex(function (q) { return q.pose === sc.active; }) + delta;
      if (i >= 0 && i < sc.poses.length) openViewer(sc.poses[i].pose);
    }

    function renderResult(p) {
      var cell = qsa('[data-sc-pose]', root).filter(function (el) { return el.getAttribute('data-sc-pose') === p.pose; }).map(function (el) { return qs('[data-sc-result]', el); })[0];
      if (!cell) return;
      cell.textContent = '';
      if (!p.pin) return;
      if (p.result) {
        var card = buildGenerationCard(p.result, { compact: true });
        card.appendChild(wbEl('div', 'card-extra', 'seed ' + (p.result.seed == null ? '-' : p.result.seed)));
        cell.appendChild(card);
        if (!sc.sweep) {
          var same = p.result.id === p.pin.id;
          var adopt = wbEl('button', 'wb-pill', same ? 'pin と同じ絵' : 'good にして基準にする');
          adopt.type = 'button';
          adopt.setAttribute('data-sc-adopt', '');
          adopt.disabled = same;
          cell.appendChild(adopt);
        }
        var compare = wbEl('a', 'wb-pill', '/compare で開く');
        compare.href = '/compare?ids=' + encodeURIComponent(p.pin.short_id) + ',' + encodeURIComponent(p.result.short_id);
        cell.appendChild(compare);
        return;
      }
      cell.appendChild(wbEl('span', 'sc-empty', resultMessage(p)));
    }

    function variantOf(p, axis, value) {
      return (p.variants || []).find(function (v) { return v.axis === axis && v.value === value; }) || null;
    }

    function cellEls(p, v) {
      return qsa('[data-sc-cell]', root).filter(function (el) {
        return el.getAttribute('data-pose') === p.pose && (!v || (el.getAttribute('data-axis') === v.axis && el.getAttribute('data-value') === v.value));
      });
    }

    // pin を左、variant を右に重ね、上の pin を仕切りの位置で切る。仕切りはポインタに追従し、離れると中央に戻る。
    function buildWipe(pin, result) {
      var a = wbEl('a', 'sc-wipe');
      a.href = '/g/' + result.short_id;
      a.setAttribute('aria-label', 'pin ' + pin.short_id + ' / ' + result.short_id);
      [result, pin].forEach(function (n, i) {
        var img = wbEl('img', 'sc-wipe-img' + (i === 1 ? ' sc-wipe-pin' : ''));
        img.src = '/g/' + n.short_id + '/preview';
        img.alt = n.short_id;
        img.loading = 'lazy';
        img.draggable = false;
        a.appendChild(img);
      });
      a.appendChild(wbEl('span', 'sc-wipe-bar'));
      if (result.rating) a.appendChild(wbEl('span', 'sc-wipe-rating sc-wipe-rating-' + result.rating, result.rating));
      var at = 50;
      function place(pct) { a.style.setProperty('--sc-wipe', Math.max(0, Math.min(100, pct)) + '%'); }
      a.addEventListener('pointermove', function (ev) {
        var box = a.getBoundingClientRect();
        place(((ev.clientX - box.left) / box.width) * 100);
      });
      a.addEventListener('pointerleave', function () { place(at); });
      a.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
        ev.preventDefault();
        ev.stopPropagation();
        at = Math.max(0, Math.min(100, at + (ev.key === 'ArrowLeft' ? -10 : 10)));
        place(at);
      });
      return a;
    }

    function renderCell(el) {
      var p = poseOf(el.getAttribute('data-pose'));
      if (!p) return;
      var axis = el.getAttribute('data-axis');
      var value = el.getAttribute('data-value');
      el.textContent = '';
      el.classList.remove('sc-cell-bad');
      if (!p.pin) return el.appendChild(wbEl('span', 'sc-empty', 'pin なし'));
      if (axis === 'framing' && value === p.framing) {
        var own = wbEl('a', 'sc-wipe');
        own.href = '/g/' + p.pin.short_id;
        var img = wbEl('img', 'sc-wipe-img');
        img.src = '/g/' + p.pin.short_id + '/preview';
        img.alt = p.pin.short_id;
        img.loading = 'lazy';
        own.appendChild(img);
        own.appendChild(wbEl('span', 'sc-wipe-tag', 'pin'));
        return el.appendChild(own);
      }
      var v = variantOf(p, axis, value);
      if (!v) return;
      if (v.result) {
        el.classList.toggle('sc-cell-bad', v.result.rating === 'bad');
        return el.appendChild(buildWipe(p.pin, v.result));
      }
      if (!v.request) {
        var btn = wbEl('button', 'wb-pill', '描く');
        btn.type = 'button';
        btn.setAttribute('data-sc-cell-render', '');
        return el.appendChild(btn);
      }
      var msg = wbEl('span', 'sc-empty', v.request.status === 'queued' ? '待機中…' : v.request.status === 'running' ? '処理中…'
        : v.request.status === 'failed' ? '失敗' : v.request.status);
      if (v.request.error) msg.title = v.request.error;
      el.appendChild(msg);
    }

    function renderAll() {
      sc.poses.forEach(renderResult);
      qsa('[data-sc-cell]', root).forEach(renderCell);
      renderViewer();
    }

    function isPending(p) {
      return p.request && (p.request.status === 'queued' || p.request.status === 'running' || (p.request.status === 'done' && !p.result));
    }

    // 取り直しの対象: 各行の描き直し結果と、行列の variant セル (sweep 中は行列を出さない)。
    function slots() {
      var out = [];
      sc.poses.forEach(function (p) {
        out.push({ p: p, slot: p });
        if (!sc.sweep) (p.variants || []).forEach(function (v) { out.push({ p: p, slot: v }); });
      });
      return out;
    }

    function renderSlot(s) {
      if (s.slot === s.p) renderResult(s.p);
      else cellEls(s.p, s.slot).forEach(renderCell);
    }

    async function syncRequests() {
      var pending = slots().filter(function (s) { return isPending(s.slot); });
      if (pending.length === 0) {
        clearInterval(sc.timer);
        sc.timer = null;
        return;
      }
      for (var i = 0; i < pending.length; i++) {
        var slot = pending[i].slot;
        try {
          var r = await api('/api/v1/requests/' + encodeURIComponent(slot.request.id));
          slot.request.status = r.status;
          slot.request.error = r.error || null;
          var id = r.status === 'done' && r.result && r.result.generation_ids ? r.result.generation_ids[0] : null;
          if (id) slot.result = nodeOf(await api('/api/v1/generations/' + encodeURIComponent(id)));
        } catch (e) { /* retry on the next tick */ }
        renderSlot(pending[i]);
      }
      renderViewer();
    }

    function startPolling() {
      if (!sc.timer) sc.timer = setInterval(syncRequests, 3000);
    }

    // variant: { axis, value } — 行列の列 (pose なし) かセル (pose あり) を描く。
    async function enqueue(pose, button, variant) {
      var label = button.textContent;
      button.disabled = true;
      button.textContent = '送信中…';
      var body = {};
      if (pose) body.pose = pose;
      if (variant) body[variant.axis] = variant.value;
      var props = { recipe: recipe, pose: pose || null, axis: variant ? variant.axis : null, value: variant ? variant.value : null };
      try {
        var result = await api('/api/v1/style-check/' + encodeURIComponent(recipe), 'POST', body);
        (result.results || []).forEach(function (item) {
          var p = poseOf(item.pose);
          var slot = p && variant ? variantOf(p, variant.axis, variant.value) : p;
          if (!slot || item.skipped || (!item.created && item.status === 'done')) return;
          slot.request = { id: item.request_id, status: item.status, error: null };
          slot.result = null;
          renderSlot({ p: p, slot: slot });
        });
        renderViewer();
        startPolling();
        track('style_check.render', props);
      } catch (e) {
        trackError('style_check.render', e, props);
        alert('描画できません: ' + e.message);
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    }

    async function adopt(p, button) {
      if (!p || !p.result) return;
      if (!confirm(p.pose + ' の ' + p.result.short_id + ' を good にして、pin を差し替えます。以後の絵柄チェックはこの絵の seed で描きます。')) return;
      button.disabled = true;
      try {
        await api('/api/v1/generations/' + p.result.id + '/rating', 'PUT', { rating: 'good' });
        await api('/api/v1/generations/' + p.result.id + '/pose-reference', 'POST', {});
        track('style_check.adopt', { generation_id: p.result.id, pose: p.pose });
        location.reload();
      } catch (e) {
        button.disabled = false;
        trackError('style_check.adopt', e, { generation_id: p.result.id });
        alert('基準にできません: ' + e.message);
      }
    }

    root.addEventListener('click', async function (ev) {
      var t = ev.target.closest ? ev.target : null;
      if (!t) return;
      if (viewerEl.contains(t)) {
        var scvActive = sc.active ? poseOf(sc.active) : null;
        if (t.closest('[data-scv-close]')) return closeViewer();
        var step = t.closest('[data-scv-step]');
        if (step) return stepViewer(Number(step.getAttribute('data-scv-step')));
        var scvRender = t.closest('[data-scv-render]');
        if (scvRender && scvActive) return enqueue(scvActive.pose, scvRender);
        var scvAdopt = t.closest('[data-scv-adopt]');
        if (scvAdopt) return adopt(scvActive, scvAdopt);
        return;
      }
      var all = t.closest('[data-style-check-render]');
      if (all) return enqueue(null, all);
      var col = t.closest('[data-sc-col-render]');
      if (col) return enqueue(null, col, { axis: col.getAttribute('data-axis'), value: col.getAttribute('data-value') });
      var cellBtn = t.closest('[data-sc-cell-render]');
      if (cellBtn) {
        var cell = cellBtn.closest('[data-sc-cell]');
        return enqueue(cell.getAttribute('data-pose'), cellBtn, { axis: cell.getAttribute('data-axis'), value: cell.getAttribute('data-value') });
      }
      var row = t.closest('[data-sc-pose]');
      var p = row ? poseOf(row.getAttribute('data-sc-pose')) : null;
      if (!p) return;
      var one = t.closest('[data-sc-render-pose]');
      if (one) return enqueue(p.pose, one);
      var adoptBtn = t.closest('[data-sc-adopt]');
      if (adoptBtn) return adopt(p, adoptBtn);
      if (t.closest('button, summary, details, input, a.wb-pill')) return;
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
      ev.preventDefault();
      openViewer(p.pose);
    });

    document.addEventListener('keydown', function (ev) {
      if (!sc.active || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var t = ev.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (ev.key === 'Escape') closeViewer();
      else if (ev.key === 'ArrowLeft' || ev.key === 'k') stepViewer(-1);
      else if (ev.key === 'ArrowRight' || ev.key === 'j') stepViewer(1);
    });

    window.addEventListener('popstate', function () {
      var name = new URLSearchParams(location.search).get('pose');
      sc.active = name && poseOf(name) ? name : null;
      renderViewer();
    });

    document.addEventListener('chimera:rating', function (ev) {
      sc.poses.forEach(function (q) {
        [q.pin, q.result].concat((q.variants || []).map(function (v) { return v.result; })).forEach(function (n) { if (n && n.id === ev.detail.id) n.rating = ev.detail.rating; });
      });
    });

    document.addEventListener('chimera:bookmark', function (ev) {
      if (ev.detail.kind !== 'generations') return;
      sc.poses.forEach(function (q) {
        [q.pin, q.result].forEach(function (n) { if (n && n.id === ev.detail.id) n.bookmark = ev.detail.bookmarked; });
      });
    });

    var wantedPose = new URLSearchParams(location.search).get('pose');
    if (wantedPose && poseOf(wantedPose)) sc.active = wantedPose;
    renderAll();
    startPolling();
  }

  // /api/v1/requests/ws への接続を1本だけ共有する (docs/worker-protocol.md)。requestLive と
  // gallery live insertion はここに message type 別のハンドラを登録するだけ。再接続は 1s→2s→4s…上限30s。
  var viewerSocket = { ws: null, connecting: false, backoff: 1000, handlers: {} };

  function viewerSocketOn(type, handler) {
    if (!viewerSocket.handlers[type]) viewerSocket.handlers[type] = [];
    viewerSocket.handlers[type].push(handler);
  }

  function viewerSocketConnect() {
    if (viewerSocket.ws || viewerSocket.connecting) return;
    viewerSocket.connecting = true;
    var ws;
    try {
      var proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
      ws = new WebSocket(proto + location.host + '/api/v1/requests/ws');
    } catch (e) {
      viewerSocket.connecting = false;
      return; // WebSocket 未対応環境等 — 静的な表示のまま諦める
    }
    viewerSocket.ws = ws;
    ws.addEventListener('open', function () {
      viewerSocket.connecting = false;
      viewerSocket.backoff = 1000;
    });
    ws.addEventListener('message', function (ev) {
      var data;
      try {
        data = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      if (!data || !data.type) return;
      var handlers = viewerSocket.handlers[data.type];
      if (handlers) handlers.forEach(function (h) { h(data); });
    });
    ws.addEventListener('close', function () {
      viewerSocket.ws = null;
      viewerSocket.connecting = false;
      setTimeout(viewerSocketConnect, viewerSocket.backoff);
      viewerSocket.backoff = Math.min(viewerSocket.backoff * 2, 30000);
    });
    ws.addEventListener('error', function () {
      try {
        ws.close();
      } catch (e) {}
    });
  }

  // [data-request-id] は .request-status-list の <li> と GenerationCard の request 進捗ピルの
  // 2 種（後者は setRequestBadgeText が担当）。動的に追加された要素も registerRequestElement が
  // 都度登録し、未接続ならソケットを開く。
  var requestLive = { byId: {} };

  function isRequestBadge(el) {
    return el.classList.contains('card-request-badge');
  }

  // kind 表示ラベル。src/ui/components/OptionControls.tsx の REQUEST_KIND_LABELS と同じ規則。
  function requestKindLabel(kind) {
    var labels = { redraw: '描き直し', deliver: '納品', dof: 'ボケ', saturation: '彩度', repair: 'repair', masked_redraw: 'masked redraw', finalize: 'finalize' };
    return labels[kind] || kind || '';
  }

  // GenerationCard.tsx の RequestBadge が組む構造と同じテキストを再現する。extra.step/total は
  // running中のprogressメッセージから、extra.resultShortId はdone確定後のresult取得から渡す。
  function setRequestBadgeText(el, extra) {
    var kind = el.getAttribute('data-request-kind');
    var status = el.getAttribute('data-request-status');
    while (el.firstChild) el.removeChild(el.firstChild);
    el.appendChild(document.createTextNode(requestKindLabel(kind) + ' · '));
    if (status === 'running') {
      var text = 'running';
      if (extra && typeof extra.step === 'number' && typeof extra.total === 'number') {
        text += ' ' + extra.step + '/' + extra.total;
      }
      el.appendChild(document.createTextNode(text));
    } else if (status === 'done') {
      el.appendChild(document.createTextNode('done → '));
      var code = document.createElement('span');
      code.className = 'card-request-result';
      code.textContent = (extra && extra.resultShortId) || '';
      el.appendChild(code);
    } else {
      el.appendChild(document.createTextNode(status || ''));
    }
  }

  function requestLiveApplyProgress(p) {
    var el = requestLive.byId[p.request_id];
    if (!el) return;
    if (isRequestBadge(el)) {
      if (el.getAttribute('data-request-status') === 'running') {
        setRequestBadgeText(el, { step: p.step, total: p.total });
      }
      return;
    }
    var span = qs('.request-progress', el);
    if (!span) return;
    var text = p.phase || '';
    if (typeof p.step === 'number' && typeof p.total === 'number') text += ' ' + p.step + '/' + p.total;
    span.textContent = text;
  }

  async function requestLiveApplyStatus(s) {
    var el = requestLive.byId[s.request_id];
    if (!el) return;
    el.className = el.className.replace(/request-status-\S+/, '').trim();
    el.classList.add('request-status-' + s.status);
    el.setAttribute('data-request-status', s.status);

    if (isRequestBadge(el)) {
      setRequestBadgeText(el);
      if (s.status !== 'done') return;
      try {
        var badgeDetail = await api('/api/v1/requests/' + s.request_id, 'GET');
        if (badgeDetail.result && badgeDetail.result.generation_ids && badgeDetail.result.generation_ids[0]) {
          var badgeGen = await api('/api/v1/generations/' + badgeDetail.result.generation_ids[0], 'GET');
          setRequestBadgeText(el, { resultShortId: badgeGen.short_id });
        }
      } catch (e) {
        // 詳細取得に失敗してもstatusクラス自体は反映済みなので諦める
      }
      return;
    }

    if (s.status !== 'done' && s.status !== 'failed') return;
    var existingResult = qs('.request-result', el);
    if (existingResult) existingResult.remove();
    try {
      var detail = await api('/api/v1/requests/' + s.request_id, 'GET');
      var span = document.createElement('span');
      span.className = 'request-result';
      if (s.status === 'done' && detail.result && detail.result.generation_ids && detail.result.generation_ids[0]) {
        var gen = await api('/api/v1/generations/' + detail.result.generation_ids[0], 'GET');
        span.appendChild(document.createTextNode(' — '));
        var a = document.createElement('a');
        a.href = '/g/' + gen.short_id;
        a.textContent = gen.short_id;
        span.appendChild(a);
        el.appendChild(span);
      } else if (s.status === 'failed' && detail.error) {
        span.textContent = ' — ' + detail.error;
        el.appendChild(span);
      }
    } catch (e) {
    }
  }

  viewerSocketOn('snapshot', function (data) {
    (data.progress || []).forEach(requestLiveApplyProgress);
  });
  viewerSocketOn('progress', requestLiveApplyProgress);
  viewerSocketOn('status', requestLiveApplyStatus);

  function registerRequestElement(el) {
    var id = el.getAttribute('data-request-id');
    if (!id) return;
    requestLive.byId[id] = el;
    viewerSocketConnect();
  }

  function initRequestLive() {
    qsa('[data-request-id]').forEach(registerRequestElement);
  }

  // 新着/bad非表示はグリッドへ即座に反映しない（操作中のカードが手元で動かないよう件数を
  // 帯/ピルに出し、押したときにまとめて反映する）。queue は到着順の { shortId, html }。
  var galleryPending = { queue: [] };
  // 初回のカード取得が飛んでいる short_id。値は、その間に safety が届いたか。
  var galleryCardsInFlight = new Map();

  function galleryGrid() {
    return document.querySelector('[data-gallery-grid]');
  }

  function galleryLiveGrid() {
    var grid = galleryGrid();
    return grid && grid.getAttribute('data-gallery-live') === 'true' ? grid : null;
  }

  // bad=1 でも ids= でもない /gallery の既定表示だけ。Bookmarks には属性が無い。
  function galleryHideBadGrid() {
    var grid = galleryGrid();
    return grid && grid.getAttribute('data-hide-bad') === 'true' ? grid : null;
  }

  function markGalleryPendingBad(id, isBad) {
    var grid = galleryHideBadGrid();
    if (!grid) return;
    var group = grid.querySelector('.rating-group[data-generation-id="' + id + '"]');
    var card = group ? group.closest('.card') : null;
    if (!card) return;
    card.classList.toggle('card-pending-hide', isBad);
    updateGalleryPendingUi();
  }

  function galleryLiveAcceptsView(view, refinesShortId) {
    if (view === 'raw') return !refinesShortId;
    if (view === 'refined') return Boolean(refinesShortId);
    return true; // 'all'
  }

  function galleryInsertCardHtml(html, grid) {
    var wrapper = document.createElement('div');
    wrapper.innerHTML = html;
    var card = wrapper.querySelector('.card');
    if (!card) return;
    grid.insertBefore(card, grid.firstChild);
    qsa('[data-request-id]', card).forEach(registerRequestElement);
  }

  function galleryPendingQueued(shortId) {
    return galleryPending.queue.some(function (item) {
      return item.shortId === shortId;
    });
  }

  function galleryPendingLabel(newCount, badCount) {
    var parts = [];
    if (newCount > 0) parts.push('新着 ' + newCount + ' 件');
    if (badCount > 0) parts.push('bad ' + badCount + ' 件を隠す');
    return parts.join(' · ');
  }

  var GALLERY_PENDING_ARROW =
    '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
    '<path d="M8 13V3M3 8l5-5 5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path></svg>';

  function galleryPendingControls(grid) {
    var strip = document.getElementById('gallery-pending-strip');
    if (!strip) {
      strip = document.createElement('button');
      strip.type = 'button';
      strip.id = 'gallery-pending-strip';
      strip.className = 'gallery-pending-strip hidden';
      grid.parentNode.insertBefore(strip, grid);
      strip.addEventListener('click', function () {
        applyGalleryPending('strip');
      });
    }
    var pill = document.getElementById('gallery-pending-pill');
    if (!pill) {
      pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'gallery-pending-pill';
      pill.className = 'gallery-pending-pill hidden';
      document.body.appendChild(pill);
      pill.addEventListener('click', function () {
        applyGalleryPending('pill');
      });
    }
    return { strip: strip, pill: pill };
  }

  function updateGalleryPendingUi() {
    var grid = galleryGrid();
    if (!grid) return;
    var newCount = galleryPending.queue.length;
    var badCount = qsa('.card.card-pending-hide', grid).length;
    var controls = galleryPendingControls(grid);
    var label = galleryPendingLabel(newCount, badCount);
    controls.strip.textContent = label;
    controls.strip.classList.toggle('hidden', label === '');
    controls.pill.innerHTML = (newCount > 0 ? GALLERY_PENDING_ARROW : '') + '<span></span>';
    qs('span', controls.pill).textContent = label;
    updateGalleryPendingPill();
  }

  // 帯が sticky toolbar の下へスクロールアウトしている間だけピルを出す。
  function updateGalleryPendingPill() {
    var strip = document.getElementById('gallery-pending-strip');
    var pill = document.getElementById('gallery-pending-pill');
    if (!strip || !pill) return;
    var show = false;
    if (!strip.classList.contains('hidden')) {
      var toolbarBottom = galleryStickyBottom();
      show = strip.getBoundingClientRect().bottom <= toolbarBottom;
      // toolbar の高さは折り返しで変わり、スマホでは流れるので、CSS の既定位置ではなく実測した直下に置く
      if (show) pill.style.top = toolbarBottom + 8 + 'px';
    }
    pill.classList.toggle('hidden', !show);
  }

  function applyGalleryPending(source) {
    var grid = galleryGrid();
    if (!grid) return;
    var newCount = galleryPending.queue.length;
    var badCards = qsa('.card.card-pending-hide', grid);
    // 先頭挿入を古い方から繰り返すと、最終的に新しい方が一番上に来る (newest first)。
    galleryPending.queue.forEach(function (item) {
      galleryInsertCardHtml(item.html, grid);
      // 「途中を隠す」では続きが届いた仕上げ元はもう先端ではない。
      if (grid.getAttribute('data-gallery-tip') === 'true' && item.refinesShortId) {
        var link = grid.querySelector('.thumb-link[data-short-id="' + item.refinesShortId + '"]');
        var parentCard = link ? link.closest('.card') : null;
        if (parentCard) parentCard.remove();
      }
    });
    galleryPending.queue = [];
    badCards.forEach(function (card) {
      card.remove();
    });
    reflowGalleryHeaders(grid);
    fillGalleryCounts(grid);
    if (newCount > 0) scheduleGalleryTimelineRefresh();
    scheduleGalleryFill();
    updateGalleryPendingUi();
    if (newCount > 0) window.scrollTo({ top: 0, behavior: 'smooth' });
    track('gallery.pending_apply', { new_count: newCount, hidden_count: badCards.length, source: source });
  }

  function handleGenerationMessage(msg) {
    var grid = galleryLiveGrid();
    if (!grid) return;
    var view = grid.getAttribute('data-gallery-view') || 'all';
    if (!galleryLiveAcceptsView(view, msg.refines_generation_short_id)) return;
    if (grid.querySelector('.thumb-link[data-short-id="' + msg.short_id + '"]')) return; // already on the grid
    if (galleryPendingQueued(msg.short_id)) return;

    if (galleryCardsInFlight.has(msg.short_id)) return;
    galleryCardsInFlight.set(msg.short_id, false);
    fetchGalleryCard(msg.short_id)
      .then(function (html) {
        if (!galleryLiveGrid() || galleryPendingQueued(msg.short_id)) return;
        galleryPending.queue.push({ shortId: msg.short_id, html: html, refinesShortId: msg.refines_generation_short_id || null });
        updateGalleryPendingUi();
      })
      .catch(function (e) {
        trackError('gallery.new_arrivals', e, { short_id: msg.short_id });
      })
      .then(function () {
        var stale = galleryCardsInFlight.get(msg.short_id);
        galleryCardsInFlight.delete(msg.short_id);
        if (stale) handleSafetyMessage({ short_id: msg.short_id });
      });
  }

  viewerSocketOn('generation', handleGenerationMessage);

  function fetchGalleryCard(shortId) {
    return fetch('/g/' + encodeURIComponent(shortId) + '?partial=card').then(function (res) {
      if (!res.ok) throw new Error('card fetch failed: ' + res.status);
      return res.text();
    });
  }

  // 判定は 'generation' の数秒後に保存されるので、カードを取得し直してバッジを出す。
  function handleSafetyMessage(msg) {
    var grid = galleryLiveGrid();
    if (!grid) return;
    var shortId = msg.short_id;
    if (galleryCardsInFlight.has(shortId)) {
      galleryCardsInFlight.set(shortId, true);
      return;
    }
    if (galleryPendingQueued(shortId)) {
      fetchGalleryCard(shortId)
        .then(function (html) {
          galleryPending.queue.forEach(function (item) {
            if (item.shortId === shortId) item.html = html;
          });
        })
        .catch(function (e) {
          trackError('gallery.safety_refresh', e, { short_id: shortId });
        });
      return;
    }
    var link = grid.querySelector('.thumb-link[data-short-id="' + shortId + '"]');
    var oldCard = link ? link.closest('.card') : null;
    if (!oldCard) return;
    fetchGalleryCard(shortId)
      .then(function (html) {
        var wrapper = document.createElement('div');
        wrapper.innerHTML = html;
        var card = wrapper.querySelector('.card');
        if (!card || !oldCard.isConnected) return;
        if (oldCard.classList.contains('card-pending-hide')) card.classList.add('card-pending-hide');
        oldCard.replaceWith(card);
        qsa('[data-request-id]', card).forEach(registerRequestElement);
      })
      .catch(function (e) {
        trackError('gallery.safety_refresh', e, { short_id: shortId });
      });
  }

  viewerSocketOn('safety', handleSafetyMessage);

  // GET /api/v1/requests/summary で初期表示し、以後は共有 viewer WebSocket (status/snapshot) を
  // 合図に再取得する (docs/ui.md「キュー状態」)。パネルの行は遷移リンクのみで操作は持たない。
  var navQueue = { fetching: false, pending: false, debounceTimer: null, lastSummary: null };

  function navQueueRelativeTime(iso) {
    var then = new Date(iso).getTime();
    if (isNaN(then)) return '';
    var seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
    if (seconds < 60) return seconds + ' 秒前';
    var minutes = Math.round(seconds / 60);
    if (minutes < 60) return minutes + ' 分前';
    var hours = Math.round(minutes / 60);
    return hours + ' 時間前';
  }

  function navQueuePillState(summary) {
    var c = summary.counts;
    var workersCount = (summary.workers || []).length;
    var segs = [];
    if (c.running > 0) segs.push({ cls: 'nav-queue-running', label: '実行中 ', value: c.running });
    if (c.queued > 0) segs.push({ cls: 'nav-queue-queued', label: '待ち ', value: c.queued });
    if (c.failed_24h > 0) segs.push({ cls: 'nav-queue-failed', label: '失敗 ', value: c.failed_24h });
    if (c.queued > 0 && workersCount === 0) segs.push({ cls: 'nav-queue-offline nav-queue-label', text: 'worker なし' });
    var dot = workersCount > 0 ? 'online' : (c.queued > 0 ? 'warn' : null);
    return { segs: segs, dot: dot };
  }

  function renderNavQueuePill(summary) {
    var details = document.getElementById('nav-queue');
    if (!details) return;
    var pill = qs('.nav-queue-pill', details);
    var dotEl = qs('.nav-queue-dot', pill);
    var textEl = qs('.nav-queue-text', pill);
    var state = navQueuePillState(summary);

    dotEl.className = 'nav-queue-dot' + (state.dot ? ' ' + state.dot : '');
    while (textEl.firstChild) textEl.removeChild(textEl.firstChild);
    pill.classList.toggle('nav-queue-empty', state.segs.length === 0);

    state.segs.forEach(function (seg, i) {
      if (i > 0) {
        var sep = document.createElement('span');
        sep.className = 'nav-queue-sep';
        sep.textContent = '·';
        textEl.appendChild(sep);
      }
      var span = document.createElement('span');
      span.className = seg.cls;
      if (seg.text !== undefined) {
        span.textContent = seg.text;
      } else {
        var label = document.createElement('span');
        label.className = 'nav-queue-label';
        label.textContent = seg.label;
        span.appendChild(label);
        span.appendChild(document.createTextNode(String(seg.value)));
      }
      textEl.appendChild(span);
    });
  }

  function navQueueRowCounts(counts) {
    var wrap = document.createElement('span');
    wrap.className = 'nav-queue-row-counts';
    [
      ['running', '実行中 '],
      ['queued', '待ち '],
      ['failed', '失敗 '],
    ].forEach(function (pair) {
      var n = counts[pair[0]];
      if (!n) return;
      var span = document.createElement('span');
      span.className = 'nav-queue-' + pair[0];
      span.textContent = pair[1] + n;
      wrap.appendChild(span);
    });
    return wrap;
  }

  function navQueueKindsText(group) {
    var parts = Object.keys(group.kinds).map(function (kind) {
      var count = group.kinds[kind];
      return count > 1 ? kind + ' \xd7' + count : kind;
    });
    var failedOnly = group.counts.running === 0 && group.counts.queued === 0 && group.counts.failed > 0;
    if (failedOnly) parts.push(navQueueRelativeTime(group.latest_at));
    return parts.join(' · ');
  }

  function navQueueRowLabel(group) {
    if (group.request && group.request.short_id) return group.request.short_id;
    if (group.experiment) return group.experiment.short_id;
    return group.key.replace(/^request:/, '').slice(0, 8);
  }

  function navQueueRow(group) {
    var el = document.createElement(group.href ? 'a' : 'div');
    el.className = 'nav-queue-row';
    if (group.href) el.setAttribute('href', group.href);

    var thumb = document.createElement('span');
    thumb.className = 'nav-queue-row-thumb';
    if (group.request && group.request.thumbnail_generation_short_id) {
      var img = document.createElement('img');
      img.src = '/g/' + encodeURIComponent(group.request.thumbnail_generation_short_id) + '/preview';
      img.loading = 'lazy';
      img.alt = '';
      thumb.appendChild(img);
    }
    el.appendChild(thumb);

    var meta = document.createElement('span');
    meta.className = 'nav-queue-row-meta';
    var id = document.createElement('span');
    id.className = 'nav-queue-row-id';
    id.textContent = navQueueRowLabel(group);
    meta.appendChild(id);
    var kinds = document.createElement('span');
    kinds.className = 'nav-queue-row-kinds';
    kinds.textContent = navQueueKindsText(group);
    meta.appendChild(kinds);
    el.appendChild(meta);

    el.appendChild(navQueueRowCounts(group.counts));

    el.addEventListener('click', function () {
      track('queue.group.click', { kinds: group.kinds, has_request: Boolean(group.request) });
    });

    return el;
  }

  function renderNavQueuePanel(summary) {
    var details = document.getElementById('nav-queue');
    if (!details) return;
    var panel = qs('.nav-queue-panel', details);
    while (panel.firstChild) panel.removeChild(panel.firstChild);

    if (summary.groups.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'nav-queue-empty-panel';
      empty.textContent = 'キューは空です';
      panel.appendChild(empty);
    }

    summary.groups.forEach(function (group) {
      panel.appendChild(navQueueRow(group));
    });

    var divider = document.createElement('div');
    divider.className = 'nav-queue-divider';
    panel.appendChild(divider);

    var foot = document.createElement('div');
    foot.className = 'nav-queue-foot';
    var workers = summary.workers || [];
    if (workers.length === 0) {
      var none = document.createElement('div');
      none.textContent = 'worker 未接続';
      foot.appendChild(none);
    }
    workers.forEach(function (w) {
      var line = document.createElement('div');
      var build = w.version || (w.commit ? w.commit.slice(0, 7) : '版不明');
      var since = '';
      if (w.connected_at) {
        var d = new Date(w.connected_at);
        if (!isNaN(d.getTime())) {
          since = ' · ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' から';
        }
      }
      line.textContent = 'worker ' + build + since;
      foot.appendChild(line);
    });
    var chimera = summary.chimera;
    if (chimera) {
      var cline = document.createElement('div');
      var cid = chimera.tag || (chimera.version_id ? chimera.version_id.slice(0, 8) : '');
      if (cid) {
        cline.textContent = 'chimera ' + cid;
        foot.appendChild(cline);
      }
    }
    panel.appendChild(foot);
  }

  function renderNavQueue(summary) {
    navQueue.lastSummary = summary;
    renderNavQueuePill(summary);
    renderNavQueuePanel(summary);
  }

  function fetchNavQueueSummary() {
    if (navQueue.fetching) {
      navQueue.pending = true;
      return;
    }
    navQueue.fetching = true;
    api('/api/v1/requests/summary')
      .then(function (summary) {
        renderNavQueue(summary);
      })
      .catch(function (e) {
        trackError('queue.fetch', e, {});
      })
      .then(function () {
        navQueue.fetching = false;
        if (navQueue.pending) {
          navQueue.pending = false;
          fetchNavQueueSummary();
        }
      });
  }

  function debouncedFetchNavQueueSummary() {
    if (navQueue.debounceTimer) clearTimeout(navQueue.debounceTimer);
    navQueue.debounceTimer = setTimeout(fetchNavQueueSummary, 500);
  }

  function initNavQueue() {
    var details = document.getElementById('nav-queue');
    if (!details) return;

    fetchNavQueueSummary();
    viewerSocketConnect();
    viewerSocketOn('status', debouncedFetchNavQueueSummary);
    viewerSocketOn('snapshot', debouncedFetchNavQueueSummary);

    details.addEventListener('toggle', function () {
      if (!details.open) return;
      fetchNavQueueSummary();
      track('queue.open', { counts: navQueue.lastSummary ? navQueue.lastSummary.counts : null });
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') fetchNavQueueSummary();
    });
  }

  // Opening one closes the others with no extra logic: this listener fires before the <details>
  // summary's own toggle, so the popover about to open is still closed here and is skipped.
  function popoverDetailsEls() {
    return qsa('details.nav-more, details.nav-queue, details.filter-panel, details.phase-menu, details.gd-more');
  }

  function initPopoverClose() {
    document.addEventListener('click', function (ev) {
      // The queue panel is rebuilt on every summary push; a click on a node removed mid-click is not "outside".
      if (!ev.target.isConnected) return;
      popoverDetailsEls().forEach(function (d) {
        if (d.open && !d.contains(ev.target)) d.open = false;
      });
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      popoverDetailsEls().forEach(function (d) {
        if (d.open) d.open = false;
      });
    });
  }

  function initGalleryPending() {
    if (!galleryGrid()) return;
    if (galleryLiveGrid()) viewerSocketConnect();
    window.addEventListener('scroll', updateGalleryPendingPill, { passive: true });
  }

  // sessionStorage の compare set（タブ内限定、要素は { id, short_id }。docs/ui-compare.md「Compare entry」）。
  // Gallery の選択モードでカードを押すとトグルし、#compare-bar がこの set を描く。
  var COMPARE_SET_KEY = 'chimera-compare-set';
  var COMPARE_MAX = 9;
  var compareHintTimer = null;
  var compareCardsObserver = null;
  var compareSyncQueued = false;

  function readCompareSet() {
    try {
      var raw = sessionStorage.getItem(COMPARE_SET_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(function (e) {
          return e && typeof e.id === 'string';
        })
        .slice(0, COMPARE_MAX);
    } catch (e) {
      return [];
    }
  }
  function writeCompareSet(entries) {
    try {
      sessionStorage.setItem(COMPARE_SET_KEY, JSON.stringify(entries));
    } catch (e) {
      // sessionStorage unavailable (private mode 等) -- compare setはタブ内限定で諦める
    }
  }
  function compareRef(entry) {
    return entry.short_id || entry.id;
  }
  function compareIndexOf(entries, id) {
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].id === id) return i;
    }
    return -1;
  }
  function compareSelecting() {
    return document.body.getAttribute('data-compare-select') === 'true';
  }
  function compareCountText(count) {
    return count + ' 枚を選択中' + (compareSelecting() ? '（' + COMPARE_MAX + ' 枚まで）' : '');
  }
  function updateCompareBar() {
    var entries = readCompareSet();
    var bar = document.getElementById('compare-bar');
    if (bar) {
      bar.classList.toggle('hidden', entries.length === 0 && !compareSelecting());
      if (!compareHintTimer) qs('#compare-count', bar).textContent = compareCountText(entries.length);
      var link = qs('#compare-link', bar);
      if (entries.length >= 2) {
        link.setAttribute('href', '/compare?ids=' + entries.map(compareRef).map(encodeURIComponent).join(','));
        link.removeAttribute('aria-disabled');
      } else {
        link.removeAttribute('href');
        link.setAttribute('aria-disabled', 'true');
      }
    }
    syncCompareCards(entries);
  }
  // 上限で押されたとき、枚数の欄を 2 秒だけ上限の知らせに差し替える。
  function showCompareLimitHint() {
    var count = qs('#compare-count');
    if (!count) return;
    if (compareHintTimer) clearTimeout(compareHintTimer);
    count.textContent = '選べるのは ' + COMPARE_MAX + ' 枚まで';
    compareHintTimer = setTimeout(function () {
      compareHintTimer = null;
      updateCompareBar();
    }, 2000);
  }

  function clearCompareLimitHint() {
    if (!compareHintTimer) return;
    clearTimeout(compareHintTimer);
    compareHintTimer = null;
  }

  function compareCardId(media) {
    var card = media.closest('.card');
    var group = card ? qs('.rating-group', card) : null;
    return group ? group.getAttribute('data-generation-id') : null;
  }
  // 選択の印はカードの JSX に持たせず、.card-media の data 属性と .thumb-link の aria で付け外しする。
  // 無限スクロール・スケルトンの差し替え・新着で入ったカードにも付くよう、モード中はグリッドの追加を見て描き直す。
  function syncCompareCards(entries) {
    var grid = galleryGrid();
    if (!grid) return;
    var selecting = compareSelecting();
    var order = {};
    entries.forEach(function (e, i) {
      order[e.id] = i + 1;
    });
    qsa('.card-media', grid).forEach(function (media) {
      var link = qs('.thumb-link', media);
      var id = compareCardId(media);
      if (!link || !id) return;
      if (!selecting) {
        if (!media.hasAttribute('data-compare-order')) return;
        media.removeAttribute('data-compare-order');
        link.removeAttribute('role');
        link.removeAttribute('aria-pressed');
        link.removeAttribute('aria-label');
        return;
      }
      var n = order[id];
      var value = n ? String(n) : '';
      if (media.getAttribute('data-compare-order') === value && link.hasAttribute('aria-pressed')) return;
      media.setAttribute('data-compare-order', value);
      link.setAttribute('role', 'button');
      link.setAttribute('aria-pressed', n ? 'true' : 'false');
      link.setAttribute('aria-label', link.getAttribute('data-short-id') + ' を比較に入れる');
    });
  }
  function scheduleCompareSync() {
    if (compareSyncQueued) return;
    compareSyncQueued = true;
    requestAnimationFrame(function () {
      compareSyncQueued = false;
      if (compareSelecting()) syncCompareCards(readCompareSet());
    });
  }
  function setCompareSelecting(on) {
    clearCompareLimitHint();
    if (on) document.body.setAttribute('data-compare-select', 'true');
    else document.body.removeAttribute('data-compare-select');
    var btn = qs('[data-compare-select-toggle]');
    if (btn) {
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.textContent = on ? '選ぶのをやめる' : '選んで比べる';
    }
    var grid = galleryGrid();
    if (grid && window.MutationObserver) {
      if (on && !compareCardsObserver) {
        compareCardsObserver = new MutationObserver(scheduleCompareSync);
        compareCardsObserver.observe(grid, { childList: true, subtree: true });
      } else if (!on && compareCardsObserver) {
        compareCardsObserver.disconnect();
        compareCardsObserver = null;
      }
    }
    updateCompareBar();
  }
  function toggleCompareCard(media) {
    var id = compareCardId(media);
    var link = qs('.thumb-link', media);
    if (!id || !link) return;
    var entries = readCompareSet();
    var idx = compareIndexOf(entries, id);
    if (idx === -1) {
      if (entries.length >= COMPARE_MAX) {
        showCompareLimitHint();
        return;
      }
      entries.push({ id: id, short_id: link.getAttribute('data-short-id') || null });
      track('compare.add', { generation_id: id, count: entries.length });
    } else {
      entries.splice(idx, 1);
      track('compare.remove', { generation_id: id, count: entries.length });
    }
    clearCompareLimitHint();
    writeCompareSet(entries);
    updateCompareBar();
  }
  function clearCompare() {
    var count = readCompareSet().length;
    clearCompareLimitHint();
    writeCompareSet([]);
    updateCompareBar();
    track('compare.clear', { count: count });
  }
  function selectingCardMedia(target) {
    if (!compareSelecting() || !target.closest) return null;
    var media = target.closest('.card-media');
    return media && media.closest('[data-gallery-grid]') ? media : null;
  }
  function initCompareBar() {
    // 選択モード中のカードは遷移せず set をトグルする。capture で先に拾い、既定の遷移だけを止める。
    document.addEventListener(
      'click',
      function (ev) {
        var media = selectingCardMedia(ev.target);
        if (!media) return;
        ev.preventDefault();
        toggleCompareCard(media);
      },
      true,
    );
    // Enter は <a> の click になるので、ボタンとして足すのは Space だけ。
    document.addEventListener(
      'keydown',
      function (ev) {
        if (ev.key === 'Escape' && compareSelecting()) {
          setCompareSelecting(false);
          return;
        }
        if (ev.key !== ' ') return;
        var media = selectingCardMedia(ev.target);
        if (!media || !ev.target.closest('.thumb-link')) return;
        ev.preventDefault();
        toggleCompareCard(media);
      },
      true,
    );
    document.addEventListener('click', function (ev) {
      if (!ev.target.closest) return;
      if (ev.target.closest('[data-compare-select-toggle]')) {
        setCompareSelecting(!compareSelecting());
        return;
      }
      if (ev.target.closest('#compare-clear')) {
        clearCompare();
        return;
      }
      var go = ev.target.closest('#compare-link');
      if (go && go.hasAttribute('href')) track('compare.open', { count: readCompareSet().length });
    });
    // 別ページで set を変えてから Back で戻ったとき (bfcache 復元) にバーと印を描き直す
    window.addEventListener('pageshow', function (ev) {
      if (ev.persisted) updateCompareBar();
    });
    updateCompareBar();
  }

  function initAbJudge() {
    const root = qs('.ab-root');
    if (!root) return;

    const pairsEl = document.getElementById('ab-pairs');
    let pairs = [];
    try { pairs = JSON.parse((pairsEl && pairsEl.textContent) || '[]'); } catch (e) { pairs = []; }

    const experimentId = root.getAttribute('data-experiment-id');
    const baselineRunId = root.getAttribute('data-baseline-run-id');
    const armRunId = root.getAttribute('data-arm-run-id');
    let judged = parseInt(root.getAttribute('data-judged') || '0', 10);
    const total = parseInt(root.getAttribute('data-total') || '0', 10);
    let index = 0;
    // キー連打で同じペアを二重 POST すると 2 件目の 409 で index が余分に進みペアを飛ばすので、送信中は受け付けない。
    let inFlight = false;

    const progressEl = qs('.ab-progress');
    const doneEl = qs('.ab-done', root);
    const areaEl = qs('.ab-pair-area', root);
    const seedEl = qs('.ab-seed-value', root);
    const leftLink = qs('.ab-side[data-side="left"]', root);
    const rightLink = qs('.ab-side[data-side="right"]', root);
    const leftImg = leftLink ? leftLink.querySelector('img') : null;
    const rightImg = rightLink ? rightLink.querySelector('img') : null;
    const voteButtons = qsa('.ab-vote', root);
    const revealEl = qs('.ab-reveal', root);
    const revealLineEl = qs('.ab-reveal-line', root);
    const nextBtn = qs('.ab-next', root);

    function updateProgress() {
      if (progressEl) progressEl.textContent = judged + ' / ' + total;
    }

    function setButtonsDisabled(disabled) {
      voteButtons.forEach(function (b) { b.disabled = disabled; });
    }

    function renderCurrent() {
      if (revealEl) revealEl.hidden = true;
      if (index >= pairs.length) {
        if (areaEl) areaEl.hidden = true;
        if (doneEl) doneEl.hidden = false;
        return;
      }
      const pair = pairs[index];
      if (seedEl) seedEl.textContent = String(pair.seed);
      if (leftImg) leftImg.src = pair.left.image_url;
      if (leftLink) leftLink.href = pair.left.image_url;
      if (rightImg) rightImg.src = pair.right.image_url;
      if (rightLink) rightLink.href = pair.right.image_url;
      setButtonsDisabled(false);
    }

    // reveal.render_diff の各行を "column: baseline → arm"（delta 付きは "column: <delta>"）に
    // まとめる。POST の 409（既に判定済み）は response body を持たないため、成功時のみ通る整形。
    function formatReveal(reveal) {
      var line = 'A = #' + reveal.left.run_index + ' (' + reveal.left.role + ') · B = #' + reveal.right.run_index + ' (' + reveal.right.role + ')';
      if (reveal.render_diff && reveal.render_diff.length > 0) {
        reveal.render_diff.forEach(function (d) {
          if (d.delta) {
            line += ' · ' + d.column + ': ' + d.delta;
          } else {
            line += ' · ' + d.column + ': ' + (d.baseline == null ? '—' : d.baseline) + ' → ' + (d.arm == null ? '—' : d.arm);
          }
        });
      } else {
        line += ' · 事実の差なし';
      }
      return line;
    }

    function showReveal(text) {
      if (revealLineEl) revealLineEl.textContent = text;
      if (revealEl) revealEl.hidden = false;
    }

    function advance() {
      index += 1;
      renderCurrent();
    }

    async function vote(verdict) {
      const pair = pairs[index];
      if (!pair || inFlight) return;
      inFlight = true;
      setButtonsDisabled(true);
      try {
        const res = await api('/api/v1/experiments/' + experimentId + '/judgments', 'POST', {
          baseline_run_id: baselineRunId,
          arm_run_id: armRunId,
          seed: pair.seed,
          left_generation_id: pair.left.id,
          right_generation_id: pair.right.id,
          verdict: verdict,
        });
        judged += 1;
        updateProgress();
        showReveal(formatReveal(res.reveal));
        track('judge.pick', { experiment_id: experimentId, verdict: verdict, seed: pair.seed, index: index, judged: judged });
      } catch (e) {
        if (e.status === 409) {
          judged += 1;
          updateProgress();
          showReveal('already judged');
          track('judge.pick', { experiment_id: experimentId, verdict: verdict, seed: pair.seed, index: index, judged: judged, duplicate: true });
          return;
        }
        trackError('judge.pick', e, { experiment_id: experimentId, verdict: verdict, seed: pair.seed, index: index });
        alert('判定できません: ' + e.message);
        setButtonsDisabled(false);
      } finally {
        inFlight = false;
      }
    }

    voteButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        vote(btn.getAttribute('data-verdict'));
      });
    });

    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        advance();
      });
    }

    document.addEventListener('keydown', function (ev) {
      if (!areaEl || areaEl.hidden) return;
      if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) return;
      if (revealEl && !revealEl.hidden) {
        if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') {
          ev.preventDefault();
          advance();
        }
        return;
      }
      if (ev.key === '1' || ev.key === 'ArrowLeft') vote('left');
      else if (ev.key === '2' || ev.key === 'ArrowRight') vote('right');
      else if (ev.key === '0' || ev.key === 't' || ev.key === 'T') vote('tie');
    });

    updateProgress();
    renderCurrent();
  }

  // Fires on submit before the normal GET navigation happens; preventDefault is intentionally not called.
  function initGalleryFilter() {
    document.addEventListener('submit', function (ev) {
      const form = ev.target.closest('.filter-form');
      if (!form) return;
      const fields = {};
      new FormData(form).forEach(function (value, key) {
        if (value !== '') fields[key] = value;
      });
      track('gallery.filter', fields);
    });
  }

  // 同じ理由で preventDefault は呼ばない (src/ui/components/ViewSwitch.tsx, .bad-toggle)。
  function initGalleryView() {
    document.addEventListener('click', function (ev) {
      const viewLink = ev.target.closest ? ev.target.closest('.view-switch a') : null;
      const badLink = ev.target.closest ? ev.target.closest('.bad-toggle') : null;
      if (viewLink) {
        const badToggle = qs('.bad-toggle');
        const bad = badToggle ? badToggle.getAttribute('aria-pressed') === 'true' : false;
        track('gallery.view', { view: viewLink.getAttribute('data-view'), bad: bad });
      } else if (badLink) {
        const currentView = qs('.view-switch a[aria-current="true"]');
        const view = currentView ? currentView.getAttribute('data-view') : null;
        const bad = badLink.getAttribute('aria-pressed') !== 'true';
        track('gallery.view', { view: view, bad: bad });
      }
    });
  }

  // Fetches .load-more's href with partial=1, appended as an HTML fragment (cards + the next
  // .load-more link, or nothing). Only galleries without a timeline (ids=) page this way; the
  // timeline gallery lays out skeleton frames for every slot instead (initGalleryTimeline).
  var galleryLoadMoreInFlight = false;
  var galleryScrollObserver = null;

  function galleryPartialUrl(href) {
    const url = new URL(href, location.href);
    url.searchParams.set('partial', '1');
    return url.toString();
  }

  // history.state keeps what Back needs: galleryUntil is the cursor of the last loaded card
  // ('end' once the list is exhausted, accepted by the server as ?until=) for the ids= gallery;
  // the timeline gallery records the anchor card's slot / index / on-screen position.
  function setGalleryState(patch) {
    try {
      history.replaceState(Object.assign({}, history.state, patch), '');
    } catch (e) {}
  }

  function galleryCursorOf(link) {
    return link ? new URL(link.getAttribute('href'), location.href).searchParams.get('cursor') : null;
  }

  function recordGalleryUntil(grid) {
    const cursor = galleryCursorOf(qs('.load-more', grid));
    setGalleryState({ galleryUntil: cursor || 'end' });
  }

  function galleryIndexInSlot(card) {
    const slot = card.getAttribute('data-slot');
    let k = 0;
    for (let p = card.previousElementSibling; p; p = p.previousElementSibling) {
      const ps = p.getAttribute('data-slot');
      if (ps === null) continue;
      if (ps !== slot) break;
      k++;
    }
    return k;
  }

  function recordGalleryAnchor(card) {
    if (!card) return;
    const thumb = qs('.thumb-link', card);
    setGalleryState({
      galleryAnchor: thumb ? thumb.getAttribute('data-short-id') : null,
      galleryAnchorSlot: card.getAttribute('data-slot'),
      galleryAnchorIndex: galleryIndexInSlot(card),
      galleryAnchorTop: card.getBoundingClientRect().top,
      galleryScrollY: window.scrollY,
    });
  }

  // Cards are in document order, so the first one whose bottom is below the viewport top is found by bisection.
  function topVisibleGalleryCard(grid) {
    const cards = qsa('.card', grid);
    let lo = 0;
    let hi = cards.length - 1;
    if (hi < 0) return null;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cards[mid].getBoundingClientRect().bottom > 0) hi = mid;
      else lo = mid + 1;
    }
    return cards[lo];
  }

  function appendGalleryFragment(grid, link, html) {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html;
    const nextLoadMore = wrapper.querySelector('.load-more');
    qsa('.card, .gallery-date-header, .gallery-slot-header, .load-more', wrapper).forEach(function (node) {
      if (node !== nextLoadMore) grid.insertBefore(node, link);
    });
    link.remove();
    if (nextLoadMore) grid.appendChild(nextLoadMore);
    reflowGalleryHeaders(grid);
    fillGalleryCounts(grid);
    return nextLoadMore;
  }

  async function loadMoreGalleryCards(link) {
    const grid = document.querySelector('[data-gallery-grid]');
    if (!grid || !link) return false;
    if (galleryLoadMoreInFlight) return false;
    galleryLoadMoreInFlight = true;
    if (galleryScrollObserver) galleryScrollObserver.unobserve(link);
    try {
      const res = await fetch(galleryPartialUrl(link.getAttribute('href')));
      if (!res.ok) return false;
      const nextLoadMore = appendGalleryFragment(grid, link, await res.text());
      if (nextLoadMore && galleryScrollObserver) galleryScrollObserver.observe(nextLoadMore);
      recordGalleryUntil(grid);
      return true;
    } catch (e) {
      trackError('gallery.load_more', e, {});
      return false;
    } finally {
      galleryLoadMoreInFlight = false;
    }
  }

  // Back from a detail page re-renders only the first page, so the cards loaded by infinite scroll
  // are fetched again (?until=) and the clicked card is put back where it was on screen.
  async function restoreGalleryCards(grid, olderLink, state) {
    galleryLoadMoreInFlight = true;
    grid.style.visibility = 'hidden';
    try {
      const url = new URL(galleryPartialUrl(olderLink.getAttribute('href')));
      url.searchParams.set('until', state.galleryUntil);
      const res = await fetch(url.toString());
      if (res.ok) {
        appendGalleryFragment(grid, olderLink, await res.text());
        recordGalleryUntil(grid);
      }
      const anchor = qsa('.thumb-link', grid).find(function (a) {
        return a.getAttribute('data-short-id') === state.galleryAnchor;
      });
      if (anchor && typeof state.galleryAnchorTop === 'number') {
        const card = anchor.closest('.card') || anchor;
        window.scrollBy(0, card.getBoundingClientRect().top - state.galleryAnchorTop);
      } else if (typeof state.galleryScrollY === 'number') {
        window.scrollTo(0, state.galleryScrollY);
      }
      return true;
    } catch (e) {
      trackError('gallery.restore', e, {});
      return false;
    } finally {
      grid.style.visibility = '';
      galleryLoadMoreInFlight = false;
    }
  }

  function isBackForwardNavigation() {
    const nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    return !!nav && nav.type === 'back_forward';
  }

  function initGalleryInfiniteScroll() {
    const grid = document.querySelector('[data-gallery-grid]');
    if (!grid || !window.IntersectionObserver || galleryInlineTimeline()) return;
    galleryScrollObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) loadMoreGalleryCards(entry.target);
      });
    });

    grid.addEventListener('click', function (ev) {
      const thumb = ev.target.closest ? ev.target.closest('.thumb-link') : null;
      if (thumb) recordGalleryAnchor(thumb.closest('.card'));
    });
    window.addEventListener('pagehide', function () {
      recordGalleryAnchor(topVisibleGalleryCard(grid));
    });

    const initial = qs('.load-more', grid);
    const state = history.state || {};
    const restoring = !!(isBackForwardNavigation() && initial && state.galleryUntil);
    if (!restoring && state.galleryUntil) setGalleryState({ galleryUntil: null });
    if (restoring) history.scrollRestoration = 'manual';
    const done = restoring ? restoreGalleryCards(grid, initial, state) : Promise.resolve(false);
    done.then(function () {
      const link = qs('.load-more', grid);
      if (link) galleryScrollObserver.observe(link);
    });
  }

  // ---- Gallery timeline: 15-minute JST slot headers + the right-edge rail (docs/ui-gallery.md「Gallery」) ----
  var GALLERY_WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
  var galleryTimeline = { ready: false, slots: [], counts: {}, index: {}, days: {}, dayOrder: [], starts: [], total: 0, fraction: 0, dragging: false, dragFraction: 0, refreshTimer: null, frame: 0 };

  function galleryPad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function galleryDateLabel(dateKey) {
    const p = dateKey.split('-');
    const d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
    return Number(p[1]) + '月' + Number(p[2]) + '日（' + GALLERY_WEEKDAYS[d.getUTCDay()] + '）';
  }

  function gallerySlotRange(slot) {
    let hh = Number(slot.slice(11, 13));
    let mm = Number(slot.slice(14, 16)) + 15;
    if (mm === 60) {
      hh = (hh + 1) % 24;
      mm = 0;
    }
    return slot.slice(11, 16) + '–' + galleryPad2(hh) + ':' + galleryPad2(mm);
  }

  function galleryMakeDateHeader(date) {
    const el = document.createElement('div');
    el.className = 'gallery-date-header';
    el.setAttribute('data-date-header', date);
    el.appendChild(document.createTextNode(galleryDateLabel(date)));
    const small = document.createElement('small');
    small.setAttribute('data-count-date', date);
    el.appendChild(small);
    return el;
  }

  function galleryMakeSlotHeader(slot) {
    const el = document.createElement('div');
    el.className = 'gallery-slot-header';
    el.setAttribute('data-slot-header', slot);
    const b = document.createElement('b');
    b.textContent = gallerySlotRange(slot);
    const span = document.createElement('span');
    span.setAttribute('data-count-slot', slot);
    el.appendChild(b);
    el.appendChild(span);
    return el;
  }

  // Headers must precede exactly the first card of each date / slot run. Fragments, live insertion
  // and card removal leave duplicates or orphans at the seams, so the grid is normalized here.
  function reflowGalleryHeaders(grid) {
    const headers = qsa('.gallery-date-header, .gallery-slot-header', grid);
    for (let i = headers.length - 1; i >= 0; i--) {
      const h = headers[i];
      const next = h.nextElementSibling;
      const slot = h.getAttribute('data-slot-header');
      let orphan;
      if (slot) {
        orphan = !next || next.getAttribute('data-slot') !== slot;
      } else {
        const date = h.getAttribute('data-date-header');
        const nextDate = next ? (next.getAttribute('data-slot') || next.getAttribute('data-slot-header') || '').slice(0, 10) : '';
        orphan = nextDate !== date;
      }
      if (orphan) h.remove();
    }
    let lastSlot = null;
    let lastDate = null;
    Array.prototype.slice.call(grid.children).forEach(function (node) {
      const dateHeader = node.getAttribute('data-date-header');
      const slotHeader = node.getAttribute('data-slot-header');
      if (dateHeader) {
        if (dateHeader === lastDate) node.remove();
        else lastDate = dateHeader;
        return;
      }
      if (slotHeader) {
        if (slotHeader === lastSlot) node.remove();
        else lastSlot = slotHeader;
        return;
      }
      const slot = node.getAttribute('data-slot');
      if (!slot || slot === lastSlot) return;
      const date = slot.slice(0, 10);
      if (date !== lastDate) {
        grid.insertBefore(galleryMakeDateHeader(date), node);
        lastDate = date;
      }
      grid.insertBefore(galleryMakeSlotHeader(slot), node);
      lastSlot = slot;
    });
    galleryFill.headers = null;
  }

  function fillGalleryCounts(root) {
    const tl = galleryTimeline;
    if (!tl.ready) return;
    qsa('[data-count-slot]', root).forEach(function (el) {
      const n = tl.counts[el.getAttribute('data-count-slot')];
      el.textContent = n ? ' · ' + n + ' 枚' : '';
    });
    qsa('[data-count-date]', root).forEach(function (el) {
      const day = tl.days[el.getAttribute('data-count-date')];
      el.textContent = day ? day.count.toLocaleString() + ' 枚 · ' + day.slots + ' 枠' : '';
    });
  }

  function buildGalleryTimeline(slots) {
    const tl = galleryTimeline;
    tl.slots = slots;
    tl.counts = {};
    tl.index = {};
    tl.days = {};
    tl.dayOrder = [];
    tl.starts = [];
    tl.total = 0;
    slots.forEach(function (s, i) {
      tl.counts[s.slot] = s.count;
      tl.index[s.slot] = i;
      tl.starts.push(tl.total);
      tl.total += s.count;
      const date = s.slot.slice(0, 10);
      if (!tl.days[date]) {
        tl.days[date] = { count: 0, slots: 0, first: i };
        tl.dayOrder.push(date);
      }
      tl.days[date].count += s.count;
      tl.days[date].slots += 1;
    });
    tl.ready = slots.length > 0 && tl.total > 0;
    const count = qs('[data-gallery-count]');
    if (count) count.textContent = tl.total.toLocaleString() + ' 枚';
  }

  function galleryRailSlotAt(f) {
    const tl = galleryTimeline;
    const target = f * tl.total;
    let lo = 0;
    let hi = tl.slots.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (tl.starts[mid] <= target) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  function galleryRailEls() {
    const rail = document.getElementById('gallery-rail');
    if (!rail) return null;
    return { rail: rail, track: qs('.gallery-rail-track', rail), thumb: qs('.gallery-rail-thumb', rail), bubble: qs('.gallery-rail-bubble', rail) };
  }

  function showGalleryBubble(f) {
    const els = galleryRailEls();
    const tl = galleryTimeline;
    if (!els || !tl.ready) return;
    const s = tl.slots[galleryRailSlotAt(f)];
    els.bubble.style.top = f * 100 + '%';
    qs('b', els.bubble).textContent = galleryDateLabel(s.slot.slice(0, 10)) + ' ' + gallerySlotRange(s.slot);
    qs('span', els.bubble).textContent = s.count + ' 枚';
  }

  function layoutGalleryRailLabels() {
    const els = galleryRailEls();
    if (!els) return;
    const h = els.track.clientHeight;
    let lastTop = -100;
    qsa('.gallery-rail-label', els.track).forEach(function (label) {
      const top = parseFloat(label.style.top) / 100 * h;
      const hide = top - lastTop < 14;
      label.style.display = hide ? 'none' : '';
      if (!hide) lastTop = top;
    });
  }

  function galleryRailFraction(ev, track) {
    const r = track.getBoundingClientRect();
    return Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
  }

  // nav と、sticky なら toolbar の下端。スマホの toolbar は流れるので、スクロールで nav の下へ消えたら nav の下端になる。
  function galleryStickyBottom() {
    const toolbar = qs('.gallery-toolbar');
    const nav = qs('.nav');
    const navBottom = nav ? nav.getBoundingClientRect().bottom : 0;
    return toolbar ? Math.max(navBottom, toolbar.getBoundingClientRect().bottom) : navBottom;
  }

  function galleryStickyOffset(grid) {
    const top = galleryStickyBottom();
    const dateHeader = qs('.gallery-date-header', grid);
    return top + (dateHeader ? dateHeader.offsetHeight : 0);
  }

  // Scrolls to the fraction f of the rail. Every slot has its frames laid out already, so the
  // target is always in the DOM; the cards there fill in as they come near the viewport.
  function jumpGalleryTimeline(f) {
    const grid = galleryGrid();
    const tl = galleryTimeline;
    if (!grid || !tl.ready) return false;
    const idx = galleryRailSlotAt(f);
    const s = tl.slots[idx];
    const header = grid.querySelector('[data-slot-header="' + s.slot + '"]');
    if (!header) return false;
    const cards = qsa('.card[data-slot="' + s.slot + '"]', grid);
    const within = Math.min(Math.max(f * tl.total - tl.starts[idx], 0), s.count);
    const k = Math.floor(within);
    const target = k > 0 && cards.length > 0 ? cards[Math.min(k, cards.length - 1)] : header;
    const gap = target === header ? 4 : 0;
    window.scrollTo(0, window.scrollY + target.getBoundingClientRect().top - galleryStickyOffset(grid) - gap);
    return true;
  }

  // The topmost visible card gives the slot and the position inside it.
  function syncGalleryThumb() {
    const tl = galleryTimeline;
    const els = galleryRailEls();
    const grid = galleryGrid();
    if (!els || !grid || !tl.ready || tl.dragging) return;
    const cards = qsa('.card[data-slot]', grid);
    if (cards.length === 0) return;
    const offset = galleryStickyOffset(grid);
    let lo = 0;
    let hi = cards.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cards[mid].getBoundingClientRect().bottom > offset) hi = mid;
      else lo = mid + 1;
    }
    const card = cards[lo];
    const slot = card.getAttribute('data-slot');
    const idx = tl.index[slot];
    if (idx === undefined) return;
    const k = galleryIndexInSlot(card);
    const r = card.getBoundingClientRect();
    const cardFrac = r.height > 0 ? Math.min(1, Math.max(0, (offset - r.top) / r.height)) : 0;
    const f = Math.min(1, (tl.starts[idx] + Math.min(k + cardFrac, tl.slots[idx].count)) / tl.total);
    tl.fraction = f;
    els.thumb.style.top = f * 100 + '%';
    els.rail.setAttribute('aria-valuenow', String(Math.round(f * 100)));
    els.rail.setAttribute('aria-valuetext', galleryDateLabel(slot.slice(0, 10)) + ' ' + gallerySlotRange(slot));
    showGalleryBubble(f);
  }

  function scheduleGalleryThumbSync() {
    const tl = galleryTimeline;
    if (tl.frame) return;
    tl.frame = requestAnimationFrame(function () {
      tl.frame = 0;
      syncGalleryThumb();
    });
  }

  function createGalleryRail() {
    const rail = document.createElement('div');
    rail.id = 'gallery-rail';
    rail.className = 'gallery-rail';
    rail.tabIndex = 0;
    rail.setAttribute('role', 'slider');
    rail.setAttribute('aria-label', '日時へ移動');
    rail.setAttribute('aria-valuemin', '0');
    rail.setAttribute('aria-valuemax', '100');
    rail.innerHTML =
      '<div class="gallery-rail-track"><div class="gallery-rail-line"></div><div class="gallery-rail-thumb"></div>' +
      '<div class="gallery-rail-bubble"><b></b><span></span></div></div>';
    const track = qs('.gallery-rail-track', rail);
    const tl = galleryTimeline;
    const finish = function () {
      tl.dragging = false;
      rail.classList.remove('dragging');
    };
    rail.addEventListener('pointerdown', function (ev) {
      tl.dragging = true;
      rail.classList.add('dragging');
      rail.setPointerCapture(ev.pointerId);
      const f = galleryRailFraction(ev, track);
      tl.dragFraction = f;
      showGalleryBubble(f);
      qs('.gallery-rail-thumb', rail).style.top = f * 100 + '%';
      jumpGalleryTimeline(f);
    });
    rail.addEventListener('pointermove', function (ev) {
      const f = galleryRailFraction(ev, track);
      showGalleryBubble(f);
      if (tl.dragging) {
        tl.dragFraction = f;
        qs('.gallery-rail-thumb', rail).style.top = f * 100 + '%';
        jumpGalleryTimeline(f);
      }
    });
    rail.addEventListener('pointerup', function (ev) {
      if (!tl.dragging) return;
      const f = galleryRailFraction(ev, track);
      finish();
      jumpGalleryTimeline(f);
      syncGalleryThumb();
    });
    rail.addEventListener('pointercancel', finish);
    rail.addEventListener('mouseleave', syncGalleryThumb);
    rail.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown' || ev.key === 'PageDown') {
        jumpGalleryTimeline(Math.min(1, tl.fraction + 0.02));
        ev.preventDefault();
      } else if (ev.key === 'ArrowUp' || ev.key === 'PageUp') {
        jumpGalleryTimeline(Math.max(0, tl.fraction - 0.02));
        ev.preventDefault();
      }
    });
    document.body.appendChild(rail);
    return rail;
  }

  function renderGalleryRail() {
    const tl = galleryTimeline;
    let rail = document.getElementById('gallery-rail');
    if (!tl.ready) {
      if (rail) rail.hidden = true;
      return;
    }
    if (!rail) rail = createGalleryRail();
    rail.hidden = false;
    const track = qs('.gallery-rail-track', rail);
    qsa('.gallery-rail-label, .gallery-rail-dot', track).forEach(function (el) {
      el.remove();
    });
    tl.dayOrder.forEach(function (date) {
      const label = document.createElement('div');
      label.className = 'gallery-rail-label';
      label.style.top = (tl.starts[tl.days[date].first] / tl.total) * 100 + '%';
      label.textContent = Number(date.slice(5, 7)) + '/' + Number(date.slice(8));
      track.appendChild(label);
    });
    tl.slots.forEach(function (s, i) {
      if (s.count < 20) return;
      const dot = document.createElement('div');
      dot.className = 'gallery-rail-dot';
      dot.style.top = ((tl.starts[i] + s.count / 2) / tl.total) * 100 + '%';
      track.appendChild(dot);
    });
    layoutGalleryRailLabels();
    syncGalleryThumb();
  }

  // ---- Gallery skeleton layout: every slot's frames exist up front (docs/ui-gallery.md「Gallery timeline」) ----
  // The inline timeline (#gallery-timeline-data) names every slot and its count, so the whole list is
  // laid out with fixed-size frames at once; real cards replace them one-for-one as they near the viewport.
  var galleryFill = { inFlight: 0, busy: {}, retryAt: {}, headers: null, frame: 0, timer: 0 };
  var GALLERY_FILL_MAX_IN_FLIGHT = 3;
  var GALLERY_FILL_MAX_CARDS = 200;

  // Returns the slots only when there is something to lay out; null selects the old paging behaviour.
  function galleryInlineTimeline() {
    const el = document.getElementById('gallery-timeline-data');
    if (!el) return null;
    try {
      const data = JSON.parse(el.textContent);
      if (!data || !Array.isArray(data.slots) || data.slots.length === 0) return null;
      return data.slots;
    } catch (e) {
      return null;
    }
  }

  function galleryDateHeaderHtml(date) {
    return '<div class="gallery-date-header" data-date-header="' + date + '">' + galleryDateLabel(date) + '<small data-count-date="' + date + '"></small></div>';
  }

  function gallerySlotHeaderHtml(slot) {
    return '<div class="gallery-slot-header" data-slot-header="' + slot + '"><b>' + gallerySlotRange(slot) + '</b><span data-count-slot="' + slot + '"></span></div>';
  }

  function gallerySkeletonHtml(slot, n) {
    return n > 0 ? ('<div class="card card-skeleton" data-slot="' + slot + '"></div>').repeat(n) : '';
  }

  // Headers + frames for slots[from, to). A date header is added whenever the date differs from prevDate.
  function galleryRunHtml(slots, from, to, prevDate) {
    const parts = [];
    let date = prevDate;
    for (let i = from; i < to; i++) {
      const s = slots[i];
      const d = s.slot.slice(0, 10);
      if (d !== date) {
        parts.push(galleryDateHeaderHtml(d));
        date = d;
      }
      parts.push(gallerySlotHeaderHtml(s.slot), gallerySkeletonHtml(s.slot, s.count));
    }
    return parts.join('');
  }

  // The server rendered the first page (the page starting at the at= slot in at mode). Frames for
  // the rest of that page's last slot and every older slot go after it, frames for newer slots
  // (at mode) go before it, and the viewport stays on the first real card.
  function galleryBuildSkeletons(grid, keepViewport) {
    const tl = galleryTimeline;
    qsa('.load-more, .load-newer', grid).forEach(function (el) {
      el.remove();
    });
    const cards = qsa('.card[data-slot]', grid);
    if (cards.length === 0) return;
    const first = cards[0];
    const firstIdx = tl.index[first.getAttribute('data-slot')];
    const lastSlot = cards[cards.length - 1].getAttribute('data-slot');
    const lastIdx = tl.index[lastSlot];
    if (firstIdx === undefined || lastIdx === undefined) return;
    let lastSlotCards = 0;
    for (let i = cards.length - 1; i >= 0 && cards[i].getAttribute('data-slot') === lastSlot; i--) lastSlotCards++;

    const before = first.getBoundingClientRect().top;
    const older = gallerySkeletonHtml(lastSlot, tl.counts[lastSlot] - lastSlotCards) + galleryRunHtml(tl.slots, lastIdx + 1, tl.slots.length, lastSlot.slice(0, 10));
    grid.insertAdjacentHTML('beforeend', older);
    if (firstIdx > 0) grid.insertAdjacentHTML('afterbegin', galleryRunHtml(tl.slots, 0, firstIdx, null));
    reflowGalleryHeaders(grid);
    if (keepViewport && firstIdx > 0) window.scrollBy(0, first.getBoundingClientRect().top - before);
  }

  function galleryHeaderList(grid) {
    if (!galleryFill.headers) galleryFill.headers = qsa('.gallery-slot-header', grid);
    return galleryFill.headers;
  }

  // Frames always trail the real cards of a slot, so the last element of the run says whether any are left.
  function galleryRunHasFrames(grid, headers, i) {
    let end = i + 1 < headers.length ? headers[i + 1].previousElementSibling : grid.lastElementChild;
    while (end && end.classList.contains('gallery-date-header')) end = end.previousElementSibling;
    return !!end && end.classList.contains('card-skeleton');
  }

  // The next group of adjacent slots to fetch: slots with frames still pending inside 1.5 viewports
  // of the screen, split into runs of adjacent slots of at most 200 cards, nearest to the screen centre first.
  function galleryNextFillBatch(grid) {
    const tl = galleryTimeline;
    const headers = galleryHeaderList(grid);
    if (headers.length === 0) return null;
    const vh = window.innerHeight;
    const lo = -vh * 1.5;
    const hi = vh * 2.5;
    const center = vh / 2;
    let a = 0;
    let b = headers.length - 1;
    while (a < b) {
      const mid = (a + b + 1) >> 1;
      if (headers[mid].getBoundingClientRect().top <= lo) a = mid;
      else b = mid - 1;
    }
    const now = Date.now();
    const batches = [];
    let cur = null;
    for (let i = a; i < headers.length; i++) {
      const top = headers[i].getBoundingClientRect().top;
      if (top > hi) break;
      const slot = headers[i].getAttribute('data-slot-header');
      const pending = galleryRunHasFrames(grid, headers, i) && !galleryFill.busy[slot] && !(galleryFill.retryAt[slot] > now);
      if (!pending) {
        cur = null;
        continue;
      }
      const bottom = i + 1 < headers.length ? headers[i + 1].getBoundingClientRect().top : Infinity;
      const dist = center < top ? top - center : center > bottom ? center - bottom : 0;
      const count = tl.counts[slot] || 1;
      const idx = tl.index[slot];
      if (cur && cur.lastIdx + 1 === idx && cur.cards + count <= GALLERY_FILL_MAX_CARDS) {
        cur.slots.push(slot);
        cur.cards += count;
        cur.lastIdx = idx;
        cur.dist = Math.min(cur.dist, dist);
      } else {
        cur = { slots: [slot], cards: count, lastIdx: idx, dist: dist };
        batches.push(cur);
      }
    }
    let best = null;
    batches.forEach(function (x) {
      if (!best || x.dist < best.dist) best = x;
    });
    return best ? best.slots : null;
  }

  // Replaces the frames of one slot with the fetched cards. Cards already in the slot's run (live
  // arrivals, the rest of the first page) are kept and not duplicated. Returns true when the slot's
  // real count turned out different from the timeline's.
  function galleryReplaceSlot(grid, slot, cards) {
    const header = grid.querySelector('[data-slot-header="' + slot + '"]');
    if (!header) return false;
    const have = {};
    const frames = [];
    let real = 0;
    for (let el = header.nextElementSibling; el && el.getAttribute('data-slot') === slot; el = el.nextElementSibling) {
      if (el.classList.contains('card-skeleton')) {
        frames.push(el);
      } else {
        real++;
        const a = qs('.thumb-link', el);
        if (a) have[a.getAttribute('data-short-id')] = true;
      }
    }
    if (frames.length === 0) return false;
    const fresh = cards.filter(function (card) {
      const a = qs('.thumb-link', card);
      return !(a && have[a.getAttribute('data-short-id')]);
    });
    const frag = document.createDocumentFragment();
    fresh.forEach(function (card) {
      frag.appendChild(card);
      qsa('[data-request-id]', card).forEach(registerRequestElement);
    });
    grid.insertBefore(frag, frames[0]);
    frames.forEach(function (el) {
      el.remove();
    });
    return real + fresh.length !== galleryTimeline.counts[slot];
  }

  async function galleryFillSlots(grid, slots) {
    const fill = galleryFill;
    slots.forEach(function (s) {
      fill.busy[s] = true;
    });
    fill.inFlight++;
    try {
      const url = new URL(location.href);
      ['cursor', 'until', 'partial', 'after', 'at', 'limit', 'slot_from', 'slot_to'].forEach(function (k) {
        url.searchParams.delete(k);
      });
      url.searchParams.set('slot_from', slots[slots.length - 1]);
      url.searchParams.set('slot_to', slots[0]);
      url.searchParams.set('partial', '1');
      const res = await fetch(url.toString());
      if (!res.ok) throw new Error('status ' + res.status);
      const wrapper = document.createElement('div');
      wrapper.innerHTML = await res.text();
      const bySlot = {};
      qsa('.card[data-slot]', wrapper).forEach(function (card) {
        const slot = card.getAttribute('data-slot');
        (bySlot[slot] = bySlot[slot] || []).push(card);
      });
      const tl = galleryTimeline;
      let mismatch = false;
      slots.forEach(function (slot) {
        if (galleryReplaceSlot(grid, slot, bySlot[slot] || [])) {
          mismatch = true;
          const run = qsa('.card[data-slot="' + slot + '"]', grid).length;
          tl.slots = tl.slots
            .map(function (s) {
              return s.slot === slot ? { slot: slot, count: run } : s;
            })
            .filter(function (s) {
              return s.count > 0;
            });
        }
      });
      if (mismatch) {
        buildGalleryTimeline(tl.slots);
        reflowGalleryHeaders(grid);
        fillGalleryCounts(grid);
        renderGalleryRail();
      }
    } catch (e) {
      trackError('gallery.fill', e, { slots: slots.length });
      slots.forEach(function (s) {
        fill.retryAt[s] = Date.now() + 5000;
      });
      clearTimeout(fill.timer);
      fill.timer = setTimeout(pumpGalleryFill, 5000);
    } finally {
      slots.forEach(function (s) {
        delete fill.busy[s];
      });
      fill.inFlight--;
      pumpGalleryFill();
    }
  }

  function pumpGalleryFill() {
    const grid = galleryGrid();
    if (!grid || !galleryTimeline.ready || !galleryInlineTimelineActive) return;
    while (galleryFill.inFlight < GALLERY_FILL_MAX_IN_FLIGHT) {
      const batch = galleryNextFillBatch(grid);
      if (!batch) return;
      galleryFillSlots(grid, batch);
    }
  }

  function scheduleGalleryFill() {
    if (galleryFill.frame) return;
    galleryFill.frame = requestAnimationFrame(function () {
      galleryFill.frame = 0;
      pumpGalleryFill();
    });
  }

  // Back: put the anchor card (by short_id when it is still there, else by slot + index) back at its recorded screen position.
  function restoreGalleryAnchor(grid, state) {
    let card = null;
    if (state.galleryAnchor) {
      const a = qsa('.thumb-link', grid).find(function (x) {
        return x.getAttribute('data-short-id') === state.galleryAnchor;
      });
      card = a ? a.closest('.card') : null;
    }
    if (!card && state.galleryAnchorSlot) {
      const cards = qsa('.card[data-slot="' + state.galleryAnchorSlot + '"]', grid);
      card = cards[Math.min(state.galleryAnchorIndex || 0, cards.length - 1)] || null;
    }
    if (card && typeof state.galleryAnchorTop === 'number') {
      window.scrollBy(0, card.getBoundingClientRect().top - state.galleryAnchorTop);
    } else if (typeof state.galleryScrollY === 'number') {
      window.scrollTo(0, state.galleryScrollY);
    }
  }

  var galleryInlineTimelineActive = false;

  function setupGallerySkeleton(grid, slots) {
    buildGalleryTimeline(slots);
    if (!galleryTimeline.ready) return;
    galleryInlineTimelineActive = true;
    const state = history.state || {};
    const restoring = isBackForwardNavigation() && !!state.galleryAnchorSlot;
    galleryBuildSkeletons(grid, !restoring);
    if (restoring) {
      history.scrollRestoration = 'manual';
      restoreGalleryAnchor(grid, state);
    }
    grid.addEventListener('click', function (ev) {
      const thumb = ev.target.closest ? ev.target.closest('.thumb-link') : null;
      if (thumb) recordGalleryAnchor(thumb.closest('.card'));
    });
    window.addEventListener('pagehide', function () {
      recordGalleryAnchor(topVisibleGalleryCard(grid));
    });
    window.addEventListener('scroll', scheduleGalleryFill, { passive: true });
    window.addEventListener('resize', scheduleGalleryFill);
    fillGalleryCounts(grid);
    renderGalleryRail();
    pumpGalleryFill();
  }

  async function fetchGalleryTimeline() {
    const grid = galleryGrid();
    const query = grid ? grid.getAttribute('data-timeline-query') : null;
    if (!grid || query === null) return;
    try {
      const res = await fetch('/api/v1/generations/timeline' + (query ? '?' + query : ''));
      if (!res.ok) return;
      const data = await res.json();
      buildGalleryTimeline(Array.isArray(data.slots) ? data.slots : []);
      fillGalleryCounts(grid);
      renderGalleryRail();
    } catch (e) {
      trackError('gallery.timeline', e, {});
    }
  }

  function scheduleGalleryTimelineRefresh() {
    const tl = galleryTimeline;
    if (!galleryGrid() || galleryGrid().getAttribute('data-timeline-query') === null) return;
    clearTimeout(tl.refreshTimer);
    tl.refreshTimer = setTimeout(fetchGalleryTimeline, 800);
  }

  function updateGalleryStickyTop() {
    const grid = galleryGrid();
    const toolbar = qs('.gallery-toolbar');
    const nav = qs('.nav');
    if (!grid || !toolbar || !nav) return;
    const sticky = getComputedStyle(toolbar).position === 'sticky';
    grid.style.setProperty('--gallery-sticky-top', nav.offsetHeight + (sticky ? toolbar.offsetHeight : 0) + 'px');
  }

  function initGalleryTimeline() {
    const grid = galleryGrid();
    if (!grid) return;
    updateGalleryStickyTop();
    const toolbar = qs('.gallery-toolbar');
    if (toolbar && window.ResizeObserver) new ResizeObserver(updateGalleryStickyTop).observe(toolbar);
    window.addEventListener('resize', function () {
      updateGalleryStickyTop();
      layoutGalleryRailLabels();
      scheduleGalleryThumbSync();
    });
    window.addEventListener('scroll', scheduleGalleryThumbSync, { passive: true });
    const slots = galleryInlineTimeline();
    if (slots) setupGallerySkeleton(grid, slots);
    else fetchGalleryTimeline();
  }

  // ---- ワークベンチ (/work/:shortId, docs/ui-workbench.md「Workbench」) ----
  var WB_PHASES = [
    { no: 1, label: '描き直し' },
    { no: 2, label: '彩度' },
    { no: 3, label: 'フチ' },
    { no: 4, label: '背景' },
    { no: 5, label: '軌跡' },
    { no: 6, label: '光' },
    { no: 7, label: 'ボケ' },
  ];
  var WB_LAST = WB_PHASES.length;

  function wbEl(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function wbRound(v) {
    return Math.round(v * 10000) / 10000;
  }

  // The visible box of an object-fit: contain image inside its pane: [left, top, width, height] in px.
  function wbContainBox(paneWidth, paneHeight, imageWidth, imageHeight) {
    var scale = Math.min(paneWidth / imageWidth, paneHeight / imageHeight);
    var w = imageWidth * scale;
    var h = imageHeight * scale;
    return [(paneWidth - w) / 2, (paneHeight - h) / 2, w, h];
  }

  // 5 軌跡 (docs/worker-protocol-payload-finish.md「trail」): the same centripetal Catmull-Rom as the worker, in pixel space, phantom ends 2*p0 - p1.
  function wbCatmull(p0, p1, p2, p3, t) {
    function knot(a, b) { return Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]))); }
    var t1 = knot(p0, p1);
    var t2 = t1 + knot(p1, p2);
    var t3 = t2 + knot(p2, p3);
    var tt = t1 + (t2 - t1) * t;
    function lerp(a, b, ta, tb) {
      return [((tb - tt) * a[0] + (tt - ta) * b[0]) / (tb - ta), ((tb - tt) * a[1] + (tt - ta) * b[1]) / (tb - ta)];
    }
    var a1 = lerp(p0, p1, 0, t1);
    var a2 = lerp(p1, p2, t1, t2);
    var a3 = lerp(p2, p3, t2, t3);
    return lerp(lerp(a1, a2, 0, t2), lerp(a2, a3, t1, t3), t1, t2);
  }

  // Per control segment, its stretches in px and whether each is in front under rule (both / split / start).
  function wbTrailPieces(points, front, rule, curve, w, h, ox, oy) {
    ox = ox || 0;
    oy = oy || 0;
    var p = points.map(function (q) { return [ox + q[0] * w, oy + q[1] * h]; });
    var ext = [[2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]]].concat(p, [[2 * p[3][0] - p[2][0], 2 * p[3][1] - p[2][1]]]);
    var out = [];
    for (var i = 0; i < 3; i++) {
      var a = !!front[i];
      var b = !!front[i + 1];
      var stretches = rule === 'start' ? [[0, 1, a]] : rule === 'split' ? (a === b ? [[0, 1, a]] : [[0, 0.5, a], [0.5, 1, b]]) : [[0, 1, a && b]];
      for (var s = 0; s < stretches.length; s++) {
        var st = stretches[s];
        var pts = [];
        for (var j = 0; j <= 16; j++) {
          var t = st[0] + (st[1] - st[0]) * (j / 16);
          pts.push(curve ? wbCatmull(ext[i], ext[i + 1], ext[i + 2], ext[i + 3], t) : [p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t]);
        }
        out.push({ front: st[2], pts: pts });
      }
    }
    return out;
  }

  // The trail plan (docs/worker-protocol-payload-finish.md「trail」): a literal port of the worker's imaging/trail.py plan(), checked against the
  // shared fixture, so a seed draws the same particles here as on the worker.
  function wbTrailRng(seed) {
    var state = seed >>> 0;
    function random() {
      state = (state + 0x6d2b79f5) >>> 0;
      var a = state;
      var t = Math.imul(a ^ (a >>> 15), 1 | a) >>> 0;
      t = (((t + (Math.imul(t ^ (t >>> 7), 61 | t) >>> 0)) >>> 0) ^ t) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function gauss() {
      var u1 = random();
      var u2 = random();
      return Math.sqrt(-2 * Math.log(u1 + 1e-12)) * Math.cos(2 * Math.PI * u2);
    }
    return { random: random, gauss: gauss };
  }

  // Python's round(): halves go to the even neighbour.
  function wbPyRound(x) {
    var f = Math.floor(x);
    var d = x - f;
    if (d > 0.5) return f + 1;
    if (d < 0.5) return f;
    return f % 2 === 0 ? f : f + 1;
  }

  function wbInterp(x, xp, fp) {
    var n = xp.length;
    if (x <= xp[0]) return fp[0];
    if (x >= xp[n - 1]) return fp[n - 1];
    var lo = 0;
    var hi = n - 1;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (xp[mid] <= x) lo = mid;
      else hi = mid;
    }
    var dx = xp[lo + 1] - xp[lo];
    return dx === 0 ? fp[lo] : fp[lo] + (x - xp[lo]) * (fp[lo + 1] - fp[lo]) / dx;
  }

  function wbTrailPath(points, curve) {
    var p = points;
    var ext = [[2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]]].concat(p, [[2 * p[3][0] - p[2][0], 2 * p[3][1] - p[2][1]]]);
    var xy = [];
    var segment = [];
    var localT = [];
    for (var i = 0; i < p.length - 1; i++) {
      var n = Math.max(4, Math.ceil(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / 8));
      var count = n + (i === p.length - 2 ? 1 : 0);
      for (var j = 0; j < count; j++) {
        var t = j / n;
        xy.push(curve ? wbCatmull(ext[i], ext[i + 1], ext[i + 2], ext[i + 3], t) : [p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t]);
        segment.push(i);
        localT.push(t);
      }
    }
    var arc = [0];
    for (var k = 1; k < xy.length; k++) arc.push(arc[k - 1] + Math.hypot(xy[k][0] - xy[k - 1][0], xy[k][1] - xy[k - 1][1]));
    var tangent = [];
    var normal = [];
    var last = xy.length - 1;
    for (var m = 0; m <= last; m++) {
      var ahead = xy[Math.min(last, m + 1)];
      var behind = xy[Math.max(0, m - 1)];
      var dx = ahead[0] - behind[0];
      var dy = ahead[1] - behind[1];
      var len = Math.max(Math.hypot(dx, dy), 1e-9);
      tangent.push([dx / len, dy / len]);
      normal.push([dy / len, -(dx / len)]);
    }
    var cols = function (rows, c) { return rows.map(function (r) { return r[c]; }); };
    return {
      xy: xy, segment: segment, localT: localT, arc: arc, tangent: tangent, normal: normal, length: arc[last],
      xs: cols(xy, 0), ys: cols(xy, 1), nxs: cols(normal, 0), nys: cols(normal, 1),
    };
  }

  // Per control segment, its [t0, t1, front] stretches under rule.
  function wbTrailStretches(front, rule) {
    var out = [];
    for (var i = 0; i < front.length - 1; i++) {
      var a = front[i];
      var b = front[i + 1];
      if (rule === 'both') out.push([[0, 1, a && b]]);
      else if (rule === 'start') out.push([[0, 1, a]]);
      else out.push(a === b ? [[0, 1, a]] : [[0, 0.5, a], [0.5, 1, b]]);
    }
    return out;
  }

  function wbTrailFrontPolygons(path, front, rule, reach) {
    var polys = [];
    var last = path.xy.length - 1;
    wbTrailStretches(front, rule).forEach(function (stretches, i) {
      stretches.forEach(function (st) {
        if (!st[2]) return;
        var ks = [];
        for (var k = 0; k <= last; k++) {
          if (path.segment[k] === i && path.localT[k] >= st[0] - 1e-6 && path.localT[k] <= st[1] + 1e-6) ks.push(k);
        }
        if (ks.length === 0) return;
        var end = ks[ks.length - 1];
        if (end < last && path.localT[end] < st[1]) ks.push(end + 1);
        var left = ks.map(function (k) { return [path.xy[k][0] + path.normal[k][0] * reach, path.xy[k][1] + path.normal[k][1] * reach]; });
        var right = ks.map(function (k) { return [path.xy[k][0] - path.normal[k][0] * reach, path.xy[k][1] - path.normal[k][1] * reach]; });
        if (ks[0] === 0) {
          var bx = path.tangent[0][0] * reach * 2;
          var by = path.tangent[0][1] * reach * 2;
          left.unshift([left[0][0] - bx, left[0][1] - by]);
          right.unshift([right[0][0] - bx, right[0][1] - by]);
        }
        if (ks[ks.length - 1] === last) {
          var fx = path.tangent[last][0] * reach * 2;
          var fy = path.tangent[last][1] * reach * 2;
          left.push([left[left.length - 1][0] + fx, left[left.length - 1][1] + fy]);
          right.push([right[right.length - 1][0] + fx, right[right.length - 1][1] + fy]);
        }
        polys.push(left.concat(right.reverse()));
      });
    });
    return polys;
  }

  // Toward white for f > 0, toward black for f < 0.
  function wbMix(rgb, f) {
    var target = f > 0 ? 255 : 0;
    return rgb.map(function (v) { return v + (target - v) * Math.abs(f); });
  }

  function wbStar(cx, cy, outer, inner, points, rot) {
    var out = [];
    for (var k = 0; k < points * 2; k++) {
      var r = k % 2 ? inner : outer;
      out.push([cx + Math.cos(rot + k * Math.PI / points) * r, cy + Math.sin(rot + k * Math.PI / points) * r]);
    }
    return out;
  }

  function wbAlong(path) {
    return function (s, off) {
      var x = wbInterp(s, path.arc, path.xs);
      var y = wbInterp(s, path.arc, path.ys);
      var nx = wbInterp(s, path.arc, path.nxs);
      var ny = wbInterp(s, path.arc, path.nys);
      var nl = Math.max(Math.hypot(nx, ny), 1e-9);
      return [x + nx / nl * off, y + ny / nl * off];
    };
  }

  function wbPick(rng, count, length, qOf, density) {
    var out = [];
    for (var i = 0; i < count * 3; i++) {
      var s = rng.random() * length;
      var q = qOf(s);
      if (rng.random() < density(q)) {
        out.push([s, q]);
        if (out.length === count) break;
      }
    }
    return out;
  }

  function wbTrailBody(path, w, base, rng, headAtEnd, k) {
    var length = path.length;
    var at = wbAlong(path);
    var prims = [];
    function qOf(s) { return headAtEnd ? (length - s) / length : s / length; }
    function sd(q) { return w * (0.18 + 1.1 * q); }

    var light = wbMix(base, 0.45);
    var steps = Math.ceil(length / (w * 0.2));
    for (var n = 0; n < steps; n++) {
      var s = n * w * 0.2;
      var q = qOf(s);
      if (q < 0.03) continue;
      var p = at(s, rng.gauss() * sd(q) * 0.35);
      var a = 0.2 * Math.pow(1 - q, 0.5) * Math.min(1, q / 0.12);
      prims.push(['radial', p[0], p[1], sd(q) * 1.3, [[0, light, a], [1, light, 0]]]);
    }

    for (var i = 0; i < 2; i++) {
      var phase = rng.random() * 2 * Math.PI;
      var period = w * (1.9 + i * 0.8);
      var run = [];
      var colour = wbMix(base, 0.15 + i * 0.1);
      var samples = Math.floor(length / 4) + 1;
      for (var m = 0; m < samples; m++) {
        var rs = m * 4;
        var rq = qOf(rs);
        if (rq >= 0.01 && rq <= 0.9) {
          run.push(at(rs, sd(rq) * (0.55 + 0.35 * i) * Math.sin(rs / period + phase) * (0.4 + rq)));
        } else if (run.length) {
          prims.push(['polyline', run, (1 + i * 0.4) * k, colour, 0.8]);
          run = [];
        }
      }
      if (run.length) prims.push(['polyline', run, (1 + i * 0.4) * k, colour, 0.8]);
    }

    wbPick(rng, wbPyRound(length * 8 / k), length, qOf, function (q) {
      return q < 0.02 ? 0 : Math.min(1, q / 0.15) * Math.pow(1 - q, 0.9);
    }).forEach(function (sq) {
      var p = at(sq[0], rng.gauss() * sd(sq[1]) * 0.45);
      var radius = (0.6 + Math.pow(rng.random(), 2) * 2) * k;
      var tone = rng.random() * 0.7 - 0.25;
      prims.push(['disc', p[0], p[1], radius, wbMix(base, tone), 0.55 + 0.45 * rng.random()]);
    });

    wbPick(rng, wbPyRound(length / 8 / k), length, qOf, function (q) {
      return q < 0.02 ? 0 : Math.pow(1 - q, 0.5);
    }).forEach(function (sq) {
      var p = at(sq[0], rng.gauss() * sd(sq[1]) * 1.5);
      var r = (1.5 + Math.pow(rng.random(), 2) * 7) * k;
      if (rng.random() < 0.4) {
        var soft = wbMix(base, 0.5);
        prims.push(['radial', p[0], p[1], r * 2.2, [[0, soft, 0.35], [1, soft, 0]]]);
      } else {
        prims.push(['radial', p[0], p[1], r, [[0, wbMix(base, 0.45), 0.95], [1, wbMix(base, -0.05), 0.8]]]);
      }
    });

    wbPick(rng, wbPyRound(length / 55 / k), length, qOf, function (q) {
      return q < 0.03 ? 0 : 0.3 + 0.7 * (1 - q);
    }).forEach(function (sq) {
      var p = at(sq[0], rng.gauss() * sd(sq[1]) * 1.9);
      var r;
      if (rng.random() < 0.8) {
        r = (3 + rng.random() * 7) * k;
        r *= rng.random() < 0.15 ? 2 : 1;
        var glow = wbMix(base, 0.6);
        prims.push(['radial', p[0], p[1], r * 0.9, [[0, glow, 0.45], [1, glow, 0]]]);
        prims.push(['poly', wbStar(p[0], p[1], r, r * 0.14, 4, -Math.PI / 2), wbMix(base, 0.35), 0.95]);
      } else {
        r = (5 + rng.random() * 6) * k;
        prims.push(['poly', wbStar(p[0], p[1], r, r * 0.45, 5, -Math.PI / 2 + rng.random()), wbMix(base, 0.1), 0.9]);
      }
    });
    return prims;
  }

  // Light burst: halo, a streak trailing behind, cross rays and a white core.
  function wbTrailFlare(x, y, direction, w, base, lightGround) {
    var r = w;
    var white = [255, 255, 255];
    var core = lightGround ? wbMix(base, 0.25) : white;
    var edge = wbMix(base, lightGround ? -0.1 : 0.2);
    var fade = wbMix(base, 0.3);
    var halo = lightGround
      ? [[0, base.slice(), 0.95], [0.25, wbMix(base, -0.05), 0.5], [1, base.slice(), 0]]
      : [[0, wbMix(base, 0.35), 0.75], [0.3, wbMix(base, 0.1), 0.35], [1, base.slice(), 0]];
    var prims = [['radial', x, y, r * 2.8, halo], ['streak', x, y, Math.atan2(direction[1], direction[0]), r, wbMix(base, 0.55), 0.6]];
    [[-Math.PI / 2, 3.4], [Math.PI / 2, 3.0], [0, 2.6], [Math.PI, 2.6]].forEach(function (al) {
      prims.push(['ray', x, y, al[0], r * al[1], r * 0.09 * 2.6, edge, 0.8, fade]);
      prims.push(['ray', x, y, al[0], r * al[1], r * 0.09, core, 1.0, fade]);
    });
    [1, 3, 5, 7].forEach(function (j) {
      var a = j * Math.PI / 4 + 0.08;
      prims.push(['ray', x, y, a, r * 1.3, r * 0.05 * 2.6, edge, 0.8, fade]);
      prims.push(['ray', x, y, a, r * 1.3, r * 0.05, core, 1.0, fade]);
    });
    prims.push(['radial', x, y, r * 0.55, [[0, white, 1.0], [0.25, white, 1.0], [0.5, core, 1.0], [1, wbMix(base, 0.2), 0]]]);
    return prims;
  }

  function wbTrailSparkleHead(x, y, w, base, rng) {
    var r = w * 1.3;
    var glow = wbMix(base, 0.3);
    var prims = [
      ['radial', x, y, r * 1.6, [[0, glow, 0.55], [1, glow, 0]]],
      ['poly', wbStar(x, y, r * 0.5, r * 0.12, 4, -Math.PI / 4), wbMix(base, 0.2), 0.85],
      ['poly', wbStar(x, y, r, r * 0.11, 4, -Math.PI / 2), wbMix(base, 0.05), 1.0],
      ['poly', wbStar(x, y, r * 0.55, r * 0.1, 4, -Math.PI / 2), wbMix(base, 0.6), 1.0],
    ];
    for (var i = 0; i < 6; i++) {
      var a = rng.random() * 2 * Math.PI;
      var d = r * (0.7 + rng.random() * 0.9);
      var rr = r * (0.1 + rng.random() * 0.16);
      prims.push(['poly', wbStar(x + Math.cos(a) * d, y + Math.sin(a) * d, rr, rr * 0.18, 4, -Math.PI / 2), wbMix(base, 0.35), 0.95]);
    }
    return prims;
  }

  // What to draw, in drawing order: { body, head, front (polygons), head_in_front }, in the picture's pixels.
  function wbTrailPlan(trail, height, width, lightGround) {
    var longest = Math.max(height, width);
    var k = longest / 1440;
    var w = trail.width / 100 * longest;
    var path = wbTrailPath(trail.points.map(function (q) { return [q[0] * width, q[1] * height]; }), trail.path === 'curve');
    var base = [1, 3, 5].map(function (i) { return parseInt(trail.color.slice(i, i + 2), 16); });
    var rng = wbTrailRng(trail.seed);
    var body = wbTrailBody(path, w, base, rng, trail.head_at_end, k);
    var end = trail.head_at_end ? path.xy.length - 1 : 0;
    var hx = path.xy[end][0];
    var hy = path.xy[end][1];
    var direction = trail.head_at_end ? path.tangent[end] : [-path.tangent[0][0], -path.tangent[0][1]];
    var head = trail.head === 'sparkle' ? wbTrailSparkleHead(hx, hy, w, base, rng) : wbTrailFlare(hx, hy, direction, w, base, lightGround);
    var stretches = wbTrailStretches(trail.front, trail.rule);
    var stretch = stretches[trail.head_at_end ? stretches.length - 1 : 0];
    return {
      body: body,
      head: head,
      front: wbTrailFrontPolygons(path, trail.front, trail.rule, w * 3.2),
      head_in_front: !!stretch[trail.head_at_end ? stretch.length - 1 : 0][2],
    };
  }

  function wbRgba(c, a) {
    function ch(v) { return Math.max(0, Math.min(255, Math.round(v))); }
    return 'rgba(' + ch(c[0]) + ', ' + ch(c[1]) + ', ' + ch(c[2]) + ', ' + Math.max(0, Math.min(1, a)) + ')';
  }

  function wbTracePath(ctx, pts) {
    ctx.beginPath();
    pts.forEach(function (q, i) { if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); });
  }

  // Draws plan primitives in order. A radial is filled as its disc: past its radius the worker draws nothing, even where a stop ends above 0.
  function wbTrailDraw(ctx, prims) {
    prims.forEach(function (p) {
      var kind = p[0];
      var g;
      if (kind === 'radial') {
        if (!(p[3] > 0)) return;
        g = ctx.createRadialGradient(p[1], p[2], 0, p[1], p[2], p[3]);
        p[4].forEach(function (st) { g.addColorStop(Math.max(0, Math.min(1, st[0])), wbRgba(st[1], st[2])); });
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p[1], p[2], p[3], 0, 2 * Math.PI);
        ctx.fill();
      } else if (kind === 'disc') {
        ctx.fillStyle = wbRgba(p[4], p[5]);
        ctx.beginPath();
        ctx.arc(p[1], p[2], Math.max(0, p[3]), 0, 2 * Math.PI);
        ctx.fill();
      } else if (kind === 'poly') {
        ctx.fillStyle = wbRgba(p[2], p[3]);
        wbTracePath(ctx, p[1]);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'polyline') {
        if (p[1].length < 2) return;
        ctx.strokeStyle = wbRgba(p[3], p[4]);
        ctx.lineWidth = p[2];
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        wbTracePath(ctx, p[1]);
        ctx.stroke();
      } else if (kind === 'ray') {
        var x = p[1], y = p[2], len = p[4], half = p[5] / 2;
        var dx = Math.cos(p[3]), dy = Math.sin(p[3]);
        g = ctx.createLinearGradient(x, y, x + dx * len, y + dy * len);
        g.addColorStop(0, wbRgba(p[6], p[7]));
        g.addColorStop(1, wbRgba(p[8], 0));
        ctx.fillStyle = g;
        wbTracePath(ctx, [[x - dy * half, y + dx * half], [x + dx * len, y + dy * len], [x + dy * half, y - dx * half]]);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'streak') {
        var r = p[4];
        if (!(r > 0)) return;
        var cx = (-0.35 * r) / 3.2;
        ctx.save();
        ctx.translate(p[1], p[2]);
        ctx.rotate(p[3]);
        ctx.scale(3.2, 0.7);
        g = ctx.createRadialGradient(cx, 0, 0, cx, 0, r);
        g.addColorStop(0, wbRgba(p[5], p[6]));
        g.addColorStop(1, wbRgba(p[5], 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, 0, r, 0, 2 * Math.PI);
        ctx.fill();
        ctx.restore();
      }
    });
  }

  // The worker's compositing (imaging/trail.py trail_pngs) at scale s of the picture: backdrop, back layer, outline, figure, front layer.
  // layers: { backdrop, outline, figure } images at the picture's size; backBox: [x0, y0, x1, y1] shares or null.
  function wbTrailComposite(canvas, layers, drawn, backBox, s) {
    var W = layers.backdrop.naturalWidth;
    var H = layers.backdrop.naturalHeight;
    var cw = Math.max(1, Math.round(W * s));
    var ch = Math.max(1, Math.round(H * s));
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    // Scratch layers are kept on the canvas and reused while its size holds.
    var pool = canvas.wbTrailLayers && canvas.wbTrailLayers.w === cw && canvas.wbTrailLayers.h === ch ? canvas.wbTrailLayers : { w: cw, h: ch, list: [] };
    canvas.wbTrailLayers = pool;
    var used = 0;
    function layer() {
      var l = pool.list[used];
      if (!l) {
        var c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        l = pool.list[used] = { c: c, x: c.getContext('2d') };
      }
      used += 1;
      l.x.setTransform(1, 0, 0, 1, 0, 0);
      l.x.globalCompositeOperation = 'source-over';
      l.x.clearRect(0, 0, cw, ch);
      l.x.setTransform(s, 0, 0, s, 0, 0);
      return l;
    }
    function stamp(dst, src, op) {
      dst.x.setTransform(1, 0, 0, 1, 0, 0);
      dst.x.globalCompositeOperation = op || 'source-over';
      dst.x.drawImage(src.c, 0, 0);
      dst.x.globalCompositeOperation = 'source-over';
    }
    var body = layer();
    wbTrailDraw(body.x, drawn.body);
    var mask = layer();
    mask.x.fillStyle = '#000';
    drawn.front.forEach(function (poly) {
      wbTracePath(mask.x, poly);
      mask.x.closePath();
      mask.x.fill();
    });
    var front = layer();
    stamp(front, body);
    stamp(front, mask, 'destination-in');
    var back = layer();
    stamp(back, body);
    stamp(back, mask, 'destination-out');
    var head = layer();
    wbTrailDraw(head.x, drawn.head);
    stamp(drawn.head_in_front ? front : back, head);
    if (backBox) {
      var x0 = Math.max(0, wbPyRound(backBox[0] * W)) * s;
      var y0 = Math.max(0, wbPyRound(backBox[1] * H)) * s;
      var x1 = wbPyRound(backBox[2] * W) * s;
      var y1 = wbPyRound(backBox[3] * H) * s;
      back.x.globalCompositeOperation = 'destination-in';
      back.x.fillRect(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0));
      back.x.globalCompositeOperation = 'source-over';
    }
    var out = canvas.getContext('2d');
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.clearRect(0, 0, cw, ch);
    out.drawImage(layers.backdrop, 0, 0, cw, ch);
    out.drawImage(back.c, 0, 0);
    out.drawImage(layers.outline, 0, 0, cw, ch);
    out.drawImage(layers.figure, 0, 0, cw, ch);
    out.drawImage(front.c, 0, 0);
  }

  // The worker's light_ground: mean luminance of the backdrop above 150.
  function wbLightGround(img) {
    var c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    var x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    var d = x.getImageData(0, 0, c.width, c.height).data;
    var sum = 0;
    for (var i = 0; i < d.length; i += 4) sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    return sum / (d.length / 4) > 150;
  }

  // The stage frame's box as shares of the staged picture (chagama application/stage.py _back_box), or null without a frame.
  function wbTrailBackBox(parameters) {
    var frame = parameters && parameters.frame;
    if (!frame || !frame.box) return null;
    var c = frame.canvas || [0, 0, 1, 1];
    var b = frame.box;
    return [(b[0] - c[0]) / (c[2] - c[0]), (b[1] - c[1]) / (c[3] - c[1]), (b[2] - c[0]) / (c[2] - c[0]), (b[3] - c[1]) / (c[3] - c[1])];
  }

  var WB_TRAIL_FRONT = '#ffb347';
  var WB_TRAIL_BACK = '#6fa8fd';

  // A 40x60 thumbnail: the frame (the picture) inset so points outside it still show, and the path coloured by front / back.
  function wbTrailThumb(canvas, points, front, rule, curve) {
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    var W = canvas.width;
    var H = canvas.height;
    var fw = W / 1.6;
    var fh = H / 1.6;
    var ox = (W - fw) / 2;
    var oy = (H - fh) / 2;
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + 0.5, oy + 0.5, fw - 1, fh - 1);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    wbTrailPieces(points, front, rule, curve, fw, fh, ox, oy).forEach(function (piece) {
      ctx.strokeStyle = piece.front ? WB_TRAIL_FRONT : WB_TRAIL_BACK;
      ctx.beginPath();
      piece.pts.forEach(function (q, k) { if (k === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]); });
      ctx.stroke();
    });
  }

  var WB_LOUPE_ZOOMS = [2, 3, 5, 8];
  var WB_LOUPE_OFFSET = 24;

  // Loupe geometry in px relative to the overlay box.
  function wbLoupeLayout(cursor, box, zoom, side) {
    var size = Math.min(side, Math.min(box.width, box.height) * 0.5);
    var bgW = box.width * zoom;
    var bgH = box.height * zoom;
    var flipX = cursor.x > 0.7;
    var flipY = cursor.y < 0.3;
    var px = cursor.x * box.width;
    var py = cursor.y * box.height;
    var left = flipX ? px - WB_LOUPE_OFFSET - size : px + WB_LOUPE_OFFSET;
    var top = flipY ? py + WB_LOUPE_OFFSET : py - WB_LOUPE_OFFSET - size;
    return {
      left: Math.min(Math.max(left, 0), box.width - size),
      top: Math.min(Math.max(top, 0), box.height - size),
      size: size,
      bgW: bgW,
      bgH: bgH,
      bgX: size / 2 - cursor.x * bgW,
      bgY: size / 2 - cursor.y * bgH,
      flipX: flipX,
      flipY: flipY
    };
  }

  // Same text as formatImageMetaText in src/lib/image-meta.ts; '' while the size is unknown.
  function imageMetaText(node) {
    if (!node || node.image_size === null || node.image_size === undefined) return '';
    var size = node.image_size;
    var text;
    if (size < 1024) {
      text = size + ' B';
    } else {
      var units = ['KB', 'MB', 'GB'];
      var value = size / 1024;
      var unit = 0;
      while (value >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit += 1;
      }
      text = value.toFixed(1) + ' ' + units[unit];
    }
    return node.image_width && node.image_height ? node.image_width + '×' + node.image_height + ' · ' + text : text;
  }

  function captionWithMeta(label, node) {
    var meta = imageMetaText(node);
    return meta ? label + ' · ' + meta : label;
  }

  // Fills (or hides, for a null node) the CapActions box (src/ui/components/CapActions.tsx) of one pane.
  function wbRenderCapActions(root, side, node) {
    var box = qs('[data-wb-cap-actions="' + side + '"]', root);
    box.hidden = !node;
    if (!node) return box.removeAttribute('data-wb-cap-for');
    box.setAttribute('data-wb-cap-for', node.id);
    var id = qs('[data-wb-cap-id]', box);
    id.textContent = node.short_id;
    id.setAttribute('data-copy-id', node.short_id);
    qs('[data-wb-cap-link]', box).setAttribute('href', '/g/' + node.short_id);
    var work = qs('[data-wb-cap-work]', box);
    if (work) work.setAttribute('href', '/work/' + node.short_id);
    qs('.rating-group', box).setAttribute('data-generation-id', node.id);
    applyRatingToGroups(node.id, node.rating);
    var bookmark = qs('[data-wb-bookmark]', box);
    bookmark.setAttribute('data-id', node.id);
    bookmark.setAttribute('data-bookmarked', node.bookmark ? 'true' : 'false');
  }

  // The image panes, crosshair and loupe the workbench, the style check and the reroll screen share. wb is the caller's state: it supplies
  // cursor ({x, y} on the image, or null) and loupe ({on, zoom}), which the viewer reads and the caller may also set.
  function wbViewer(root, wb) {
    var resizeObserver = window.ResizeObserver ? new ResizeObserver(function (entries) {
      entries.forEach(function (entry) { layoutPane(entry.target); });
    }) : null;

    function layoutPane(pane) {
      var img = qs('img', pane);
      var overlay = qs('.wb-overlay', pane);
      if (!img || !overlay || !img.naturalWidth || !pane.clientWidth) return;
      var box = wbContainBox(pane.clientWidth, pane.clientHeight, img.naturalWidth, img.naturalHeight);
      overlay.style.left = box[0] + 'px';
      overlay.style.top = box[1] + 'px';
      overlay.style.width = box[2] + 'px';
      overlay.style.height = box[3] + 'px';
      overlay.hidden = false;
      scheduleLoupes();
      if (wb.onLayout) wb.onLayout();
    }

    // Fills a pane with the image of a Generation (or a placeholder for a pending one). role: 'input' | 'cmp'.
    function fillPane(pane, key, role, node, pendingItem) {
      var signature = role + ':' + key;
      if (pane.getAttribute('data-wb-key') !== signature) {
        pane.setAttribute('data-wb-key', signature);
        pane.setAttribute('data-wb-role', role);
        pane.setAttribute('data-wb-imgpane', '');
        pane.textContent = '';
        pane.classList.toggle('wb-checker', !!(node && (node.delivered || node.cutout)));
        if (node) {
          var img = document.createElement('img');
          img.alt = node.short_id;
          img.draggable = false;
          img.addEventListener('load', function () { layoutPane(pane); });
          img.addEventListener('error', function () {
            if (img.getAttribute('src') !== '/g/' + node.short_id + '/preview') img.src = '/g/' + node.short_id + '/preview';
          });
          img.src = node.cutout ? '/g/' + node.short_id + '/assets/cutout' : '/g/' + node.short_id + '/image';
          pane.appendChild(img);
          var overlay = wbEl('div', 'wb-overlay');
          overlay.hidden = true;
          overlay.appendChild(wbEl('div', 'wb-cross-x'));
          overlay.appendChild(wbEl('div', 'wb-cross-y'));
          var loupe = wbEl('div', 'wb-loupe');
          loupe.hidden = true;
          loupe.appendChild(wbEl('div', 'wb-loupe-cross'));
          overlay.appendChild(loupe);
          var guideClip = wbEl('div', 'dof-guide-clip');
          guideClip.appendChild(wbEl('div', 'dof-guide-circle wb-guide'));
          overlay.appendChild(guideClip);
          overlay.appendChild(wbEl('div', 'dof-focus-marker wb-focus'));
          var trailGuide = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          trailGuide.setAttribute('class', 'wb-trail-guide');
          trailGuide.style.display = 'none';
          overlay.appendChild(trailGuide);
          for (var ti = 0; ti < 4; ti++) {
            var trailPt = wbEl('div', 'wb-trail-pt', String(ti + 1));
            trailPt.setAttribute('data-wb-trail-pt', String(ti));
            trailPt.hidden = true;
            overlay.appendChild(trailPt);
          }
          pane.appendChild(overlay);
          if (resizeObserver) resizeObserver.observe(pane);
        } else if (pendingItem) {
          pane.appendChild(wbEl('div', 'wb-pending-note', '処理中…'));
        }
      }
      if (pendingItem) {
        var note = qs('.wb-pending-note', pane);
        if (note) note.textContent = (pendingItem.status === 'queued' ? '待機中…' : '処理中…') + (pendingItem.progress ? ' ' + pendingItem.progress : '');
      }
    }

    function imagePanes() {
      return qsa('[data-wb-imgpane]', root);
    }

    // Coordinates are relative to the rendered image box (the overlay), never the pane.
    function pointIn(pane, ev) {
      var overlay = qs('.wb-overlay', pane);
      if (!overlay || overlay.hidden) return null;
      var r = overlay.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      var x = (ev.clientX - r.left) / r.width;
      var y = (ev.clientY - r.top) / r.height;
      return { x: x, y: y, inside: x >= 0 && x <= 1 && y >= 0 && y <= 1 };
    }

    var loupeFrame = 0;

    function scheduleLoupes() {
      if (loupeFrame) return;
      loupeFrame = requestAnimationFrame(function () {
        loupeFrame = 0;
        updateLoupes();
      });
    }

    function updateLoupes() {
      var show = !!(wb.cursor && wb.loupe.on);
      imagePanes().forEach(function (pane) {
        var overlay = qs('.wb-overlay', pane);
        var loupe = overlay && qs('.wb-loupe', overlay);
        var img = qs('img', pane);
        if (!loupe) return;
        var width = overlay.clientWidth;
        var height = overlay.clientHeight;
        loupe.hidden = !(show && !overlay.hidden && img && width > 0 && height > 0);
        if (loupe.hidden) return;
        var l = wbLoupeLayout(wb.cursor, { width: width, height: height }, wb.loupe.zoom, 280);
        // A live preview canvas drawn over the image (5 軌跡) is what the loupe magnifies while it is shown.
        var preview = qs('.wb-trail-preview', overlay);
        var loupeCanvas = qs('.wb-loupe-canvas', loupe);
        if (preview && !preview.hidden && preview.width > 0) {
          if (!loupeCanvas) {
            loupeCanvas = document.createElement('canvas');
            loupeCanvas.className = 'wb-loupe-canvas';
            loupe.insertBefore(loupeCanvas, loupe.firstChild);
          }
          var dpr = window.devicePixelRatio || 1;
          var side = Math.max(1, Math.round(l.size * dpr));
          if (loupeCanvas.width !== side) loupeCanvas.width = side;
          if (loupeCanvas.height !== side) loupeCanvas.height = side;
          var lctx = loupeCanvas.getContext('2d');
          lctx.setTransform(1, 0, 0, 1, 0, 0);
          lctx.clearRect(0, 0, side, side);
          lctx.imageSmoothingEnabled = wb.loupe.zoom < 5;
          lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          lctx.drawImage(preview, l.bgX, l.bgY, l.bgW, l.bgH);
          loupeCanvas.hidden = false;
          loupe.style.background = 'var(--bg-elevated)';
        } else {
          if (loupeCanvas) loupeCanvas.hidden = true;
          var src = (img.currentSrc || img.src).replace(/"/g, '%22');
          var layers = 'url("' + src + '") ' + l.bgX + 'px ' + l.bgY + 'px / ' + l.bgW + 'px ' + l.bgH + 'px no-repeat, ';
          loupe.style.background = layers + (pane.classList.contains('wb-checker') ? 'var(--checker)' : 'var(--bg-elevated)');
        }
        loupe.classList.toggle('wb-loupe-pixel', wb.loupe.zoom >= 5);
        loupe.style.left = l.left + 'px';
        loupe.style.top = l.top + 'px';
        loupe.style.width = l.size + 'px';
        loupe.style.height = l.size + 'px';
      });
    }

    function renderLoupeControls() {
      var toggle = qs('[data-wb-loupe-toggle]', root);
      if (toggle) toggle.classList.toggle('wb-pill-on', wb.loupe.on);
      qsa('[data-wb-loupe-zoom]', root).forEach(function (b) {
        b.classList.toggle('wb-pill-on', Number(b.getAttribute('data-wb-loupe-zoom')) === wb.loupe.zoom);
      });
    }

    function setLoupe(on, zoom) {
      wb.loupe = { on: on, zoom: zoom };
      try { localStorage.setItem('wb.loupe', JSON.stringify(wb.loupe)); } catch (e) { /* localStorage unavailable */ }
      renderLoupeControls();
      scheduleLoupes();
    }

    function stepLoupeZoom(delta) {
      var i = WB_LOUPE_ZOOMS.indexOf(wb.loupe.zoom) + delta;
      if (i < 0 || i >= WB_LOUPE_ZOOMS.length) return;
      setLoupe(wb.loupe.on, WB_LOUPE_ZOOMS[i]);
    }

    try {
      var storedLoupe = JSON.parse(localStorage.getItem('wb.loupe') || 'null');
      if (storedLoupe && WB_LOUPE_ZOOMS.indexOf(storedLoupe.zoom) >= 0) wb.loupe = { on: storedLoupe.on !== false, zoom: storedLoupe.zoom };
    } catch (e) { /* localStorage unavailable */ }
    renderLoupeControls();

    document.addEventListener('keydown', function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var t = ev.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (ev.key === 'z' || ev.key === 'Z') setLoupe(!wb.loupe.on, wb.loupe.zoom);
      else if (ev.key === '[') stepLoupeZoom(-1);
      else if (ev.key === ']') stepLoupeZoom(1);
    });

    // Crosshair on every image pane; the caller draws anything else (focus) itself.
    function updateCrosshair() {
      imagePanes().forEach(function (pane) {
        var overlay = qs('.wb-overlay', pane);
        if (!overlay) return;
        var cx = qs('.wb-cross-x', overlay);
        var cy = qs('.wb-cross-y', overlay);
        cx.hidden = cy.hidden = !wb.cursor;
        if (wb.cursor) {
          cx.style.left = wb.cursor.x * 100 + '%';
          cy.style.top = wb.cursor.y * 100 + '%';
        }
      });
      scheduleLoupes();
    }

    root.addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target : null;
      if (!t) return;
      if (t.closest('[data-wb-loupe-toggle]')) return setLoupe(!wb.loupe.on, wb.loupe.zoom);
      var loupeZoom = t.closest('[data-wb-loupe-zoom]');
      if (loupeZoom) setLoupe(wb.loupe.on, Number(loupeZoom.getAttribute('data-wb-loupe-zoom')));
    });

    // Cursor tracking for callers with nothing to draw on the panes; the workbench tracks it itself while drawing.
    function trackCursor() {
      root.addEventListener('pointermove', function (ev) {
        var pane = ev.target.closest ? ev.target.closest('[data-wb-imgpane]') : null;
        if (!pane) return;
        var p = pointIn(pane, ev);
        wb.cursor = p && p.inside ? { x: p.x, y: p.y } : null;
        updateCrosshair();
      });
      root.addEventListener('pointerleave', function () {
        wb.cursor = null;
        updateCrosshair();
      });
    }

    return { fillPane: fillPane, layoutPane: layoutPane, imagePanes: imagePanes, pointIn: pointIn, scheduleLoupes: scheduleLoupes, updateCrosshair: updateCrosshair, trackCursor: trackCursor };
  }

  function clamp01(v) {
    return Math.min(1, Math.max(0, v));
  }

  function initWorkbench() {
    var root = qs('[data-workbench]');
    if (!root) return;
    var initial = {};
    try { initial = JSON.parse(root.getAttribute('data-initial') || '{}'); } catch (e) { initial = {}; }
    var rootId = root.getAttribute('data-root-id');
    var wb = {
      nodes: (initial.tree && initial.tree.nodes) || [],
      pending: (initial.tree && initial.tree.pending) || [],
      picks: {},
      active: 1,
      compareId: null,
      mode: 'pair',
      cursor: null,
      loupe: { on: true, zoom: 3 },
      forcedInput: null,
      method: 'hires',
      focus: null,
      error: '',
      timer: null,
      stageMode: 'pattern',
      photo: null,
      place: null,
      framed: true,
      lightingDir: '',
      lightingScene: '',
      card: null,
      trail: null,
      trailSeed: Math.floor(Math.random() * 2147483648),
    };
    var trailCatalog = initial.trail || null;
    // A pane laid out after its image loads shows its overlay only then: draw the markers and the preview on it without waiting for the pointer.
    var overlaysFrame = 0;
    wb.onLayout = function () {
      if (overlaysFrame) return;
      overlaysFrame = requestAnimationFrame(function () {
        overlaysFrame = 0;
        updateOverlays();
      });
    };
    var viewer = wbViewer(root, wb);
    var fillPane = viewer.fillPane;
    var imagePanes = viewer.imagePanes;
    var layoutPane = viewer.layoutPane;
    var pointIn = viewer.pointIn;
    var scheduleLoupes = viewer.scheduleLoupes;

    function nodeById(id) {
      for (var i = 0; i < wb.nodes.length; i++) if (wb.nodes[i].id === id) return wb.nodes[i];
      return null;
    }

    function pendingByRequest(requestId) {
      for (var i = 0; i < wb.pending.length; i++) if (wb.pending[i].request_id === requestId) return wb.pending[i];
      return null;
    }

    function pick(k) {
      return wb.picks[String(k)] || null;
    }

    // A pick saved under another phase than its Generation's (one adopted before 彩度 came before フチ) is not a pick.
    Object.keys(initial.picks || {}).forEach(function (k) {
      var p = initial.picks[k];
      var n = p && !p.skip ? nodeById(p.generation_id) : null;
      if (p && (p.skip || !n || n.phase === Number(k))) wb.picks[k] = p;
    });

    // The input of phase k is the pick of phase k-1; a skipped phase passes its own input on.
    function inputOf(k) {
      if (k === wb.active && wb.forcedInput) return wb.forcedInput;
      if (k === 1) return rootId;
      var p = pick(k - 1);
      if (!p) return null;
      return p.skip ? inputOf(k - 1) : p.generation_id;
    }

    function reached(k) {
      return k === 1 || !!pick(k - 1) || k === wb.active;
    }

    // Phase 1 stacks: a light redraw may stand on a hires one, so its candidates are every phase-1 node reached from the input through
    // phase-1 nodes only.
    function fromInputThroughPhase(id, input, k) {
      var guard = 0;
      while (id && id !== input && guard < 50) {
        guard += 1;
        var m = nodeById(id);
        if (!m || m.phase !== k) return false;
        id = m.refines_generation_id;
      }
      return id === input;
    }

    function candidates(k) {
      var input = inputOf(k);
      if (!input) return [];
      var list = [];
      var stacks = k === 1;
      wb.nodes.forEach(function (n) {
        if (n.phase === k && (n.refines_generation_id === input || (stacks && fromInputThroughPhase(n.refines_generation_id, input, k)))) {
          list.push({ key: n.id, node: n, pending: null });
        }
      });
      wb.pending.forEach(function (p) {
        if (p.phase === k && (p.source_generation_id === input || (stacks && fromInputThroughPhase(p.source_generation_id, input, k)))) {
          list.push({ key: 'p:' + p.request_id, node: null, pending: p });
        }
      });
      return list;
    }

    // The stage options a picture was set with: its own when it is a stage output, its source's for a trail or lighting output.
    function stageOf(node) {
      var guard = 0;
      while (node && guard < 10) {
        guard += 1;
        if (node.kind === 'stage') return node.options || {};
        if (node.kind !== 'lighting' && node.kind !== 'trail') return null;
        node = nodeById(node.refines_generation_id);
      }
      return null;
    }

    var WB_SCENE_LABELS = { sunset: '夕日', moon: '月明かり' };

    // 4 背景の既定の枠。MCP の frame: "default" と同じ定義 (lib/request-rules.ts の DEFAULT_STAGE_FRAME)。
    var WB_DEFAULT_FRAME = ${JSON.stringify(DEFAULT_STAGE_FRAME)};

    // The light scene a picture was drawn or delivered in: the nearest light redraw (or a deliver's own light) up its lineage.
    function sceneOf(node) {
      var guard = 0;
      while (node && guard < 50) {
        guard += 1;
        var o = node.options || {};
        if (node.kind === 'redraw' && node.method === 'light' && o.scene) return { scene: o.scene, from: o.from || 'nw' };
        if (node.kind === 'deliver' && o.light && o.light.scene) return { scene: o.light.scene, from: o.light.from || 'nw' };
        node = node.refines_generation_id ? nodeById(node.refines_generation_id) : null;
      }
      return null;
    }

    function photoStaged(node) {
      var stage = stageOf(node);
      return !!(stage && stage.photo);
    }

    function candidateByKey(k, key) {
      var list = candidates(k);
      for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
      return null;
    }

    function defaultCompare(k) {
      var list = candidates(k);
      var p = pick(k);
      if (p && !p.skip) {
        for (var i = 0; i < list.length; i++) if (list[i].key === p.generation_id) return list[i].key;
      }
      return list.length ? list[list.length - 1].key : null;
    }

    function kindLabel(node) {
      return node.kind === 'redraw' && node.method ? 'redraw · ' + node.method : node.kind;
    }

    function pendingKindLabel(p) {
      return p.kind === 'redraw' && p.method ? 'redraw · ' + p.method : p.kind;
    }

    function summarize(kind, method, o) {
      o = o || {};
      if (kind === 'redraw') {
        if (method === 'hires') return 'hires ' + (o.hires || '') + (o.denoise !== undefined ? ' · denoise ' + o.denoise : '');
        if (method === 'light') return 'light · ' + (o.scene || '') + ' · from ' + (o.from || '');
        return 'canvas' + (o.denoise !== undefined ? ' · denoise ' + o.denoise : '') + (o.size ? ' · ' + o.size : '');
      }
      if (kind === 'repair') return o.parts ? o.parts.join('+') : '手と足';
      if (kind === 'masked_redraw') return (o.regions ? o.regions.length : 0) + ' か所 · ' + (o.prompt_patch || '');
      if (kind === 'deliver') {
        var bands = o.outlines && o.outlines.length === 0 ? 'フチなし'
          : o.outline_style === 'extruded' ? 'フチ 立体'
          : o.outline_style === 'flat' ? 'フチ 平ら'
          : o.outlines ? 'フチ ' + o.outlines.length + ' 本' : 'フチ 既定';
        return (o.backdrop === null ? '透過' : '背景あり') + ' · ' + bands;
      }
      if (kind === 'dof') {
        return 'F' + (o.f_number || '') + (o.focus ? ' · [' + o.focus[0] + ', ' + o.focus[1] + ']' : '') + (o.tilt ? ' · 傾き ' + o.tilt : '') + (o.bokeh ? ' · 玉ボケ ' + o.bokeh : '') + (o.focal_length ? ' · ' + o.focal_length : '');
      }
      if (kind === 'stage') {
        if (o.photo) return '写真 ' + o.photo + (o.height !== undefined ? ' · 高さ ' + o.height : '');
        return (o.backdrop || '既定の柄') + (o.shadow_from ? ' · 影 ' + o.shadow_from : '') + (o.light === null ? ' · シーンなし' : '');
      }
      if (kind === 'trail') {
        return trailLabel(o.template) + ' · ' + (o.path === 'line' ? '折れ線' : '曲線');
      }
      if (kind === 'lighting') {
        var sceneLabel = o.scene === 'sunset' ? ' · 夕日' : o.scene === 'moon' ? ' · 月明かり' : '';
        return '光 ' + (o.strength !== undefined ? o.strength : '') + sceneLabel + (o.direction ? ' · from ' + o.direction : '');
      }
      if (kind === 'saturation') return '彩度' + (o.strength !== undefined ? ' ' + o.strength : '');
      if (kind === 'photo') return '写真 ' + (o.photo || '') + (o.focus === 'subject' || !o.focus ? ' · キャラにピント' : ' · [' + o.focus[0] + ', ' + o.focus[1] + '] にピント') + (o.focal_length ? ' · ' + o.focal_length : '');
      if (kind === 'lens') return (o.strength < 0 ? '逆魚眼' : '魚眼') + (o.strength !== undefined ? ' ' + o.strength : '');
      return '';
    }

    function trailTemplate(name) {
      var list = trailCatalog ? trailCatalog.templates : [];
      for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
      return null;
    }

    function trailLabel(name) {
      var t = trailTemplate(name);
      return t ? t.label : name || '既定';
    }

    function loadTrailTemplate(name) {
      var t = trailTemplate(name);
      if (!t) return;
      var prev = wb.trail || { path: 'curve', rule: 'both', head: 'light' };
      wb.trail = {
        template: t.name,
        points: t.points.map(function (q) { return [q[0], q[1]]; }),
        front: t.front.slice(),
        path: prev.path,
        rule: prev.rule,
        head: prev.head,
      };
    }

    function trailEditing() {
      return wb.active === 5 && !!wb.trail && unavailableText() === '';
    }

    function drawTrailThumbs() {
      if (!wb.trail) return;
      qsa('[data-wb-trail-thumb]', root).forEach(function (canvas) {
        var t = trailTemplate(canvas.getAttribute('data-wb-trail-thumb'));
        if (t) wbTrailThumb(canvas, t.points, t.front, wb.trail.rule, wb.trail.path !== 'line');
      });
    }

    // The trail options a run sends; the preview draws from the same ones.
    function trailOptions() {
      var form = phaseForm(5);
      var options = {
        template: wb.trail.template,
        points: wb.trail.points.map(function (q) { return [wbRound(q[0]), wbRound(q[1])]; }),
        front: wb.trail.front.slice(),
        path: wb.trail.path,
        rule: wb.trail.rule,
        width: rangeValue('wb_trail_width'),
        head: wb.trail.head,
        head_at_end: qs('input[name="wb_trail_head_at_end"]', form).checked,
        in_frame: qs('input[name="wb_trail_in_frame"]', form).checked,
        seed: wb.trailSeed,
      };
      // Without a recipe colour the worker picks it, unless the user changed the swatch.
      var colorInput = qs('input[name="wb_trail_color"]', form);
      if (colorInput.getAttribute('data-wb-trail-color-default') || colorInput.hasAttribute('data-wb-touched')) options.color = colorInput.value;
      return options;
    }

    // The input's layers for the live preview, loaded once per input; a failed load leaves the plain image.
    var trailLayers = { key: '', status: '', layers: null, light: false, frame: null };
    function trailLayersReady(node) {
      if (trailLayers.key === node.short_id) return trailLayers.status === 'ready';
      var key = node.short_id;
      trailLayers = { key: key, status: 'loading', layers: null, light: false, frame: null };
      function image(role) {
        return new Promise(function (resolve, reject) {
          var img = new Image();
          img.onload = function () { resolve(img); };
          img.onerror = reject;
          img.src = '/g/' + encodeURIComponent(key) + '/assets/' + role;
        });
      }
      var context = fetch('/api/v1/generations/' + encodeURIComponent(node.id) + '/context')
        .then(function (res) { return res.ok ? res.json() : null; })
        .catch(function () { return null; });
      Promise.all([image('layer-backdrop'), image('layer-outline'), image('layer-figure'), context])
        .then(function (res) {
          if (trailLayers.key !== key) return;
          var parameters = res[3] && res[3].request ? res[3].request.parameters : null;
          trailLayers.layers = { backdrop: res[0], outline: res[1], figure: res[2] };
          trailLayers.light = wbLightGround(res[0]);
          trailLayers.frame = wbTrailBackBox(parameters);
          trailLayers.status = 'ready';
          updateOverlays();
        })
        .catch(function () {
          if (trailLayers.key === key) trailLayers.status = 'failed';
        });
      return false;
    }

    var trailPreviewFrame = 0;
    var trailPreviewCanvas = null;
    function scheduleTrailPreview(canvas) {
      trailPreviewCanvas = canvas;
      if (trailPreviewFrame) return;
      trailPreviewFrame = requestAnimationFrame(function () {
        trailPreviewFrame = 0;
        if (trailEditing() && trailLayers.status === 'ready') drawTrailPreview(trailPreviewCanvas);
      });
    }

    function drawTrailPreview(canvas) {
      var layers = trailLayers.layers;
      var W = layers.backdrop.naturalWidth;
      var H = layers.backdrop.naturalHeight;
      var o = trailOptions();
      var spec = {
        points: o.points,
        front: o.front,
        path: o.path,
        rule: o.rule,
        width: o.width,
        color: qs('input[name="wb_trail_color"]', phaseForm(5)).value,
        head: o.head,
        head_at_end: o.head_at_end,
        seed: o.seed,
      };
      try {
        var drawn = wbTrailPlan(spec, H, W, trailLayers.light);
        wbTrailComposite(canvas, layers, drawn, o.in_frame ? trailLayers.frame : null, Math.min(1, 1024 / Math.max(W, H)));
        canvas.hidden = false;
        scheduleLoupes();
      } catch (e) {
        canvas.hidden = true;
      }
    }

    // The live composite under the markers on the input pane.
    function updateTrailPreview(overlay, show) {
      var canvas = qs('.wb-trail-preview', overlay);
      var input = show ? activeInputNode() : null;
      if (!input || !trailLayersReady(input)) {
        if (canvas) canvas.hidden = true;
        return;
      }
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.className = 'wb-trail-preview';
        canvas.hidden = true;
        overlay.insertBefore(canvas, overlay.firstChild);
      }
      scheduleTrailPreview(canvas);
    }

    // The markers and the dashed guide, on every image pane; segments are coloured by whether they cross in front.
    function updateTrail(overlay, role) {
      var svg = qs('.wb-trail-guide', overlay);
      var pts = qsa('[data-wb-trail-pt]', overlay);
      var show = trailEditing() && role === 'input' && overlay.offsetWidth > 0;
      if (svg) svg.style.display = show ? '' : 'none';
      pts.forEach(function (el) { el.hidden = !show; });
      updateTrailPreview(overlay, show);
      if (!show || !svg) return;
      var w = overlay.offsetWidth;
      var h = overlay.offsetHeight;
      svg.setAttribute('width', String(w));
      svg.setAttribute('height', String(h));
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      svg.innerHTML = wbTrailPieces(wb.trail.points, wb.trail.front, wb.trail.rule, wb.trail.path !== 'line', w, h)
        .map(function (piece) {
          var d = piece.pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
          return '<polyline points="' + d + '" stroke="' + (piece.front ? WB_TRAIL_FRONT : WB_TRAIL_BACK) + '" />';
        })
        .join('');
      pts.forEach(function (el) {
        var i = Number(el.getAttribute('data-wb-trail-pt'));
        var q = wb.trail.points[i];
        el.style.left = q[0] * 100 + '%';
        el.style.top = q[1] * 100 + '%';
        el.classList.toggle('wb-trail-pt-back', !wb.trail.front[i]);
      });
    }

    function itemKind(item) {
      return item.node ? kindLabel(item.node) : pendingKindLabel(item.pending);
    }

    function itemSummary(item) {
      return item.node ? summarize(item.node.kind, item.node.method, item.node.options) : summarize(item.pending.kind, item.pending.method, item.pending.options);
    }

    function itemStatus(item) {
      if (item.pending) return item.pending.status === 'queued' ? '待機中…' : '処理中…';
      return item.node.delivered ? '納品' : '完了';
    }

    // The card (the delivered picture's visible box) drawn on the photo where the stage will set it, so the base and height can be tried
    // before running. wb.card holds the input's alpha box once its image has been read.
    function loadCardBox(node) {
      if (wb.card && wb.card.id === node.id) return wb.card.box ? wb.card : null;
      wb.card = { id: node.id, box: null };
      var img = new Image();
      img.onload = function () {
        if (!wb.card || wb.card.id !== node.id) return;
        var w = img.naturalWidth;
        var h = img.naturalHeight;
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        var data = ctx.getImageData(0, 0, w, h).data;
        var x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (var y = 0; y < h; y++) {
          for (var x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] > 5) {
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
          }
        }
        if (x1 < 0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
        wb.card = { id: node.id, box: [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h], aspect: (x1 + 1 - x0) / (y1 + 1 - y0), src: img.src };
        updateOverlays();
      };
      img.src = '/g/' + node.short_id + '/preview';
      return null;
    }

    function stageHeight() {
      var range = qs('input[name="wb_stage_height"]', root);
      return range ? Number(range.value) : 0.7;
    }

    function updateCard(overlay, show) {
      var clip = qs('.wb-card-clip', overlay);
      if (!show) {
        if (clip) clip.hidden = true;
        return;
      }
      var input = activeInputNode();
      var card = input ? loadCardBox(input) : null;
      if (!card || !wb.photo || !overlay.offsetWidth) {
        if (clip) clip.hidden = true;
        return;
      }
      if (!clip) {
        clip = wbEl('div', 'wb-card-clip');
        var frame = wbEl('div', 'wb-card');
        frame.appendChild(document.createElement('img'));
        clip.appendChild(frame);
        overlay.appendChild(clip);
      }
      clip.hidden = false;
      var frameEl = qs('.wb-card', clip);
      var img = qs('img', frameEl);
      if (img.getAttribute('src') !== card.src) img.src = card.src;
      var h = stageHeight();
      var w = (h * overlay.offsetHeight * card.aspect) / overlay.offsetWidth;
      frameEl.style.left = (wb.place[0] - w / 2) * 100 + '%';
      frameEl.style.top = (wb.place[1] - h) * 100 + '%';
      frameEl.style.width = w * 100 + '%';
      frameEl.style.height = h * 100 + '%';
      var bw = card.box[2] - card.box[0];
      var bh = card.box[3] - card.box[1];
      img.style.width = (100 / bw) + '%';
      img.style.height = (100 / bh) + '%';
      img.style.left = (-card.box[0] / bw) * 100 + '%';
      img.style.top = (-card.box[1] / bh) * 100 + '%';
    }

    function stagingPhoto() {
      return wb.active === 4 && wb.stageMode === 'photo' && !!wb.photo && unavailableText() === '';
    }

    function updateOverlays() {
      viewer.updateCrosshair();
      imagePanes().forEach(function (pane) {
        var overlay = qs('.wb-overlay', pane);
        if (!overlay) return;
        var role = pane.getAttribute('data-wb-role');
        updateCard(overlay, role === 'input' && stagingPhoto() && !!wb.place);
        updateTrail(overlay, role);
        var marker = qs('.wb-focus', overlay);
        marker.hidden = !(role === 'input' && wb.active === WB_LAST && wb.focus);
        if (!marker.hidden) {
          marker.style.left = wb.focus[0] * 100 + '%';
          marker.style.top = wb.focus[1] * 100 + '%';
        }
        // Radius = guide_radius_per_f * F * long side; in percent of each side so a pane resize keeps it.
        var guide = qs('.wb-guide', overlay);
        var slider = dofSlider(phaseForm(WB_LAST));
        var k = slider ? parseFloat(slider.getAttribute('data-dof-guide-radius') || '') : NaN;
        var f = dofFNumber(phaseForm(WB_LAST));
        var w = overlay.offsetWidth;
        var h = overlay.offsetHeight;
        guide.hidden = marker.hidden || !(k > 0) || f === undefined || !w || !h;
        if (!guide.hidden) {
          var d = 2 * k * f * Math.max(w, h);
          guide.style.width = (d / w) * 100 + '%';
          guide.style.height = (d / h) * 100 + '%';
          guide.style.left = (wb.focus[0] - d / w / 2) * 100 + '%';
          guide.style.top = (wb.focus[1] - d / h / 2) * 100 + '%';
        }
      });
      var readout = qs('[data-dof-focus-readout]', root);
      if (readout) readout.textContent = wb.focus ? 'ピント: [' + wb.focus[0] + ', ' + wb.focus[1] + ']' : '';
    }

    // ---- rendering ----
    function activeInputNode() {
      var id = inputOf(wb.active);
      return id ? nodeById(id) : null;
    }

    function isCutRedraw(node) {
      return node.kind === 'redraw' && !!node.cutout;
    }

    // Whether a picture is a delivery (or a cut redraw), which the finishing phases take as input without a further cut-out.
    function isCutOut(node) {
      return ['deliver', 'saturation'].indexOf(node.kind) >= 0 || isCutRedraw(node);
    }

    // A picture has a backdrop when it was staged, or delivered with one; a cut redraw and a transparent deliver have none.
    function hasBackdrop(node) {
      var guard = 0;
      while (node && guard < 50) {
        guard += 1;
        var o = node.options || {};
        if (node.kind === 'stage') return true;
        if (node.kind === 'deliver') return !(o.transparent || o.backdrop === null);
        if (node.kind === 'redraw') return false;
        node = node.refines_generation_id ? nodeById(node.refines_generation_id) : null;
      }
      return false;
    }

    function needsCutOut() {
      var input = activeInputNode();
      return !!input && [4, 6, 7].indexOf(wb.active) >= 0 && !isCutOut(input) && ['stage', 'trail', 'lighting'].indexOf(input.kind) < 0;
    }

    function unavailableText() {
      var input = activeInputNode();
      if (!input) return '';
      if (wb.active === 2 && input.delivered) return '納品済み';
      if (wb.active === 3 && input.delivered && input.phase !== 2) return '納品済み';
      if (wb.active === 5 && !trailCatalog) return 'カタログに軌跡がありません';
      if (wb.active === 5 && input.kind !== 'stage') return '先に 4 背景 を付けてください';
      if (needsCutOut()) return '切り抜かれていません';
      return '';
    }

    function renderSteps() {
      qsa('[data-wb-step]', root).forEach(function (btn) {
        var k = Number(btn.getAttribute('data-wb-step'));
        if (k === 0) return;
        var p = pick(k);
        btn.disabled = !reached(k);
        btn.classList.toggle('wb-step-on', k === wb.active);
        btn.classList.toggle('wb-step-open', !p);
      });
    }

    function renderStrip(list) {
      var strip = qs('[data-wb-strip]', root);
      strip.textContent = '';
      var adopted = pick(wb.active);
      list.forEach(function (item) {
        var label = itemKind(item) + ' · ' + itemSummary(item);
        var card;
        if (item.node) {
          card = buildGenerationCard(item.node, { compact: true });
          var link = qs('.thumb-link', card);
          link.setAttribute('data-wb-pick', item.key);
          link.title = label;
          if (adopted && !adopted.skip && adopted.generation_id === item.node.id) link.appendChild(wbEl('span', 'wb-mini-adopted'));
        } else {
          card = wbEl('button', 'card card-compact wb-mini-pending');
          card.type = 'button';
          card.setAttribute('data-wb-pick', item.key);
          card.title = label;
          card.setAttribute('aria-label', label);
        }
        if (item.key === wb.compareId) card.classList.add('wb-mini-on');
        if (item.pending) card.appendChild(wbEl('span', 'wb-mini-running', '…'));
        strip.appendChild(card);
      });
    }

    function renderAll(list, input) {
      var grid = qs('[data-wb-all]', root);
      grid.textContent = '';
      var inputTile = wbEl('figure', 'wb-tile wb-tile-input');
      var inputPane = wbEl('div', 'wb-tile-pane');
      if (input) fillPane(inputPane, input.id, 'input', input, null);
      inputTile.appendChild(inputPane);
      inputTile.appendChild(wbEl('figcaption', 'wb-tile-cap', captionWithMeta('入力 ' + (input ? kindLabel(input) : ''), input)));
      grid.appendChild(inputTile);
      var adopted = pick(wb.active);
      list.forEach(function (item) {
        var tile = wbEl('button', 'wb-tile' + (item.key === wb.compareId ? ' wb-tile-on' : ''));
        tile.type = 'button';
        tile.setAttribute('data-wb-pick', item.key);
        var pane = wbEl('div', 'wb-tile-pane');
        fillPane(pane, item.key, 'cmp', item.node, item.pending);
        tile.appendChild(pane);
        var isAdopted = item.node && adopted && !adopted.skip && adopted.generation_id === item.node.id;
        tile.appendChild(wbEl('span', 'wb-tile-cap mono', captionWithMeta(itemKind(item) + (isAdopted ? ' · 採用中' : ''), item.node)));
        grid.appendChild(tile);
      });
    }

    function renderPanes(list, input) {
      var inputPane = qs('[data-wb-input-pane]', root);
      var cmpPane = qs('[data-wb-cmp-pane]', root);
      var cmp = candidateByKey(wb.active, wb.compareId);
      qs('[data-wb-input-kind]', root).textContent = input ? kindLabel(input) : '';
      qs('[data-wb-input-meta]', root).textContent = imageMetaText(input);
      var hint = '';
      if (wb.active === WB_LAST) hint = 'クリックでピント';
      else if (stagingPhoto()) hint = 'クリックで台座';
      else if (trailEditing()) hint = '番号の点をドラッグ';
      qs('[data-wb-pane-hint]', root).textContent = hint;
      inputPane.classList.toggle('wb-pane-active', hint !== '');
      if (input && stagingPhoto()) {
        var photoNode = { id: wb.photo.id, short_id: wb.photo.short_id, image_width: wb.photo.width, image_height: wb.photo.height, delivered: false };
        fillPane(inputPane, 'photo:' + wb.photo.id, 'input', photoNode, null);
        qs('[data-wb-input-kind]', root).textContent = '写真 ' + wb.photo.short_id;
        qs('[data-wb-input-meta]', root).textContent = imageMetaText(photoNode);
      } else if (input) {
        fillPane(inputPane, input.id, 'input', input, null);
      } else {
        inputPane.textContent = '';
        inputPane.setAttribute('data-wb-key', '');
      }
      var adopted = pick(wb.active);
      if (cmp) {
        fillPane(cmpPane, cmp.key, 'cmp', cmp.node, cmp.pending);
        qs('[data-wb-cmp-kind]', root).textContent = itemKind(cmp);
        qs('[data-wb-cmp-status]', root).textContent = itemStatus(cmp);
        qs('[data-wb-cmp-badge]', root).textContent = cmp.node && adopted && !adopted.skip && adopted.generation_id === cmp.node.id ? '· 採用中' : '';
        qs('[data-wb-cmp-meta]', root).textContent = imageMetaText(cmp.node);
      } else {
        cmpPane.setAttribute('data-wb-key', 'none');
        cmpPane.removeAttribute('data-wb-imgpane');
        cmpPane.textContent = '';
        cmpPane.classList.remove('wb-checker');
        cmpPane.appendChild(wbEl('div', 'wb-empty', '候補がありません'));
        qs('[data-wb-cmp-kind]', root).textContent = '';
        qs('[data-wb-cmp-status]', root).textContent = '';
        qs('[data-wb-cmp-badge]', root).textContent = '';
        qs('[data-wb-cmp-meta]', root).textContent = '';
      }
      wbRenderCapActions(root, 'input', input);
      wbRenderCapActions(root, 'cmp', cmp && cmp.node);
    }

    function renderControls(list) {
      var cmp = candidateByKey(wb.active, wb.compareId);
      qsa('[data-wb-compare-mode]', root).forEach(function (b) {
        b.classList.toggle('wb-pill-on', b.getAttribute('data-wb-compare-mode') === wb.mode);
      });
      qs('[data-wb-skip]', root).textContent = 'スキップ';
      var adopt = qs('[data-wb-adopt]', root);
      if (!cmp) {
        adopt.textContent = '候補を選んでください';
        adopt.disabled = true;
      } else if (cmp.pending) {
        adopt.textContent = '処理中';
        adopt.disabled = true;
      } else {
        adopt.textContent = wb.active === WB_LAST ? '完成' : '次へ';
        adopt.disabled = false;
      }
      qs('[data-wb-done]', root).hidden = !pick(WB_LAST);
    }

    function runBlocker() {
      if (!activeInputNode()) return '入力がありません';
      if (unavailableText()) return '';
      if (wb.active === 4 && wb.stageMode === 'photo') {
        if (!wb.photo) return '写真を選んでください';
        if (!wb.place) return '台座の位置をクリックしてください';
      }
      if (wb.active === WB_LAST && !wb.focus) return 'ピントを置いてください';
      if (wb.active === 6 && !hasBackdrop(activeInputNode()) && !wb.lightingDir && !wb.lightingScene) return '背景が無いので、向きかシーンを選んでください';
      return null;
    }

    function renderPanel() {
      var phase = WB_PHASES[wb.active - 1];
      qs('[data-wb-phase-no]', root).textContent = String(wb.active);
      qs('[data-wb-phase-title]', root).textContent = phase.label;
      qsa('[data-wb-form]', root).forEach(function (form) {
        form.hidden = Number(form.getAttribute('data-wb-form')) !== wb.active;
      });
      var form = qs('[data-wb-form="' + wb.active + '"]', root);
      var unavailable = unavailableText();
      var note = qs('[data-wb-unavailable]', form);
      var body = qs('[data-wb-form-body]', form);
      if (note) {
        note.hidden = unavailable === '';
        note.textContent = unavailable;
      }
      if (body) body.hidden = unavailable !== '';
      var cutBtn = qs('[data-wb-cut-out]', form);
      if (cutBtn) cutBtn.hidden = !needsCutOut();
      var blocker = runBlocker();
      var run = qs('[data-wb-run]', root);
      run.hidden = unavailable !== '' || !activeInputNode();
      run.disabled = blocker !== null;
      run.textContent = blocker ? blocker : '実行';
      qsa('[data-wb-stage-panel]', root).forEach(function (panel) {
        panel.hidden = panel.getAttribute('data-wb-stage-panel') !== wb.stageMode;
      });
      qsa('[data-wb-stage-mode]', root).forEach(function (b) {
        b.classList.toggle('wb-pill-on', b.getAttribute('data-wb-stage-mode') === wb.stageMode);
      });
      qsa('[data-wb-photo]', root).forEach(function (b) {
        b.classList.toggle('wb-photo-on', !!wb.photo && b.getAttribute('data-wb-photo') === wb.photo.short_id);
      });
      var sceneBox = qs('[data-wb-stage-scene]', root);
      if (sceneBox) {
        var scene = wb.active === 4 ? sceneOf(activeInputNode()) : null;
        sceneBox.hidden = !scene;
        if (scene) {
          qs('[data-wb-stage-scene-label]', root).textContent =
            'シーンの色を背景と影に付ける: ' + (WB_SCENE_LABELS[scene.scene] || scene.scene) + '（from ' + scene.from + '、1 の light から）';
        }
      }
      if (wb.active === 4) {
        qsa('[data-wb-framed]', root).forEach(function (b) {
          b.classList.toggle('wb-pill-on', (b.getAttribute('data-wb-framed') === 'on') === wb.framed);
        });
      }
      if (wb.active === 5 && wb.trail) {
        qsa('[data-wb-trail-template]', root).forEach(function (b) {
          b.classList.toggle('wb-trail-template-on', b.getAttribute('data-wb-trail-template') === wb.trail.template);
        });
        qsa('[data-wb-trail-front]', root).forEach(function (b) {
          var front = !!wb.trail.front[Number(b.getAttribute('data-wb-trail-front'))];
          b.textContent = front ? '前' : '裏';
          b.setAttribute('aria-pressed', front ? 'true' : 'false');
          b.classList.toggle('wb-pill-on', front);
        });
        qsa('[data-wb-trail-path]', root).forEach(function (b) { b.classList.toggle('wb-pill-on', b.getAttribute('data-wb-trail-path') === wb.trail.path); });
        qsa('[data-wb-trail-rule]', root).forEach(function (b) { b.classList.toggle('wb-pill-on', b.getAttribute('data-wb-trail-rule') === wb.trail.rule); });
        qsa('[data-wb-trail-head]', root).forEach(function (b) { b.classList.toggle('wb-pill-on', b.getAttribute('data-wb-trail-head') === wb.trail.head); });
        drawTrailThumbs();
      }
      var dofPhoto = qs('[data-wb-dof-photo]', root);
      var stagedInPhoto = wb.active === WB_LAST && photoStaged(activeInputNode());
      if (dofPhoto) dofPhoto.hidden = !stagedInPhoto;
      var dofScope = qs('.dof-scope', phaseForm(WB_LAST));
      if (dofScope) dofScope.hidden = stagedInPhoto;
      var frameLink = qs('[data-wb-frame-link]', root);
      if (frameLink) {
        var frameInput = wb.active === 4 ? activeInputNode() : null;
        frameLink.hidden = !frameInput;
        if (frameInput) frameLink.href = '/frame/' + frameInput.short_id;
      }
      var errorEl = qs('[data-wb-error]', root);
      errorEl.hidden = wb.error === '';
      errorEl.textContent = wb.error;
    }

    function render() {
      if (!candidateByKey(wb.active, wb.compareId)) wb.compareId = defaultCompare(wb.active);
      var list = candidates(wb.active);
      var input = activeInputNode();
      qs('[data-wb-pair]', root).hidden = wb.mode !== 'pair';
      qs('[data-wb-all]', root).hidden = wb.mode !== 'all';
      if (wb.mode === 'pair') renderPanes(list, input);
      else renderAll(list, input);
      renderSteps();
      renderStrip(list);
      renderControls(list);
      renderPanel();
      updateOverlays();
      fitPanel();
      imagePanes().forEach(layoutPane);
    }

    function goStep(k) {
      wb.active = k;
      wb.forcedInput = null;
      wb.compareId = null;
      wb.error = '';
      render();
    }

    // ---- picks ----
    // Picks implied by a Generation's own lineage: its phase, every ancestor's phase, and skips in between.
    function chainPicks(nodeId, upto) {
      var picks = {};
      var id = nodeId;
      var guard = 0;
      while (id && id !== rootId && guard < 50) {
        guard += 1;
        var n = nodeById(id);
        if (!n) break;
        if (n.phase && n.phase <= upto && !picks[String(n.phase)]) picks[String(n.phase)] = { generation_id: n.id };
        id = n.refines_generation_id;
      }
      for (var j = 1; j <= upto; j++) if (!picks[String(j)]) picks[String(j)] = { skip: true };
      return picks;
    }

    function samePicksUpTo(a, b, upto) {
      for (var j = 1; j <= upto; j++) {
        if (JSON.stringify(a[String(j)] || null) !== JSON.stringify(b[String(j)] || null)) return false;
      }
      return true;
    }

    async function savePicks(next) {
      var saved = await api('/api/v1/workbenches/' + rootId, 'PUT', { picks: next });
      wb.picks = saved.picks || next;
    }

    async function adopt() {
      var cmp = candidateByKey(wb.active, wb.compareId);
      if (!cmp || !cmp.node) return;
      var k = wb.active;
      var next = chainPicks(cmp.node.id, k);
      try {
        if (!samePicksUpTo(wb.picks, next, k)) await savePicks(next);
        track('workbench.adopt', { phase: k, generation_id: cmp.node.id });
      } catch (e) {
        trackError('workbench.adopt', e, { phase: k });
        alert('採用できません: ' + e.message);
        return;
      }
      if (k < WB_LAST) goStep(k + 1);
      else render();
    }

    async function skip() {
      var k = wb.active;
      var input = inputOf(k);
      if (!input) return;
      var next = chainPicks(input, k - 1);
      next[String(k)] = { skip: true };
      try {
        await savePicks(next);
        track('workbench.skip', { phase: k });
      } catch (e) {
        trackError('workbench.skip', e, { phase: k });
        alert('スキップできません: ' + e.message);
        return;
      }
      if (k < WB_LAST) goStep(k + 1);
      else render();
    }

    // ---- requests ----
    function phaseForm(k) {
      return qs('[data-wb-form="' + k + '"]', root);
    }

    function rangeValue(name) {
      return Number(qs('input[name="' + name + '"]', root).value);
    }

    // Builds { kind, options } for the active phase, or null (after telling the user why).
    function buildRun() {
      var k = wb.active;
      var form = phaseForm(k);
      if (k === 1) {
        var redrawOptions = { method: 'hires', hires: Number(qs('select[name="wb_hires"]', form).value), denoise: Number(qs('select[name="wb_hires_denoise"]', form).value) };
        if (!qs('input[name="wb_redraw_no_cut"]', form).checked) redrawOptions.cut = true;
        return { kind: 'redraw', options: redrawOptions };
      }
      if (k === 2) {
        return { kind: 'saturation', options: { strength: rangeValue('wb_saturation_strength') } };
      }
      if (k === 3) {
        var options = deliverOptionsFrom(form, false);
        if (!options) return null;
        options.transparent = true;
        // A skipped 2 is no compression; after 2 the worker delivers at the saturation's strength.
        if (activeInputNode().kind !== 'saturation') options.saturation = 0;
        return { kind: 'deliver', options: options };
      }
      if (k === 4) {
        if (wb.stageMode === 'photo') {
          return { kind: 'stage', options: { photo: wb.photo.short_id, place: [wb.place[0], wb.place[1]], height: stageHeight() } };
        }
        var backdropOptions = deliverOptionsFrom(form, false);
        if (!backdropOptions) return null;
        var stageOptions = { backdrop: backdropOptions.backdrop };
        if (wb.framed) stageOptions.frame = JSON.parse(JSON.stringify(WB_DEFAULT_FRAME));
        var sceneOn = qs('input[name="wb_stage_scene"]', form).checked;
        stageOptions.shadow_from = null;
        // The scene is inherited by the worker; unchecking it asks for none.
        if (sceneOf(activeInputNode()) && !sceneOn) stageOptions.light = null;
        return { kind: 'stage', options: stageOptions };
      }
      if (k === 5) return { kind: 'trail', options: trailOptions() };
      if (k === 6) {
        var lightingOptions = { strength: rangeValue('wb_lighting_strength'), direction: wb.lightingDir || null };
        if (wb.lightingScene) lightingOptions.scene = wb.lightingScene;
        return { kind: 'lighting', options: lightingOptions };
      }
      var dof = { focus: [wb.focus[0], wb.focus[1]], f_number: dofFNumber(form), viewfinder: dofViewfinderFrom(form) };
      if (photoStaged(activeInputNode())) {
        dof.tilt = rangeValue('wb_dof_tilt');
        dof.nearer = rangeValue('wb_dof_nearer');
        dof.bokeh = rangeValue('wb_dof_bokeh');
        var lens = qs('select[name="wb_dof_focal_length"]', form);
        if (lens && lens.value) dof.focal_length = lens.value;
        return { kind: 'dof', options: dof };
      }
      var scope = dofScopeFrom(form);
      if (!scope.figure && !scope.outline && !scope.backdrop) {
        wb.error = 'ボカす範囲を選んでください';
        renderPanel();
        return null;
      }
      dof.scope = scope;
      return { kind: 'dof', options: dof };
    }

    async function run() {
      var input = activeInputNode();
      if (!input || runBlocker() !== null) return;
      wb.error = '';
      var built = buildRun();
      if (!built) return;
      var runBtn = qs('[data-wb-run]', root);
      runBtn.disabled = true;
      try {
        var request = await postOptionRequest(built.kind, input.short_id, built.options, null, 'gui:workbench:' + built.kind + ':' + input.short_id + ':' + crypto.randomUUID());
        var item = {
          request_id: request.id,
          kind: built.kind,
          method: built.kind === 'redraw' ? built.options.method : null,
          phase: wb.active,
          options: built.options,
          source_generation_id: input.id,
          status: request.status || 'queued',
          created_at: request.created_at || '',
        };
        wb.pending.push(item);
        wb.compareId = 'p:' + request.id;
        track('workbench.run', { phase: wb.active, kind: built.kind, generation_id: input.short_id });
        startPolling();
      } catch (e) {
        trackError('workbench.run', e, { phase: wb.active });
        wb.error = built.kind + ' failed: ' + e.message;
      }
      render();
    }

    // A picture that is not cut out yet gets a deliver with no outlines and no compression, which lands as a phase-3 candidate for the user to pick.
    async function cutOut() {
      var input = activeInputNode();
      if (!input || !needsCutOut()) return;
      wb.error = '';
      var options = { transparent: true, outlines: [], saturation: 0 };
      try {
        var request = await postOptionRequest('deliver', input.short_id, options, null, 'gui:workbench:deliver:' + input.short_id + ':' + crypto.randomUUID());
        wb.pending.push({
          request_id: request.id,
          kind: 'deliver',
          method: null,
          phase: 3,
          options: options,
          source_generation_id: input.id,
          status: request.status || 'queued',
          created_at: request.created_at || '',
        });
        track('workbench.run', { phase: 3, kind: 'deliver', generation_id: input.short_id });
        goStep(3);
        if (inputOf(3) !== input.id) wb.forcedInput = input.id;
        wb.compareId = 'p:' + request.id;
        startPolling();
      } catch (e) {
        trackError('workbench.run', e, { phase: wb.active });
        wb.error = 'deliver failed: ' + e.message;
      }
      render();
    }

    // The tree is the source of truth; a request that left pending either produced a node or failed.
    var syncing = false;
    async function syncTree() {
      if (syncing) return;
      syncing = true;
      try {
        var before = wb.pending.slice();
        var tree = await api('/api/v1/generations/' + rootId + '/tree');
        var stillPending = {};
        tree.pending.forEach(function (p) { stillPending[p.request_id] = true; });
        var local = {};
        before.forEach(function (p) { local[p.request_id] = p; });
        wb.nodes = tree.nodes;
        var merged = tree.pending.map(function (p) {
          var prev = local[p.request_id];
          return prev && prev.progress ? Object.assign({}, p, { progress: prev.progress }) : p;
        });
        // A request created moments ago may not be visible to the tree query yet.
        before.forEach(function (p) {
          if (!stillPending[p.request_id] && Date.now() - Date.parse(p.created_at || 0) < 3000) merged.push(p);
        });
        var vanished = before.filter(function (p) { return !stillPending[p.request_id] && merged.indexOf(p) === -1; });
        wb.pending = merged;
        for (var i = 0; i < vanished.length; i++) {
          var p = vanished[i];
          var detail = await api('/api/v1/requests/' + p.request_id).catch(function () { return null; });
          if (detail && detail.status === 'done' && detail.result && detail.result.generation_ids && detail.result.generation_ids[0]) {
            if (wb.compareId === 'p:' + p.request_id) wb.compareId = detail.result.generation_ids[0];
          } else {
            if (wb.compareId === 'p:' + p.request_id) wb.compareId = null;
            if (detail && detail.status === 'failed') wb.error = p.kind + ' failed: ' + (detail.error || '');
          }
        }
        if (wb.pending.length === 0) stopPolling();
        render();
      } catch (e) {
        trackError('workbench.sync', e, {});
      }
      syncing = false;
    }

    function startPolling() {
      if (wb.timer) return;
      wb.timer = setInterval(syncTree, 4000);
    }

    function stopPolling() {
      if (wb.timer) clearInterval(wb.timer);
      wb.timer = null;
    }

    viewerSocketOn('status', function (m) {
      var p = pendingByRequest(m.request_id);
      if (!p) return;
      if (m.status === 'queued' || m.status === 'running') {
        p.status = m.status;
        render();
      } else {
        syncTree();
      }
    });
    viewerSocketOn('progress', function (m) {
      var p = pendingByRequest(m.request_id);
      if (!p) return;
      p.progress = (m.phase || '') + (typeof m.step === 'number' && typeof m.total === 'number' ? ' ' + m.step + '/' + m.total : '');
      var pane = qs('[data-wb-cmp-pane] .wb-pending-note', root);
      if (pane && wb.compareId === 'p:' + p.request_id) pane.textContent = (p.status === 'queued' ? '待機中…' : '処理中…') + ' ' + p.progress;
    });
    viewerSocketConnect();

    document.addEventListener('chimera:rating', function (ev) {
      var n = nodeById(ev.detail.id);
      if (!n) return;
      n.rating = ev.detail.rating;
      render();
    });

    document.addEventListener('chimera:bookmark', function (ev) {
      var n = ev.detail.kind === 'generations' ? nodeById(ev.detail.id) : null;
      if (n) n.bookmark = ev.detail.bookmarked;
    });

    // ---- events ----
    root.addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target : null;
      if (!t) return;
      var step = t.closest('[data-wb-step]');
      if (step && !step.disabled) return goStep(Number(step.getAttribute('data-wb-step')));
      var picked = t.closest('[data-wb-pick]');
      if (picked) {
        if (picked.tagName === 'A' && (ev.ctrlKey || ev.metaKey || ev.shiftKey)) return;
        ev.preventDefault();
        wb.compareId = picked.getAttribute('data-wb-pick');
        return render();
      }
      var mode = t.closest('[data-wb-compare-mode]');
      if (mode) {
        wb.mode = mode.getAttribute('data-wb-compare-mode');
        return render();
      }
      if (t.closest('[data-wb-skip]')) return skip();
      if (t.closest('[data-wb-adopt]')) return adopt();
      if (t.closest('[data-wb-run]')) return run();
      if (t.closest('[data-wb-cut-out]')) return cutOut();

      var stageMode = t.closest('[data-wb-stage-mode]');
      if (stageMode) {
        wb.stageMode = stageMode.getAttribute('data-wb-stage-mode');
        return render();
      }
      var photo = t.closest('[data-wb-photo]');
      if (photo) {
        wb.photo = {
          id: photo.getAttribute('data-photo-id'),
          short_id: photo.getAttribute('data-wb-photo'),
          width: Number(photo.getAttribute('data-width')) || null,
          height: Number(photo.getAttribute('data-height')) || null,
        };
        if (!wb.place) wb.place = [0.5, 0.95];
        return render();
      }
      var framePill = t.closest('[data-wb-framed]');
      if (framePill) {
        wb.framed = framePill.getAttribute('data-wb-framed') === 'on';
        return render();
      }
      var trailPick = t.closest('[data-wb-trail-template]');
      if (trailPick) {
        var trailName = trailPick.getAttribute('data-wb-trail-template');
        loadTrailTemplate(trailName);
        track('trail.template_select', { template: trailName });
        renderPanel();
        return updateOverlays();
      }
      var trailFront = t.closest('[data-wb-trail-front]');
      if (trailFront && wb.trail) {
        var frontIndex = Number(trailFront.getAttribute('data-wb-trail-front'));
        wb.trail.front[frontIndex] = !wb.trail.front[frontIndex];
        renderPanel();
        return updateOverlays();
      }
      if (t.closest('[data-wb-trail-mirror]') && wb.trail) {
        wb.trail.points = wb.trail.points.map(function (q) { return [wbRound(1 - q[0]), q[1]]; });
        renderPanel();
        return updateOverlays();
      }
      if (t.closest('[data-wb-trail-reseed]')) {
        wb.trailSeed = Math.floor(Math.random() * 2147483648);
        return updateOverlays();
      }
      var trailOption = t.closest('[data-wb-trail-path], [data-wb-trail-rule], [data-wb-trail-head]');
      if (trailOption && wb.trail) {
        if (trailOption.hasAttribute('data-wb-trail-path')) wb.trail.path = trailOption.getAttribute('data-wb-trail-path');
        if (trailOption.hasAttribute('data-wb-trail-rule')) wb.trail.rule = trailOption.getAttribute('data-wb-trail-rule');
        if (trailOption.hasAttribute('data-wb-trail-head')) wb.trail.head = trailOption.getAttribute('data-wb-trail-head');
        renderPanel();
        return updateOverlays();
      }
      var lightingDir = t.closest('[data-compass="lighting"] [data-compass-dir]');
      if (lightingDir) {
        wb.lightingDir = lightingDir.getAttribute('data-compass-dir');
        setCompassValue(lightingDir.closest('[data-compass]'), wb.lightingDir);
        qs('[data-wb-lighting-none]', root).classList.remove('wb-pill-on');
        qs('[data-wb-lighting-dir-readout]', root).textContent = 'from: ' + wb.lightingDir;
        return renderPanel();
      }
      var lightingScene = t.closest('[data-wb-lighting-scene]');
      if (lightingScene) {
        wb.lightingScene = lightingScene.getAttribute('data-wb-lighting-scene');
        qsa('[data-wb-lighting-scene]', root).forEach(function (b) { b.classList.toggle('wb-pill-on', b === lightingScene); });
        // A scene without a chosen side lights from its default, upper left.
        if (!wb.lightingDir) qs('[data-wb-lighting-dir-readout]', root).textContent = wb.lightingScene ? 'from: nw（既定）' : 'なし';
        return renderPanel();
      }
      if (t.closest('[data-wb-lighting-none]')) {
        wb.lightingDir = '';
        setCompassValue(qs('[data-compass="lighting"]', root), '');
        qs('[data-wb-lighting-none]', root).classList.add('wb-pill-on');
        qs('[data-wb-lighting-dir-readout]', root).textContent = wb.lightingScene ? 'from: nw（既定）' : 'なし';
        return renderPanel();
      }
      // initBookmark on document does the request; the node follows so a re-render keeps the new state.
      var bm = t.closest('[data-wb-bookmark]');
      if (bm) {
        var bmNode = nodeById(bm.getAttribute('data-id'));
        if (bmNode) bmNode.bookmark = bm.getAttribute('data-bookmarked') !== 'true';
        return;
      }
    });

    root.addEventListener('change', function (ev) {
      var radio = ev.target;
      if (radio instanceof HTMLInputElement && radio.type === 'radio' && radio.name === 'backdrop') {
        syncBackdropColor(phaseForm(4));
        if (radio.value === 'color') qs('input[name="backdrop_color"]', phaseForm(4)).focus();
      }
      if (radio instanceof HTMLInputElement && radio.name === 'wb_stage_scene') render();
      if (radio instanceof HTMLInputElement && radio.hasAttribute('data-wb-photo-file')) uploadStagePhoto(radio);
    });

    // A photo added from the 背景 phase is registered exactly as the /photos page does, then selected.
    async function uploadStagePhoto(input) {
      var file = input.files && input.files[0];
      if (!file) return;
      var status = qs('[data-wb-photo-status]', root);
      status.textContent = 'アップロード中…';
      try {
        var generation = await uploadPhotoFile(file, Number(input.getAttribute('data-max-side')) || 3072);
        var grid = qs('[data-wb-photos]', root);
        var btn = wbEl('button', 'wb-photo');
        btn.type = 'button';
        btn.setAttribute('data-wb-photo', generation.short_id);
        btn.setAttribute('data-photo-id', generation.id);
        btn.setAttribute('data-width', String(generation.image_width || ''));
        btn.setAttribute('data-height', String(generation.image_height || ''));
        var img = document.createElement('img');
        img.src = '/g/' + generation.short_id + '/preview';
        img.alt = file.name;
        btn.appendChild(img);
        grid.insertBefore(btn, grid.firstChild);
        wb.photo = { id: generation.id, short_id: generation.short_id, width: generation.image_width || null, height: generation.image_height || null };
        if (!wb.place) wb.place = [0.5, 0.95];
        status.textContent = '';
        track('photo_upload', { count: 1, from: 'workbench' });
      } catch (e) {
        status.textContent = e.message || String(e);
      }
      input.value = '';
      render();
    }

    root.addEventListener('input', function (ev) {
      var input = ev.target;
      if (!(input instanceof HTMLInputElement)) return;
      if (input.name === 'dof_f_stop') qs('[data-dof-f-readout]', root).textContent = 'f/' + dofFNumber(phaseForm(WB_LAST));
      if (input.name === 'dof_f_stop') updateOverlays();
      if (input.name === 'wb_stage_height') {
        qs('[data-wb-stage-height-readout]', root).textContent = input.value;
        updateOverlays();
      }
      if (input.name === 'wb_saturation_strength') qs('[data-wb-saturation-readout]', root).textContent = input.value;
      if (input.name === 'wb_lighting_strength') qs('[data-wb-lighting-readout]', root).textContent = input.value;
      if (input.name === 'wb_trail_width') qs('[data-wb-trail-width-readout]', root).textContent = input.value;
      if (input.name === 'wb_trail_color') input.setAttribute('data-wb-touched', '');
      if (/^wb_trail_/.test(input.name)) updateOverlays();
      if (/^wb_dof_(tilt|nearer|bokeh)$/.test(input.name)) qs('[data-wb-dof-readout="' + input.name.slice(7) + '"]', root).textContent = input.value;
    });

    // A trail point drags on any image pane, out to the point range or the pane's edge, whichever is nearer.
    var trailDrag = null;
    function nearestTrailPoint(pane, ev) {
      var overlay = qs('.wb-overlay', pane);
      var p = pointIn(pane, ev);
      if (!p || !overlay) return -1;
      var r = overlay.getBoundingClientRect();
      var best = -1;
      var bestD = 16;
      wb.trail.points.forEach(function (q, i) {
        var d = Math.hypot((p.x - q[0]) * r.width, (p.y - q[1]) * r.height);
        if (d < bestD) { bestD = d; best = i; }
      });
      return best;
    }

    function trailPointAt(pane, ev) {
      var overlay = qs('.wb-overlay', pane);
      var p = pointIn(pane, ev);
      if (!p || !overlay) return null;
      var r = overlay.getBoundingClientRect();
      var pr = pane.getBoundingClientRect();
      var range = trailCatalog.pointRange || [-1, 2];
      var x = Math.min(Math.min(range[1], (pr.right - r.left) / r.width), Math.max(Math.max(range[0], (pr.left - r.left) / r.width), p.x));
      var y = Math.min(Math.min(range[1], (pr.bottom - r.top) / r.height), Math.max(Math.max(range[0], (pr.top - r.top) / r.height), p.y));
      return [wbRound(x), wbRound(y)];
    }

    root.addEventListener('pointerdown', function (ev) {
      if (!trailEditing() || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
      var pane = ev.target.closest ? ev.target.closest('[data-wb-imgpane]') : null;
      if (!pane || pane.getAttribute('data-wb-role') !== 'input') return;
      var index = nearestTrailPoint(pane, ev);
      if (index < 0) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      try { pane.setPointerCapture(ev.pointerId); } catch (e) {}
      trailDrag = { pane: pane, index: index };
    });

    root.addEventListener('pointermove', function (ev) {
      if (!trailDrag) return;
      var q = trailPointAt(trailDrag.pane, ev);
      if (q) wb.trail.points[trailDrag.index] = q;
      ev.stopImmediatePropagation();
      updateOverlays();
    });

    // The click that ends a drag over a tile in 「全部並べる」 must not pick that tile.
    var trailDragEnded = false;
    root.addEventListener('pointerup', function (ev) {
      if (!trailDrag) return;
      trailDrag = null;
      trailDragEnded = true;
      setTimeout(function () { trailDragEnded = false; }, 0);
      ev.stopImmediatePropagation();
      updateOverlays();
    });
    root.addEventListener('click', function (ev) {
      if (!trailDragEnded) return;
      trailDragEnded = false;
      ev.preventDefault();
      ev.stopImmediatePropagation();
    }, true);

    root.addEventListener('pointercancel', function () {
      trailDrag = null;
    });

    var drawing = null;
    root.addEventListener('pointerdown', function (ev) {
      var pane = ev.target.closest ? ev.target.closest('[data-wb-input-pane]') : null;
      if (!pane || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
      var placing = stagingPhoto();
      if (!placing && wb.active !== WB_LAST) return;
      var p = pointIn(pane, ev);
      // The base may go below the photo (y up to 1.5) to crop the feet.
      if (!p || !(p.inside || (placing && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1.5))) return;
      ev.preventDefault();
      try { pane.setPointerCapture(ev.pointerId); } catch (e) {}
      drawing = { pane: pane, x: p.x, y: p.y, moved: false };
    });

    root.addEventListener('pointermove', function (ev) {
      var pane = ev.target.closest ? ev.target.closest('[data-wb-imgpane]') : null;
      if (drawing) {
        var q = pointIn(drawing.pane, ev);
        if (q) {
          drawing.moved = drawing.moved || Math.abs(q.x - drawing.x) > 0.005 || Math.abs(q.y - drawing.y) > 0.005;
          wb.cursor = { x: clamp01(q.x), y: clamp01(q.y) };
        }
        return updateOverlays();
      }
      if (!pane) return;
      var p = pointIn(pane, ev);
      wb.cursor = p && p.inside ? { x: p.x, y: p.y } : null;
      updateOverlays();
    });

    root.addEventListener('pointerup', function (ev) {
      if (!drawing) return;
      var d = drawing;
      drawing = null;
      var p = pointIn(d.pane, ev);
      if (p && !d.moved && stagingPhoto()) {
        wb.place = [wbRound(clamp01(p.x)), wbRound(Math.min(1.5, Math.max(0, p.y)))];
      } else if (p && !d.moved) {
        wb.focus = [wbRound(clamp01(p.x)), wbRound(clamp01(p.y))];
      }
      renderPanel();
      updateOverlays();
    });

    root.addEventListener('pointercancel', function () {
      drawing = null;
      updateOverlays();
    });

    root.addEventListener('pointerleave', function () {
      if (drawing) return;
      wb.cursor = null;
      updateOverlays();
    });

    root.addEventListener('pointerout', function (ev) {
      if (drawing || !ev.relatedTarget || (ev.relatedTarget.closest && ev.relatedTarget.closest('[data-wb-imgpane]'))) return;
      wb.cursor = null;
      updateOverlays();
    });

    // The header and stepper wrap at varying heights; the panes and the panel measure from
    // where they start so the page ends at the viewport bottom with the run button in view.
    function fitPanel() {
      var panel = qs('.wb-panel', root);
      var pane = qs('.wb-pane', root);
      if (!panel || !pane) return;
      root.style.removeProperty('--wb-pane-h');
      root.style.setProperty('--wb-panel-top', Math.round(panel.getBoundingClientRect().top + window.scrollY) + 'px');
      if (window.matchMedia('(max-width: 900px)').matches) return;
      // A shorter pane can unwrap the controls row, so a second pass settles what the first left.
      for (var pass = 0; pass < 2; pass++) {
        var excess = document.documentElement.scrollHeight - window.innerHeight;
        if (excess <= 0 || pane.offsetHeight === 0) break;
        root.style.setProperty('--wb-pane-h', Math.floor(pane.getBoundingClientRect().height - excess) + 'px');
      }
    }

    // ---- start ----
    var at = initial.at ? wbNodeByShort(wb.nodes, initial.at) : null;
    if (at && at.phase) {
      wb.active = at.phase;
      wb.compareId = at.id;
      if (at.refines_generation_id !== inputOf(at.phase)) wb.forcedInput = at.refines_generation_id;
    } else {
      var open = 1;
      while (open < WB_LAST && pick(open)) open += 1;
      wb.active = open;
    }
    var stageForm = phaseForm(4);
    if (stageForm) syncBackdropColor(stageForm);
    if (trailCatalog) loadTrailTemplate(trailCatalog.defaultTemplate);
    window.addEventListener('resize', function () { fitPanel(); imagePanes().forEach(layoutPane); });
    render();
    if (wb.pending.length > 0) startPolling();
  }

  // リロール (/reroll/{short_id}): 左 = 元絵、右 = seed だけ変えた generate の 4 枚。比較ペイン・ルーペ・キャプションの操作はワークベンチと共有する。
  // docs/ui-pages.md「Photos」: shrink to the longest side, store as PNG, and register it as an
  // import Request (parameters.kind = photo) with one job and one Generation.
  async function photoToPng(file, maxSide) {
    var bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    var scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error('PNG に変換できませんでした')); }, 'image/png');
    });
  }

  async function photoDigest(file) {
    var hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return Array.prototype.map.call(new Uint8Array(hash), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  // Registers one photo (the /photos page and the workbench's 背景 phase) and returns its Generation.
  async function uploadPhotoFile(file, maxSide) {
    var key = 'photo:' + (await photoDigest(file));
    var name = file.name.replace(/\.[^.]+$/, '') + '.png';
    var request = await api('/api/v1/requests', 'POST', {
      kind: 'import', status: 'done', created_by: 'gui', idempotency_key: key,
      parameters: { kind: 'photo' }, raw_instruction: '写真 ' + file.name,
    });
    var job = await api('/api/v1/requests/' + request.id + '/jobs', 'POST', { idempotency_key: key + ':job:0', seed: 0, index: 0 });
    var body = new FormData();
    body.append('metadata', JSON.stringify({ seed: 0, comfy_output_index: 0, original_filename: name }));
    body.append('image', await photoToPng(file, maxSide), name);
    var res = await fetch('/api/v1/jobs/' + job.id + '/generations', { method: 'POST', body: body });
    if (!res.ok) throw new Error('アップロードに失敗しました (' + res.status + ')');
    return await res.json();
  }

  function initPhotoUpload() {
    var form = qs('[data-photo-upload]');
    if (!form) return;
    var input = qs('[data-photo-files]', form);
    var status = qs('[data-photo-status]', form);
    var maxSide = Number(form.getAttribute('data-max-side')) || 3072;

    function upload(file) {
      return uploadPhotoFile(file, maxSide);
    }

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      var files = Array.prototype.slice.call(input.files || []);
      if (!files.length) { status.textContent = '写真を選んでください'; return; }
      var button = qs('button[type="submit"]', form);
      button.disabled = true;
      try {
        for (var i = 0; i < files.length; i++) {
          status.textContent = (i + 1) + ' / ' + files.length + ' をアップロード中…';
          await upload(files[i]);
        }
        track('photo_upload', { count: files.length });
        window.location.reload();
      } catch (e) {
        status.textContent = e.message || String(e);
        button.disabled = false;
      }
    });
  }

  // docs/ui-pages.md「参考画像」: shrink like a photo, POST /api/v1/references (multipart), then open the reference's page.
  // One idempotency key per press, reused on a retry of the same press.
  var REFERENCE_PREVIEW_KEY = 'reference-preview:';

  // A small JPEG of the upload, kept in this tab only, so the reference's page can show it while the server keeps no copy.
  async function referencePreviewDataUrl(file) {
    var bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    var scale = Math.min(1, 768 / Math.max(bitmap.width, bitmap.height));
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  function initReferenceUpload() {
    var form = qs('[data-reference-upload]');
    if (!form) return;
    var input = qs('[data-reference-file]', form);
    var status = qs('[data-reference-status]', form);
    var maxSide = Number(form.getAttribute('data-max-side')) || 3072;
    var key = null;

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      var file = input.files && input.files[0];
      if (!file) { status.textContent = '画像を選んでください'; return; }
      var button = qs('button[type="submit"]', form);
      button.disabled = true;
      key = key || 'gui:reference:' + crypto.randomUUID();
      try {
        status.textContent = 'アップロード中…';
        var body = new FormData();
        body.append('image', await photoToPng(file, maxSide), file.name.replace(/\.[^.]+$/, '') + '.png');
        body.append('idempotency_key', key);
        var res = await fetch('/api/v1/references', { method: 'POST', body: body });
        if (!res.ok) {
          var message = 'アップロードに失敗しました (' + res.status + ')';
          try { var data = await res.json(); if (data && data.error && data.error.message) message = data.error.message; } catch (e) {}
          throw new Error(message);
        }
        var created = await res.json();
        try { sessionStorage.setItem(REFERENCE_PREVIEW_KEY + created.id, await referencePreviewDataUrl(file)); } catch (e) {}
        track('reference_upload', {});
        window.location.href = '/references/' + (created.short_id || created.id);
      } catch (e) {
        status.textContent = e.message || String(e);
        trackError('reference_upload', e);
        button.disabled = false;
      }
    });
    var preview = qs('[data-reference-preview]', form);
    function showPreview() {
      var file = input.files && input.files[0];
      if (preview.src) URL.revokeObjectURL(preview.src);
      if (!file) { preview.hidden = true; preview.removeAttribute('src'); return; }
      preview.src = URL.createObjectURL(file);
      preview.hidden = false;
    }
    input.addEventListener('change', function () { key = null; status.textContent = ''; showPreview(); });
    document.addEventListener('paste', function (event) {
      var items = (event.clipboardData && event.clipboardData.items) || [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].kind !== 'file' || ['image/png', 'image/jpeg', 'image/webp'].indexOf(items[i].type) < 0) continue;
        var pasted = items[i].getAsFile();
        if (!pasted) continue;
        event.preventDefault();
        var ext = pasted.type.split('/')[1];
        var transfer = new DataTransfer();
        transfer.items.add(new File([pasted], 'pasted.' + ext, { type: pasted.type }));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
        track('reference_paste', {});
        return;
      }
    });
  }

  // /references/{short_id}: tag chips → reference_render, and the pictures drawn from this reference (docs/ui-pages.md「参考画像」).
  function initReferencePage() {
    var root = qs('[data-reference-page]');
    if (!root) return;
    var id = root.getAttribute('data-reference-id');
    var shortId = root.getAttribute('data-reference-short-id');
    var pageStatus = root.getAttribute('data-reference-status');

    var previewUrl = null;
    try { previewUrl = sessionStorage.getItem(REFERENCE_PREVIEW_KEY + id); } catch (e) {}
    if (previewUrl) {
      qs('[data-ref-preview-img]', root).src = previewUrl;
      qs('[data-ref-preview]', root).hidden = false;
    }

    var renders = qs('[data-ref-renders]', root);
    var timer = null;
    function schedule() {
      if (timer) return;
      timer = setTimeout(refresh, 4000);
    }
    async function refresh() {
      timer = null;
      try {
        var res = await fetch('/references/' + encodeURIComponent(shortId) + '?partial=renders', { cache: 'no-store' });
        if (!res.ok) { schedule(); return; }
        if (res.headers.get('X-Reference-Status') !== pageStatus) { window.location.reload(); return; }
        renders.innerHTML = await res.text();
        if (res.headers.get('X-Reference-Pending') === 'true') schedule();
      } catch (e) {
        schedule();
      }
    }
    if (root.getAttribute('data-pending') === 'true') schedule();

    var run = qs('[data-ref-run]', root);
    if (!run) return;
    var seedInput = qs('[data-ref-seed]', root);
    var errorEl = qs('[data-ref-error]', root);
    var key = null;

    root.addEventListener('click', function (event) {
      var chip = event.target.closest('[data-ref-tag]');
      if (!chip || chip.disabled) return;
      var on = !chip.classList.contains('wb-pill-on');
      chip.classList.toggle('wb-pill-on', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
      key = null;
    });
    seedInput.addEventListener('input', function () { key = null; });
    qsa('[data-ref-pose-follow]', root).forEach(function (radio) {
      radio.addEventListener('change', function () { key = null; });
    });

    run.addEventListener('click', async function () {
      var applied = {};
      qsa('[data-ref-tag].wb-pill-on', root).forEach(function (chip) {
        if (chip.disabled) return;
        var part = chip.getAttribute('data-ref-tag-part');
        (applied[part] = applied[part] || []).push(chip.getAttribute('data-ref-tag'));
      });
      var body = { applied: applied, idempotency_key: key = key || 'gui:reference_render:' + crypto.randomUUID() };
      var seed = seedInput.value.trim();
      if (seed !== '') body.seed = Number(seed);
      var follow = qs('[data-ref-pose-follow]:checked', root);
      if (follow) body.pose_follow = follow.value;
      run.disabled = true;
      errorEl.hidden = true;
      try {
        await api('/api/v1/references/' + encodeURIComponent(id) + '/renders', 'POST', body);
        track('reference_render', { seed: seed !== '', pose_follow: body.pose_follow });
        key = null;
        if (timer) { clearTimeout(timer); timer = null; }
        await refresh();
      } catch (e) {
        errorEl.textContent = e.message || String(e);
        errorEl.hidden = false;
        trackError('reference_render', e);
      } finally {
        run.disabled = false;
      }
    });
  }

  function initReroll() {
    var root = qs('[data-reroll]');
    if (!root) return;
    var state = {};
    try { state = JSON.parse(root.getAttribute('data-initial') || '{}'); } catch (e) { state = {}; }
    var rootId = root.getAttribute('data-root-id');
    var rr = { cursor: null, loupe: { on: true, zoom: 3 } };
    var progress = '';
    var HINTS = { queued: '待機中', running: '処理中', failed: '失敗', cancelled: '中止' };
    var sel = -1;
    var timer = null;
    var viewer = wbViewer(root, rr);
    viewer.trackCursor();
    var board = qs('[data-rr-board]', root);

    function rounds() { return state.rounds || []; }

    function latestRound() { var rs = rounds(); return rs.length ? rs[rs.length - 1] : null; }

    function current() { var rs = rounds(); return rs[sel] || null; }

    function inFlight() {
      var r = latestRound();
      return !!r && (r.request.status === 'queued' || r.request.status === 'running');
    }

    function selectRound(i) {
      sel = i;
      try {
        var url = new URL(window.location.href);
        url.searchParams.set('round', String(i + 1));
        history.replaceState(null, '', url.toString());
      } catch (e) { /* the URL is a convenience */ }
    }

    var wanted = Number(new URLSearchParams(window.location.search).get('round'));
    sel = wanted >= 1 && wanted <= rounds().length ? wanted - 1 : rounds().length - 1;

    function setNote(pane, text) {
      if (pane.getAttribute('data-wb-key') !== 'note') {
        pane.setAttribute('data-wb-key', 'note');
        pane.removeAttribute('data-wb-imgpane');
        pane.textContent = '';
        pane.appendChild(wbEl('div', 'wb-empty', text));
      } else {
        qs('.wb-empty', pane).textContent = text;
      }
    }

    function noteFor() {
      var cur = current();
      var r = cur && cur.request;
      if (!r) return '未実行';
      if (r.status === 'queued') return '待機中…' + (progress ? ' ' + progress : '');
      if (r.status === 'running') return '処理中…' + (progress ? ' ' + progress : '');
      if (r.status === 'failed') return '失敗' + (r.error ? ': ' + r.error : '');
      if (r.status === 'cancelled') return 'キャンセル';
      return '画像なし';
    }

    function renderCap(side, node) {
      var box = qs('[data-wb-cap-actions="' + side + '"]', root);
      if (!node) return wbRenderCapActions(root, side, null);
      if (box.getAttribute('data-wb-cap-for') !== node.id) wbRenderCapActions(root, side, node);
    }

    function renderTabs() {
      var tabs = qs('[data-rr-tabs]', root);
      tabs.hidden = rounds().length === 0;
      tabs.textContent = '';
      rounds().forEach(function (round, i) {
        var b = wbEl('button', 'wb-pill' + (i === sel ? ' wb-pill-on' : ''), (i + 1) + ' 回目');
        b.type = 'button';
        b.setAttribute('data-rr-round', String(i));
        var hint = HINTS[round.request.status];
        if (hint) b.appendChild(wbEl('span', 'wb-meta', ' ' + hint));
        b.addEventListener('click', function () { selectRound(i); render(); });
        tabs.appendChild(b);
      });
    }

    function render() {
      var cur = current();
      var gens = cur ? cur.generations : [];
      renderTabs();
      viewer.fillPane(qs('[data-wb-input-pane]', root), state.root.id, 'input', state.root, null);
      qs('[data-rr-meta="input"]', root).textContent = imageMetaText(state.root);
      renderCap('input', state.root);
      for (var i = 0; i < 4; i++) {
        var node = gens[i] || null;
        var pane = qs('[data-rr-pane="' + i + '"]', root);
        if (node) viewer.fillPane(pane, node.id, 'cmp', node, null);
        else setNote(pane, noteFor());
        qs('[data-rr-meta="' + i + '"]', root).textContent = imageMetaText(node);
        renderCap('r' + i, node);
      }
      var run = qs('[data-rr-run]', root);
      run.hidden = !state.recipe;
      run.disabled = inFlight();
      run.textContent = inFlight() ? '処理中…' : rounds().length ? 'もう 4 枚振る' : '4 枚振る';
      viewer.updateCrosshair();
    }

    async function sync() {
      try {
        state = await api('/api/v1/generations/' + encodeURIComponent(rootId) + '/reroll');
        if (sel >= rounds().length) sel = rounds().length - 1;
        render();
        fitBoard();
        if (!inFlight()) stopPolling();
      } catch (e) {
        trackError('reroll.sync', e, {});
      }
    }

    function startPolling() {
      if (!timer) timer = setInterval(sync, 3000);
    }

    function stopPolling() {
      if (timer) clearInterval(timer);
      timer = null;
    }

    function showError(message) {
      var el = qs('[data-rr-error]', root);
      el.textContent = message;
      el.hidden = !message;
    }

    qs('[data-rr-run]', root).addEventListener('click', async function (ev) {
      var btn = ev.currentTarget;
      btn.disabled = true;
      showError('');
      try {
        state = await api('/api/v1/generations/' + encodeURIComponent(rootId) + '/reroll', 'POST');
        selectRound(rounds().length - 1);
        render();
        fitBoard();
        if (inFlight()) startPolling();
        track('reroll.run', { generation_id: rootId });
      } catch (e) {
        trackError('reroll.run', e, { generation_id: rootId });
        showError('リロールできません: ' + e.message);
      } finally {
        btn.disabled = inFlight();
      }
    });

    document.addEventListener('chimera:rating', function (ev) {
      var all = [state.root];
      rounds().forEach(function (round) { all = all.concat(round.generations); });
      all.forEach(function (n) { if (n.id === ev.detail.id) n.rating = ev.detail.rating; });
    });
    viewerSocketOn('status', function (m) {
      var r = latestRound();
      if (r && m.request_id === r.request.id) sync();
    });
    viewerSocketOn('progress', function (m) {
      var r = latestRound();
      if (!r || m.request_id !== r.request.id || current() !== r) return;
      progress = (m.phase || '') + (typeof m.step === 'number' && typeof m.total === 'number' ? ' ' + m.step + '/' + m.total : '');
      qsa('[data-rr-pane] .wb-empty', root).forEach(function (el) { el.textContent = noteFor(); });
    });
    viewerSocketConnect();

    // The board is as tall as what fits between its top and the controls row below it, so the page needs no scroll.
    function fitBoard() {
      board.style.removeProperty('height');
      if (window.matchMedia('(max-width: 900px)').matches) return;
      var top = board.getBoundingClientRect().top + window.scrollY;
      var below = document.documentElement.scrollHeight - (top + board.offsetHeight);
      board.style.height = Math.max(window.innerHeight - top - below, 320) + 'px';
    }

    window.addEventListener('resize', function () { fitBoard(); viewer.imagePanes().forEach(viewer.layoutPane); });
    render();
    fitBoard();
    if (inFlight()) startPolling();
  }

  function wbNodeByShort(nodes, shortId) {
    for (var i = 0; i < nodes.length; i++) if (nodes[i].short_id === shortId) return nodes[i];
    return null;
  }

  document.addEventListener('DOMContentLoaded', function () {
    initRating();
    initBookmark();
    initLoraTrain();
    initThumbPreview();
    initTagAdd();
    initTagRemove();
    initTagSuggestions();
    initPublicationAdd();
    initPublicationUrlSave();
    initPublicationRemove();
    initPublicationDeleted();
    initPoseReference();
    initOutlineEditors();
    initPromoteToProfile();
    initStyleCheck();
    initGalleryFilter();
    initGalleryView();
    initGalleryInfiniteScroll();
    initGalleryTimeline();
    initGalleryPending();
    initRequestLive();
    initWorkbench();
    initReroll();
    initPhotoUpload();
    initReferenceUpload();
    initReferencePage();
    initNavQueue();
    initPopoverClose();
    initCompareBar();
    initCopyIdButtons();
    initSafetyTagsMore();
    initCompareCols();
    initCompareSame();
    initExperimentStatus();
    initAbJudge();
  });
})();
`;

// content hash (FNV-1a): アセット URL の ?v= に使い、デプロイごとにキャッシュを破棄する
export function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}
export const assetVersion = fnv1a(styleCss + appJs);
