import { Hono, type Context } from 'hono';
import { internalApiRequest } from '../lib/internal-api';
import { getGenerationByIdOrShortId, resolveGenerationShortIds, resolveRequestThumbnails, resolveRunRequests } from '../lib/db';
import { generationImageUrl, generationPreviewUrl } from '../lib/serialize';
import { listBookmarkedExperiments, listWorkSources, WORK_SOURCES_PAGE_SIZE } from '../lib/ui-queries';
import { GalleryPage, GalleryCards, GallerySlotCards, type GalleryFilters, type GalleryItem } from '../ui/pages/Gallery';
import type { GalleryView } from '../ui/components/ViewSwitch';
import { ExperimentsPage, type ExperimentListItem } from '../ui/pages/Experiments';
import { EXPERIMENT_STATUSES } from '../lib/experiment-status';
import { ExperimentDetailPage, type ExperimentDetailData, type ExperimentJudgmentSummary } from '../ui/pages/ExperimentDetail';
import { ExperimentAbPage, type AbPair, type ExperimentAbData } from '../ui/pages/ExperimentAb';
import { judgedSeedsForPair } from '../lib/judgments';
import { BookmarkCards, BookmarksPage } from '../ui/pages/Bookmarks';
import { ComparePage } from '../ui/pages/Compare';
import { StatsPage } from '../ui/pages/Stats';
import { PhotosPage } from '../ui/pages/Photos';
import { ReferencesPage } from '../ui/pages/References';
import { listPhotos } from '../lib/photos';
import { getReferenceDetail, listReferences, referencePending } from '../lib/references';
import { getReferenceByIdOrShortId } from '../lib/reference-renders';
import { ReferenceDetailPage, ReferenceRenders } from '../ui/pages/ReferenceDetail';
import { ApiError } from '../lib/errors';
import { getStats, STATS_PERIODS, type StatsCold, type StatsPeriod } from '../lib/stats';
import { NotFoundPage } from '../ui/pages/NotFound';
import { WorkSourcesPage } from '../ui/pages/WorkSources';
import { WorkbenchPage, type WorkbenchData } from '../ui/pages/Workbench';
import { buildWorkbenchTree, findRootGeneration, getWorkbench } from '../lib/workbench';
import { RerollPage } from '../ui/pages/Reroll';
import { FrameEditorPage, FrameEditorUnavailablePage } from '../ui/pages/FrameEditor';
import { backdropThumbnailUrl } from '../ui/pages/Workbench';
import { resolveFrameSource } from '../lib/frame';
import { getRerollState } from '../lib/reroll';
import { StyleCheckPage, type StyleCheckNode, type StyleCheckPoseView } from '../ui/pages/StyleCheck';
import { decodeCursor, queryTimeline } from '../lib/generations';
import { slotEndIso, slotStartIso } from '../lib/timeline';
import { buildCompareItems, buildExperimentCompare, parseSeedQuery } from '../lib/compare-items';
import { defaultRecipeRef } from '../lib/requests';
import { STYLE_CHECK_RECIPE, loadPoseSweep, loadStyleCheckRows } from '../lib/style-check';
import {
  findBackdrops,
  findStageFrameDefaults,
  findCatalogPose,
  findDeliverBackdropColor,
  findDeliverDefaults,
  findDof,
  findSaturation,
  findTrail,
  findTrailColor,
  findRedrawDefaults,
  getCatalog,
} from '../lib/catalogs';
import { planTrain } from '../lib/train';
import { listRequests } from '../lib/requests';
import { TrainsPage } from '../ui/pages/Trains';
import type { RecipeCatalogDoc } from '../schemas/catalogs';
import type { AppEnv, ExperimentRunRow, GenerationRow, RequestRow } from '../types';
import type { GenerationCardData } from '../ui/components/GenerationCard';
import type { OutlineStyle } from '../ui/components/OutlineEditor';

export const pages = new Hono<AppEnv>();

pages.get('/', (c) => c.redirect('/gallery'));

function parseGalleryView(raw: string | undefined, defaultView: GalleryView): GalleryView {
  return raw === 'raw' || raw === 'refined' || raw === 'all' ? raw : defaultView;
}

/** Back 復元で一度に返す件数の上限 (docs/ui-gallery.md「Gallery」)。 */
const GALLERY_RESTORE_MAX_ITEMS = 2000;
const GALLERY_RESTORE_CHUNK = 200;
/** `until` にこの値を渡すと、末尾まで読み込み済みだったことを表す (上限までページングする)。 */
const GALLERY_UNTIL_END = 'end';

/**
 * `cursor` から、`until` のカーソルが指す Generation までを1つの結果として返す。
 * `until` は元のページングで使われた next_cursor で、そのカーソルの Generation を含めて返し、
 * 続きの next_cursor は `until` 自身になる。上限に達したらそこまでを返す。
 */
async function loadGalleryThrough(
  c: Context<AppEnv>,
  baseParams: URLSearchParams,
  cursor: string,
  until: string,
): Promise<{ items: GalleryItem[]; total: number; next_cursor: string | null } | Response> {
  const untilId = until === GALLERY_UNTIL_END ? null : decodeCursor(until).id;
  const items: GalleryItem[] = [];
  let total = 0;
  let next: string | null = cursor;
  while (next) {
    const params = new URLSearchParams(baseParams);
    params.set('cursor', next);
    params.set('limit', String(Math.min(GALLERY_RESTORE_CHUNK, GALLERY_RESTORE_MAX_ITEMS - items.length)));
    const res = await internalApiRequest(c, `/api/v1/generations?${params.toString()}`);
    if (!res.ok) return res;
    const data = (await res.json()) as { items: GalleryItem[]; total: number; next_cursor: string | null };
    total = data.total;
    const hit = untilId ? data.items.findIndex((g) => g.id === untilId) : -1;
    if (hit !== -1) {
      items.push(...data.items.slice(0, hit + 1));
      const more = hit < data.items.length - 1 || data.next_cursor !== null;
      return { items, total, next_cursor: more ? until : null };
    }
    items.push(...data.items);
    next = data.next_cursor;
    if (items.length >= GALLERY_RESTORE_MAX_ITEMS) break;
  }
  return { items, total, next_cursor: next };
}

/** 枠範囲 (`slot_from`〜`slot_to`) のカードを新しい順に全件返す。1枠が200件を超えても `GALLERY_RESTORE_MAX_ITEMS` までカーソルで続ける。 */
async function loadGallerySlotRange(
  c: Context<AppEnv>,
  baseParams: URLSearchParams,
  fromIso: string,
  toIso: string,
): Promise<{ items: GalleryItem[] } | Response> {
  const items: GalleryItem[] = [];
  let cursor: string | null = null;
  do {
    const params = new URLSearchParams(baseParams);
    params.set('from', fromIso);
    params.set('to', toIso);
    params.set('limit', String(Math.min(GALLERY_RESTORE_CHUNK, GALLERY_RESTORE_MAX_ITEMS - items.length)));
    if (cursor) params.set('cursor', cursor);
    const res = await internalApiRequest(c, `/api/v1/generations?${params.toString()}`);
    if (!res.ok) return res;
    const data = (await res.json()) as { items: GalleryItem[]; next_cursor: string | null };
    items.push(...data.items);
    cursor = data.next_cursor;
  } while (cursor && items.length < GALLERY_RESTORE_MAX_ITEMS);
  return { items };
}

pages.get('/gallery', async (c) => {
  const q = c.req.query();

  const view = parseGalleryView(q.view, 'all');
  const bad = q.bad === '1';
  const tip = q.tip === '1';
  const ids = q.ids?.trim() || undefined;

  // チェックボックス群は同じキーを繰り返して送る。カンマ区切りの 1 値 (リンクの復元) も受ける。
  const multi = (key: string) => [...new Set(c.req.queries(key)?.flatMap((v) => v.split(',')).map((v) => v.trim()).filter(Boolean))].join(',') || undefined;

  const filters: GalleryFilters = {
    view,
    model: multi('model'),
    phase: multi('phase'),
    bad,
    tip,
    ids,
    tag: q.tag || undefined,
    rating: q.rating || undefined,
    bookmark: q.bookmark === 'true' ? 'true' : undefined,
    published: q.published === 'true' ? 'true' : undefined,
    reference: q.reference === 'true' ? 'true' : undefined,
  };

  const apiParams = new URLSearchParams();
  if (ids) {
    // ids が指定されたときは view / bad 非表示を無視し、指定した Generation だけを返す
    // (docs/ui-gallery.md「Gallery」)。
    apiParams.set('ids', ids);
  } else {
    if (view !== 'all') apiParams.set('origin', view);
    if (!bad) apiParams.set('exclude_rating', 'bad');
    if (tip) apiParams.set('tip', 'true');
  }
  if (filters.tag) apiParams.set('tag', filters.tag);
  if (filters.rating) apiParams.set('rating', filters.rating);
  if (filters.bookmark) apiParams.set('bookmark', filters.bookmark);
  if (filters.published) apiParams.set('published', filters.published);
  if (filters.reference) apiParams.set('reference', filters.reference);
  if (filters.model) apiParams.set('model', filters.model);
  if (filters.phase) apiParams.set('phase', filters.phase);
  // タイムライン (docs/ui-gallery.md「Gallery」) は一覧と同じ絞り込みで枚数を数える。ids 指定では出さない。
  const timelineQuery = ids ? undefined : apiParams.toString();
  if (!ids && q.partial === '1' && (q.slot_from || q.slot_to)) {
    const fromIso = slotStartIso(q.slot_from ?? '');
    const lastSlotEnd = slotEndIso(q.slot_to ?? '');
    if (!fromIso || !lastSlotEnd || !q.slot_from || !q.slot_to || q.slot_from > q.slot_to) {
      return c.text('slot_from / slot_to must be slot keys (YYYY-MM-DDTHH:MM, slot_from <= slot_to)', 400);
    }
    const toIso = new Date(Date.parse(lastSlotEnd) - 1).toISOString();
    const range = await loadGallerySlotRange(c, apiParams, fromIso, toIso);
    if (range instanceof Response) return range;
    return c.html(<GallerySlotCards items={range.items} />);
  }
  const limit = q.limit ? Math.min(Math.max(Number(q.limit) || 24, 1), 200) : 24;
  apiParams.set('limit', String(limit));
  // after は新しい方向のページ、at は枠の終端より前から始める先頭ページ。どちらも cursor とは併用しない。
  const atEnd = !ids && !q.cursor && !q.after && q.at ? slotEndIso(q.at) : null;
  if (q.after) apiParams.set('after', q.after);
  else if (q.cursor) apiParams.set('cursor', q.cursor);
  else if (atEnd) apiParams.set('created_before', atEnd);

  // 枠の集計は一覧と独立した全件集計なので、一覧の取得と並べて走らせる。
  const timelinePromise =
    timelineQuery === undefined || q.partial === '1' ? undefined : queryTimeline(c.env.DB, Object.fromEntries(new URLSearchParams(timelineQuery)));

  type GalleryPageData = { items: GalleryItem[]; total: number; next_cursor: string | null; newer_cursor?: string | null };
  let genData: GalleryPageData;
  if (q.cursor && q.until && !q.after) {
    const restored = await loadGalleryThrough(c, apiParams, q.cursor, q.until);
    if (restored instanceof Response) return restored;
    genData = restored;
  } else {
    const genRes = await internalApiRequest(c, `/api/v1/generations?${apiParams.toString()}`);
    if (!genRes.ok) return genRes;
    genData = (await genRes.json()) as GalleryPageData;
  }

  // ids が厳密に1件の既存 Generation に解決したときは detail へ直行する。
  if (ids && genData.total === 1 && genData.items[0]) {
    return c.redirect(`/g/${genData.items[0].short_id}`);
  }

  if (q.partial === '1') {
    return c.html(
      <GalleryCards items={genData.items} nextCursor={genData.next_cursor} newerCursor={genData.newer_cursor ?? null} filters={filters} />,
    );
  }

  const timeline = await timelinePromise;

  return c.html(
    <GalleryPage
      path={c.req.path}
      items={genData.items}
      nextCursor={genData.next_cursor}
      newerCursor={genData.newer_cursor ?? null}
      filters={filters}
      timelineQuery={timelineQuery}
      timeline={timeline}
      at={atEnd ? q.at : undefined}
    />,
  );
});

// 廃止した Batch ページの URL (Discord などに貼られたもの) を壊さない。Request の short_id から最初の Generation へ飛ばす。
pages.get('/b/:shortId', async (c) => {
  const request = await c.env.DB.prepare('SELECT id FROM requests WHERE short_id = ?')
    .bind(c.req.param('shortId'))
    .first<{ id: string }>();
  const firstGenerationShortId = request ? (await resolveRequestThumbnails(c.env.DB, [request.id])).get(request.id) : undefined;
  if (!firstGenerationShortId) return c.html(<NotFoundPage what="Request" />, 404);
  return c.redirect(`/g/${firstGenerationShortId}`, 302);
});

pages.get('/experiments', async (c) => {
  // 未知の status を転送すると API が 400 を返し描画できなくなるため、候補外は指定なし扱いにする。
  const statusParam = c.req.query('status');
  const status = statusParam && (EXPERIMENT_STATUSES as readonly string[]).includes(statusParam)
    ? statusParam
    : undefined;
  const bookmarkOnly = c.req.query('bookmark') === 'true';
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (bookmarkOnly) params.set('bookmark', 'true');

  const res = await internalApiRequest(c, `/api/v1/experiments?${params.toString()}`);
  const data = (await res.json()) as { items: ExperimentListItem[] };
  return c.html(<ExperimentsPage path={c.req.path} items={data.items} status={status} />);
});

pages.get('/experiments/:id', async (c) => {
  const id = c.req.param('id');
  const res = await internalApiRequest(c, `/api/v1/experiments/${id}`);
  if (res.status === 404) {
    return c.html(<NotFoundPage what="Experiment" />, 404);
  }
  const data = (await res.json()) as ExperimentDetailData;
  const judgmentsRes = await internalApiRequest(c, `/api/v1/experiments/${id}/judgments/summary`);
  const judgments = (await judgmentsRes.json()) as ExperimentJudgmentSummary;
  const baseGenerationShortIds = await resolveGenerationShortIds(
    c.env.DB,
    data.base_generation_id ? [data.base_generation_id] : [],
  );
  const experiment: ExperimentDetailData = {
    ...data,
    base_generation_short_id: data.base_generation_id ? baseGenerationShortIds.get(data.base_generation_id) ?? null : null,
  };
  const compare = await buildExperimentCompare(
    c.env.DB,
    experiment.runs,
    experiment.base_parameters,
    parseSeedQuery(c.req.query('seed')),
    new URL(c.req.url).origin,
  );
  return c.html(<ExperimentDetailPage path={c.req.path} experiment={experiment} judgments={judgments} compare={compare} />);
});

pages.get('/experiments/:id/ab', async (c) => {
  const id = c.req.param('id');
  const experimentRes = await internalApiRequest(c, `/api/v1/experiments/${id}`);
  if (experimentRes.status === 404) {
    return c.html(<NotFoundPage what="Experiment" />, 404);
  }
  const experiment = (await experimentRes.json()) as ExperimentDetailData;

  const db = c.env.DB;
  const origin = new URL(c.req.url).origin;
  const baselineId = c.req.query('baseline');
  const armId = c.req.query('arm');

  let warning: string | null = null;
  let baselineRun: ExperimentRunRow | null = null;
  let armRun: ExperimentRunRow | null = null;
  let baselineRequestId: string | null = null;
  let armRequestId: string | null = null;

  if (!baselineId || !armId) {
    warning = 'Select a baseline and an arm run.';
  } else if (baselineId === armId) {
    warning = 'baseline and arm must be different runs.';
  } else {
    const [b, a] = await Promise.all([
      db.prepare('SELECT * FROM experiment_runs WHERE id = ?').bind(baselineId).first<ExperimentRunRow>(),
      db.prepare('SELECT * FROM experiment_runs WHERE id = ?').bind(armId).first<ExperimentRunRow>(),
    ]);
    if (!b || !a) {
      warning = 'Select a baseline and an arm run.';
    } else if (b.experiment_id !== experiment.id || a.experiment_id !== experiment.id) {
      warning = 'baseline / arm run belongs to a different experiment.';
    } else {
      const requestByRunId = await resolveRunRequests(db, [b.id, a.id]);
      baselineRequestId = requestByRunId.get(b.id)?.id ?? null;
      armRequestId = requestByRunId.get(a.id)?.id ?? null;
      if (!baselineRequestId || !armRequestId) {
        warning = 'baseline and arm runs must both have a request attached.';
      } else if (baselineRequestId === armRequestId) {
        warning = 'baseline and arm runs share the same request.';
      } else {
        baselineRun = b;
        armRun = a;
      }
    }
  }

  let pairs: AbPair[] = [];
  let judgedCount = 0;
  let totalSeeds = 0;

  if (baselineRun && armRun) {
    const seedRows =
      'SELECT id, seed, original_purged_at FROM generations WHERE request_id = ? AND seed IS NOT NULL ORDER BY created_at ASC, id ASC';
    const [baselineGens, armGens, judgedSeeds] = await Promise.all([
      db.prepare(seedRows).bind(baselineRequestId).all<{ id: string; seed: number; original_purged_at: string | null }>(),
      db.prepare(seedRows).bind(armRequestId).all<{ id: string; seed: number; original_purged_at: string | null }>(),
      judgedSeedsForPair(db, baselineRun.id, armRun.id),
    ]);

    // multi-output job の複数枚は先頭の1枚 (created_at, id 昇順) だけを A/B の対象にする。
    const firstBySeed = (
      rows: { id: string; seed: number; original_purged_at: string | null }[],
    ): Map<number, { id: string; purged: boolean }> => {
      const map = new Map<number, { id: string; purged: boolean }>();
      for (const row of rows) {
        if (!map.has(row.seed)) map.set(row.seed, { id: row.id, purged: row.original_purged_at !== null });
      }
      return map;
    };
    const baselineBySeed = firstBySeed(baselineGens.results ?? []);
    const armBySeed = firstBySeed(armGens.results ?? []);

    const commonSeeds = Array.from(baselineBySeed.keys())
      .filter((seed) => armBySeed.has(seed))
      .sort((x, y) => x - y);

    totalSeeds = commonSeeds.length;
    judgedCount = judgedSeeds.size;

    const imageUrlFor = (gen: { id: string; purged: boolean }) =>
      gen.purged ? generationPreviewUrl(origin, gen.id) : generationImageUrl(origin, gen.id);

    pairs = commonSeeds
      .filter((seed) => !judgedSeeds.has(seed))
      .map((seed) => {
        const baselineGen = baselineBySeed.get(seed)!;
        const armGen = armBySeed.get(seed)!;
        // 表示の左右はブラウザに judgment を推測させないよう毎回サーバー側で決める。
        const baselineOnLeft = Math.random() < 0.5;
        const leftGen = baselineOnLeft ? baselineGen : armGen;
        const rightGen = baselineOnLeft ? armGen : baselineGen;
        return {
          seed,
          left: { id: leftGen.id, image_url: imageUrlFor(leftGen) },
          right: { id: rightGen.id, image_url: imageUrlFor(rightGen) },
        };
      });
  }

  const data: ExperimentAbData = {
    experiment: { id: experiment.id, short_id: experiment.short_id, name: experiment.name },
    baseline_run_id: baselineRun?.id ?? null,
    arm_run_id: armRun?.id ?? null,
    baseline_run_index: baselineRun?.run_index ?? null,
    arm_run_index: armRun?.run_index ?? null,
    warning,
    pairs,
    judged_count: judgedCount,
    total_seeds: totalSeeds,
  };

  return c.html(<ExperimentAbPage path={c.req.path} data={data} />);
});

pages.get('/bookmarks', async (c) => {
  const q = c.req.query();
  const view = parseGalleryView(q.view, 'refined');
  const genParams = new URLSearchParams({ bookmark: 'true' });
  if (view !== 'all') genParams.set('origin', view);
  const limit = q.limit ? Math.min(Math.max(Number(q.limit) || 48, 1), 200) : 48;

  // Gallery と同じ無限スクロール (partial=1) と Back 復元 (until) に乗せる。
  let genData: { items: GenerationCardData[]; next_cursor: string | null };
  if (q.cursor && q.until) {
    const restored = await loadGalleryThrough(c, genParams, q.cursor, q.until);
    if (restored instanceof Response) return restored;
    genData = restored;
  } else {
    const params = new URLSearchParams(genParams);
    params.set('limit', String(limit));
    if (q.cursor) params.set('cursor', q.cursor);
    const genRes = await internalApiRequest(c, `/api/v1/generations?${params.toString()}`);
    if (!genRes.ok) return genRes;
    genData = (await genRes.json()) as { items: GenerationCardData[]; next_cursor: string | null };
  }

  if (q.partial === '1') {
    return c.html(<BookmarkCards generations={genData.items} nextCursor={genData.next_cursor} view={view} />);
  }

  const bookmarkedExperiments = await listBookmarkedExperiments(c.env.DB);
  return c.html(
    <BookmarksPage
      path={c.req.path}
      generations={genData.items}
      nextCursor={genData.next_cursor}
      experiments={bookmarkedExperiments}
      view={view}
    />,
  );
});

/** result_json.generation_ids[0], or null when the request is not done or its result is malformed (the pose then reads as not rendered yet). */
function resolveDoneGenerationId(request: { status: string; result_json: string | null }): string | null {
  if (request.status !== 'done' || !request.result_json) return null;
  try {
    const parsed = JSON.parse(request.result_json) as { generation_ids?: string[] };
    return parsed.generation_ids?.[0] ?? null;
  } catch {
    return null;
  }
}

pages.get('/check', async (c) => {
  const recipe = STYLE_CHECK_RECIPE;
  const recipeRef = defaultRecipeRef(c.env);
  const catalog = await getCatalog(c.env.DB, recipeRef);
  const gitCommit = catalog?.row.git_commit ?? null;

  const { rows, vocab, labels } = await loadStyleCheckRows(c.env.DB, recipe, recipeRef);
  const sweepParam = c.req.query('sweep');
  const sweep = sweepParam ? await loadPoseSweep(c.env.DB, sweepParam) : null;
  if (sweep) for (const row of rows) row.request = sweep.requests.get(row.pose) ?? null;

  const resultIds = rows.map((r) => (r.request ? resolveDoneGenerationId(r.request) : null));
  const variantResultIds = rows.map((r) => r.variants.map((v) => (v.request ? resolveDoneGenerationId(v.request) : null)));
  const wanted = Array.from(
    new Set([...rows.map((r) => r.pin?.generation_id ?? null), ...resultIds, ...variantResultIds.flat()].filter((id): id is string => Boolean(id))),
  );
  const { results: nodeRows } = wanted.length
    ? await c.env.DB
        .prepare(
          `SELECT id, short_id, seed, rating, bookmark, image_width, image_height, image_size FROM generations WHERE id IN (SELECT value FROM json_each(?))`,
        )
        .bind(JSON.stringify(wanted))
        .all<Omit<StyleCheckNode, 'bookmark'> & { bookmark: number }>()
    : { results: [] };
  const nodeById = new Map((nodeRows ?? []).map((n) => [n.id, { ...n, bookmark: Boolean(n.bookmark) }]));
  const requestView = (r: RequestRow) => ({ id: r.id, status: r.status, error: r.error });

  const poses: StyleCheckPoseView[] = rows.map((row, i) => ({
    pose: row.pose,
    label: row.label,
    pin: row.pin ? nodeById.get(row.pin.generation_id) ?? null : null,
    drift: row.drift,
    prompt_diff: row.prompt_diff,
    request: row.request ? requestView(row.request) : null,
    result: resultIds[i] ? nodeById.get(resultIds[i]!) ?? null : null,
    excluded: sweep ? !sweep.requests.has(row.pose) : false,
    framing: row.framing,
    variants: row.variants.map((v, j) => {
      const id = variantResultIds[i]![j];
      return { axis: v.axis, value: v.value, request: v.request ? requestView(v.request) : null, result: id ? nodeById.get(id) ?? null : null };
    }),
  }));

  return c.html(
    <StyleCheckPage
      path={c.req.path}
      recipe={recipe}
      gitCommit={gitCommit}
      poses={poses}
      angles={vocab.angle}
      framings={vocab.framing}
      angleLabels={labels.angle}
      framingLabels={labels.framing}
      selectedPose={c.req.query('pose') ?? null}
      sweep={sweep ? { short_id: sweep.short_id, name: sweep.name, patches: sweep.patches } : null}
    />,
  );
});

pages.get('/stats', async (c) => {
  const rawPeriod = c.req.query('period');
  const period: StatsPeriod = STATS_PERIODS.find((p) => p === rawPeriod) ?? '30d';
  const cold: StatsCold = c.req.query('cold') === 'exclude' ? 'exclude' : 'include';
  return c.html(<StatsPage path={c.req.path} stats={await getStats(c.env.DB, period, cold)} />);
});

pages.get('/trains', async (c) => {
  const db = c.env.DB;
  const plan = await planTrain(db);
  const ids = [...plan.added_ids, ...plan.removed_ids];
  const shortIds = new Map<string, string>();
  if (ids.length > 0) {
    const { results } = await db
      .prepare('SELECT id, short_id FROM generations WHERE id IN (SELECT value FROM json_each(?))')
      .bind(JSON.stringify(ids))
      .all<{ id: string; short_id: string }>();
    for (const r of results ?? []) shortIds.set(r.id, r.short_id);
  }
  const thumbs = (list: string[]) => list.flatMap((id) => (shortIds.has(id) ? [{ id, short_id: shortIds.get(id)! }] : []));
  const rows = await listRequests(db, { kind: 'train' }, 10, 0);
  const history = rows.map((r) => ({
    id: r.id,
    name: (JSON.parse(r.payload_json) as { name: string }).name,
    status: r.status,
    created_at: r.created_at,
  }));
  return c.html(
    <TrainsPage
      path={c.req.path}
      plan={plan}
      total={plan.generation_ids.length}
      added={thumbs(plan.added_ids)}
      removed={thumbs(plan.removed_ids)}
      history={history}
    />,
  );
});

pages.get('/photos', async (c) => {
  return c.html(<PhotosPage path={c.req.path} items={await listPhotos(c.env.DB)} />);
});

pages.get('/references', async (c) => {
  return c.html(<ReferencesPage path={c.req.path} items={await listReferences(c.env.DB)} />);
});

pages.get('/references/:shortId', async (c) => {
  let source;
  try {
    source = await getReferenceByIdOrShortId(c.env.DB, c.req.param('shortId'));
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return c.html(<NotFoundPage what="参考画像" />, 404);
    throw err;
  }
  const detail = await getReferenceDetail(c.env.DB, source);
  const pending = referencePending(detail);
  // ?partial=renders: 描いた絵の一覧だけ。タグ画面は選んだ状態を保つため差し替えない。
  if (c.req.query('partial') === 'renders') {
    c.header('X-Reference-Status', detail.status);
    c.header('X-Reference-Pending', pending ? 'true' : 'false');
    return c.html(<ReferenceRenders renders={detail.renders} />);
  }
  return c.html(<ReferenceDetailPage path={c.req.path} detail={detail} pending={pending} />);
});

pages.get('/compare', async (c) => {
  const idsParam = c.req.query('ids') ?? '';
  const requestedIds = idsParam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  let warning: string | undefined;
  let idsToUse = requestedIds;
  if (idsToUse.length > 9) {
    idsToUse = idsToUse.slice(0, 9);
    warning = 'Only the first 9 selected generations are shown.';
  } else if (requestedIds.length === 1) {
    warning = 'Select at least 2 generations to compare.';
  }

  const missingIds: string[] = [];
  const origin = new URL(c.req.url).origin;

  const rows: GenerationRow[] = [];
  for (const id of idsToUse) {
    const row = await getGenerationByIdOrShortId(c.env.DB, id);
    if (!row) {
      missingIds.push(id);
      continue;
    }
    rows.push(row);
  }

  const items = await buildCompareItems(c.env.DB, rows, origin);

  return c.html(<ComparePage path={c.req.path} items={items} missingIds={missingIds} warning={warning} />);
});

pages.get('/work', async (c) => {
  const stateQuery = c.req.query('state');
  const state = stateQuery === 'wip' || stateQuery === 'done' ? stateQuery : undefined;
  const recipe = c.req.query('recipe') || undefined;
  const page = Math.max(Number(c.req.query('page')) || 1, 1);
  const sources = await listWorkSources(c.env.DB, { state, recipe, offset: (page - 1) * WORK_SOURCES_PAGE_SIZE });
  const recipes = await currentRecipes(c.env.DB, sources.recipes, recipe);
  return c.html(
    <WorkSourcesPage path={c.req.path} items={sources.items} recipes={recipes} filters={{ state, recipe, page }} hasMore={sources.hasMore} />,
  );
});

/** The worked-on recipes the production catalog still carries; retired request recipes stay reachable under 全 recipe and by `?recipe=`. */
async function currentRecipes(db: D1Database, workedOn: string[], selected: string | undefined): Promise<string[]> {
  const catalog = await getCatalog(db, 'production');
  if (!catalog) return workedOn;
  const names = new Set(catalog.doc.recipes.map((r: unknown) => (r as { name?: unknown }).name));
  return workedOn.filter((r) => names.has(r) || r === selected);
}

pages.get('/work/:shortId', async (c) => {
  const db = c.env.DB;
  const shortId = c.req.param('shortId');
  const generation = await getGenerationByIdOrShortId(db, shortId);
  if (!generation) return c.html(<NotFoundPage what="Generation" />, 404);
  if (generation.refines_generation_id) {
    const root = await findRootGeneration(db, generation);
    return c.redirect(`/work/${root.short_id}?at=${generation.short_id}`);
  }

  const [tree, workbench, detailRes, photos] = await Promise.all([
    buildWorkbenchTree(db, generation),
    getWorkbench(db, generation.id),
    internalApiRequest(c, `/api/v1/generations/${generation.id}`),
    listPhotos(db),
  ]);
  const detail = (await detailRes.json()) as { request: { recipe: string | null } | null };
  const recipe = detail.request?.recipe ?? null;
  const recipeRef = recipe ? defaultRecipeRef(c.env) : null;
  const catalog = recipeRef ? await getCatalog(db, recipeRef) : null;
  const doc = catalog && recipe ? catalog.doc : null;
  const deliverDefaults = doc && recipe ? findDeliverDefaults(doc, recipe) : null;
  const catalogStroke = typeof deliverDefaults?.stroke_light === 'string' ? deliverDefaults.stroke_light : 'n';
  const strokeDefault = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].includes(catalogStroke) ? catalogStroke : 'n';
  const outlineStyle: OutlineStyle = deliverDefaults?.outline_style === 'flat' ? 'flat' : 'extruded';

  const data: WorkbenchData = {
    root: { id: generation.id, short_id: generation.short_id },
    tree,
    picks: workbench.picks,
    at: c.req.query('at') || null,
    redrawDefaults: doc && recipe ? findRedrawDefaults(doc, recipe) : null,
    deliverDefaults,
    outlineStyle,
    strokeDefault,
    backdrops: doc ? findBackdrops(doc, recipe).map(({ name, label, night }) => ({ name, label, night })) : [],
    recipeRef,
    recipe,
    catalogVersion: catalog?.row.updated_at ?? null,
    backdropColor: doc && recipe ? findDeliverBackdropColor(doc, recipe) : null,
    dof: doc ? findDof(doc) : null,
    saturation: doc ? findSaturation(doc) : null,
    photos,
    trail: doc ? findTrail(doc) : null,
    trailColor: doc && recipe ? findTrailColor(doc, recipe) : null,
  };
  return c.html(<WorkbenchPage path={c.req.path} data={data} />);
});

pages.get('/frame/:shortId', async (c) => {
  const db = c.env.DB;
  const generation = await getGenerationByIdOrShortId(db, c.req.param('shortId'));
  if (!generation) return c.html(<NotFoundPage what="Generation" />, 404);
  const { base, initial, hasLayers } = await resolveFrameSource(db, generation);
  if (!hasLayers) return c.html(<FrameEditorUnavailablePage path={c.req.path} shortId={generation.short_id} />, 404);

  const root = await findRootGeneration(db, base);
  const detailRes = await internalApiRequest(c, `/api/v1/generations/${root.id}`);
  const detail = (await detailRes.json()) as { request: { recipe: string | null } | null };
  const recipe = detail.request?.recipe ?? null;
  const recipeRef = recipe ? defaultRecipeRef(c.env) : null;
  const catalog = recipeRef ? await getCatalog(db, recipeRef) : null;
  const backdrops =
    catalog && recipeRef
      ? findBackdrops(catalog.doc, recipe).map(({ name, label }) => ({
          name,
          label,
          thumbnail: backdropThumbnailUrl(recipeRef, catalog.row.updated_at, name, recipe),
        }))
      : [];
  return c.html(
    <FrameEditorPage
      path={c.req.path}
      requestedShortId={generation.short_id}
      data={{
        base: { id: base.id, short_id: base.short_id, width: base.image_width, height: base.image_height },
        layers: { figure: `/g/${base.short_id}/assets/layer-figure`, outline: `/g/${base.short_id}/assets/layer-outline` },
        backdrops,
        initial,
        defaults: catalog ? findStageFrameDefaults(catalog.doc, recipe) : null,
      }}
    />,
  );
});

pages.get('/reroll/:shortId', async (c) => {
  const db = c.env.DB;
  const generation = await getGenerationByIdOrShortId(db, c.req.param('shortId'));
  if (!generation) return c.html(<NotFoundPage what="Generation" />, 404);
  if (generation.refines_generation_id) {
    const root = await findRootGeneration(db, generation);
    return c.redirect(`/reroll/${root.short_id}`);
  }
  return c.html(<RerollPage path={c.req.path} state={await getRerollState(db, generation)} />);
});
