# Experiment Agent

Agent が MCP サーバー（`/mcp`）越しに chimera を操作するための契約です。
中心になるのは Experiment のサイクルで、Agent はこれを1周ずつ回します。

``` text
Experiment → Run → override 決定 → ComfyUI 生成 → evaluation → decision
```

同じ MCP サーバーは、Experiment を経由しない派生、仕上げ、pose の基準 render の pin、Preset への昇格、Observation と Publication の記録も受け持ちます。

各 tool の振る舞いは [experiment-agent-tools.md](experiment-agent-tools.md) にあります。

## 構成

`/mcp` は stateless な Streamable HTTP の MCP エンドポイントです。
MCP protocol session も専用の Durable Object も持ちません。
認証はアプリ内に実装せず、`/mcp` も Cloudflare Access の内側に置きます。
MCP client は Access の Service Token で接続します。

``` text
MCP client（Agent）──Access Service Token──▶ chimera Worker /mcp
                                                └── D1 / R2

GPU 機
  worker（comfy-recipes watch）──REST + Access Service Token──▶ chimera /api/v1/*
     └── ComfyUI
```

Agent は生成を起動しません。
requests 行を積むところまでを担当し、worker がそれを claim して実行します（[worker-protocol.md](worker-protocol.md)）。
「chimera は ComfyUI へ生成要求を送らない」という不変条件は MCP でも変わりません。

`/api/v1/*` は Python CLI と worker のための入口としてそのまま残ります。
MCP は同じドメインへの別インターフェースで、tool のハンドラは REST routes と同じ `src/lib/*` の関数を呼びます。
クエリも 404 / 409 の guardrail も二重に持たず、`ApiError` のメッセージはそのまま tool error（`isError: true`）の本文になります。

### 責務

| 主体 | 持つもの | 持たないもの |
| --- | --- | --- |
| chimera | Experiment / Run / evaluation / decision / promotion、requests 行、Preset と pin の正本。MCP は既存ドメインの別インターフェース | ComfyUI workflow の詳細 |
| chagama | recipe、workflow 構築、override 適用、ComfyUI 実行 | Experiment の意味論、評価履歴 |
| worker | requests 行を claim し、overrides と parameters の通りに実行して結果を返すこと | evaluation / decision / promotion / ライフサイクル |
| Agent | override の決定、評価、次の一手 | Git 書き込み、recipe の変更、履歴の破壊 |

worker が Run について知るのは機械的な範囲に留めます。
ここを越えると chagama 側に Experiment の意味論が漏れます。

## Experiment と Run の Agent 向けの欄

### base_parameters

Experiment は、検証中ずっと固定する生成条件を持ちます。

``` json
{ "pose": "lounge", "costume": "default", "count": 3 }
```

seed を共有したいときは `count` の代わりに `seeds` を置きます（[base_parameters.seeds](#base_parametersseeds)）。

Run の `overrides.patches` が変える差分、Experiment の `base_parameters` が固定する土台です。
これがないと Run 単体を実行できません。
`overrides` に混ぜると差分という概念が濁るため分けています。

chimera は中身を検証しません。
`base_recipe` と同じく、語彙は chagama のものです。
例外は `seeds` だけです。

### base_parameters.seeds

`base_parameters.seeds` は、0 以上の整数を 1〜16 個並べた配列です。
指定すると、その Experiment の全 Run が同じ seed で描画されます。
Run 作成時に自動起票する request.json は、`request.seeds` にこの配列を入れ、`request.count` を `seeds` の件数にします。
`seeds` は generation.parameters には入りません。
`count` も指定したときは `seeds` の件数と一致させる必要があり、食い違う作成・更新は 400 です。
seed を揃えると、Run 同士で同じ seed の Generation を並べて比べられます。

### base_generation_id

Experiment は、その検証が起点とする Generation を1つ持てます（`base_generation_id`、nullable）。
設定すると、Run 作成時に自動起票される request.json に `references: [{ generation_id, purpose: "rebuild" }]` が乗ります（[generation-request.md](generation-request.md#references)）。
Agent が個々の Run で参照を組み立てる必要はありません。

### evaluation と decision

どちらも Run に付く任意の JSON object で、chimera は形を検証しません。
`set_evaluation` / `set_decision` で上書きでき、`null` でクリアできます。
evaluation の `overall` が文字列なら、`list_experiments` の各 Experiment の `latest_run.evaluation_overall` に出ます。

### 未実行 Run

Run は作られた時点で「まだ実行されていない」状態で、`requests.run_id` がその Run を指す Request が done になった時点で実行済みになります。
この2状態のために別のカラムは持ちません。
実行の待機、実行中、失敗は Run ではなく requests 行の status が表します。

worker の作業キューは requests テーブルです。
Run 作成時に chimera が `kind = generate` の requests 行を自動起票し、worker はそれを claim します（[worker-protocol-resume.md](worker-protocol-resume.md#experimentrun-由来の-generate)）。

``` text
GET /api/v1/experiment-runs?pending=true
```

これは「requests 行が付かなかった Run」（base_recipe の無い Experiment の Run など）を見つけるための読み取りです。
status が active / stabilized の Experiment を横断して、requests 行（status を問わない）を持たない Run を返します。

## tool 一覧

読み取り tool は D1 / R2（`get_gpu_status` だけは wol API）を読むだけです。
追記 tool は行を1つ足すか Run の欄を埋めるだけで、既存の行を削除も上書きもしません（[生やさない操作](#生やさない操作)）。

| tool | 引数 | 種別 | 返すもの |
| --- | --- | --- | --- |
| `list_experiments` | `status?` | 読み取り | Experiment の一覧。各行に base_recipe / base_parameters / base_generation_id / run_count / latest_run |
| `get_experiment` | `id` | 読み取り | `GET /api/v1/experiments/{id}` と同じ形（runs / promotions / tags 込み） |
| `create_experiment` | `name, recipe, parameters?, seeds?, base_generation_id?, description?, arms, idempotency_key` | 追記 | Experiment を1件と、arm ごとの Run を作る。各 Run が requests 行を自動起票する。Experiment の `url` / `compare_url` と、arm ごとの Run id・`request_id`・`request_short_id` を返す |
| `sweep_patch` | `recipe, name, patches, poses?, description?, idempotency_key` | 追記 | 1つの patch 集合を recipe の pin 済みの全 pose に、その pose の pin の seed で当てる。Experiment を1件と pose ごとの Run を作る。Experiment の `url` / `compare_url` / `check_url` と、pose ごとの Run id・`seed`・`request_id`・`request_short_id`、対象から外した pose の `skipped` を返す |
| `create_run` | `experiment_id, overrides, objective?, parent_run_id?, idempotency_key?, variables?` | 追記 | Run を1件作る。自動起票した requests 行の id を `run.request_id` に返す |
| `get_run` | `run_id` | 読み取り | Run、所属 Experiment の要約、結果 Request の Generation 一覧 |
| `attach_generation` | `run_id, generation_id` | 追記 | Run の代表 Generation を記録する |
| `set_evaluation` | `run_id, evaluation` | 追記 | Run の evaluation を書く（`null` でクリア） |
| `set_decision` | `run_id, decision` | 追記 | Run の decision を書く（`null` でクリア） |
| `create_request` | `kind, payload, recipe_ref?, idempotency_key` | 追記 | requests 行を手組みの payload で積む（`kind` は generate / redraw / deliver など。finalize / repair / masked_redraw は作れない） |
| `get_request` | `id, include_prompts?` | 読み取り | requests 行1件（payload、done / failed 後は result / error） |
| `list_requests` | `status?, kind?, run_id?, include_prompts?` | 読み取り | requests 行の一覧（`kind` は `import` も指定できる）。claim はしない |
| `derive_request` | `from_generation_id, instruction, count?, seeds?, parameters?, patches?, replace_patches?, semantic, reference?, identity_override?, idempotency_key, recipe_ref?` | 追記 | 既存 Generation を起点にした generate request を積む |
| `redraw_generation` | `generation_id, options, idempotency_key` | 追記 | redraw request を積む。`options` は `{method: "hires", hires, denoise?, cut?}` で、`hires`（長辺 px、64 以上）が必須 |
| `deliver_generation` | `generation_id, options?, profile?, idempotency_key` | 追記 | deliver request を積む。切り抜いて背景・フチのリスト（`outlines`）などを付ける（絵は変えない） |
| `dof_generation` | `generation_id, focus, f_number?, scope?, viewfinder?, idempotency_key` | 追記 | dof request を積む。納品の絵の層をぼかす |
| `photo_generation` | `generation_id, photo, place?, height?, stand_at?, nearer?, tilt?, focus?, f_number?, bokeh?, idempotency_key` | 追記 | photo request を積む。納品の絵を写真にアクスタとして立て、奥行きでぼかす |
| `stage_generation` | `generation_id, photo?, place?, height?, backdrop?, shadow_from?, idempotency_key` | 追記 | stage request を積む。納品の層をぼかさずに写真の中か背景の柄の上へ置く |
| `saturation_generation` | `generation_id, strength?, idempotency_key` | 追記 | saturation request を積む。描いた絵ならフチの前にキャラを切り抜いて彩度を圧縮し、deliver の出力ならキャラとフチ（フチの色も）を圧縮する |
| `trail_generation` | `generation_id, template?, points?, front?, path?, rule?, width?, color?, head?, head_at_end?, in_frame?, seed?, idempotency_key` | 追記 | trail request を積む。stage の絵に光の軌跡を描き、前の区間はキャラの上、裏の区間は背景に塗る |
| `lighting_generation` | `generation_id, direction?, strength?, idempotency_key` | 追記 | lighting request を積む。stage の絵のキャラとフチを背景の光（露出・色味・向き）に合わせる |
| `lens_generation` | `generation_id, center?, strength?, shape?, radius?, idempotency_key` | 追記 | lens request を積む。納品の絵を魚眼 / 逆魚眼で歪めるか、球面フィルターで円の内側を膨らませる |
| `list_generations` | `q?, tag?, published?, reference?, rating?, bookmark?, from?, to?, limit?, offset?` | 読み取り | `GET /api/v1/generations` と同じフィルタで Generation を探す |
| `get_generation` | `generation_id, include_prompts?` | 読み取り | `GET /api/v1/generations/{id}` と同じ形（request / siblings / publications / judgments / pose_reference / refines_generation / assets 込み） |
| `get_generation_lineage` | `generation_id, depth?` | 読み取り | Request 単位の祖先と子孫。depth 既定 5、上限 10 |
| `get_generation_image` | `short_id, width?, asset?` | 読み取り | 縮小した JPEG 画像。cutout があれば既定でそちら（透過は薄い灰色に敷く）。載らなければ canonical URL |
| `get_reference_image` | `reference, width?` | 読み取り | 参考画像（/references の解析の入力）を縮小した JPEG。判定が none / caution で、上げてから 24 時間以内の done だけ。それ以外は理由だけ |
| `list_catalog` | `recipe_ref?` | 読み取り | 公開済み recipe catalog の要約（既定 `"production"`） |
| `get_catalog_pose` | `recipe, pose, recipe_ref?` | 読み取り | 単一 pose のフルレコードと現行の pin |
| `get_gpu_status` | なし | 読み取り | GPU 機の電源状態（wol API の `GET /status`）。取れなければ `state: null` と `error` |
| `list_presets` | `recipe?, kind?, include_deprecated?` | 読み取り | Preset の名前ごとの最新版（record 本文なし） |
| `get_preset` | `recipe, kind, name, version?` | 読み取り | 解決済みの本文。既定は最新の active 版 |
| `set_pose_reference` | `recipe, pose, generation_id, idempotency_key` | 追記 | 基準 render を `(recipe, pose)` に pin する |
| `plain_render` | `recipe, pose, seed?, idempotency_key?, recipe_ref?` | 追記 | pin（または明示 seed）で recipe 既定の generate request を積む |
| `promote_to_pose` | `generation_id, name, kind?, base_version?, note?, idempotency_key` | 追記 | rating good の Generation を Preset の新しい版にする |
| `promote_to_profile` | `generation_id, name, note?, idempotency_key` | 追記 | rating good の deliver 出力を kind `deliver` の Preset の新しい版にする |
| `list_observations` | `character?, pose?, component?, parameter?, outcome?, q?, limit?` | 読み取り | Observation の一覧。`q` は parameter / value / reason の部分一致 |
| `get_observation` | `id` | 読み取り | Observation 1件 |
| `record_observation` | Observation の欄（`observed_at` を除く） | 追記 | Observation を1件記録する |
| `record_publication` | `generation_id, url?, published_at?, idempotency_key?` | 追記 | Generation の納品を1件記録する |

Generation を取る tool は、`generation_id` に UUID と short_id のどちらも受けます。

手順の順序は initialize 応答の `instructions` で client に伝えます。
正本は `src/mcp.ts` の `MCP_INSTRUCTIONS` で、次の順です。

1. `list_catalog` で pose 名を確かめる。
2. 名前のある look は `plain_render` で再現する。
3. 派生は現行の pin の Generation から `derive_request` で起こす。
4. prompt は `prompt.positive.<part>` 単位で変える。

## client 互換

### tool annotations

読み取り tool には `readOnlyHint: true` を付けます。
MCP client は、readOnlyHint の無い tool を副作用ありとみなし、呼び出しの前に承認を求めたり結果を保留したりすることがあります。
読み取りがそう扱われると、Agent はデータを受け取れず同じ呼び出しを繰り返します。

追記 tool には `destructiveHint: false`、`idempotentHint: true`、`openWorldHint: false` を付け、description の先頭で「追記のみで、削除も上書きも送信もしない」と明示します。
ChatGPT の MCP client は未注釈の書き込み tool を安全性チェックで呼び出し前に落とすため、この注釈と文言が無いと書き込み系が一切通りません。

### outputSchema と structuredContent

すべての tool は `outputSchema` を宣言し、結果を text と `structuredContent` の両方で返します。
ChatGPT の開発者モードは outputSchema の無い tool を「出力スキーマ推奨」として警告し、結果を型の分からない JSON テキストとしてしか扱えません。
text も返すのは、outputSchema を読まない client のためです。

MCP SDK は server 側で `structuredContent` を outputSchema で検証し、合わなければその呼び出しを tool error にします。
schema の正本は各 serializer なので、`src/schemas/mcp-output.ts` はすべて未知のキーを許す loose object にし、深い所（payload / graph / semantic / catalog record）は unknown のまま通します。
ここを厳密に書くと、serializer に欄が1つ増えただけで本番の呼び出しが失敗します。

schema と serializer のずれは、実際に呼ばれるまで表に出ません。
そのため二重に押さえています。
`jsonResult` は第1引数にその tool の outputSchema を取り、data をその schema の推論型でしか受け付けないので、ずれは型検査で出ます。
テストの `mcpToolCall` は返ってきた `structuredContent` を宣言済みの schema で parse するので、実データでのずれはテストで出ます。
どちらも loose object のままなので、欄が増えるぶんには通ります。

`get_generation_image` の `structuredContent` は画像そのものではなく `{short_id, canonical_url, asset, inlined, mime_type, reason, verdict}` で、画像は content の image ブロックで返ります。

### prompt の折り畳み

`get_request` / `list_requests` / `get_generation` は、既定で prompt 本文を長さマーカーに畳んで返します。
畳む対象は、requests の payload では prompt override と prompt patch、`get_generation` では `request` の prompt / negative_prompt / `parameters.prompt_patch` / prompt を対象にする patch と、render_facts の sampler prompt です。
`get_generation` はさらに `comfy_job.graph` を省き、`null` にして `comfy_job.graph_omitted: true` を付けます。

ChatGPT の MCP client は tool 結果にコンテンツ分類器をかけており、一度でも prompt のタグに引っかかると、そのセッションでコネクタごと無効化されるためです。
`include_prompts: true` を渡せば実体をそのまま返します。
REST（`GET /api/v1/generations/{id}` など）はこの折り畳みの影響を受けません。

### 画像サイズ

`get_generation_image` は元画像そのものではなく、Images binding で縮小して JPEG（quality 72）に再エンコードした画像を返します。
`width` は 256〜1024 に丸め、既定は 768 です。
`cut: true` の redraw のように cutout asset（role `cutout`）を持つ Generation は、既定で original（緑背景の絵）ではなく cutout を返します。web UI の主画像と同じ規則です。
透過 PNG は `#f2f2f2` の下地に敷いて JPEG にします。
`asset` に `get_generation` の `assets` にある role（`alpha` / `depth` / `cut` など）を渡すとその画像、`"original"` を渡すと original を返します。その role を持たない Generation はエラーです。`structuredContent.asset` が返した画像を示します。

構図の確認には十分な解像度ですが、ピクセル単位の確認には向きません。

MCP client は tools/call のレスポンスの大きさに上限を設けていることがあり、1 MiB で切る client に合わせています。
生成物の元 PNG（1MB 台）は base64 化するとほぼ必ずこの上限を超え、base64 は 4/3 に膨れるため、inline で返すのは 700 KiB までです。
それを超えるとき、または変換前の画像が Images binding の入力上限（20 MiB）を超えるときは、画像の代わりに canonical URL を返します（`inlined: false`、`reason` に理由）。
変換に失敗したときは、元画像が上限内に収まればそのまま返します。
保持期間ジョブで original を削除した Generation は、1024px の preview から返します。

安全性判定（[api-labels.md「Safety」](api-labels.md#safety)）が `block` の Generation は、画像を返さず canonical URL だけを返します（`inlined: false`、`verdict: "block"`）。
画像ブロックが client の内容分類器に当たると、会話ごとコネクタが止まることがあるためです。
止めるのは画像だけで、`get_generation` などは prompt を含めて通常どおり返します。
`sensitive` 以下と未採点（`verdict: null`）は画像を返します。
解除する引数はありません。

## 生やさない操作

MCP には次の操作を tool として置きません。

``` text
Experiment / Run / Promotion の削除
attach 済みの Generation の付け替え
attach 後の overrides 変更
recipe への書き込み、chagama のファイル編集
```

API 側も同じ操作を 409 / 404 で拒みます。
tool として存在しないことと合わせて、防御が二重になります。

Run の代表 Generation は、その Run 自身の結果 Request に属するものだけを選べます。
結果 Request の無い Run への attach、別 Request の Generation の attach、既に別の Generation が付いた Run への attach は、いずれも 409 です。
REST で Run 作成時に同じ組を渡す経路にも同じ規則が適用されます。

## 1サイクル

``` text
Agent     create_experiment（1つの指示から base_recipe / base_parameters / seeds / arm を作る）
          （続きの周は list_experiments → get_experiment で過去 Run を読み、override を決めて create_run）
              ↓ chimera が Run ごとに requests 行を自動起票
worker    requests 行を claim → request.json → ComfyUI
              ↓ done を PATCH（Run の結果は Request の run_id で引く）
Agent     get_run で生成物を見る
          get_generation_image で画像を確認
          attach_generation で代表を選ぶ
          set_evaluation / set_decision
              ↓ decision を受けて次の create_run
```

次の周へ入る契機は Agent 側が持ちます。
待ち合わせのために chimera 側へ追加するものはありません。

## 扱わないこと

``` text
MCP からの Promotion の作成（REST の POST /api/v1/experiments/{id}/promotions だけ）
chagama への自動 commit / PR 作成
```
