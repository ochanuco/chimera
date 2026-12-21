import { describe, expect, it } from 'vitest';
import {
  CLAIM_KINDS,
  CREATABLE_KINDS,
  PHASES,
  REQUEST_KINDS,
  claimable,
  creationRefusal,
  isPhase,
  kindsOfPhase,
  phaseLabel,
  phaseOf,
  producesDelivered,
  refinesSource,
  type RequestKind,
} from '../src/lib/kinds';
import { workbenchPhase } from '../src/lib/workbench';

describe('request kinds', () => {
  it('lists every kind in the order the enums had', () => {
    expect([...REQUEST_KINDS]).toEqual([
      'generate', 'finalize', 'redraw', 'repair', 'masked_redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation', 'reference', 'reference_render', 'train', 'import',
    ]);
    expect([...CREATABLE_KINDS]).toEqual(['generate', 'redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation', 'reference', 'train']);
  });

  it('refers to a source generation for the finishing kinds only', () => {
    expect(REQUEST_KINDS.filter(refinesSource)).toEqual([
      'finalize', 'redraw', 'repair', 'masked_redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation',
    ]);
  });

  it('marks the kinds whose output is a delivered picture', () => {
    expect(REQUEST_KINDS.filter(producesDelivered).sort()).toEqual(
      ['deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation', 'finalize'].sort(),
    );
  });

  describe('claimable', () => {
    it('gives a worker that names no kinds the default kinds, without train', () => {
      const expected = ['generate', 'redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation', 'reference', 'reference_render'];
      expect(REQUEST_KINDS.filter((kind) => claimable(kind, null))).toEqual(expected);
      expect(REQUEST_KINDS.filter((kind) => claimable(kind, undefined))).toEqual(expected);
    });

    it('gives a worker only the kinds it names, and train only when named', () => {
      expect(claimable('train', ['train'])).toBe(true);
      expect(claimable('redraw', ['train'])).toBe(false);
      expect(claimable('redraw', ['redraw', 'deliver'])).toBe(true);
      expect(claimable('redraw', [])).toBe(false);
    });

    it('never gives out the retired kinds and import, even when named', () => {
      for (const kind of ['finalize', 'repair', 'masked_redraw', 'import'] as const) {
        expect(claimable(kind, [kind])).toBe(false);
        expect(claimable(kind, null)).toBe(false);
      }
      expect([...CLAIM_KINDS]).toEqual(['generate', 'redraw', 'deliver', 'dof', 'lens', 'photo', 'stage', 'trail', 'lighting', 'saturation', 'reference', 'reference_render', 'train']);
    });
  });

  describe('creationRefusal', () => {
    it('refuses nothing for the kinds the API creates, and for import', () => {
      for (const kind of [...CREATABLE_KINDS, 'import'] as const) {
        expect(creationRefusal(kind, 'api')).toBeNull();
        expect(creationRefusal(kind, 'internal')).toBeNull();
      }
    });

    it('refuses the retired kinds everywhere and names what to use instead', () => {
      expect(creationRefusal('finalize', 'api')).toContain("use 'redraw'");
      expect(creationRefusal('finalize', 'internal')).toContain("'deliver'");
      expect(creationRefusal('repair', 'api')).toBe(creationRefusal('masked_redraw', 'api'));
      expect(creationRefusal('repair', 'internal')).toContain("use 'redraw'");
    });

    it('lets chimera create reference_render itself while the API refuses it', () => {
      expect(creationRefusal('reference_render', 'api')).toContain('/api/v1/references/{id}/renders');
      expect(creationRefusal('reference_render', 'internal')).toBeNull();
    });
  });

  describe('phases', () => {
    it('keeps the gallery phase names, labels and member kinds', () => {
      expect([...PHASES]).toEqual(['generate', 'import', 'redraw', 'deliver', 'saturation', 'stage', 'trail', 'lighting', 'dof', 'lens', 'photo']);
      expect(Object.fromEntries(PHASES.map((phase) => [phase, kindsOfPhase(phase)]))).toEqual({
        generate: ['generate', 'finalize'],
        import: ['import'],
        redraw: ['redraw', 'repair', 'masked_redraw'],
        deliver: ['deliver'],
        saturation: ['saturation'],
        stage: ['stage'],
        trail: ['trail'],
        lighting: ['lighting'],
        dof: ['dof'],
        lens: ['lens'],
        photo: ['photo'],
      });
      expect(PHASES.map(phaseLabel)).toEqual(['元絵', '取り込み', '描き直し', 'フチ', '彩度', '背景', '軌跡', '光', 'ボケ', 'レンズ', '写真合成']);
      expect(isPhase('redraw')).toBe(true);
      expect(isPhase('repair')).toBe(false);
    });

    it('puts reference and train in no phase', () => {
      for (const kind of ['reference', 'reference_render', 'train'] as const) {
        expect(phaseOf(kind)).toEqual({ phase: null, label: null, step: null });
      }
    });

    it('numbers the workbench steps', () => {
      const steps: Record<RequestKind, number | null> = {
        generate: null, finalize: null, redraw: 1, repair: 1, masked_redraw: 1, deliver: 3, dof: 7, lens: null, photo: null, stage: 4, trail: 5, lighting: 6, saturation: 2, reference: null, reference_render: null, train: null, import: null,
      };
      expect(Object.fromEntries(REQUEST_KINDS.map((kind) => [kind, phaseOf(kind).step]))).toEqual(steps);
    });

    it('keeps the redraw method and delivered-input rules in workbenchPhase', () => {
      expect(workbenchPhase('redraw', 'hires')).toBe(1);
      expect(workbenchPhase('redraw', 'light')).toBe(1);
      expect(workbenchPhase('redraw', 'other')).toBeNull();
      expect(workbenchPhase('redraw', null)).toBeNull();
      expect(workbenchPhase('saturation', null)).toBe(2);
      expect(workbenchPhase('saturation', null, true)).toBeNull();
      expect(workbenchPhase('repair', null)).toBe(1);
      expect(workbenchPhase('dof', null)).toBe(7);
      expect(workbenchPhase('lens', null)).toBeNull();
    });
  });
});
