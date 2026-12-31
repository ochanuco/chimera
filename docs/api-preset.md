# Management API: Preset と catalog

Preset と、それに関わる記録と catalog の API です。

## Preset

承認済みの Generation から作られる、名前の付いた派生の正本です
（[domain-model-preset.md](domain-model-preset.md#preset)）。base となる pose の本文は chagama
側に残り、Preset が持つのはその pose への参照と patches の列です。版を持ち、履歴が残り、
`recipe_ref` では分けません。

``` text
GET  /api/v1/presets                                    名前ごとの最新版の一覧（record 本文なし）
GET  /api/v1/presets/{recipe}/{kind}/{name}             その名前の全版（record 本文なし）
GET  /api/v1/presets/{recipe}/{kind}/{name}/{version}   解決済みの本文。無ければ404
POST /api/v1/presets/import                             catalog の pose 名を参照として取り込む（冪等）
POST /api/v1/presets/promote                            rating good の Generation から新しい版を足す（pose/costume/expression）
POST /api/v1/presets/promote-profile                    rating good の deliver 結果から新しい deliver プロファイルの版を足す
```

`kind` は `pose` / `costume` / `expression` / `deliver` です。一覧は既定で `status = active` の版だけを
返し、`?include_deprecated=1` で全部返します。`deliver` は他の3つと body の形が違います
（下記）。

解決済みの本文は `base` の連鎖を根まで辿った結果です。`patches` は常に配列で、空でも
キーを省きません。`record` は根の pose への参照で、本文ではありません。参照を本文に解決して patches を畳むのは worker 側の graph compiler で、
`parameters.costume` の上書きはそこで今まで通り効きます。

`reference` は `(recipe, kind, name)` の現行の基準 render の pin
（[domain-model-preset.md](domain-model-preset.md#基準-render-の-pin)）で、一覧・全版・単体のどの読み出しにも
付きます。pin が無ければ `null` です。書き込みは MCP `set_pose_pin`、または
[Pose Reference Pin](api-labels.md#pose-reference-pin)（`POST /api/v1/generations/{id}/pose-reference`、
GUI 用に `recipe`/`pose` を Generation から推測する薄いラッパー）が行います。

``` json
{
  "id": "0199...",
  "recipe": "yukari",
  "kind": "pose",
  "name": "lounge",
  "version": 8,
  "status": "active",
  "source": "promote",
  "source_generation_id": "abc123",
  "base_fingerprint": "sha256:...",
  "note": null,
  "record": { "recipe_pose": "lounge" },
  "patches": [{ "target": "pose", "op": "append", "reason": "...", "value": "..." }],
  "created_at": "...",
  "reference": { "generation_id": "0199...", "short_id": "5gmzy0", "seed": 737373737 }
}
```

`POST /api/v1/presets/promote` の body は次の通りです。`kind` の既定は `pose`。`name` が
既存なら次の版、新しい名前ならその名前の version 1 になります。

``` json
{ "generation_id": "abc123", "name": "lounge", "kind": "pose", "base_version": 7, "note": "...", "idempotency_key": "..." }
```

base になる版は、その Generation を作った generate request が pin していた版です。pin が無い
Generation（段階 B より前のもの）では `base_version` が要ります。どちらも無ければ 409
（`no pinned preset for this generation; pass base_version`）で、chimera は base を推測しません。

起点 Generation の rating が good でなければ 409（`promote requires rating good`）、起点 Request が
recipe を持たない graph-mode なら 409、Request が patches を持たなければ 409
（`promote requires a request with patches`）です。patches と `base_fingerprint` は Request 行から
取ります。既存の版は書き換えません。`idempotency_key` の再送は、既に作られた版をそのまま
200 で返します。

`POST /api/v1/presets/import` は `recipe_catalogs` に publish 済みの catalog の pose 名を
`{ "recipe_pose": "<name>" }` の参照として `source = import` の version 1 で取り込みます
（body は `{ "recipe_ref": "production" }`）。同じ `(recipe, kind, name)` が既にあれば飛ばす
ので、何度呼んでも同じ結果です。ただし既存の最新 active 版の根が別の recipe pose（例: gao の
上の patches として昇格した `anyo`）なら、自名の `{ "recipe_pose": "<name>" }` を根にした版を
追記して付け替え、レスポンスの `rerooted` に載せます（レスポンスは
`{ imported, rerooted, skipped }`）。取り込むのは pose だけで、catalog の `costumes` /
`expressions` は名前の配列でしか publish されておらず、参照にしても何も足しません。移行の段は
[worker-protocol-payload.md](worker-protocol-payload.md#preset-の移行)。

### deliver プロファイル (kind = deliver)

deliver request の `options` をまとめて一発で選ぶための Preset です
（[domain-model-preset.md](domain-model-preset.md#deliver-プロファイル)、
[worker-protocol-payload.md](worker-protocol-payload.md#deliver-profile)）。pose/costume/expression と
違い、`record` は `{ options }` そのもので、`patches` は常に `[]` です。

``` json
{
  "id": "0199...",
  "recipe": "yukari",
  "kind": "deliver",
  "name": "daily",
  "version": 2,
  "status": "active",
  "source": "promote",
  "source_generation_id": "abc123",
  "base_fingerprint": null,
  "note": null,
  "record": { "options": { "keep_scene": true, "backdrop": "dots" } },
  "patches": [],
  "created_at": "..."
}
```

`POST /api/v1/presets/promote-profile` の body:

``` json
{ "generation_id": "abc123", "name": "daily", "note": "...", "idempotency_key": "..." }
```

`generation_id` は `rating = good` かつ、所属 Request が `kind = deliver` である Generation でなければならず、それ以外は409
（`generation is not a deliver-kind result; nothing to promote from`）。body はその
deliver request が queued した時点の `payload.options`（profile 展開後、word はそのまま）を
複製します。`name` が既存なら次の版、新しい名前なら version 1。rating が good でなければ
409（`promote requires rating good`）。既存の版は書き換えません。`idempotency_key` の再送は
既に作られた版をそのまま 200 で返します。

deliver request の payload に `profile: { name, version? }` を渡すと、chimera がその版を
解決して `options` の下敷きにします（明示した `options` の同じキーが勝つ、明示 `null` も
含めて勝つ）。未知の profile は 404 で、queued 行は作りません
（[worker-protocol-payload.md](worker-protocol-payload.md#deliver-profile)）。

## Recipe Catalog

chagama 側の recipe（pose / costume / expression の一覧、patches の語彙、
git 情報）を worker が起動のたびに公開するスナップショットです。recipe_ref
単位で最新の1件だけを持ち（履歴は持ちません）、chimera は `PUT` では語彙を検証も解釈もせず
そのまま保存・返却します。例外は `patches` ブロックで、Request の作成時に patch の
文法検査の正本として読みます（[generation-request.md「作成時の文法検査」](generation-request.md#作成時の文法検査)）。
pose 名に加えて recipe ごとの `parameters` の可否、`patches` の
語彙、model、canvas を運ぶ capability document でもあるため、Preset の導入後も残ります。

``` text
PUT  /api/v1/catalogs/{recipe_ref}   カタログ全体を丸ごと差し替える。200 (要約を返す)
GET  /api/v1/catalogs                公開済みカタログの一覧（各件 prompt 本文なしの要約 + published_at / updated_at）
GET  /api/v1/catalogs/{recipe_ref}   カタログ全体（prompt 本文込み）。無ければ404
```

`recipe_ref` は requests の `recipe_ref` と同じ形式検証（origin のブランチ名相当）を
使います。`PUT` の body は封筒だけを検証します：

``` json
{
  "schema_version": 1,
  "recipes": [{ "name": "...", "poses": [...] }],
  "patches": {},
  "git_commit": "...",
  "git_branch": "...",
  "generated_at": "..."
}
```

`schema_version` は 1・2・3 です。`recipes[].poses` 以外のキー（`costumes` / `expressions` / `parameters` など）は
recipe ごとに自由です。`PUT` のレスポンスと `GET /api/v1/catalogs` の一覧、および
MCP `list_catalog` は pose / costume / expression の名前、recipe が持つ場合は
`parts`（prompt のパーツ名）と `identity_tags`、`parameters`、`patches` の語彙、`dials`、
`deliver`（`defaults` / `outlines` / `stroke_light` / `backdrop_color` / `backdrop_sets`）と `redraw`（method ごとの `defaults`）、最上位の `dof`（`f_number` の範囲と刻み / `scope` の既定 / `viewfinder` / `focus` の説明 / `guide_radius_per_f`）と `lens`（`strength` の範囲と既定 / `center` の既定と説明 / `shape` / sphere の `radius`）と `photo`（各 option の既定と説明）と `stage` / `lighting`（各 option の既定と説明）と `trail`（テンプレート / path・rule・head の値 / `width` の範囲と既定 / `point_range`）、各 recipe の `trail.color`、git
情報だけを返し、prompt 本文は含めません（パーツ単位の patch は
[worker-protocol-payload.md](worker-protocol-payload.md)「prompt のパーツ単位 patch」）。特定の pose の
中身（prompt 込み）が要るときは `GET /api/v1/catalogs/{recipe_ref}` で全体を取るか、
MCP `get_pose` で1件だけ引きます。`get_pose` のレスポンスにも Preset と
同じ形の `reference`（pin が無ければ `null`）が付きます。Agent はまず `list_catalog` で
pose 名を確かめ、名前のある look の再現も派生も、この
`reference` の Generation から `derive_request` を起こします（再現は pin の seed を `seeds` に渡す）。既存の Generation がどの pose を
描いたかとその pin は `get_generation` の `request.drawn_pose`
（[Generation Context](api-generation.md#generation-context)）で分かります。

`dials` は `{ deliver?: {...}, patches?: {...} }` の
形で、deliver の options にある dial-able キーごとの word → number です
（[worker-protocol-payload.md](worker-protocol-payload.md#deliver-profile)）。chimera は語彙も数値も
検証せず、GUI がボタンに出す表示にだけ使います。worker へは number に解決せず word を
そのまま渡し、word の実在確認と number への解決は worker の責務です。

#### 背景の柄

`backdrops` は recipe とは独立なカタログ全体のキーで、背景の柄の一覧です。`night` は夜の柄かどうかで、夜の柄の名前は `<柄>-night`、label は `<label>（夜）` です。
夜の柄は名前で選べます。`"random"` は夜の柄を選ばず、エディタの`ランダム`が夜の柄を選ぶのは`夜`の組を開いているときです。
背景色は recipe ごとに違うので、recipe の `deliver.backdrops`（下の表と同じ形）があれば GUI はその絵の recipe の一覧を使い、
無ければ top-level の `backdrops` に戻ります。

| キー | 値 |
|---|---|
| `name` / `label` / `night` | 柄の名前、表示名、夜の柄かどうか |
| `thumbnail` | `data:image/png;base64,...`（120x192） |
| `set` | `backdrop_sets` の `name`。無くてもよい |
| `paper` | `#rrggbb`。stage の `frame` が `paper` を省略したときに worker が使う紙の色。無くてもよい |
| `previews` | `{portrait, square, landscape}`。それぞれ縦横比 5:8 / 1:1 / 8:5、長辺 640 の `data:image/webp;base64,...`。無くてもよい |

`recipes[].deliver.backdrop_sets` は `[{name, label, lines: [{line, rim}], papers}]`（表示順）で、そのセットの柄と一緒に出す線の色と紙の色の見本です。
`set` / `paper` / `previews` / `backdrop_sets` が無いカタログでは、GUI は柄を 1 つの一覧で出し、プレビューはサムネイルを敷き詰め、紙は `stage.frame.paper`（無ければ白）で出します。

`PUT` は `recipes[].deliver.backdrops` と top-level の `backdrops` の `thumbnail` と `previews` を R2 の `catalog-images/<sha256>.<png|webp>` に移し、
D1 の行には `r2:<key>` の参照だけを残します（D1 の行は 2MB まで）。同じ画像は 1 つの object になります。
形式の違う画像、壊れた base64、data URI でない値（参照や URL を含む）は、何も書かずに 400 です。
置く順は R2 が先、D1 が後です。同じ `recipe_ref` の直前の行が参照している object は置き直しません。
行を書いた後、直前の行が参照していてどのカタログも参照しなくなった object を消します（消せなくても `PUT` は成功します）。

`PUT` のレスポンス・`GET /api/v1/catalogs` の一覧・MCP `list_catalog` は、top-level と各 recipe の `deliver.backdrops` を
`name` / `label` / `night` と、公開されていれば `set` / `paper` の配列に要約し、画像も参照も含めません（柄が無いカタログでは `backdrops` 自体を省略します）。
`GET /api/v1/catalogs/{recipe_ref}` は全体を返し、R2 に移した画像の欄は下の配信ルートの URL になります。

``` text
GET /api/v1/catalogs/{recipe_ref}/backdrops/{name}.png[?recipe=<recipe>]
GET /api/v1/catalogs/{recipe_ref}/backdrops/{name}/{portrait|square|landscape}.webp[?recipe=<recipe>]
```

`name` はカタログの `backdrops[].name` です。`recipe` を付けるとその recipe の `deliver.backdrops` から引き（無ければ top-level）、
recipe 間で同じ名前でも別の画像を返します。catalog・name・画像のどれかが無ければ 404 です。
どちらも `Cache-Control: public, max-age=31536000, immutable` で返し、GUI は `?v=<catalog の updated_at>` を付けて、republish のたびに URL を変えます。
