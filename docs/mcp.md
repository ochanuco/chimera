# MCP

Agent が MCP サーバー（`/mcp`）越しに chimera を操作するための契約です。
Agent は Generation から派生した request を積み、人間の rating を読み、仕上げ（redraw / deliver など）を積み、納品を記録します。
一回の試行の記録は Generation の semantic と人間の rating で、これが永続の証拠です。

各 tool の振る舞いは [mcp-tools.md](mcp-tools.md) にあります。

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
| chimera | Generation / requests 行 / Preset と pin / Publication の正本。MCP は既存ドメインの別インターフェース | ComfyUI workflow の詳細 |
| chagama | recipe、workflow 構築、patch 適用、ComfyUI 実行 | 評価履歴 |
| worker | requests 行を claim し、payload の通りに実行して結果を返すこと | 評価 / 昇格 / ライフサイクル |
| Agent | patch の決定、semantic の記載、次の一手 | Git 書き込み、recipe の変更、履歴の破壊、rating（人間だけが付ける） |

## tool 一覧

読み取り tool は D1 / R2（`get_gpu_status` だけは wol API）を読むだけです。
追記 tool は行を1つ足すだけで、既存の行を削除も上書きもしません（[生やさない操作](#生やさない操作)）。

| tool | 引数 | 種別 | 返すもの |
| --- | --- | --- | --- |
| `create_request` | `kind, payload, recipe_ref?, idempotency_key` | 追記 | requests 行を手組みの payload で積む（`kind` は generate / redraw / deliver / stage / dof / lens / photo / trail / lighting / saturation など。dof / lens / photo / trail / lighting は専用 tool を持たず、ここで積む。finalize / repair / masked_redraw は作れない） |
| `get_request` | `id, include_prompts?` | 読み取り | requests 行1件（payload、done / failed 後は result / error） |
| `list_requests` | `status?, kind?, include_prompts?` | 読み取り | requests 行の一覧（`kind` は `import` も指定できる）。claim はしない |
| `derive_request` | `from_generation_id, instruction, count?, seeds?, parameters?, patches?, replace_patches?, semantic, reference?, identity_override?, idempotency_key, recipe_ref?` | 追記 | 既存 Generation を起点にした generate request を積む |
| `redraw_generation` | `generation_id, options, idempotency_key` | 追記 | redraw request を積む。`options` は `{method: "hires", hires, denoise?, cut?}` で、`hires`（長辺 px、64 以上）が必須 |
| `deliver_generation` | `generation_id, options?, profile?, idempotency_key` | 追記 | deliver request を積む。切り抜いて背景・フチのリスト（`outlines`）などを付ける（絵は変えない） |
| `stage_generation` | `generation_id, photo?, place?, height?, backdrop?, shadow_from?, idempotency_key` | 追記 | stage request を積む。納品の層をぼかさずに写真の中か背景の柄の上へ置く |
| `saturation_generation` | `generation_id, strength?, idempotency_key` | 追記 | saturation request を積む。描いた絵ならフチの前にキャラを切り抜いて彩度を圧縮し、deliver の出力ならキャラとフチ（フチの色も）を圧縮する |
| `list_generations` | `q?, tag?, published?, reference?, rating?, bookmark?, from?, to?, limit?, offset?` | 読み取り | `GET /api/v1/generations` と同じフィルタで Generation を探す |
| `get_generation` | `generation_id, include_prompts?` | 読み取り | `GET /api/v1/generations/{id}` と同じ形（request / siblings / publications / pose_reference / refines_generation / assets 込み） |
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
Generation の削除
rating の書き込み（人間だけが付ける）
recipe への書き込み、chagama のファイル編集
```

## 1ラウンド

``` text
Agent     list_generations で起点を探す → derive_request（semantic.summary 必須）
              ↓ chimera が requests 行を積み、worker が claim して ComfyUI で描く
人間      chimera で見て rating を付ける
Agent     get_generation で rating と semantic を読み、次の derive_request / redraw_generation を積む
          選ばれた絵に deliver_generation、納品したら record_publication
```

次のラウンドへ入る契機は Agent 側が持ちます。
待ち合わせのために chimera 側へ追加するものはありません。
