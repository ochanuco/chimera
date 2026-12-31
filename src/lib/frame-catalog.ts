// 枠と背景のエディタ (/frame とワークベンチの 4 背景) に渡す、catalog の背景と枠の見本。

import { PREVIEW_ASPECTS, backdropPreviewUrl, backdropThumbnailUrl, type PreviewAspect } from './catalog-images';
import {
  findBackdropSets,
  findBackdrops,
  findDeliverBackdropColor,
  findStageFrameDefaults,
  type BackdropSet,
  type CatalogWithDoc,
  type StageFrameDefaults,
} from './catalogs';

export interface FrameBackdrop {
  name: string;
  label: string;
  night: boolean;
  set: string | null;
  paper: string | null;
  thumbnail: string | null;
  previews: Partial<Record<PreviewAspect, string>> | null;
}

export interface FrameCatalog {
  backdrops: FrameBackdrop[];
  sets: BackdropSet[];
  defaults: StageFrameDefaults | null;
  solidColor: string | null;
}

export function frameCatalog(catalog: CatalogWithDoc | null, recipeRef: string | null, recipe: string | null): FrameCatalog {
  if (!catalog || !recipeRef) return { backdrops: [], sets: [], defaults: null, solidColor: null };
  const version = catalog.row.updated_at;
  return {
    backdrops: findBackdrops(catalog.doc, recipe).map(({ name, label, night, set, paper, previews }) => ({
      name,
      label,
      night,
      set,
      paper,
      thumbnail: backdropThumbnailUrl(recipeRef, version, name, recipe),
      previews: previews
        ? Object.fromEntries(
            PREVIEW_ASPECTS.filter((aspect) => previews[aspect]).map((aspect) => [aspect, backdropPreviewUrl(recipeRef, version, name, aspect, recipe)]),
          )
        : null,
    })),
    sets: findBackdropSets(catalog.doc, recipe),
    defaults: findStageFrameDefaults(catalog.doc, recipe),
    solidColor: recipe ? findDeliverBackdropColor(catalog.doc, recipe) : null,
  };
}

export interface BackdropGroup {
  key: string;
  label: string;
  backdrops: FrameBackdrop[];
}

/** 柄を選ぶ画面の組。セットごと (夜でない柄)、夜の柄、どのセットにも無い柄の順で、空の組は出さない。セットが無いカタログは 1 つにまとめる。 */
export function groupBackdrops(backdrops: FrameBackdrop[], sets: BackdropSet[]): BackdropGroup[] {
  if (sets.length === 0) return backdrops.length > 0 ? [{ key: 'all', label: '', backdrops }] : [];
  const known = new Set(sets.map((set) => set.name));
  return [
    ...sets.map((set) => ({ key: `set:${set.name}`, label: set.label, backdrops: backdrops.filter((b) => !b.night && b.set === set.name) })),
    { key: 'night', label: '夜', backdrops: backdrops.filter((b) => b.night) },
    { key: 'other', label: 'その他', backdrops: backdrops.filter((b) => !b.night && !known.has(b.set ?? '')) },
  ].filter((group) => group.backdrops.length > 0);
}
