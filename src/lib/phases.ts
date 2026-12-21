import type { Phase } from './kinds';

/** Gallery のフェーズボタンの並び。chain はワークベンチの順に › でつなぎ、extra は連鎖の外に置く。 */
export const PHASE_CHAIN = ['generate', 'redraw', 'saturation', 'deliver', 'stage', 'trail', 'lighting', 'dof'] as const satisfies readonly Phase[];
export const PHASE_EXTRA = ['lens', 'photo', 'import'] as const satisfies readonly Phase[];
