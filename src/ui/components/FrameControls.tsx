// 枠と背景のエディタ (src/ui/frame-editor.ts) の操作部品。/frame とワークベンチの 4 背景が同じものを出す。
import { groupBackdrops, type FrameCatalog } from '../../lib/frame-catalog';

export const FRAME_SIDES: [string, string][] = [
  ['top', '上'],
  ['right', '右'],
  ['bottom', '下'],
  ['left', '左'],
];

function Pill({ attrs, children }: { attrs: Record<string, string>; children: unknown }) {
  return (
    <button type="button" class="wb-pill" aria-pressed="false" {...attrs}>
      {children as string}
    </button>
  );
}

export function BackdropPicker({ frame }: { frame: FrameCatalog }) {
  const groups = groupBackdrops(frame.backdrops, frame.sets);
  return (
    <>
      {groups.length > 1 ? (
        <div class="wb-pills" role="group" aria-label="柄のセット">
          {groups.map((group) => (
            <Pill attrs={{ 'data-fr-group': group.key }}>{group.label}</Pill>
          ))}
        </div>
      ) : null}
      <div class="fr-patterns" role="group" aria-label="柄">
        {groups.flatMap((group, i) =>
          group.backdrops.map((bd) => (
            <button
              type="button"
              class="fr-pat"
              data-fr-backdrop={bd.name}
              data-fr-in={group.key}
              {...(bd.night ? { 'data-fr-night': '' } : {})}
              aria-pressed="false"
              hidden={i > 0}
            >
              <canvas aria-hidden="true"></canvas>
              <span>{bd.label}</span>
            </button>
          )),
        )}
      </div>
      <div class="fr-row">
        <Pill attrs={{ 'data-fr-backdrop-solid': '' }}>単色</Pill>
        <input type="color" id="fr-solid-color" value={frame.solidColor ?? '#ffffff'} aria-label="単色の色" />
        <input type="text" id="fr-solid-hex" value={frame.solidColor ?? '#ffffff'} maxlength={7} placeholder="#RRGGBB" size={8} aria-label="単色の色コード" />
      </div>
    </>
  );
}

export function FrameFields({ widthMin, widthMax }: { widthMin: number; widthMax: number }) {
  return (
    <>
      <div class="wb-pills" role="group" aria-label="枠">
        <Pill attrs={{ 'data-fr-framed': 'on' }}>枠あり</Pill>
        <Pill attrs={{ 'data-fr-framed': 'off' }}>枠なし</Pill>
        <button type="button" class="wb-pill" data-fr-box-reset data-fr-frame-only>
          位置を戻す
        </button>
      </div>
      <div class="fr-fields" data-fr-frame-only>
        <div class="fr-row">
          <span class="fr-row-label">線</span>
          <span class="fr-swatches" data-fr-lines></span>
          <input type="color" id="fr-line-color" value="#4a3152" aria-label="線の色" />
          <Pill attrs={{ 'data-fr-line-none': '' }}>なし</Pill>
        </div>
        <label class="fr-row">
          <span class="fr-row-label">太さ</span>
          <input type="range" id="fr-line-width" min={String(widthMin)} max={String(widthMax)} step="0.1" value="0.6" aria-label="線の太さ" />
          <span>
            <span class="mono" id="fr-line-readout">0.6</span> %
          </span>
        </label>
        <div class="fr-row">
          <span class="fr-row-label">紙</span>
          <Pill attrs={{ 'data-fr-paper-auto': '' }}>おまかせ</Pill>
          <span class="fr-swatches" data-fr-papers></span>
          <input type="color" id="fr-paper" value="#ffffff" aria-label="紙の色" />
        </div>
        {FRAME_SIDES.map(([side, label]) => (
          <div class="fr-row fr-side" role="group" aria-label={`${label}の辺`}>
            <span class="fr-row-label">{label}</span>
            <Pill attrs={{ 'data-fr-side': side, 'data-fr-side-mode': 'cut' }}>切る</Pill>
            <Pill attrs={{ 'data-fr-side': side, 'data-fr-side-mode': 'out' }}>上に出す</Pill>
            <Pill attrs={{ 'data-fr-side': side, 'data-fr-side-mode': 'behind' }}>枠の下を通す</Pill>
          </div>
        ))}
      </div>
    </>
  );
}

export function FrameActions() {
  return (
    <>
      <button type="button" class="wb-pill" data-fr-shuffle>
        ランダム
      </button>
      <button type="button" class="wb-pill" data-fr-keep>
        候補に置く
      </button>
    </>
  );
}

export function FrameShelf() {
  return <div class="fr-shelf" data-fr-shelf role="group" aria-label="候補に置いた組み合わせ" hidden></div>;
}
