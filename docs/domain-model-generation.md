# Domain Model: Generation

Generation と、それに付くものや他の Generation との関係のモデルです。

## Generation

生成画像そのものの永続単位です。

1 Generation は必ず1 Requestに属します。別の Experiment
で再利用しても、元の Request 所属は変更しません。

`refines_generation_id` は仕上げ元の Generation です。ingest 時に Job の `source_generation_id` から写し、raw の
Generation は NULL です。

`model_family`は`anima` / `il` / `moss`のいずれか、決まらなければ NULL です。ingest 時に決め、
raw の Generation は Job の`render_facts_json`の`checkpoints`（無ければ`graph`から抽出）の全名を
小文字にして、`moss`を含めば`moss`、`anima`を含み`animagine`を含まないものがあれば`anima`、
checkpoint が1つ以上あれば`il`の順で判定します（`src/lib/model-family.ts`）。仕上げ済みの
Generation（`refines_generation_id`あり）は仕上げ元の`model_family`をそのまま引き継ぎます。
Gallery の`model`絞り込みが使います（`unknown`は NULL）。

主な属性:

``` text
id
short_id
request_id
refines_generation_id
model_family
comfy_job_id
seed
original_filename
r2_object_key
rating
bookmark
semantic_schema_version
summary
semantic_json
summary_status
summary_model
summary_updated_at
created_at
original_purged_at
image_width
image_height
image_size
```

Generation は原則物理削除しません。失敗画像も履歴として保持し、Tag /
status 等で扱います。ただし価値の印が無い Generation の original 画像（`r2_object_key` の R2 オブジェクト）と
asset は、一定期間の後に R2 から消します（下記「original の保持」）。

### original の保持

価値の印（rating が good / neutral、bookmark、Publication）が無い Generation の original と asset は、
cron trigger の `scheduled` ハンドラが R2 から消し、`original_purged_at` を記録します（`src/lib/original-purge.ts`、
[ADR-0001](adr/0001-purge-unvalued-originals.md)）。1 tick に 100 件までで、残りは次の tick が拾います。
次のものは消しません。

| 残すもの | 理由 |
|---|---|
| 価値の印がある Generation | 完成品と、残すと決めた絵 |
| 価値の印がある Generation の祖先（`refines_generation_id` を根まで辿った全部） | 印のある絵への dof や、saturation への deliver は、worker が下の絵を読むため |
| kind `import` の Generation | 写真ページとワークベンチの背景が選ぶ写真 |
| 木のどれかが 14 日以内に作られた、木のワークベンチが 14 日以内に触られた、木のどれかを queued / running の Request が読む（`$.generation_id`、`$.options.photo`、`$.references[*].generation_id`、`reroll_of_generation_id`） | 作業中の木 |
| pin（`preset_references` の両列）、Preset の起点、Experiment の base、ExperimentRun、PairwiseJudgment から参照されている Generation | 記録が指す絵 |

消えるのは、印のある絵につながらない枝（試して捨てた下書きや加工）です。

削除済みの Generation（`original_purged_at` が非 NULL）は、行と `preview.webp`（1024px WebP、
[architecture.md](architecture.md)「R2」節参照）だけが残り、そのまま読めます。消す前に preview を用意し、
cutout を持つものは cutout 由来の preview（`preview-cutout.webp`）を `preview.webp` に移してから、
asset の行と R2 オブジェクトを消します。
`GET /g/{short_id}/image` は 410 (`original_purged`) を返し、redraw / deliver の起票は 409 (`original_purged`) で拒否されます（[api.md](api.md)、
[worker-protocol.md](worker-protocol.md)）。GUI は preview を代わりに表示します（[ui.md](ui.md)）。
cutout を持つ Generation の preview は original でなく cutout から作ります（`preview-cutout.webp`。[architecture.md](architecture.md)「R2」）。

ingest が保存する original は `generations/{id}/original.png` です。古い Generation には、
lossless WebP（`generations/{id}/original.webp`）を original に持つものがあります。画素は元の PNG と
同一で、`r2_object_key` と `image_size` がその WebP を指します。original を読む側は PNG と WebP の
両方を受け付けます。

## Publication

Generation 1件の1回分の納品（X への投稿）を表す行です。

```text
Generation 1:N Publication
```

主な属性:

```text
id
generation_id
url
published_at
created_by
deleted
created_at
updated_at
```

1 Generation は複数の Publication を持てます（同じ画像を複数回・複数アカウントに
投稿した場合など）。`url` は任意で、投稿直後は分からないため空のまま記録してよく、
後から埋められます（`PATCH /api/v1/publications/{id}`）。「公開済み」とは、その
Generation が少なくとも1件の Publication を持つことです。

`deleted` は X のポストを後から消したことの印です。消した時刻は持ちません。印の付いた
Publication も「公開済み」の判定と、[original の保持](#original-の保持)の価値の印に数えます。
一度でも投稿したかを表すためです。印は GUI と `PATCH /api/v1/publications/{id}` で付け外しし、
MCP からは読むだけです。

Generation 本体と同じく Publication も物理削除は妥当な操作です（誤登録の取り消し）。
Generation 自体を物理削除しない不変条件とは別物です。

## GenerationAsset

Generation 本体（`r2_object_key` が指す完成画像 = composite）に対して、線画・マスク・分解レイヤー・PSD
等のレイヤーアセットを追加で紐付けます。

``` text
Generation 1:N GenerationAsset
```

主な属性:

``` text
id
generation_id
role
region
r2_object_key
content_type
size
created_at
updated_at
```

`role` はアセットの種類、`region` は体のどの部位かを表す任意区分です。両方とも自由文字列（enum
にしない）ですが、以下を推奨語彙とします。

role:

``` text
composite       完成画像。generations.r2_object_key が正であり、
                GenerationAsset には入れない
lineart-draft
lineart-inked
mask
alpha           ViTMatte の alpha（8 bit グレー PNG）。deliver が元の絵の
                Generation に付け、次の deliver が使い回す
layer
base
shadow
highlight
part
depth
cutout          cut: true の redraw の出力に付く表示用の切り抜き（RGBA PNG、人物以外が透明）。
                original は不透明のまま残る
layer-figure    deliver の出力に付く人物の層（RGBA、alpha は切り抜き）。出力と同じ寸法
layer-outline   deliver の出力に付くフチと落ち影の層（RGBA。何も無ければ全透明）
layer-backdrop  deliver の出力に付く背景の層（RGB。透過納品では付けない）
layer-front     trail の出力（と、それを照らした lighting の出力）に付く、キャラの上に重ねる軌跡の層（RGBA）
cut             alpha / depth をどう作ったかの json（モデル名・revision・
                trimap の幅など）。alpha / depth と一緒に付く
meta
psd
```

region:

``` text
skin
hair
clothes
legs
tights
socks
shoes
face
```

region は自由文字列で、絵ごとに増えて構いません。

`region` が空文字（`''`）のとき「部位区分のない全体アセット」を表します。NULL
は使いません（SQLite の `UNIQUE` は NULL 同士を別値として扱うため、`region`
込みの一意性が壊れます）。API 境界ではキー省略・明示 `null`
のどちらも受理し、いずれも `''` に正規化します。レスポンスでは逆に `''` を
`null` に戻します。

`(generation_id, role, region)` は一意です。同じ組み合わせへの再投稿は新しい行を追加せず、既存行を置換します（最新版のみ保持）。Generation
本体に適用される「物理削除しない」不変条件は GenerationAsset
には適用しません — 置換は明示的な仕様です。

## 素材参照

新しい Request を生成するために、過去 Generation
の何を参照したかを表す強い provenance です（`request_references`）。

``` text
Generation ──▶ Request
```

例:

``` text
G123 -- pose ----\
                  > R200
G456 -- outfit --/
```

主な属性:

``` text
id
source_generation_id
target_request_id
purpose
aspect
instruction
created_at
```

purpose 例:

``` text
composition
reference
continuity
```

aspect は Core semantic と揃えつつ拡張可能です。

``` text
pose
expression
outfit
style
composition
other
```

仕上げ元は素材参照に含めません。`purpose = rebuild` の参照は `request_references` に
写さず、`refines_generation_id` が持ちます。

## 仕上げ元

redraw / deliver / dof / lens / photo / stage / trail / lighting / saturation（と古い repair / masked_redraw / finalize）の出力 Generation は、仕上げた元の Generation を
`generations.refines_generation_id` で直接指します。再試行の関係は持ちません。
素材参照（Generation → Request）とは別の関係で、統合しません。

kind `dof` は deliver の出力（`layer-*` の asset を持つ絵）だけを入力にし、層ごとにぼかして重ねた納品の絵を作ります
（[worker-protocol-payload-finish.md](worker-protocol-payload-finish.md#dof)）。出力は `is_delivered` で、入力を `refines_generation_id` で指します。
kind `lens` は納品の絵（deliver・dof・lens の出力）を魚眼 / 逆魚眼で歪めた納品の絵を作ります
（[worker-protocol-payload-finish.md](worker-protocol-payload-finish.md#lens)）。重ねる順は dof → lens で、lens の出力に dof はかけません。
kind `photo` は層 asset を持つ deliver の出力を、写真の Generation（写真ページで登録した import）の中に板として立て、奥行きで
ぼかした納品の絵を作ります（[worker-protocol-payload-finish.md](worker-protocol-payload-finish.md#photo)）。写真の `depth` asset は写真の Generation に付きます。
kind `saturation` は描いた絵（raw か描き直し）から人物をフチなしの透過で切り抜いて彩度を圧縮した納品の絵を作り、その出力の deliver は
同じ強さの人物にフチを描きます。deliver の出力には、層ごとに彩度を圧縮した同じ層の納品の絵を作ります（[worker-protocol-payload-finish.md](worker-protocol-payload-finish.md#saturation)）。
kind `stage` は deliver か saturation の出力を、ぼかさずに写真の中か背景の柄の上へ置き、kind `trail` は stage の出力に光の軌跡を描き、
kind `lighting` はその層を背景の光に合わせます（[worker-protocol-payload-finish.md](worker-protocol-payload-finish.md#stage)、[trail](worker-protocol-payload-finish.md#trail)）。
trail の出力は、軌跡の裏の区間を塗り込んだ `layer-backdrop` と、キャラの上に重ねる前の区間の `layer-front` を持ちます。いずれの出力も
層 asset を持つ納品の絵で、dof の入力になります。重ねる順は saturation → deliver → stage → trail → lighting → dof → lens です。

## Workbench

ワークベンチは元絵（`refines_generation_id` が NULL の raw Generation）1 枚につき 1 行の `workbenches` 表で、元絵から下の
仕上げ連鎖をフェーズごとに選んだ結果を持ちます。

``` text
id                  TEXT PRIMARY KEY
root_generation_id  TEXT NOT NULL UNIQUE   元絵の Generation（generations.id）
picks_json          TEXT NOT NULL          {"1": {"generation_id": "<id>"} | {"skip": true}, ..., "7": ...}
created_at / updated_at
```

フェーズは 1 描き直し（redraw の hires。古い行の canvas / light と、作れなくなった repair / masked_redraw もここに置く）、2 彩度（描いた絵の saturation）、
3 フチ（deliver）、4 背景（stage）、5 軌跡（trail）、6 光（lighting）、7 ボケ（dof）です。`picks_json` のキーはフェーズ番号で、値は採用した Generation の id か、そのフェーズを飛ばした印です。
採用は木のどこかの Generation を指すだけで、Generation 側には何も書きません。木の取得と保存の API は
[api-generation-search.md](api-generation-search.md#generation-tree) です。

## Tag

Tag 名は自由入力です。ただし UI / Claude とも既存 Tag
の再利用を推奨します。

``` text
tags
- id
- name
- created_at
- updated_at
```

FK 整合性を維持するため、assignment は対象ごとに分けます。

``` text
generation_tags
experiment_tags
```

Tag は rename / delete 可能です。

assignment には可能なら以下を保持します。

``` text
created_by: human | claude
created_at
```

## Rating

MVPでは Generation のみ3段階評価を持ちます。

``` text
bad
neutral
good
```

Tag と Rating は別概念です。

運用基準:

``` text
bad      失敗。破綻しており材料にもならない
neutral  惜しい・判断保留（デフォルト）
good     採用圏
```

4段階以上には拡張しません。「超気に入った」は Bookmark で表現します。
「惜しい」の理由は Rating ではなく Tag（`#pose-good` / `#hand-bad` 等）と
semantic metadata の strengths / defects が担います。Claude は
「neutral + defects の記述」から惜しさの内容を読み取れるため、
Rating は粗いフィルタ軸に徹します。

Rating を付けるのは人間のみです。Claude は人間の Rating と semantic
metadata を読んで改善案を設計する側であり、Rating を書き込みません
（Claude による画像検品は、人間がどうしても判断できない場合の
フォールバックに限ります）。

## Bookmark

Bookmark は「後から素早く呼び出す」ための状態です。

以下すべてに対応します。

``` text
Generation
Experiment
```

Favorite ではなく Bookmark と呼びます。品質評価の段階ではありません。
「超気に入った」Generation は再利用したい Generation と実質同じ集合なので、
Rating を4段階に増やす代わりに Bookmark で表現します。
