# Management API: Generation Search

Generation の検索と、検索の上に載る画面向けの API です。

## Generation Search

``` text
GET /api/v1/generations
```

主なquery:

``` text
q
tag
published
reference
tip
from
to
rating
bookmark
comfy_prompt_id
original_filename
origin
exclude_rating
model
phase
ids
cursor
after
created_before
```

`q`は大文字小文字を区別しない部分一致で、Generation の`summary`と`semantic_json`（semantic の全フィールド）、
Request の`raw_instruction` / `patches_json` / `parameters_json`を探します。`%` と `_` は文字として扱い、
他のフィルタとは AND です。MCP `list_generations`も同名の`q`を受け、`rating=bad`と組むと、試して却下された語や
パラメータを繰り返す前に引けます。

`model`と`phase`はカンマ区切りの複数指定（どれかに一致）です。`model`は`anima` / `il` / `moss` /
`unknown`（`generations.model_family`が NULL、[domain-model-generation.md](domain-model-generation.md#generation)）で、
`phase`は`generate`（kind が generate / finalize）・`import`・`redraw`（redraw / repair /
masked_redraw）・`deliver`・`saturation`・`stage`・`trail`・`lighting`・`dof`・`lens`・`photo`で、Generation の
Request の`kind`に対応します。範囲外の値は400です。MCP `list_generations`は同名の配列入力
`model` / `phase`を受けます。

`cursor`は古い方向、`after`は新しい方向のカーソルで、`after=<カーソル>`はそのカーソルが指す
Generationより新しいものを`limit`件、新しい順で返します。`created_before=<UTC ISO>`は`created_at`が
その時刻より前のものだけを返す先頭ページです（`cursor` / `after`があるときは無視）。`created_before`
または`after`を指定したとき、新しい方向に続きがあれば`newer_cursor`（無ければ`null`）に、返したページの
先頭を指す`after`用のカーソルを返します。

主な用途:

``` text
tag=outfit-good
bookmark=true
from=2026-01-01
to=2026-08-26
```

検索結果には short ID、canonical URL、thumbnail/image
URL、summary、`refines_generation_short_id`（この Generation が redraw/deliver
（と古い repair/masked_redraw）で仕上げた元の Generation の short_id、raw なら null）、`request_id`、`published`
（[Publication](api-labels.md#publication)を1件以上持つか）、`reference`（現行の pose 基準 render として
pin されていれば `{ "recipe": "...", "pose": "..." }`、無ければ `null`。
[Pose Reference Pin](api-labels.md#pose-reference-pin)参照）、`refinement_request`
等の軽量情報を返します。

`thumbnail_url` は `GET /g/{short_id}/preview`（長辺1024px以下のWebP。初回リクエスト時に
元画像から生成しR2へ保存する。cutout asset を持つ Generation は元画像ではなく cutout から作り、透明を保つ）、`image_url` は `GET /g/{short_id}/image`（元画像そのもの）
です。サムネイル用途は必ず前者を使います。古い Generation には original が lossless
WebP のものがあり（[domain-model-generation.md](domain-model-generation.md#original-の保持)）、その場合 `image_url` は
`Content-Type: image/webp` を返します。画素は元の PNG と同一です。

`original_purged_at` は保持期間ジョブがその original と asset を削除した時刻（[domain-model-generation.md「original の保持」](domain-model-generation.md#original-の保持)）
（[domain-model-generation.md](domain-model-generation.md#original-の保持)）。null なら未削除で、`image_url`
がそのまま使えます。非 null な Generation を `image_url` で読むと 410 です — `thumbnail_url`
（preview）を使ってください。この欄は `image_url` を返すすべての Generation
表現（Generation Search / Context / MCP の対応する出力）に付きます。

`refinement_request`（redraw / deliver / dof / lens / photo / stage / trail / lighting / saturation と古い
repair / masked_redraw / finalize のすべてを対象にする）は、この Generation を対象にした最新の
[Request](api-request.md#request)（`payload.generation_id` がこの Generation の UUID /
short_id のどちらかと一致する行のうち、最新の1件）です。無ければ `null`。

``` json
{ "id": "...", "kind": "deliver", "status": "running", "result_short_id": null }
```

`result_short_id` は `status = done` のときだけ `result.generation_ids[0]` を short_id に
解決した値で、それ以外は `null` です（GUIの進捗ピル、[ui-gallery.md](ui-gallery.md#gallery)）。ページ内の
全件を1クエリで解決するため、`GET /g/{short_id}?partial=card`（[ui-gallery.md](ui-gallery.md#gallery)の
Gallery live insertion カードフラグメント）も同じフィールドを同じ形で返します。

`published=true|false` は Publication の有無で絞り込みます。

`reference=true|false` は、いずれかの pose の現行の基準 render として pin されているか
（`preset_references` の `superseded_at IS NULL` 行）で絞り込みます
（[Pose Reference Pin](api-labels.md#pose-reference-pin)参照）。

`tip=true|false` は仕上げの連鎖の先端かどうかで絞り込みます。`true` はその Generation を仕上げ元
（`refines_generation_id`）にする rating が bad でない Generation が無いもの、`false` はあるものです。
続きが bad だけの Generation を先端に数えるのは、bad が既定で隠れる一覧で連鎖ごと見えなくならないためです。

`origin=raw|refined` は raw Generation（`refines_generation_short_id` が null）/ 仕上げ済み
（redraw / deliver / 古い repair / masked_redraw / finalize）の出力のどちらかに絞ります。省略時は両方を返します。

`exclude_rating=bad|neutral|good` はその rating を除外します（未評価の行は残ります）。

`ids=` は Generation の short_id / UUID をカンマまたは空白区切りで並べたもので、指定すると
それらのみを返します（最大100件、超過は400）。`ids` は `tag` などの他フィルタと
組み合わせられます。

`cursor=` は newest-first のkeysetページングを進めるための不透明な文字列です。指定すると
`offset` は無視されます。並び順はいずれの場合も `created_at DESC, id DESC`
（タイブレークまで固定）です。レスポンスには次ページがあるときだけ非nullになる
`next_cursor` を追加で含みます（`total` は引き続き cursor と無関係にフィルタ全体の件数）。
不正な `cursor` は400です。

### Generation Tree

``` text
GET /api/v1/generations/{id}/tree
```

`{id}` は UUID / short_id のどちらでもよく、`refines_generation_id` を raw Generation までさかのぼって元絵を求め、
元絵から下の全 Generation を返します。どのノードの id を渡しても同じ木です。

``` json
{
  "root_id": "<元絵の id>",
  "nodes": [
    {
      "id": "...", "short_id": "abc123", "refines_generation_id": "<親の id。元絵は null>",
      "kind": "redraw", "method": "hires", "phase": 1,
      "options": { "method": "hires", "hires": 3072 },
      "rating": "good", "delivered": false,
      "image_width": 3072, "image_height": 3072, "image_size": 9437184, "created_at": "..."
    }
  ],
  "pending": [
    {
      "request_id": "...", "kind": "deliver", "method": null, "phase": 3, "options": { "backdrop": null },
      "source_generation_id": "<入力の id>", "status": "running", "created_at": "..."
    }
  ]
}
```

-   `kind`: その Generation を作った Request の kind（元絵は `generate`、import した元絵は `import`）
-   `method`: kind が `redraw` のときの `options.method`（新しい行は `hires` だけ。古い行は `canvas` / `light` も読める）、それ以外は `null`
-   `phase`: ワークベンチのフェーズ。redraw（`hires`、古い行の `canvas` / `light`）= 1、`saturation` = 2、`deliver` = 3、`stage` = 4、`trail` = 5、`lighting` = 6、`dof` = 7。
    `saturation` が 2 なのは入力（`pending` では `source_generation_id`）が納品の絵でないときだけで、納品の絵に重ねた `saturation` は `null`。
    作れなくなった `repair` / `masked_redraw` の既存の行は 1（描き直しの候補）。元絵と対応しない kind（`lens` / `photo` を含む）は `null`
-   `options`: 作った Request の `payload.options`（元絵と options の無い kind は `null`）
-   `delivered`: 納品の絵か（`dof` / `lens` / `photo` / `stage` / `trail` / `lighting` の出力を含む。[worker-protocol-payload-finish.md](worker-protocol-payload-finish.md#dof)）
-   `image_width` / `image_height` / `image_size`: 画像の寸法（px）とバイト数。未記録の行は `null`
-   `nodes` は `created_at` の古い順
-   `pending`: `status` が `queued` / `running` の redraw / deliver / dof / lens / photo / stage / trail / lighting / saturation で、`payload.generation_id` が
    この木のどれかを指すもの。処理中の候補を画面の再読み込み後に出すために使う。`source_generation_id` は入力の id

不明な `{id}` は404です。

### Reroll

``` text
GET  /api/v1/generations/{id}/reroll
POST /api/v1/generations/{id}/reroll
```

リロールは、元絵（raw Generation）の generate payload をそのままに seed だけ変えて4枚振り直す（または同じ seed でモデルだけ替えて1枚描く）`kind = generate` の Request です
（[worker-protocol.md](worker-protocol.md#gui)）。`{id}` は UUID / short_id のどちらでもよく、`refines_generation_id` を raw Generation まで
さかのぼった元絵を対象にします。不明な `{id}` は404です。

`POST` の body は `{ "model": "<名前>" }` か空です。空なら、元絵の Request の `payload` から `request.seeds` と `experiment` を外し、`request.count = 4`、
`created_by = gui`、`idempotency_key = reroll:<元絵の id>:<回番号>`、`recipe_ref` は元の Request と同じで積み、`requests.reroll_of_generation_id` に
元絵の id を持たせます。同じ元絵を何度でも振り直せて、1回ぶんが1回目、2回目…の「回」です。直近の回がまだ `queued` / `running` なら何も積まず
その状態を200で返し（回番号が key に入るので、同じ回への同時 POST も1件に畳まれます）、そうでなければ次の回を積んで201で返します。元絵の Request が
`kind = generate` でない、または `payload.generation.recipe` が無い（graph-mode など）ときは409です。

`model` を渡すと、seed の代わりにモデルを替えます。`request.count = 1`、`request.seeds` は元絵の Job の seed、`generation.parameters.quality` は `model` です。
モデルの設定を決める patch（`render.model` / `steps` / `cfg` / `guided_steps` / `sampler` / `scheduler`）は外し、`render.loras` からはカタログの
`recipes[].model_loras` に載る LoRA だけを抜きます。`models` に無い名前は400、元絵の seed が記録に無いときは409です。

どちらも同じ形を返します。

``` json
{
  "root": {
    "id": "<元絵の id>", "short_id": "abc123", "rating": null, "bookmark": false, "delivered": false,
    "image_width": 1024, "image_height": 1280, "image_size": 2097152, "created_at": "..."
  },
  "recipe": "yukari-anima",
  "models": [ { "name": "turbo", "label": "Gem Turbo" } ],
  "rounds": [
    {
      "model": null,
      "count": 4,
      "request": { "id": "...", "status": "running", "error": null, "created_at": "..." },
      "generations": [ { "id": "...", "short_id": "def456", "rating": null, "bookmark": false, "delivered": false,
                         "image_width": 1024, "image_height": 1280, "image_size": 2097152, "created_at": "..." } ]
    }
  ]
}
```

-   `recipe`: 元絵の `payload.generation.recipe`。振り直せない元絵は `null`
-   `rounds`: リロールの回を古い順に。まだ振っていなければ空。進み具合の細かい `progress` は `/api/v1/requests/ws` で流れる
-   `rounds[].request`: その回の Request
-   `rounds[].generations`: その回の Request が産んだ Generation を `created_at` の古い順に。まだ無ければ空

### Workbench

``` text
GET /api/v1/workbenches/{rootId}
PUT /api/v1/workbenches/{rootId}
```

ワークベンチは元絵（raw Generation）1 枚につき 1 行で、フェーズごとの採用とスキップを保存します。`{rootId}` は UUID /
short_id のどちらでもよく、raw Generation でなければ 400（不明なら 404）です。

``` json
{
  "root_generation_id": "<元絵の id>",
  "picks": { "1": { "generation_id": "<id>" }, "2": { "skip": true } },
  "updated_at": "2026-10-08T00:00:00.000Z"
}
```

`GET` は行が無いと `picks: {}`、`updated_at: null` を返します。`PUT` の body は `{ "picks": { ... } }` で、`picks` を丸ごと
置き換え、保存後の同じ形を返します。キーは `"1"`〜`"7"`（フェーズ番号。1 描き直し / 2 彩度 / 3 フチ / 4 背景 / 5 軌跡 / 6 光 / 7 ボケ）、値は `{ "generation_id": "<id か short_id>" }`
（元絵から下の木に含まれる Generation。保存は id）か `{ "skip": true }` です。違反は 400 で、何も保存しません。

### Generation Timeline

``` text
GET /api/v1/generations/timeline
```

Generation Searchと同じ絞り込みquery（`tag` / `published` / `reference` / `from` /
`to` / `rating` / `bookmark` / `comfy_prompt_id` / `original_filename` / `origin` /
`exclude_rating` / `model` / `phase` / `ids`）を受け取り、条件に合う枚数をJST（UTC+9）の15分枠ごとに新しい順で返します。
`cursor` / `after` / `created_before` / `limit`は使いません。枠のないものは含みません。

``` json
{ "slots": [ { "slot": "2026-10-06T21:45", "count": 12 }, { "slot": "2026-10-06T21:30", "count": 3 } ] }
```

`slot`はJSTの壁時計で表した枠の開始時刻（`YYYY-MM-DDTHH:MM`、分は00 / 15 / 30 / 45）です。
Galleryのタイムライン（[ui-gallery.md](ui-gallery.md#gallery-timeline)）が見出しの枚数とレールの位置に使います。

### Gallery Slot Range

``` text
GET /gallery?partial=1&slot_from=2026-10-06T21:30&slot_to=2026-10-06T21:45
```

Galleryのスケルトンを実カードで置き換えるためのUIルートです（[ui-gallery.md](ui-gallery.md#gallery-timeline)）。
`slot_from`（古い方の枠）から`slot_to`（新しい方の枠）まで、両端を含む枠のキー
（[Generation Timeline](#generation-timeline)の`slot`と同じ形式）に`created_at`が入るGenerationを、
見出しやリンクを付けず`.card`だけのHTMLとして新しい順に返します。`GET /gallery`と同じ絞り込み
（`view` / `bad` / `tip` / `tag` / `rating` / `bookmark` / `published` / `reference` / `model` / `phase`）を受け取り、
`GET /api/v1/generations/timeline`の同じ絞り込みの枚数と一致します。枚数が多くても切り詰めず
全件（上限2000件）を返します。`partial=1`がないとき・`ids`があるときは無視します。`slot_from` / `slot_to`の
どちらかが枠のキーでない（欠けている場合も含む）とき、`slot_from`が`slot_to`より新しいときは400です。
