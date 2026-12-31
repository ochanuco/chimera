import { Layout } from '../layout';
import { frameAssetVersion } from '../frame-editor';
import { BackdropPicker, FRAME_SIDES, FrameActions, FrameFields, FrameShelf } from '../components/FrameControls';
import type { FrameCatalog } from '../../lib/frame-catalog';

export interface FrameEditorData {
  base: { id: string; short_id: string; width: number | null; height: number | null };
  layers: { figure: string; outline: string };
  frame: FrameCatalog;
  /** 枠つきの stage 出力を開いたときの options (frame / backdrop / shadow_from)。無ければ null。 */
  initial: Record<string, unknown> | null;
}

function Pill({ attrs, children }: { attrs: Record<string, string>; children: unknown }) {
  return (
    <button type="button" class="wb-pill" aria-pressed="false" {...attrs}>
      {children as string}
    </button>
  );
}

export function FrameEditorPage({ path, data, requestedShortId }: { path: string; data: FrameEditorData; requestedShortId: string }) {
  return (
    <Layout title={`枠 ${requestedShortId}`} fullBleed path={path}>
      <div class="fr" id="frame-editor" data-initial={JSON.stringify(data)}>
        <div class="fr-head">
          <h1>枠 {requestedShortId}</h1>
          <a href={`/work/${data.base.short_id}`}>ワークベンチ {data.base.short_id}</a>
          <a href={`/g/${requestedShortId}`}>詳細 {requestedShortId}</a>
        </div>
        <div class="fr-body">
          <div class="fr-main">
            <div class="fr-stage" id="fr-stage">
              <canvas id="fr-canvas" class="fr-canvas" role="img" aria-label="枠のプレビュー"></canvas>
              <p class="fr-note" id="fr-loading">
                読み込み中
              </p>
            </div>
            <FrameShelf />
          </div>
          <div class="fr-panel">
            <section class="fr-section" data-fr-frame-only>
              <h2>ツール</h2>
              <div class="wb-pills" role="group" aria-label="ツール">
                <Pill attrs={{ 'data-fr-tool': 'box' }}>枠</Pill>
                <Pill attrs={{ 'data-fr-tool': 'erase' }}>消す</Pill>
                <Pill attrs={{ 'data-fr-tool': 'restore' }}>戻す</Pill>
                <Pill attrs={{ 'data-fr-tool': 'canvas' }}>範囲</Pill>
              </div>
              <label class="fr-row">
                ブラシ幅 <span class="mono" id="fr-brush-readout">2</span> %
                <input type="range" id="fr-brush" min="0.2" max="20" step="0.1" value="2" />
              </label>
              <div class="wb-pills">
                <button type="button" class="wb-pill" id="fr-undo" disabled>
                  取り消し
                </button>
                <button type="button" class="wb-pill" id="fr-redo" disabled>
                  やり直し
                </button>
                <button type="button" class="wb-pill" id="fr-clear-strokes" disabled>
                  ブラシを全部消す
                </button>
              </div>
            </section>
            <section class="fr-section">
              <h2>背景</h2>
              <BackdropPicker frame={data.frame} />
            </section>
            <section class="fr-section">
              <h2>枠</h2>
              <FrameFields widthMin={0} widthMax={5} />
            </section>
            <section class="fr-section" data-fr-frame-only>
              <h2>線の柄と縁</h2>
              <div class="fr-row">
                線の柄
                <div class="wb-pills" role="group" aria-label="線の柄">
                  <Pill attrs={{ 'data-fr-line-pattern': 'solid' }}>実線</Pill>
                  <Pill attrs={{ 'data-fr-line-pattern': 'slash' }}>斜線</Pill>
                </div>
              </div>
              <label class="fr-row">
                縁の色 <input type="color" id="fr-rim-color" value="#2e2236" />
              </label>
              <label class="fr-row">
                縁の太さ <span class="mono" id="fr-rim-readout">0.25</span> %
                <input type="range" id="fr-rim-width" min="0" max="5" step="0.05" value="0.25" />
              </label>
            </section>
            <section class="fr-section" data-fr-frame-only>
              <h2>出力範囲</h2>
              {FRAME_SIDES.map(([side, label]) => (
                <div class="fr-row fr-side">
                  <span class="fr-row-label">{label}</span>
                  <Pill attrs={{ 'data-fr-margin': side, 'data-fr-margin-mode': 'on' }}>余白あり</Pill>
                  <Pill attrs={{ 'data-fr-margin': side, 'data-fr-margin-mode': 'off' }}>余白なし</Pill>
                  <button type="button" class="wb-pill" data-fr-edge-reset={side} hidden>
                    自動に戻す
                  </button>
                </div>
              ))}
              <p class="fr-note">余白ありの辺は、ツールの「範囲」で端をドラッグして固定できます。破線は自動、実線は固定した辺です。</p>
            </section>
            <section class="fr-section">
              <h2>影</h2>
              <div class="wb-pills" role="group" aria-label="影">
                <Pill attrs={{ 'data-fr-shadow': 'off' }}>影なし</Pill>
                <Pill attrs={{ 'data-fr-shadow': 'on' }}>影あり</Pill>
              </div>
            </section>
            <section class="fr-section">
              <div class="wb-pills">
                <FrameActions />
              </div>
              <p class="fr-note" data-fr-frame-only>
                ストローク <span id="fr-count-strokes">0</span>/200 · 点 <span id="fr-count-points">0</span>/20000
              </p>
              <button type="button" class="wb-pill wb-pill-on fr-submit" id="fr-submit" disabled>
                この内容で stage する
              </button>
              <p class="fr-note" id="fr-status" aria-live="polite"></p>
            </section>
          </div>
        </div>
      </div>
      <script src={`/assets/frame.js?v=${frameAssetVersion}`}></script>
    </Layout>
  );
}

export function FrameEditorUnavailablePage({ path, shortId }: { path: string; shortId: string }) {
  return (
    <Layout title={`枠 ${shortId}`} path={path}>
      <h1>枠 {shortId}</h1>
      <p>この絵には人物レイヤーがないので枠に入れられません。</p>
      <p>
        <a href={`/g/${shortId}`}>詳細へ戻る</a>
      </p>
    </Layout>
  );
}
