# Generation Request Contract

## Purpose

`request.json` は、brain が解釈した人間の生成意図を worker へ渡す正式な境界です。
brain はこれを `kind = generate` の requests 行の `payload` として chimera に積み、worker
が claim して ComfyUI で実行します（[worker-protocol.md](worker-protocol.md#配置と責務)）。

``` text
brain（Mac の Claude Code / MCP client の Agent / Human）
  ↓ request.json を payload に積む（POST /api/v1/requests、MCP create_request / derive_request）
chimera requests キュー
  ↓ claim
worker（comfy-recipes watch）
  ↓ payload を request.json に書き出し comfy-recipes generate --request に渡す
ComfyUI → chimera へ resolution / Job / Generation を報告・ingest → Discord 通知
```

ExperimentRun の作成時には chimera 自身が同じ形の request.json を組み立てて積みます
（[worker-protocol.md](worker-protocol-resume.md#experimentrun-由来の-generate)）。

語彙の正本は chagama の `validate_request`
（`src/chagama/application/generate.py`）です。chimera が検証するのは封筒の形
（`schema_version = 1`、`request` / `generation` がオブジェクトであること）と、下記の
preset の pin、Run の所属、`generation.patches` の文法（[patches](#patches)）だけで、
それ以外のキーは解釈せず素通しします。

## Envelope

``` json
{
  "schema_version": 1,
  "request": {
    "instruction": "abc123のポーズで9枚生成",
    "count": 9,
    "seeds": null
  },
  "generation": {
    "recipe": "yukari",
    "parameters": { "pose": "lounge", "costume": "default" },
    "presets": null,
    "patches": [
      { "target": "prompt.positive", "op": "append", "value": ", smile", "reason": "表情を笑顔に寄せる" }
    ],
    "graph": null,
    "lint_waiver": null,
    "identity_override": null
  },
  "semantic": { "summary": "lounge の表情を笑顔にした版" },
  "references": [
    {
      "generation_id": "abc123",
      "purpose": "composition",
      "aspect": "pose",
      "instruction": "上半身の姿勢と腕の位置を採用"
    }
  ],
  "refinement": null,
  "story": null,
  "experiment": null
}
```

  キー               必須   内容
  ------------------ ------ ------------------------------------------------------------
  `schema_version`   必須   `1`
  `request`          必須   人間の指示と枚数（[request](#request)）
  `generation`       必須   何をどう描くか（[generation](#generation)）
  `semantic`         必須   各 Generation に書き込む semantic（[semantic](#semantic)）
  `references`       任意   生成材料にした過去 Generation（[references](#references)）
  `refinement`       任意   受理して無視する（[refinement と story](#refinement-と-story)）
  `story`            任意   受理して無視する（[refinement と story](#refinement-と-story)）
  `experiment`       任意   ExperimentRun の実行（[experiment](#experiment)）

`references` / `refinement` / `story` / `experiment` は、キー省略と明示 `null` のどちらも
「該当なし」として受理します。

## request

  キー            型                 内容
  --------------- ------------------ ---------------------------------------------------
  `instruction`   string             人間の元指示。可能な限りそのまま保持する
  `count`         integer >= 1       Job 数
  `seeds`         integer[] / null   seed の明示（[Seeds](#seeds)）

`instruction` は Request の `raw_instruction` になります。

## generation

  キー                  型                 内容
  --------------------- ------------------ ------------------------------------------------
  `recipe`              string             recipe 名。graph モードでも必須
  `parameters`          object             recipe の生成パラメータ。省略時は `{}`
  `presets`             array / null       Preset の版の pin
  `patches`             array / null       request 自身の差分
  `prompt`              string             positive prompt の全文上書き
  `negative_prompt`     string             negative prompt の全文上書き
  `graph`               object / null      ComfyUI graph をそのまま渡す graph モード
  `lint_waiver`         string / null      受領時 lint を飛ばす理由
  `identity_override`   string / null      identity_tags の消失を許す理由
  `canvas_override`     string / null      draft より大きいキャンバスを許す理由（MCP だけが読む）

### parameters

キーは recipe の語彙で、worker は未知のキーを拒否します。注記は `semantic.attributes`
に、実行される差分は `patches` に置きます。graph モード以外では `parameters.pose`
が必須です（`presets` が pose を pin していれば省けます）。

### presets

`[{ "kind": "pose", "name": "lounge", "version": 7 }]` の形で、各要素はちょうど
`kind` / `name` / `version`（integer >= 1）を持ちます。通常は brain が書かず、chimera が
requests 行を作るときに `parameters` の pose / costume / expression から解決して焼き込み
ます。解決の規則、明示したときの `parameters` との一致検証、400 になる条件は
[worker-protocol-payload.md「preset の pin」](worker-protocol-payload.md#preset-の-pin)にあります。

### patches

patch は `{ "target", "op", "reason", ... }` で、`reason` は全 patch で必須です。MCP の
`derive_request` / `create_experiment` は、この 3 キーが欠けた patch を enqueue 前に拒否します。語彙は
[domain-model-experiment.md「ExperimentRun」](domain-model-experiment.md#experimentrun)の overrides と同じもので、
パーツ単位の target `prompt.positive.<part>` は
[worker-protocol-payload.md「prompt のパーツ単位 patch」](worker-protocol-payload.md#prompt-のパーツ単位-patch)
にあります。preset の patches は常にこれより先に適用されます
（[patches の順序](worker-protocol-payload.md#patches-の順序)）。

#### 作成時の文法検査

呼び出し側が渡した patches は、作成時に、その Request の `recipe_ref`（省略時は既定の
`recipe_ref`）で公開された[カタログ](api-preset.md#recipe-catalog)の `patches` ブロックに照らして検査し、
違反があれば 400（MCP は tool error）にします。文法は chagama のものなので chimera は写さず、
次の規則はすべてカタログから読みます。

-   `keys` にないキーは拒否します。
-   `text.targets` の target と、`text.part_target`（`prompt.positive.<part>`）に当てはまる target
    （`<part>` は `.` を含まない名前）は text 型です。op は `text.ops` のキーのどれかで、op ごとに
    `text.ops` が列挙する `value` / `old` はどちらも非空の文字列、列挙されていないほうは持てません。
-   `number` / `string` / `loras` のように target ごとに op を宣言する class は、宣言された op だけを
    受け、`value` を必須にします（省略・null・空文字列・空配列は不可）。
-   どの class にも載っていない target は検査しません（古い worker のカタログは文法が不完全でありえます）。

`constraints` / `values` が示す値の制約、dial の語、part の実在、`old` が本文にあることは検査せず、
worker が決めます。カタログが無い、`patches` ブロックが `keys` と `text.ops` を持たない旧い形式、
patches が省略または空、のいずれかなら何も検査しません。文法があるときは、`generation.patches` が配列で
各要素が `target` / `op` / `reason`（非空文字列）を持つ封筒の規則も同じ場所で検査します。

検査するのは次の入口で呼び出し側が渡した patches だけで、path は 400 の `path: message` の path です。

-   `POST /api/v1/requests`（kind = generate）と MCP `create_request`: `payload.generation.patches`
-   MCP `derive_request`: `patches`。親から引き継ぐ patches は検査しません。
-   MCP `create_experiment`: `arms.N.patches`。Experiment を作る前に全 arm をまとめて検査します。
-   `POST /api/v1/experiments/{id}/runs` と MCP `create_run`: `overrides.patches`

検査は `idempotency_key` の再送の判定より後に行います。受理済みの Request / Run / Experiment の再送は、
その後にカタログが変わっても既存のレコードを返し（同じキーで内容が違えば検査の前に 409）、新しく作る
ときだけ検査します。

リロール・`plain_render`・保存済みの Request / Run・`PATCH /api/v1/experiment-runs/{id}`・
Promotion・resolution の PUT・import は検査しません。

### 併用できない組み合わせ

全文上書きと差分の積み上げは適用順が定義できず、graph モードはそれ自体が仕様の全部なので、
次の組み合わせは worker が拒否します。

  キー                               併用できないもの
  ---------------------------------- ---------------------------------------------------
  `patches`                          `graph`、`prompt` / `negative_prompt`
  `presets`                          `graph`、`prompt` / `negative_prompt`
  `experiment.overrides.patches`     `generation.patches`、`graph`、`prompt` / `negative_prompt`

`presets` と `patches` は併用できます（派生 = 派生元 + 差分）。

### graph

空でない ComfyUI graph（node id → node）です。worker は graph を組み立てず、`seed` を持つ
node の seed と SaveImage の `filename_prefix` だけを書き換えて投入します。`recipe` は
その graph が何かを示す名前として必須です。preset の pin の対象外です。

### lint_waiver と identity_override

どちらも非空文字列の理由で、真偽値ではありません。粒度は request 全体で、省略が既定です。

-   `lint_waiver`: worker の受領時 lint を飛ばし、`result` に理由を残します
    （[受領時 lint](worker-protocol-payload.md#受領時-lint)）。
-   `identity_override`: patch や全文上書きで identity_tags が prompt から消えても描画し、
    Generation の `semantic.attributes` に理由と消えたタグを記録します。無ければその
    request は `failed` です（[identity の上書き](worker-protocol-payload.md#identity-の上書き)）。
-   `canvas_override`: MCP の `create_request`（generate）と `derive_request` は、約 1.4 MP
    を超えるキャンバスを draft（既定キャンバスの縦横比で約 1.3 MP）に揃えます。既定キャンバスは
    pose の `canvas` です。`parameters.framing` を指定した request では、その framing の
    キャンバス（catalog の `framing_canvases`。無い framing は recipe の `canvas`）になります。
    `close` は 1152x1152 で、もともと draft の大きさなので縮めません。既定
    キャンバスや親から引き継いだサイズが大きいときは draft の `render.width` /
    `render.height` patch を末尾に足し、その request 自身が大きいサイズを patch したときは
    受け付けません。bust も含め、どの pose・framing も同じです。理由を書くとそのまま描き、`semantic.attributes.canvas_override` に残します。
    `derive_request` では同名の引数で渡します。`plain_render` と REST API は検査しません。

## semantic

`summary`（非空文字列）が必須です。この request が何を試し、base から何を変えたかを
書きます。形は [Semantic Metadata](domain-model.md#semantic-metadata) で、worker は ingest
した全 Generation にこれを書き込みます。その際 `attributes` に `seed` と `parameters` の
pose / costume などを足し、`patches` があればそれも足します。

## references

0..m 件です。

  キー              必須   内容
  ----------------- ------ -------------------------------------------------
  `generation_id`   必須   参照した Generation（UUID / short_id）
  `purpose`         任意   参照の目的
  `aspect`          任意   参照した側面
  `instruction`     任意   何を採用したか

各要素は Request の素材参照（`request_references`）になります
（[domain-model.md](domain-model.md)）。`purpose = rebuild` は素材参照ではなく、Job の `source_generation_id`（仕上げ元）で表します。

purpose 推奨値:

``` text
composition
reference
rebuild
continuity
```

aspect 推奨値（拡張可能）:

``` text
pose
expression
outfit
style
composition
other
```

Experiment が `base_generation_id` を持つとき、Run 由来の request.json は purpose
`rebuild` の Reference を自動で1件持ちます。brain が組み立てるものではありません
（[experiment-agent.md](experiment-agent.md#base_generation_id)）。

## refinement と story

どちらも値の形を問わず受理し、何も記録しません。再試行の関係と Story は持たず、
仕上げ元は Job の `source_generation_id` で表します。

## experiment

ExperimentRun を実行する request です。通常は Run 作成時に chimera が組み立てます。

``` json
{
  "experiment_id": "...",
  "run_id": "...",
  "overrides": { "patches": [] }
}
```

  キー              必須   内容
  ----------------- ------ ------------------------------------------------------
  `experiment_id`   必須   Experiment
  `run_id`          必須   ExperimentRun
  `overrides`       任意   Run の `overrides` をそのまま（`{}` か `{"patches": [...]}`）

`overrides.patches` は `generation.patches` と同じ語彙で、worker はこれを request の
patches として適用します。

chimera は requests 行を作るとき、Run が存在しなければ 404、Run の Experiment が
`experiment_id` と違えば 400 を返し、通れば行に `run_id` を記録します。Run の結果は
その Request の `run_id` で引きます（[Update Request](worker-protocol-api.md#update-request)）。
Run の代表 Generation は評価後に人間または agent が選ぶもので、worker は設定しません。

## Seeds

通常 brain は seed を決めず、`count` だけを渡します。worker が Job ごとに seed を生成し、
Job に記録します。

再現が必要なときだけ `seeds` で明示します。件数は `count` と一致させます。

``` json
{
  "request": {
    "count": 1,
    "seeds": [123456789]
  }
}
```

Experiment の `base_parameters.seeds` を持つ Run は、この `request.seeds` を全 Run で共有し、
`count` は `seeds` の件数にします（[experiment-agent.md](experiment-agent.md#base_parametersseeds)）。

## Validation Principles

検証は2か所で行います。chimera で落ちたものは requests 行にならず、worker で落ちたものは
requests 行が `failed` になり `error` に理由が残ります。

chimera（requests 行の作成時）:

-   `schema_version` が `1`、`request` / `generation` がオブジェクトであること。
-   `generation.patches` の文法（`recipe_ref` のカタログが文法を公開しているときだけ。[作成時の文法検査](#作成時の文法検査)）。
-   preset の pin の解決（名前が無ければ 400）。
-   `experiment.run_id` があれば Run の存在と `experiment_id` への所属。
-   `idempotency_key` の再送は、`kind` と payload の正規化ハッシュが一致すれば既存行を 200、
    違えば 409（[Create Request](worker-protocol-api.md#create-request)）。pin した版もハッシュに
    入ります。

worker（claim 後、ComfyUI へ行く前）:

-   `semantic.summary` が非空であること。
-   `count >= 1`、`seeds` 指定時は `len(seeds) == count`。
-   `parameters` の語彙、[併用できない組み合わせ](#併用できない組み合わせ)、patch の値の制約・dial の語・part の実在・`old` の有無。
-   preset の受領時 lint と identity_tags の保持。
-   `references` の Generation の存在（worker が resolution を報告するとき chimera が 404 を返す）。

Job の idempotency key は worker が requests 行の `id` から導出するので、同じ
request を再実行しても重複 Job は作られません（[キーの導出](worker-protocol-resume.md#キーの導出)）。
