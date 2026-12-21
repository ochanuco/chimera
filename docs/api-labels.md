# Management API: ラベリング

Generation に付けるラベルと記録の API です。

## Semantic Update

``` text
PUT /api/v1/generations/{id}/semantic
```

Claude Codeが画像を解析した結果を保存します。

Management API自身はLLM APIを呼びません。

例:

``` json
{
  "schema_version": 1,
  "summary": "...",
  "core": {
    "pose": "...",
    "expression": "...",
    "outfit": "...",
    "style": "...",
    "composition": "..."
  },
  "strengths": [],
  "defects": [],
  "attributes": {},
  "generated_by": {
    "provider": "anthropic",
    "model": "..."
  }
}
```

## Publication

Generation 1件の1回分の納品（X への投稿）です（[domain-model-generation.md](domain-model-generation.md#publication)）。
1 Generation は複数の Publication を持てます。

``` text
GET    /api/v1/generations/{id}/publications        新しい順の一覧
POST   /api/v1/generations/{id}/publications         {url?, published_at?, idempotency_key?}
PATCH  /api/v1/publications/{id}                      {url?, deleted?}   url のセット/クリア、削除済みの印
DELETE /api/v1/publications/{id}                      204
```

`url` は省略・`null` いずれも「まだ無い」を表し、後から `PATCH` で埋められます。
指定する場合は `https://` で始まる URL である必要があります（それ以外は400）。
`published_at` を省略すると記録した時刻になります。`idempotency_key` を渡すと、
同じキーの再送は新しい行を作らず既存行を200で返します（Request create 等と同じ
[Idempotency](api.md#idempotency) パターン）。

`PATCH` は `url` と `deleted` のどちらか一方以上を受け取り、省略したキーは今の値のまま残します
（どちらも無ければ400）。`deleted` の意味と `published` との関係は
[domain-model-generation.md](domain-model-generation.md#publication) にあります。

`GET /api/v1/generations` に `published=true|false` フィルタがあり、各アイテムに
`published`（少なくとも1件 Publication を持つか）が付きます。`GET
/api/v1/generations/{id}` は `publications` 配列（`GET
.../publications` と同じ形）を持ちます。

`POST .../publications` と MCP `create_publication` のレスポンスには `warning` が付きます。
Generation の安全性判定（[Safety](#safety)）が `block` または `sensitive` のとき
`{verdict, reasons, message}`、それ以外は `null` です。警告があっても記録は拒否されません。

## Safety

X に出せる画像かどうかの判定用スコアです。worker が WD tagger の生スコアを送り、chimera が保存して
閾値を持ちます。判定は読み出し時に保存値から計算するので、閾値を変えれば再採点なしで過去分にも効きます
（閾値は `src/lib/safety.ts`）。

``` text
PUT /api/v1/generations/{id}/safety
{"model": "...", "rating": {"general","sensitive","questionable","explicit"}, "tags": {"<tag>": prob}}
```

`id` は UUID / short_id どちらでも可。再送は上書きで `rated_at` を更新します。形が不正なら400、未知の
Generation は404。レスポンスと `GET /api/v1/generations/{id}`・MCP `get_generation` の `safety` は
`{model, rating, verdict, reasons, rated_at, tags}`、未採点は `null`。一覧（REST `items[]`・MCP
`list_generations`）の `safety` は `tags` を含みません。

判定は先に当たった順です。

| verdict | 条件 |
| --- | --- |
| `block`（出さない） | 露出系タグ（nipples, areolae, pussy, penis, anus, completely_nude, nude, topless, bottomless, breasts_out）のいずれかが 0.15 以上 |
| `sensitive`（センシティブ） | rating.questionable が 0.15 以上、または乳・股間のタグ（cameltoe, crotch, groin, crotch_seam, covered_nipples）のいずれかが 0.35 以上 |
| `caution`（注意） | 尻・下着のタグ（ass, ass_focus, panties, pantyshot, upskirt, spread_legs, bent_over, cleavage）のいずれかが 0.5 以上 |
| `none` | 上記以外 |

## Pose Reference Pin

``` text
POST /api/v1/generations/{id}/pose-reference   {idempotency_key?}
```

GUI の Generation Detail の「基準にする」ボタンが呼ぶ窓口です
（[ui-generation-detail.md](ui-generation-detail.md#generation-detail)、[domain-model-preset.md](domain-model-preset.md#基準-render-の-pin)）。
MCP `set_pose_pin` と違い `recipe` / `pose` を渡しません — この Generation を
`resolveDerivationSource` で raw Generation の Request まで遡り、その `recipe` と drawn pose
（`preset_versions_json` の pose pin、無ければ `parameters_json.pose`）から推測します。
どちらも特定できなければ 409（`cannot infer which pose to pin`）です。

`idempotency_key` を省略するとサーバーが生成します。推測した `recipe`/`pose` が決まった
あとは MCP `set_pose_pin`（[domain-model-preset.md](domain-model-preset.md#基準-render-の-pin)）と
同じ経路・同じ 409 ルール（rating good 必須、patches なし、prompt 非上書き等）を通ります。
`created_by` は `'gui'` 固定です。レスポンスは `set_pose_pin` と同じ形
（`created` / `recipe` / `kind` / `name` / `reference` / `source` / `superseded`）で、
新規作成は 201、idempotency replay は 200 です。

## 絵柄チェック

``` text
POST /api/v1/style-check/{recipe}   {pose?, angle?, framing?}
```

`/check`（[ui-workbench.md](ui-workbench.md#絵柄チェック)）の`pin 済みを全部描き直す`ボタン、各行の`今のコードで描き直す`ボタン、アングル / 画角の行列の
`列を描く` / `描く`ボタンが呼ぶ窓口です。
body は省略でき、`pose` を渡すとそのポーズだけを対象にします。省略時の対象は、公開済みカタログの
`recipe` のポーズとPresetだけに存在するポーズ（`src/lib/style-check.ts` の `listStyleCheckPoseNames`）のうち
pin を持つもの全部です。`derive_request` での pin の再現と同じ中身を作る組み立て
（`buildPlainRenderRequest` → `createRequest`）で `kind = generate` の request を積みます。

`angle` か `framing` を渡すと variant を描きます。pin の seed・recipe 既定のまま、`generation.parameters` を
`{pose, angle}` / `{pose, framing}` にした request です。渡せるのはどちらか 1 つの 1 語だけで、両方を渡すと 400、
語が公開済みカタログの recipe の `angles` / `framings` に無ければ 400 です。`framing` がカタログの pose レコードの
`framing`（その pose 自身の画角）と同じポーズは `skipped: "own_framing"` で、積みません。

`created_by` は `'gui'` 固定、idempotency key は
`style-check:<recipe>:<pose>:<sha256>` です。sha256 は pin の seed・pose の Preset・カタログ上の
pose レコードの `positive` / `negative` / `canvas`・recipe の `model` の canonical JSON で、
variant のときだけそこに `variant`（`{"angle": "<語>"}` / `{"framing": "<語>"}`）を足します。git commit は含みません。
描画内容が同じ間の連打は積み直さず既存行を返します（`created: false`）。
カタログの `PUT` では何も積みません。

``` json
{
  "results": [
    { "pose": "bust", "skipped": null, "created": true, "request_id": "...", "status": "queued" },
    { "pose": "dance", "skipped": "no_pin", "created": null, "request_id": null, "status": null }
  ]
}
```

pin が無いポーズは `skipped: "no_pin"` で、request は積まれません。語彙外の variant 以外は常に 200 を返します
（行ごとの skip/replay はエラーではありません）。

## Tags

対象別endpointを使用します。

``` text
POST   /api/v1/generations/{id}/tags
DELETE /api/v1/generations/{id}/tags/{tag_id}
DELETE /api/v1/generations/{id}/tags/by-name/{name}
```

`by-name` は URL エンコードしたタグ名で外し、付いていなくても 204 を返します。
POST の応答の`generation_id`は、タグを付けた Generation の id です。

タグ`lora:train`（画風 LoRA の学習セット）は generate が産んだ元絵にだけ付きます。
連鎖の途中（redraw・deliver など）の id に POST しても元絵に付き（応答の`generation_id`は元絵の id）、
元絵が generate でない連鎖（import など）への POST は 400 です。
元絵かその子孫（redraw・deliver など）のどれかの rating が good で、元絵の original が消されていない（`original_purged_at`が null）ときだけ付けられ、満たさなければ 400 です。外すのはいつでもできます。
`by-name`で外すときは、指した Generation と、その連鎖の元絵の両方から外します。
一覧（`GET /api/v1/generations`、`list_generations`）の各`items[]`の`lora_train`は、連鎖の元絵の`{id, on, good}`（`good`は元絵か子孫が good か）で、元絵が generate でない連鎖と original が消えた連鎖は、`lora:train`が付いていなければ`null`です。good でない連鎖も`good: false`で返します。
Tag本体はrename/delete可能です。

## Bookmark

``` text
PUT    /api/v1/generations/{id}/bookmark
DELETE /api/v1/generations/{id}/bookmark
```

## Rating

Rating は Generation にのみ付きます。

``` text
PUT /api/v1/generations/{id}/rating
```

``` json
{
  "rating": "good"
}
```
