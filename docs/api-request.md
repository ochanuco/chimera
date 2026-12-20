# Management API: Request と ComfyJob

requests キューの Request と、その下の ComfyJob の API です。

## ComfyJob

### Create Job

``` text
POST /api/v1/requests/{request_id}/jobs
```

例:

``` json
{
  "idempotency_key": "...",
  "seed": 123456789,
  "index": 0
}
```

redraw / deliver / dof / lens / photo / stage / trail / lighting / saturation（と古い repair / masked_redraw / finalize）の Request では、仕上げ元の Generation を
`source_generation_id` に渡します（[Request](#request)）。

201（新規作成）は `{ id, request_id, seed, index, status, comfy_prompt_id: null, source_generation_id, generations: [] }`
を返します。同一 idempotency key の再送は200で、当該 Job の `comfy_prompt_id` /
ingest 済み `generations[]` を含みます（[worker-protocol-resume.md](worker-protocol-resume.md#job)）。

### Update Job

``` text
PATCH /api/v1/jobs/{job_id}
```

例:

``` json
{
  "status": "queued",
  "comfy_prompt_id": "a0b2e9d3-d14d-41a8-b3a4-f5f57a8fa8df",
  "graph": { "3": { "class_type": "KSampler", "inputs": { "...": "..." } } }
}
```

`graph` は ComfyUI に POST した prompt グラフ全体（`/prompt` にそのまま再投稿できる形）です。
Job の記録単体で生成を再現できるようにするための保存であり、省略した場合は既存の値を保持します。

`graph` を伴う PATCH は、そのグラフから `render_facts`（version 2:
checkpoint / models（clip/vae） / sampler ごとの steps・cfg・denoise・seed・
prompt・latent / canvas / lora / controlnet / seed / output の構造化ファクト）
を抽出し `render_facts_json` に保存します。抽出ルール（`src/lib/render-facts.ts`）:

-   `version`: 抽出ロジックのバージョン。現在は `RENDER_FACTS_VERSION = 2`
-   `checkpoints`: `CheckpointLoaderSimple.inputs.ckpt_name` /
    `DiffusersLoader.inputs.model_path` / `UNETLoader.inputs.unet_name` を
    node id 順にすべて拾う（chain_pass のように複数チェックポイントを経由する
    グラフでは複数件になる）
-   `models`: `clip` は `CLIPLoader.inputs.clip_name` /
    `DualCLIPLoader.inputs.clip_name1`/`clip_name2` を node id 順にすべて拾う。
    `vae` は最初の `VAELoader.inputs.vae_name`
-   `samplers`: 全 `KSampler` / `KSamplerAdvanced` を node id 順に
    （`KSamplerAdvanced` は `denoise` を持たないので常に `null`）。各サンプラーは
    以下も持つ:
    -   `seed`: `KSampler.inputs.seed` / `KSamplerAdvanced.inputs.noise_seed`
    -   `prompt.positive` / `prompt.negative`: `inputs.positive` /
        `inputs.negative` をグラフに沿って解決したテキスト（深さ8まで、循環
        ガード付き）。`CLIPTextEncode` なら `inputs.text`
        （それ自体が参照なら1ホップだけ追って `inputs.text` /
        `inputs.value` / `inputs.string` を持つノードを見る）、
        `ControlNetApply` / `ControlNetApplyAdvanced` なら
        `inputs.conditioning`（Apply）または同じ極性の
        `inputs.positive`/`inputs.negative`（Advanced）、
        `ConditioningCombine` / `ConditioningConcat` /
        `ConditioningSetArea*` / `ConditioningSetTimestepRange` なら
        `inputs.conditioning_1`（無ければ `conditioning_to` /
        `conditioning`）を辿って再帰する。解決できなければ `null`
    -   `latent`: `inputs.latent_image` の解決結果。`EmptyLatentImage` なら
        `{kind:'empty', width, height}`、`LatentUpscale` /
        `LatentUpscaleBy` なら `{kind:'latent_upscale', ...}`、`VAEEncode`
        の `pixels` が `ImageScale` / `ImageScaleBy` なら
        `{kind:'image_upscale', ...}`。`upscale_method` /
        `scale_by`（`*By` 系のみ）に加えて、`samples` /
        `image` / `images` / `pixels` / `latent_image` を遡って見つけた
        直前の `KSampler`/`KSamplerAdvanced` の node id を `from_node_id`
        として持つ（複数passのチェーンを辿るのに使う）。認識できないノードは
        `{kind:'other', ...}`（それでも `from_node_id` は求める）、
        latent_image 自体が解決できなければ `null`
-   `canvas`: 最初の `EmptyLatentImage` の width/height と、`LatentUpscale` /
    `ImageScale`（リテラル）または `LatentUpscaleBy` / `ImageScaleBy`
    （`scale_by` 倍、四捨五入）のうち node id が最後のノードから求めた
    `final_size`
-   `loras`: 全 `LoraLoader` / `LoraLoaderModelOnly` を node id 順に
-   `controlnets`: 全 `ControlNetApplyAdvanced` / `ControlNetApply` を node id
    順に、`inputs.control_net` 参照（解決できなければ node id 順の位置対応）で
    `ControlNetLoader` の名前を引く。apply されていない Loader も
    strength null で1件として出す
-   `seed`: 最初の `KSampler.inputs.seed` または
    `KSamplerAdvanced.inputs.noise_seed`
-   `output.filename_prefix`: 最初の（node id 順）`SaveImage.inputs.filename_prefix`

ノード入力値が他ノードへの参照 `[node_id, output_index]` の場合、スカラー欄では
`null` 扱いになります（値そのものを解決するのは controlnet の参照 /
sampler ごとの prompt・latent だけ）。

`render_facts_json` は遅延抽出のキャッシュです。`NULL`、または保存されている
`version` が現在の `RENDER_FACTS_VERSION` 未満（v1 キャッシュのように
`version` フィールド自体が無い場合を含む）は「未抽出」を意味し、graph はある
がfactsがまだ無い（または古い）行は最初の読み取り時（Generation detail /
Experiment run のいずれか）に抽出してその場で書き戻します。

過去に purge された Generation のように original が既に無くても、`comfy_job.graph` はそのまま読めます。

`render_facts` は以下の箇所に現れます:

-   `GET /api/v1/generations/{id}` の `comfy_job.render_facts`（同じレスポンスの`comfy_job.graph` は投稿された prompt グラフ全体、`request.negative_prompt`は所属 Request の先頭 Job の negative prompt — どちらも `/g/` の Workflow セクションが「グラフから再現できる形」を組み立てる材料です）
-   ExperimentRun（`GET /api/v1/experiments/{id}` の `runs[]` / `GET /api/v1/experiments/{id}/runs` / `GET /api/v1/experiment-runs/{id}` / MCP `get_experiment` / `get_run`）の `render_facts`。Run の結果 Request に
    紐づく Job のうち、`job_index` が最小で graph を持つものから解決します。

Job status:

``` text
created
queued
running
completed
ingested
failed
```

## Request

worker（GPU 機）が claim / heartbeat / 状態遷移するジョブキューです。契約の正本は
[worker-protocol.md](worker-protocol.md)（テーブル定義、状態遷移、payload の形、
`recipe_ref`、idempotency の導出）で、ここではルーティングとクエリパラメータだけ
挙げます。

``` text
POST   /api/v1/requests            kind/payload/recipe_ref?/idempotency_key/created_by を積む。201 / 200(再送) / 409(同じキーで別内容) / 409(original_purged)。kind は generate / redraw / deliver / dof / lens / photo / stage / trail / lighting / saturation / reference / import で、finalize・repair・masked_redraw・reference_render は 400（redraw か deliver を使う。repair / masked_redraw は部分描き直し機能の廃止で作れない）。kind=import は status: "done" と解決済みの値を平置きで渡す（payload は任意、Run の結果なら run_id）
GET    /api/v1/requests            ?status=&kind=&run_id=&generation_id=&worker_id=&pending=true&limit=&offset=（kind は import も受ける）
GET    /api/v1/requests/summary    ナビの queue pill 用の集計。詳細は下記
POST   /api/v1/requests/claim      { worker_id, kinds?, worker_version? } → 200 (claim した行) / 204 (queued が無い)
GET    /api/v1/requests/{id}
PUT    /api/v1/requests/{id}/resolution  worker が解決済みの値（recipe / parameters / patches / pose_fingerprint / preset_versions / git_commit / git_dirty / references）を報告。200（再送・Job 作成前の上書き）/ 409（Job 作成後に別の値）。応答は { id, short_id, status, jobs[] }
POST   /api/v1/requests/{id}/jobs  { idempotency_key, seed, index, source_generation_id? }。201 / 200(再送) / 409(resolution 前)。redraw・deliver・dof・lens・photo・stage・trail・lighting・saturation（と古い repair・masked_redraw・finalize）は source_generation_id 必須
PATCH  /api/v1/requests/{id}       worker: running(heartbeat) / queued(release) / done / failed。brain・GUI: cancelled
PUT    /api/v1/requests/{id}/timings  worker が試行ごとの計測を報告（best-effort）。200 { ok: true } / 404 / 400。下記「Timings」
GET    /api/v1/requests/{id}/reference-image  kind=reference の参考画像。200（画像）/ 404（画像が無い・kind が違う）
DELETE /api/v1/requests/{id}/reference-image  参考画像を消す。204（無くても）/ 404（Request が無い・kind が違う）
PUT    /api/v1/requests/{id}/reference-safety  worker が参考画像の判定を置く。none / caution なら 24 時間残し、それ以外は消す。200 / 400 / 404
POST   /api/v1/references          multipart（image 必須・seed 任意・idempotency_key 必須）で kind=reference を積み、画像を R2 に置く。201 / 200(再送) / 409(同じキーで別の seed) / 400
POST   /api/v1/references/{id}/renders  { applied, seed?, idempotency_key } で kind=reference_render を積む（pose は常に yukari_persona）。201 / 200(再送) / 409(同じキーで別内容) / 400（未解析・候補に無いタグ）/ 404
```

参考画像の口の契約は [worker-protocol-api.md「Create Reference」「Reference Image」「Reference Safety」「Create Reference Render」](worker-protocol-api.md#create-reference) が正本です。
kind=reference_render は `POST /api/v1/requests` では作れません（400）。

`GET` のクエリパラメータ:

-   `status` / `kind`: 完全一致。`kind` には作れなくなった `finalize` / `repair` / `masked_redraw` と、`import`（worker を通らず登録側が `done` で作る Request）も指定できる
-   `run_id`: `kind = generate` の行のみ持つ
-   `generation_id`: `kind = redraw` / `deliver` / `dof` / `lens` / `photo` / `stage` / `trail` / `lighting`（と古い `repair` / `masked_redraw` / `finalize`）の行を対象に、その
    `payload.generation_id` が渡した値（UUID / short_id どちらでも可）と一致するものを返す
-   `worker_id`: claim した worker
-   `worker_version`: claim した worker のビルド。無ければ null
-   `pending=true`: `status=queued` の別名

レスポンスは全カラムを含み、`payload` / `result` は JSON object にパースして返します
（`payload_hash` は内部実装なので含めません）。`short_id` は生成前に worker が解決値を報告するまで `null` です。

`kind = redraw` / `deliver` / `dof` / `lens` / `photo` / `stage` / `trail` / `lighting` の作成は、`payload.generation_id` が指す
Generation の original が purge 済み（`original_purged_at` 非 null）なら 409
（`code: "original_purged"`）で拒否します（purge の対象は [domain-model-generation.md「original の保持」](domain-model-generation.md#original-の保持)）。worker はその Generation 自身の画像を読むため
（[worker-protocol.md](worker-protocol.md)）、original が無いと実行できません。既存の
idempotency_key での再送（新規作成ではない）はこのチェックの対象外です。`generate` /
derive request は対象外です。

### Timings

``` text
PUT  /api/v1/requests/{id}/timings
POST /api/v1/timings/import-comfy-history
GET  /api/v1/stats?period=7d|14d|30d|90d|all&cold=include|exclude
```

`PUT .../timings` は 1 試行の計測を (request_id, attempt, version) 単位で置き換えます（子行は削除して入れ直す冪等な upsert）。
body の形と送るタイミングは [worker-protocol-api.md](worker-protocol-api.md#timings)、テーブルは
[domain-model-request.md](domain-model-request.md#timings) です。Request が無ければ 404、スキーマ違反は 400 です。
`worker_id` や status を requests 行と突き合わせることはしません（計測は最終 PATCH の後に届くため）。

`POST /api/v1/timings/import-comfy-history` は ComfyUI の `/history` の生 JSON（`{ prompt_id: { status: { status_str, messages } } }`）
を取り込みます。`comfy_jobs.comfy_prompt_id` で Request に対応づけ、Request ごとに version `v1` / source `comfy_history` の
試行を 1 行 upsert します（`attempt` / `status` / `claimed_at` / `finished_at` は requests 行から）。prompt は
`execution_start` と `execution_success` / `execution_error` / `execution_interrupted` の時刻を持ち、node 行は
`execution_cached` に載ったノードだけを `cached = 1` で入れます（`class_type` と role=`_meta.title` は Job の graph から、無ければ
`unknown` / null）。応答は `{ imported_requests, imported_prompts, skipped_prompt_ids }` で、対応する Job が無い prompt_id は skipped に入ります。
v2 の行とは version が違うので上書きしません。

`GET /api/v1/stats` は [ui-pages.md](ui-pages.md#統計stats) の `/stats` と同じ集計を JSON で返します。`period`（既定 `30d`、`requests.created_at` の窓）と
`cold`（既定 `include`、`exclude` は `cold_load = 1` の試行を除く）が不正なら 400 です。

``` text
{
  period, cold, window_start,
  daily:        [{ date, kind, version, n, median_ms }],            // JST の日別。version は v1 / v2
  segments:     [{ kind, segment, n, median_ms, p90_ms }],          // v2。pre_submit / queue / execute / post / tail
  roles:        [{ checkpoint, canvas, role, n, median_ms, p90_ms }],
  steps:        [{ role, n, steps: [{ index, n, median_ms }], first_median_ms, rest_median_ms }],
  environments: [{ comfyui_version, attention, argv, kind, n, median_execute_ms }],
  counts: { generations, by_rating, published, by_kind, by_recipe, by_pose, gpu_ms, gpu_approx_ms, wall_ms,
            mean_ms_per_generation, ms_per_good_generation }
}
```

### Summary

`GET /api/v1/requests/summary` は queued / running の全件と、直近24hに failed
になった件のみを対象に、仕上げ元 Generation が属する Request（redraw/deliver/dof/lens/photo/stage/trail/lighting/saturation、古い repair/masked_redraw/finalize も）または
Experiment（generate、`run_id` があるとき）単位にまとめて返します。仕上げ元が解決できない行と、`run_id` の無い
generate は request 単体のグループです。GUI ナビの queue pill 専用で、他のフィルタは
持ちません。

``` json
{
  "counts": { "queued": 3, "running": 1, "failed_24h": 1 },
  "workers": [{ "worker_id": "w1", "kinds": ["deliver"], "version": "r44-4608692", "commit": "<40桁の sha>", "connected_at": "2026-09-11T00:00:00.000Z" }],
  "chimera": { "version_id": "<Worker version の id>", "tag": null, "timestamp": "2026-09-11T00:00:00.000Z" },
  "groups": [
    {
      "key": "request:...",
      "request": { "id": "...", "short_id": "b_7k2m9q", "thumbnail_generation_short_id": "g_..." },
      "experiment": null,
      "href": "/g/g_...",
      "kinds": { "deliver": 2 },
      "counts": { "queued": 1, "running": 1, "failed": 0 },
      "latest_at": "2026-09-11T00:00:00.000Z"
    }
  ]
}
```

-   `workers` は [WorkerHub](#websocket) の `GET /state` をそのまま渡したもの。DO への
    fetch が失敗しても `workers: []` で 200 を返します
-   `groups` は最大20件。running を含むグループを先頭に、次いで `latest_at`（グループ内の`claimed_at` / `finished_at` / `created_at` の最大値）の降順に並べます。
-   `request` / `experiment` / `href` は解決できないとき（generate で `run_id` が無い行など）null。`request` は仕上げ元の
    Request で、`thumbnail_generation_short_id` はその最初の Generation、`href` はその `/g/{short_id}`
-   generate かつ `run_id` があるグループは `experiment` に所属 Experiment の `id` / `short_id`
    を持ち、`href` はその詳細ページ（`/experiments/{short_id}`）

## WebSocket

段階3の push / 進捗中継（WorkerHub、Durable Object）。契約の正本は
[worker-protocol-hub.md](worker-protocol-hub.md#段階-3-workerhub)（メッセージの型、broadcast の規則、
alarm、再接続）です。

``` text
GET /api/v1/worker/ws      worker 用アップグレード
GET /api/v1/requests/ws    GUI viewer 用アップグレード
```

socket は通知路で、正本は変わらず D1 です。claim / PATCH の HTTP 契約（上記 Request 節）は
push の有無に関わらず同じままです。

## trains

画風 LoRA の学習（[train](worker-protocol-payload-train.md)）を、今の`lora:train`から積む口です。GUI が選ぶのは`mode`と`epochs`だけです。

### GET /api/v1/trains/plan

積む前の状態を返します。

| 項目 | 中身 |
|---|---|
| `lora` / `name` | 系列名（`yukari-style`）と、今積んだときの版の名前 |
| `pending` | 同じ系列で queued か running の train の`{request_id, name, status}`。無ければ null |
| `total` | 学習セットの枚数（`lora:train`が付いた raw） |
| `parent` | 最後に終わった train の`{request_id, name}`。無ければ null |
| `added` / `removed` | 親の`generation_ids`と比べて増えた枚数と外れた枚数 |
| `default_mode` | 親があり`removed`が 0 なら`incremental`、それ以外は`scratch` |
| `default_epochs` | `{incremental: 4, scratch: 10}` |

### POST /api/v1/trains

本体は`{mode?, epochs?, idempotency_key}`（他のキーは 400）。`mode`の省略は`default_mode`、`epochs`の省略は mode の既定です。
同じ系列の train が queued か running のあいだは 409（「学習「<名前>」が待機中です」「…が実行中です」）で、同じ`idempotency_key`の再送だけは 200 で既存の行を返します。
`incremental`は親があるときだけで、無ければ 400。学習セットが空でも 400。`scratch`の`parent`は null です。
応答は作成した request（201）で、同じ`idempotency_key`の再送は、タグが変わっていても最初の行を 200 で返します。
