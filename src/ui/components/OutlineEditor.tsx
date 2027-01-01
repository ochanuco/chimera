import type { OutlineChoices } from '../../lib/catalogs';
import { LIGHT_FROM_CHOICES } from './OptionControls';

export const STROKE_DIRECTIONS = ['nw', 'n', 'ne', 'w', null, 'e', 'sw', 's', 'se'] as const;
const DIRECTION_LABELS = Object.fromEntries(LIGHT_FROM_CHOICES);

export function formatWidth(width: number): string {
  return String(Number(width.toFixed(2)));
}

/** A 3x3 direction picker; the centre cell is the figure. The chosen direction lives in `data-value`. */
export function Compass({ name, value, centreLabel = '人物' }: { name: string; value: string; centreLabel?: string }) {
  return (
    <div class="compass" data-compass={name} data-value={value}>
      {STROKE_DIRECTIONS.map((dir) =>
        dir === null ? (
          <span class="compass-centre">{centreLabel}</span>
        ) : (
          <button
            type="button"
            class={`wb-pill compass-btn${dir === value ? ' wb-pill-on' : ''}`}
            data-compass-dir={dir}
            aria-label={DIRECTION_LABELS[dir]}
            aria-pressed={dir === value ? 'true' : 'false'}
          >
            {dir}
          </button>
        ),
      )}
    </div>
  );
}

export type OutlineStyle = 'extruded' | 'flat';

const OUTLINE_STYLES: ReadonlyArray<readonly [OutlineStyle, string]> = [
  ['extruded', '立体'],
  ['flat', '平ら'],
];

/** The delivery's outline: extruded away from a light direction, or the bands flat, in the recipe's colour or another. */
export function OutlineEditor({ style, stroke, choices }: { style: OutlineStyle; stroke: string; choices: OutlineChoices | null }) {
  const ownColor = choices?.rows[choices.rows.length - 1]?.color ?? '';
  return (
    <div class="outline-editor" data-outline-editor data-outline-style-default={style} data-stroke-default={stroke}>
      <div class="outline-stroke" data-outline-style data-value={style}>
        <span class="outline-stroke-label">形</span>
        {OUTLINE_STYLES.map(([value, label]) => (
          <button type="button" class={`wb-pill${value === style ? ' wb-pill-on' : ''}`} data-style-value={value}>
            {label}
          </button>
        ))}
      </div>
      {choices ? (
        <div class="outline-stroke" role="group" aria-label="フチの色" data-outline-color={ownColor} data-outline-rows={JSON.stringify(choices.rows)}>
          <span class="outline-stroke-label">色</span>
          {choices.colors.map(({ label, color }) => (
            <button type="button" class="wb-pill outline-swatch" data-color-value={color} aria-pressed="false">
              <span class="outline-swatch-dot" style={`background:${color}`} />
              {label}
            </button>
          ))}
          <input type="color" value={ownColor} aria-label="フチの色を微調整" data-color-input />
        </div>
      ) : null}
      {choices ? (
        <div class="outline-stroke" role="group" aria-label="影の長さ" data-outline-shadow={String(choices.shadowDefault)} hidden={style === 'flat'}>
          <span class="outline-stroke-label">影の長さ</span>
          {choices.shadowLengths.map((length) => (
            <button type="button" class="wb-pill" data-shadow-length={String(length)} aria-pressed="false">
              {length}倍
            </button>
          ))}
        </div>
      ) : null}
      <div class="outline-stroke" data-outline-stroke hidden={style === 'flat'}>
        <span class="outline-stroke-label">光の向き</span>
        <div class="outline-stroke-compass">
          <Compass name="stroke" value={stroke} />
        </div>
      </div>
      <div class="outline-actions">
        <button type="button" class="wb-pill" data-outline-reset>
          既定に戻す
        </button>
      </div>
    </div>
  );
}
