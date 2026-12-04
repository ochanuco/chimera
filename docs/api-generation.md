# Management API: Generation

Generation の ingest と asset、Generation Context の API です。

## Generation Ingest

``` text
POST /api/v1/jobs/{job_id}/generations
Content-Type: multipart/form-data
```

metadata 例:

``` json
{
  "seed": 123456789,
  "original_filename": "yk-lineT3_00001_.png",
  "comfy_output_index": 0
}
```

画像binaryも同時に送信します。

Management API がR2へ保存し、D1へGenerationを登録します。

同じ `(comfy_job_id, comfy_output_index)` への再送（既存行の replay）は既存行を200で返します。
その Generation の original が保持期間ジョブで既に purge 済み（`original_purged_at` 非
null）なら、replay は original を R2 へ書き戻しません — purge 済みのまま200を返します。

レスポンス例:

``` json
{
  "id": "uuidv7",
  "short_id": "abc123",
  "canonical_url": "https://example/g/abc123",
  "r2_object_key": "generations/uuidv7/original.png"
}
```

ingest 時点では常に `original.png` です。古い Generation には lossless WebP の
`original.webp` を original に持つものがあり（[domain-model.md](domain-model-generation.md#original-の保持)）、
`r2_object_key` の拡張子が `.webp` になります。

## Generation Assets

線画・マスク・分解レイヤー・PSD 等のレイヤーアセットを Generation
に紐付けます（詳細は `domain-model.md` の GenerationAsset 参照）。

### Ingest Asset

``` text
POST /api/v1/generations/{id}/assets
Content-Type: multipart/form-data
```

フィールド:

``` text
metadata  JSON文字列 { "role": "...", "region": "..."? }
file      アセット本体（バイナリ、1ファイル）
```

`content_type` は `file` パートの type を採用しますが、`metadata.content_type`
があればそれで上書きできます。

`region` はキー省略・明示 `null` のどちらも「部位区分のない全体アセット」として受理します。

`(generation_id, role, region)` は一意です。同じ組み合わせへの再投稿は既存行を置換し（id
は変わらず、`content_type` / `size` / `updated_at` を更新して R2 も同じ key
へ上書き）200 を返します。初回投稿は 201 です。

レスポンス例:

``` json
{
  "id": "uuidv7",
  "generation_id": "...",
  "role": "lineart-inked",
  "region": null,
  "content_type": "image/png",
  "size": 123456,
  "url": "https://example/g/abc123/assets/lineart-inked",
  "created_at": "...",
  "updated_at": "..."
}
```

### List Assets

``` text
GET /api/v1/generations/{id}/assets
```

``` json
{
  "assets": [ /* Ingest Asset と同じレスポンス形の配列。role, region順 */ ]
}
```

### Serve Asset

``` text
GET /g/{short_id}/assets/{role}
GET /g/{short_id}/assets/{role}?region={region}
```

`region` 省略時は `''`（全体アセット）を引きます。未知の `role` / `region`
の組み合わせは404です。

## Generation Context

Claude向けの軽量semantic representationです。

``` text
GET /api/v1/generations/{id-or-short-id}/context
```

例:

``` json
{
  "id": "abc123",
  "canonical_url": "https://example/g/abc123",
  "image": {
    "url": "https://example/g/abc123/image"
  },
  "created_at": "...",
  "rating": "good",
  "bookmark": true,
  "tags": ["outfit-good"],
  "summary": "...",
  "semantic": {
    "schema_version": 1,
    "core": {
      "pose": "...",
      "expression": "...",
      "outfit": "...",
      "style": "...",
      "composition": "..."
    },
    "strengths": [],
    "defects": [],
    "attributes": {}
  },
  "request": {
    "id": "...",
    "short_id": "...",
    "kind": "generate",
    "recipe": "yukari",
    "raw_instruction": "...",
    "prompt": "...",
    "negative_prompt": "...",
    "parameters": { "pose": "lounge" },
    "patches": [],
    "preset_versions": [{ "kind": "pose", "name": "lounge", "version": 1 }],
    "git_commit": "...",
    "git_dirty": false,
    "drawn_pose": { "recipe": "yukari", "pose": "lounge", "reference": null }
  },
  "generations": [
    { "id": "...", "short_id": "abc123", "image_width": 832, "image_height": 1216, "comfy_output_index": 0 }
  ],
  "references": [],
  "used_by": []
}
```

`request` はこの Generation が属する Request で、所属が無ければ `null` です。
`kind` は `generate` / `redraw` / `deliver` / `dof` / `lens` / `photo` / `stage` / `trail` / `lighting` / `saturation` / `import` のいずれか（古い行は `repair` / `masked_redraw` / `finalize` もある）、
`parameters` / `patches` / `preset_versions` は未報告なら `null` です。
`prompt` / `negative_prompt` は Request の先頭 Job（`job_index` が最小で graph を持つもの）の
`render_facts` の先頭 sampler から取ります。Job に graph が無ければ `null` です。
`generations` は同じ Request に属する全 Generation（この Generation 自身を含む）で、
`comfy_output_index` 順ではなく作成順です。worker は仕上げ元の
recipe と parameters（`kind` / `base_generation` を含む）と各 Generation の
`short_id` / `image_width` / `image_height` を読みます。

`references` はこのGenerationを素材として使った Request への素材参照（`request_references`）で、
`{ id, target_request_id, purpose, aspect, instruction, created_at }` を返します。`used_by` は同じ行を
`request_id` キーで返す簡易版です（どちらもこのGenerationを素材に使った Request の一覧）。

ComfyUI workflow全文、Git diff、詳細ログなどは返しません。

`GET /api/v1/generations/{id}` はこの内容に `comfy_job`（`graph` / `render_facts`）、
`original_filename`、`siblings`（同じ Request の他の Generation。`generations` から自分自身を除いたもの）、
`refines_generation`（`generations.refines_generation_id`が指す
redraw / deliver（と古い repair / masked_redraw）前のGeneration `{ "id", "short_id", "rating" }`、rawなら
`null`）、`publications`（[Publication](api-labels.md#publication)の一覧、
新しい順）、`pose_reference`（このGenerationが現行の pose 基準 render として pin
されていれば `{ "recipe": "...", "pose": "..." }`、無ければ `null`。
[Pose Reference Pin](api-labels.md#pose-reference-pin)参照）、`judgments`（この Generation が左右どちらかに出た
PairwiseJudgment の一覧、新しい順、無ければ `[]`）を加えたフルの detail です。`judgments` の要素は
`{ "id", "verdict", "winner": "this" | "other" | "tie", "other_generation": { "id", "short_id", "rating" },
"this_was_baseline", "seed", "judged_at", "experiment" }` で、`winner` はこの Generation から見た結果、
`experiment` は Experiment の short_id（Experiment が期限切れで消えていれば `null`）です。ロジックは
`src/lib/generations.ts` の `getGenerationDetail` に一本化されており、MCP
`get_generation` もここを呼ぶ同じ形を返します。

`request.drawn_pose` は `{ "recipe": "...", "pose": "...", "reference": {...} | null }` で、
この Generation の Request が描いた pose（`preset_versions` の pose pin、無ければ
`parameters.pose`）と、その pose の現行の基準 render の pin（[Preset](api-preset.md#preset) の `reference`
と同じ `{ generation_id, short_id, seed }`、pin が無ければ `null`）です。Request が recipe か
pose を持たなければ（graph-mode、redraw / deliver / repair の Request）`drawn_pose` 自体が `null` です。
`pose_reference` が「この Generation 自身が pin か」を答えるのに対し、`drawn_pose` は
「同じ pose の基準はどこか」を答えます。Agent の手順は catalog（`list_catalog`）で pose 名を確かめ、名前のある look は
`plain_render` で pin の seed から再現し、派生は pin の Generation から `derive_request` を
起こす順です（[experiment-agent.md](experiment-agent.md)）。

`comfy_job.prompt_not_reusable` は、render_facts の prompt を generate に流用してはいけない
Generation で `{ "reason": ..., "message": ... }` になり、それ以外は `null` です。所属 Request の
`parameters.kind` から決めます。

  reason            Request の parameters
  ----------------- ---------------------------------------------
  repair            `kind: "repair"`
  masked_redraw     `kind: "masked_redraw"`
  finalize_repair   `kind: "hires-chain"` かつ `repair` を持つ（古い finalize の出力）

どれもマスク領域用に顔・髪・フードのタグを落とした prompt で描いているので、全身の generate
に流すとキャラクターの目や髪の指定が消えます。この Generation から作り直すときは
MCP `derive_request` を使います（raw の起点まで遡って recipe を引き継ぎます）。
