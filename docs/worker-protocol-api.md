# Worker Protocol: API

requests キューの API です。

## API

`/api/v1/requests` 配下。すべて Cloudflare Access の内側で、worker は既存の
Service Token を使います。

D1 が一時的に応じないときは、どの API も 503（`d1_overloaded`）と `Retry-After` を返します
（[api.md「Principles」](api.md#principles)）。D1 は 1〜2 分応じないことがあるので、worker は
冪等な呼び出しを `Retry-After` 以上の間隔で数分は再試行します。claim は再試行せず、次のポーリングに任せます。

### Create Request

``` text
POST /api/v1/requests
```

``` json
{
  "kind": "deliver",
  "payload": { "generation_id": "...", "options": { "keep_scene": true } },
  "recipe_ref": "production",
  "idempotency_key": "gui:deliver:abc123:0192d3a8-…",
  "created_by": "gui"
}
```

201 で行を返します。行には作成時に `short_id`（6 文字の英数小文字）を発行します。`short_id` は
Claim の応答と `GET /requests/{id}` にも含まれます。
`idempotency_key` の再送は、`kind` と payload の正規化ハッシュが
一致するときだけ既存行を 200 で返し、同じキーで別の `kind` / payload が来たら 409 です
（`requests.payload_hash` に保存）。Job の「同じ要求の再送は 200」と同じ契約で、
「同じキーで別の要求」を弾く点だけ厳しくしています。

`run_id` は `kind = generate` かつ `payload.experiment.run_id` があるときに chimera が
転記します。転記の前に Run の存在を検証し、無ければ 404 です。存在すれば
`payload.experiment.experiment_id` がその Run の所属 Experiment と一致するかを検証し、
食い違えば 400（`payload.experiment.experiment_id does not match the run's experiment`）
です。`kind = redraw` / `kind = deliver` の payload に
`experiment` があっても無視します。

MCP の依頼系ツール（`create_request`、`derive_request`、`plain_render`、`redraw_generation` などの
`*_generation`）は、行を作った後、worker の反応を D1 で見てから返します。返答の `settled` は
`{outcome, waited_ms}` で、`outcome` は次のどれかです。

| outcome | 意味 |
|---|---|
| `failed` | worker が失敗にした。`request.error` に理由 |
| `done` | 完了した |
| `cancelled` | 取り消された |
| `submitted` | worker が graph を組み、ComfyUI が受け取った（Job に `comfy_prompt_id` がある） |
| `pending` | 待ち時間内にどれにも至らなかった。以後は `get_request` で追う |

patch の組み立て失敗のような入力の誤りは claim から 1 秒ほどで `failed` になるので、呼び出し元は
積んだ返答でそれを知ります。deliver などの仕上げ系は Job を完了後に記録するので、`submitted` を
経ずに `done` か `pending` で返ります。待つ上限は 30 秒で、変数 `MCP_ENQUEUE_WAIT_MS`（ms、`0` で
待たない）で変えます。REST の `POST /api/v1/requests` は待たずに返します。

`kind = finalize` は作れません（`POST /api/v1/requests` も MCP `create_request` も 400 で、
`redraw`（絵を変える）か `deliver`（切り抜いて仕上げる）を使うよう促すメッセージを返します）。
読み取りは変わりません（[finalize](worker-protocol-payload.md#finalize)）。
`kind = repair` と `kind = masked_redraw` も同じ扱いで、作れません（同じく 400 で、`redraw` を使うよう促します。[repair](worker-protocol-payload-reference.md#repair)）。

`created_by` は記録用のラベルで、権限境界ではありません。chimera は単一ユーザー運用で、
Cloudflare Access の内側にいる主体（人間の GUI、brain の Service Token、worker の Service
Token）を区別せず、いずれも全 `kind` を積めます（finalize / repair / masked_redraw を除く）。「GUI が積んでよいのは redraw / deliver /
stage / trail / lighting / dof と、リロール、pin の再描画（絵柄チェック）、参考画像の reference / reference_render、画風 LoRA の train だけ」は GUI のコードがそれらの form / ボタンしか
持たないことで保っており、API が `created_by`
を見て拒否するものではありません。書き手を自分以外に広げるときは、Access の identity
（`Cf-Access-Authenticated-User-Email` / Service Token の `common_name`）から `created_by` を
サーバー側で確定し、`created_by` ごとの `kind` / `generation.graph` の受理可否を設けます
（後述の注意と同じ）。

`recipe_ref` は `^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$` だけを検証し、存在は確認しません。
省略時の既定は wrangler の var `REQUESTS_DEFAULT_RECIPE_REF`（`production`）で、Run
自動起票、`POST /requests`、MCP `create_request` の全てに効きます。
存在しない ref は worker 側で `failed`（error に checkout 失敗）になります。
kind = generate の `generation.patches` は、その `recipe_ref` のカタログが `patches` の文法を
公開していれば作成時に検査します。カタログが無くても request は受理します
（[generation-request.md「作成時の文法検査」](generation-request.md#作成時の文法検査)）。

#### kind = import

手加工・合成・poster などキューを通らない画像を登録する枠です。worker は claim しません。
登録する側が `status: "done"` を付けて作り、解決済みの値を同じボディに平置きで渡します
（[Resolution](worker-protocol-resume.md#resolution) の PUT と同じ項目。`parameters` は必須）。

``` json
{
  "kind": "import",
  "status": "done",
  "idempotency_key": "import:…",
  "created_by": "brain",
  "recipe": null,
  "raw_instruction": "手加工",
  "parameters": { "kind": "hand-edit" },
  "git_commit": "abc1234",
  "git_dirty": false
}
```

`payload` は任意で、省略時は `{"schema_version": 1, "request": {"instruction": <raw_instruction>}}` を
保存します。再送の一致は payload と解決済みの値の両方で見ます（`idempotency_key` が同じで内容が
違えば 409）。`finished_at` は作成時刻で、claim も `PATCH`（cancelled を含む）も受け付けません（409）。
作成後は `POST /requests/{id}/jobs` で Job を作り、通常どおり ingest します。
Job の status は ingest で `ingested` になるので、`PATCH /jobs/{id}` で進める必要はありません。

worker を通さずに描いた ExperimentRun の結果（`GET /experiment-runs?pending=true` から拾った Run）は、
`run_id` を付けた import として登録します。その Run を指す Request ができるので Run は pending から外れ、
Run の結果はこの Request になります。存在しない Run は 404、既に Request を持つ Run は 409 です。
`run_id` は import 以外の kind では受け付けません（400）。

実際に送った prompt は Job の `graph`（`PATCH /jobs/{id}`）から読みます。graph の無い画像に prompt は残りません。
identity guard の許可（`identity_override` / `identity_removed`）は、Generation の `semantic.attributes` に記録します。

### List Requests

``` text
GET /api/v1/requests?status=queued|running|done|failed|cancelled&kind=&run_id=&worker_id=&limit=&offset=
```

読み取り専用。GUI と brain の状況確認用で、claim は伴いません。`?pending=true` は
`status=queued` の別名です。

`worker_id` は worker が起動時に自分の取りこぼしを拾うためのものです。
`?status=running&worker_id=<self>` が、自分が claim したまま落ちた行を返します。それぞれに
release を投げれば、途絶の 5 分を待たずに queued へ戻せます。bulk の口は持ちません。
落ちた worker が抱えている行は多くて数件で、まとめる利得より、1 行ずつ 409 で弾かれる
ことの分かりやすさの方が勝ります。

### Claim

``` text
POST /api/v1/requests/claim
```

``` json
{ "worker_id": "gpu-box-1", "kinds": ["generate", "redraw", "repair", "masked_redraw", "deliver", "dof", "lens", "photo", "stage", "trail", "lighting", "saturation", "reference", "reference_render", "train"], "worker_version": "r44-4608692" }
```

`worker_version` は省略可（null も可、100 文字まで）。`hello` の `version` と同じ release 版を送り（release 外の worker は null）、claim した行の `worker_version` に書きます。

`worker_id` は worker のホスト名です。`kinds` は省略すると`train`を除く全種です。`train`は`kinds`に書いた worker だけが取ります（[train](worker-protocol-payload-train.md#claim)）。`kinds` に `finalize` や `import` を入れると 400 です。
`repair` / `masked_redraw` は作れなくなりましたが、作成が止まる前に積まれた queued の行を取れるよう、`kinds` と省略時の全種には残しています。

queued の最古の 1 件を `running` にして 200 で返します。無ければ 204。1 文の
`UPDATE ... WHERE id = (SELECT id FROM requests WHERE status = 'queued' AND kind IN (...) ORDER BY created_at LIMIT 1) RETURNING *`
で行い、複数 worker が同時に呼んでも同じ行を 2 度渡しません。claim は
`worker_id` / `claimed_at` / `heartbeat_at` を書き、`attempt` を +1 します。

GET + PATCH の 2 段にしない理由: 2 段では GET と PATCH の間に別 worker
が同じ行を取る競合があり、それを PATCH 側の条件付き更新で弾くと worker
は結局リトライループを書くことになります。1 文の claim にすれば worker 側は
「返ってきた行を実行する」だけで済み、段階 3 で push に変わっても worker
の受け取り口は同じ形（1 行が降ってくる）に保てます。

worker の poll 間隔は 30 秒を既定とします。段階 1 の watch と同じです。

### Update Request

``` text
PATCH /api/v1/requests/{id}
```

worker が書く遷移（2 つ目の`done`は kind = train だけで、[train](worker-protocol-payload-train.md#完了)）:

``` json
{ "status": "running", "worker_id": "gpu-box-1" }
{ "status": "done", "worker_id": "gpu-box-1", "result": { "generation_ids": ["..."] } }
{ "status": "done", "worker_id": "gpu-box-1", "result": { "name": "...", "hf_repo": "...", "hf_branch": "...", "hf_revision": "...", "sha256": "...", "comparison_request_id": null } }
{ "status": "failed", "worker_id": "gpu-box-1", "error": "..." }
{ "status": "queued", "worker_id": "gpu-box-1" }
```

`{ "status": "queued" }` は release です。自分が claim したまま落ちた行を、途絶の 5 分を
待たずに手放します。`running` 以外からは 409、`worker_id` が claim 時と違えば 409。
`attempt >= max_attempts` なら `failed`（error は `released after max attempts`）になり、
そうでなければ `queued` に戻って `worker_id` が外れます。attempt はここでは動きません
（次の claim で増えます）。

`{ "status": "running" }` は heartbeat です。worker は実行中 30 秒ごとに送り（ComfyUI
の完了待ち 10 秒 poll の中から打つ）、chimera は `heartbeat_at` を更新します。`worker_id` が claim 時のものと異なる PATCH は 409
です（stale と判定されて別 worker に渡った後の、旧 worker からの書き込みを弾く）。

brain / GUI が書く遷移:

``` json
{ "status": "cancelled" }
```

queued 以外からの cancelled は 409。done / failed / cancelled は終端で、以後の
PATCH は 409 です。

`run_id` を持つ generate の `done` は、Run の結果をその Request の `run_id` で引くので、
worker が別途 `PATCH /api/v1/experiment-runs/{run_id}` を送る必要はありません。

### Get Request

``` text
GET /api/v1/requests/{id}
```

### Create Reference

``` text
POST /api/v1/references
Content-Type: multipart/form-data
```

| field | 型 |
|---|---|
| image | 必須。png / jpeg / webp（先頭のバイト列で判定）、20 MiB まで |
| seed | 任意。0 以上の整数の文字列。空文字は省略と同じ |
| idempotency_key | 必須 |

`kind = reference` の Request（`created_by = gui`、payload `{"recipe": "yukari", "seed"?: int}`）を作り、画像を
R2 の `references/{request_id}` に置きます。順序は ingest と同じ D1 INSERT → R2 PUT です。Generation は作りません。
応答は Create Request と同じ形の Request 行で、新規は 201、同じキー・同じ seed の再送は 200、同じキーで seed が違えば 409 です。
再送は、行を作った後に PUT が落ちて画像が無いときだけ置き直します（終端の Request には置き直しません）。
画像の中身は再送の一致判定に使いません。

### Reference Image

``` text
GET    /api/v1/requests/{id}/reference-image
DELETE /api/v1/requests/{id}/reference-image
```

worker が参考画像を読み、使い終えたら消すための口です。GET は置いたときの Content-Type で画像を返し、
画像が無ければ（消した後・置く前）404 です。DELETE は冪等で、画像が無くても 204 です。
Request が無いときと、`kind` が reference でないときはどちらも 404 です。

### Reference Safety

``` text
PUT /api/v1/requests/{id}/reference-safety
```

worker が解析した参考画像の内容の判定を置きます。本文は Generation の Safety と同じ `{model, rating, tags}`（WD tagger の
生スコア）で、判定の閾値も同じです（`src/lib/safety.ts`）。判定が none / caution なら画像は残り、done になっても
24 時間の cron まで消えません（MCP `get_reference_image` で読めます）。sensitive / block ならこの PUT で画像を消します。
応答は `{model, verdict, reasons, rated_at, kept}` で、`kept` は画像が残っているかです。再 PUT は上書きします。
本文が不正なら 400、Request が無いときと `kind` が reference でないときは 404 です。

### Create Reference Render

``` text
POST /api/v1/references/{id}/renders
```

``` json
{ "applied": { "framing_tags": ["from above"], "gesture": ["looking up"] }, "seed": 123456, "pose_follow": "firm", "idempotency_key": "gui:reference_render:…" }
```

`{id}` は元の reference の UUID か short_id です。`kind = reference_render` の Request（`created_by = gui`）を作り、Create Request と
同じ形の Request 行を返します。payload の `pose` は chimera が常に `yukari_persona` を入れ、本体では受けません。新規は 201、同じキー・同じ内容の再送は 200、同じキーで別の内容は 409 です。

- `{id}` が無いか reference でなければ 404
- 元の reference が done でなければ 400（`code: "reference_not_analyzed"`）
- `seed` が負・非整数、`pose_follow` が `off` / `loose` / `firm` 以外、未知のキー（`pose` を含む）は 400
- `applied` の各 (part, tag) が元の result の candidates に同じ part で無ければ 400。自由入力のタグは受けない（score が 0.05 未満の候補でも、candidates にあれば受ける）

payload の `applied` は part ごとに重複を除き、空の part を落としたものです。`pose_follow` は参考画像のポーズの写し方で、
送られたときだけ payload に入れます。worker が `off`（タグだけ）、`loose`（骨格、省略時）、`firm`（深度、頭はタグ任せ。深度を持たない古い
reference では骨格）として描きます。

### Timings

``` text
PUT /api/v1/requests/{id}/timings
```

worker は最終 PATCH（done / failed / release）が返った後に、その試行の計測を best-effort で送ります。失敗しても
Request の結果には影響させません（再送は同じ (request_id, attempt, version) の行を置き換えます）。時刻はすべて
worker 機の epoch ミリ秒で、所要時間は送らず chimera が導出します。

``` jsonc
{
  "worker_id": "gpu-box-1",
  "attempt": 1,              // claim した requests 行の attempt
  "version": "v2",           // 計測方式。v1 | v2
  "source": "worker",        // worker | comfy_history | requests
  "status": "done",          // done | failed | cancelled | released
  "claimed_at": 0,           // claim の応答を受けた時刻 (nullable)
  "finished_at": 0,          // 最終 PATCH が返った時刻 (nullable)
  "env": { "comfyui_version": "0.37.0", "argv": ["..."], "attention": "ck", "pytorch_version": "...",
           "worker_commit": "...", "worker_dirty": false, "gpu_name": "...", "gpu_driver": "..." },  // nullable、各項目も nullable
  "cold_load": true,         // loader 系ノードが cache されず実行された (nullable)
  "prompts": [{
    "prompt_id": "uuid", "purpose": "render",   // render | pose_detect | 他の短い slug
    "resumed": false,                           // ComfyUI が既に知っていた prompt
    "submitted_at": 0, "execution_start_at": 0, "execution_end_at": 0,   // execution_* は /history の messages 由来
    "outputs_ready_at": 0,      // 完了した history を worker が見た時刻
    "ingested_at": 0,           // 出力を chimera に登録し終えた時刻
    "status": "success",        // success | error | interrupted | unknown
    "nodes": [{ "node_id": "3", "class_type": "KSampler", "role": "base_sampler", "cached": false,
                "started_at": 0, "ended_at": 0, "steps_total": 30, "step_ms": [410, 395] }]
  }]
}
```

応答は 200 `{ "ok": true }`。Request が無ければ 404。各時刻は nullable で、cached ノードの `started_at` / `ended_at` は null です。
`comfy_job_id` は `prompt_id` を `comfy_jobs.comfy_prompt_id` で引いて chimera が解決します。`role` は worker が
ノードの `_meta.title` に書く安定名（`base_sampler` `hires_sampler` `vae_decode` `unet_loader` `save_image` など、
無ければ snake_case の `class_type`、重複は `_2` `_3`）です。

計測行が無い Request は、集計側が `requests` 行の `finished_at - claimed_at` を v1（source `requests`）の所要時間として
扱います（実体化はしません）。ComfyUI の `/history` スナップショットは
`POST /api/v1/timings/import-comfy-history`（[api-request.md](api-request.md#timings)）で v1 / `comfy_history` として取り込みます。

### result

``` json
{ "generation_ids": ["...", "..."] }
```

ingest した Generation の id です。redraw / deliver（と古い repair / masked_redraw / finalize）の Generation は、
Job の `source_generation_id` を `refines_generation_id` として持ちます。

redraw / deliver の done はこれに加えて `resolved_options`
（`payload.options` のうち dial word を worker が実際に解決した数値に置き換えたもの、
[deliver profile](worker-protocol-payload.md#deliver-profile) 参照）を持ちます。chimera は `result` を不透明な
JSON として保存するだけで、この欄の形を検証も解釈もしません。
