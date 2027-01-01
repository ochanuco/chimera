# Worker Protocol: payload（generate / redraw / deliver）

generate と redraw / deliver の payload と、preset の移行です。

## generate

`payload` は request.json schema v1 をそのまま包みます（[generation-request.md](generation-request.md)）。

作成時に `payload.request` の欄を検証します。`instruction` は空でない文字列、`count` は 1 以上の整数、
`seeds` を書くなら `count` と同じ長さの整数配列で、外れれば 400 です。worker はこの欄を読んで動くので、
欠けた行を積ませないためです。`generation` の中身は patch の文法以外見ません。

``` json
{
  "kind": "generate",
  "payload": {
    "schema_version": 1,
    "request": { "instruction": "...", "count": 3, "seeds": null },
    "generation": {
      "recipe": "yukari",
      "parameters": { "pose": "lounge" },
      "presets": [{ "kind": "pose", "name": "lounge", "version": 7 }],
      "patches": null,
      "graph": null
    },
    "semantic": { "summary": "..." }
  }
}
```

worker は payload を `request.json` として書き出し `comfy-recipes generate --request`
に渡します。翻訳層はありません。

### preset の pin

chimera は requests 行を作るときに `generation.parameters` の pose / costume /
expression を Preset の版へ解決し、`generation.presets` に焼き込みます
（[domain-model-preset.md](domain-model-preset.md#preset)）。

-   版を明示されなければ、その名前の最新の `active` 版を pin します。
-   `presets` を明示して渡された場合、その pin は版ごと尊重し、pin されていない kind だけを
    `parameters` から解決します。`derive_request` が「一部の kind だけ pin を引き継ぎ、残りは
    呼び出し側の指名」という payload を組むので、明示があったら丸ごと手を引くと残りが pin
    されないまま通ります。
-   名前が presets に無ければ 400（`preset not found: {recipe}/{kind}/{name}`）です。
-   ただしその `recipe` の preset が presets に1件も無ければ、何も pin せずに通します。
    段階 A の import をまだ流していない recipe で generate が止まらないようにするためです。
-   その `recipe` にその kind の行が1件も無ければ、その kind は pin せずに通します。
    import が作るのは pose だけで、costume / expression は catalog に名前の配列でしか
    載らないので（[domain-model-preset.md](domain-model-preset.md#preset)）、`parameters.costume` /
    `parameters.expression` の上書きは pin されずに worker へそのまま渡ります。行が
    1件でもある kind で名前が無いときだけ上の 400 が効きます。
-   `parameters.pose = yukari_persona` は pin せずに通します。[reference_render](worker-protocol-payload-reference.md#reference_render) が積む generate の
    土台で、worker の内部にしか無く、Preset の行もカタログの pose も持たないためです。
    pin が無いのが正しい状態なので、`derive_request` もこの generate からは patch を引き継いで派生できます。
-   `generation.graph` を持つ graph-mode の payload と、`generation.recipe` の無い payload は
    pin の対象外です。

`parameters.pose` は pin 後も残ります。省きません。preset の名前と、その下にある recipe の
pose 名は別の事実だからです。`lounge@1` は `recipe_pose` も `lounge` ですが、そこから
`lounge-relaxed` という名前で昇格した版の `recipe_pose` は `lounge` のままです。
`parameters.pose` が持つのは前者（呼び出し側が指名した preset の名前）で、worker は preset を
解決したあとこれを `recipe_pose` で置き換えてから graph を組みます。

解決済みの preset が `parameters`（`costume` など）を持つときは、worker はそれを
request の `parameters` の下敷きにします。同じキーを request が明示していれば request が
勝ちます。`identity_override` も同様で、request が自分の `generation.identity_override` を
持たないときだけ preset の値を使います。

呼び出し側が `generation.presets` を明示した場合だけ、両者が食い違いえます。その場合は
`parameters` の同じ kind の値と pin の `name` が一致することを chimera が検証し、違えば 400
（`parameters.{kind} does not match the pinned preset`）です。どちらが勝つかを worker に
決めさせません。

pin は request 作成時に一度だけ行います。heartbeat 途絶で queued へ戻って再実行されても
版は動きません。版は `payload_hash` に入るので、版が違えば別の request です。

worker は pin された版を `GET /api/v1/presets/{recipe}/{kind}/{name}/{version}` で引きます。
版は不変なので、一度引いた本文はローカルに永続 cache して構いません。

### patches の順序

preset が patches を持つので、patch の入口は preset と `generation.patches` の2つになります。適用順は preset が常に先で、その後に
`generation.patches` です。この順は派生の意味そのもの
（派生 = 派生元 + α）なので、preset と `generation.patches` の併用は禁止しません。

worker が resolution に記録する `patches` は request 自身の分（α）だけで、preset 側の分は
含みません。preset の分は `preset_versions_json` の版を解決すれば出るので、両方書くと
昇格と派生がそれを二重に取り込みます。

`PUT /requests/{id}/resolution` は `patches` が空でないとき `pose_fingerprint` を必須にします
（無ければ 400）。patches を持つ Request は昇格の材料なので、fingerprint を欠くとその
preset だけ base の drift を検出できなくなります。graph モードの Request はどちらも
持たないので、両方省けば通ります。

`generation.prompt` / `negative_prompt` による全文上書きと preset の併用は、今まで通り
禁止です。全文上書きは patch の積み上げと順序が定義できません。

### 受領時 lint

worker は claim した request の preset を解決した直後に lint をかけます。落ちたら ComfyUI へは
行かず、request を `failed`（error: `preset lint failed: {理由}`）にします。

これは検査の移設ではなく新設です。chagama の CI が守っているのは costume block の
fingerprint（`scripts/costume_check.py`）と pose × costume の prompt / graph の sha256 snapshot
（`tests/test_yukari_contract.py`）で、どちらも checkout の中身に対する検査です。prompt の
矛盾検査（`conflicts()`）が実行時に走るのは `generation.prompt` と `negative_prompt` が両方
明示されたときだけで、`--force` で外せます。受領時 lint は、その checkout 由来の検査が
届かない「chimera から来た preset」に対して、実際に走る prompt を走る直前に見ます。

意図的に矛盾する prompt ペアを組む必要は実在するので、逃げ道を payload 側に持ちます。
`generation.lint_waiver` に理由の文字列を渡すと worker は lint を飛ばし、`result` に理由を
残します。非空文字列であること自体が waiver で、真偽値ではなく理由を要求するのは、patch が
全件 `reason` を要求しているのと同じ理由です。粒度は request 全体で、既定は省略（= lint する）。

### prompt のパーツ単位 patch

recipe が prompt をパーツに分けている場合、catalog の pose は `parts`
（`[{"name": "<part>", "text": "<segment>"}]`、text を順に連結すると pose の positive と
byte 一致）を持ち、recipe は `parts`（パーツ名の並び）と `identity_tags`（髪色・目の色・
サイドロック・髪飾り・カーディガンやフードなどの bare タグ）を持ちます。パーツを持たない
recipe（`yukari`）もあります。catalog の `patches` の語彙には `text.part_target` と
`overrides.identity_override` が載ります。

patch の target `prompt.positive.<part>` はそのパーツの text だけを編集します。op は
`append` / `prepend` / `replace` / `remove` で、他の target と同じです。`prompt.positive`
全体を replace すると identity_tags まで巻き込んで消しやすいので、表情・背景・ポーズだけを
変えるときはパーツ target を使います。古い repair / masked_redraw の Generation の render_facts に
残る prompt は、マスク領域用に顔・髪・フードのタグを落としたものなので、generate の prompt
として流用しません。`GET /api/v1/generations/{id}` はその Generation に
`comfy_job.prompt_not_reusable` を付けます（[api-generation.md](api-generation.md#generation-context)）。

### identity の上書き

patch や `generation.prompt` の上書きの結果 identity_tags が prompt から消える request を、
worker は `failed` にします。`generation.identity_override` に理由の文字列を渡したときだけ
描画し、Generation の `semantic.attributes` に `identity_override`（理由）と
`identity_removed`（消えたタグ）を記録します。`lint_waiver` と同じく真偽値ではなく理由を
要求し、粒度は request 全体です。chimera は `generation` の中身のうち patches の文法だけを
検査するので、どちらのキーも封筒を素通しします。MCP `derive_request` は `identity_override`
引数をこのキーに写し、派生元の値は引き継ぎません。

## finalize

`kind = finalize` は redraw と deliver に分かれる前の種類です。古い行は読み取り専用で残り、一覧・`kind` の絞り込み・表示は動きますが、作成も claim もできません（`requests.kind` に DB の CHECK は無く、kind の検証は API の zod だけが持ちます）。
finalize の出力 Generation は納品済みの絵として扱い、redraw / deliver の入力にはできません。

## redraw

既存 Generation を同じ seed で大きく描き直す worker 実行です。`method` は `"hires"` だけで、出力は絵の Generation 1 枚で、
入力の Generation を `refines_generation_id` で指し、そのまま次の redraw /
deliver の入力にできます。

``` json
{
  "kind": "redraw",
  "payload": {
    "generation_id": "abc123",
    "options": { "method": "hires", "hires": 3072, "denoise": 0.45 }
  }
}
```

`generation_id` は UUID / short_id のどちらでもよく、`options` は必須です。`profile` は受けません。
`method` は `"hires"` で、未知のキーと `canvas` / `light` などほかの method は 400 です。

| options | 型 |
|---|---|
| hires | 64 以上の integer、必須（worker に既定がない。標準 canvas（1024x1640）の長辺を hires にしたときの画素数を元絵の縦横比のまま満たす大きさ。2048 は縦長 1280x2048、正方形 約 1616 四方。ワークベンチは 2048 / 2560 / 3072 を出し、既定は 2048） |
| denoise | null \| number (0, 1]（同 seed の pass の denoise。null か省略は 0.45 で線まで描き直す、0.35 なら構図を保つ） |
| cut | boolean（省略は false。true は描き直しの出力を切り抜く。null は不可） |
| matte | null \| "rmbg3" \| "birefnet"（`cut: true` の切り抜き方。[deliver](#deliver) の `matte` と同じ。`cut` なしは `failed`） |
| white_band | boolean（省略は false。true は `cut: true` の `cutout` に、catalog の `recipes[].deliver.white_band` の細い白フチを付ける。deliver が使い回す `alpha` は変わらない。`cut` なしの true は `failed`） |

chimera が検証するのは型と必須キーだけで、画像に対する妥当性は worker が判定して
`failed` にします。受けられる入力は次のとおりです。

- Anima（recipe `yukari`）の generate の出力だけ。graph の無い import 画像、古い repair / masked_redraw と redraw の出力、すでに hires 済みの graph は `failed`。元の ComfyUI graph に LatentUpscale と同じ seed の KSampler を足すので、prompt・LoRA・seed は graph のままです
- 納品済みの絵（deliver / 古い finalize の出力、`deliver_only` の repair、`hires-chain` の出力）と LayerDiffuse 由来の絵は受けず、Anima 以外の recipe の絵は描き直せません

`cut: true` の出力 Generation には、`alpha`（8 bit グレー PNG）・`depth`・`cut`（json）に加えて
表示用の `cutout`（RGBA PNG。人物以外が透明で、前景色は推定する）が付きます。
original は不透明な絵のままで、deliver の入力はこちらです。
出力は納品ではなく、`is_delivered` は変わりません。この出力への deliver は既存の使い回しの規則（同じ条件なら切り抜き直さない）でこの切り抜きを使うので、
切り抜き済みの描き直しの後の deliver は切り抜きをやり直しません。MCP / API の既定は `cut` なしで、ワークベンチだけが既定で `cut: true` を送ります。

catalog は `recipes[].redraw` に `defaults`（`hires`: `hires_denoise`）を公開し、
chimera の WebUI フォームのプリセットもここから取っています。

## deliver

既存 Generation を切り抜いて飾り、納品の Generation を作る worker 実行です。絵は描き直しません。

``` json
{
  "kind": "deliver",
  "payload": {
    "generation_id": "abc123",
    "profile": { "name": "daily", "version": 3 },
    "options": {
      "stroke_light": "n",
      "backdrop": "dots",
      "outlines": [{ "color": "#ffffff", "width": 0.4 }, { "color": "#7e6988", "width": 1.04 }],
      "saturation": 1
    }
  }
}
```

`generation_id` は UUID / short_id のどちらでもよく、`options` と `profile` は省略できます。
受けるキーは次のとおりで、それ以外は 400 です。省略したキーは worker が base recipe の
既定（catalog の `recipes[].deliver.defaults`）から解決します。

| options | 型 |
|---|---|
| keep_scene | bool（背景・景色を残す） |
| transparent | null \| bool（`true` は背景なしで切り抜いた透過納品の明示形。`false` は `backdrop` が null でも背景を敷く） |
| backdrop | null \| string（catalog `backdrops` の模様名か `#RRGGBB`、または `"random"`（[worker-protocol-payload-finish.md「柄のランダム」](worker-protocol-payload-finish.md#柄のランダム)）。`null` は透過納品、ただし `transparent: false` なら除く。既定 `"dots"`） |
| outline_style | null \| "extruded" \| "stitch" \| "double" \| "flat"（フチのスタイル。`extruded` は細い白を一周させ、外側の色を `stroke_light` の向きの反対側へ押し出し、境目に細い線を引き、先で薄れる影を付ける。影は outline レイヤーに入るので stage は影を足さない。`stitch` は `extruded` の白の上に、外側の色の点線を足す。`double` は白の外に外側の色・白・外側の色の細い線を同じ太さで一周させ、影を付けない。`flat` は `outlines` の行どおりに描く。省略は、`outlines` が無ければ `extruded`、あれば `flat`） |
| shadow_length | null \| 1 \| 1.5 \| 2 \| 3（`extruded` と `stitch` の影の長さ。外側のフチの太さの何倍か。省略または `null` は catalog の `recipes[].deliver.defaults.shadow_length`。`double` / `flat` と一緒に渡すと失敗する） |
| matte | null \| "rmbg3" \| "birefnet"（切り抜き方。`rmbg3` は髪と体のあいだの狭い隙間まで抜くが、白いファーやフリルを落とすことがある。`birefnet` はそれらを残し、狭い隙間は塞がったままになる。省略すると、入力が saturation の出力か切り抜き済みの描き直しならそれと同じ方式、それ以外は catalog の `recipes[].deliver.defaults.matte`） |
| outlines | null \| [{color: "#rrggbb", width}]（フチのリスト、内側から外側へ 0〜6 本。`width` は長辺に対する %で 0 < width <= 5。`flat` 以外は 2 本の色だけを使う。省略または `null` は catalog の `recipes[].deliver.outlines.default`、`[]` はフチも影もなし） |
| stroke_light | null \| "even" \| "n".."nw"（フチを描く光の向き。`"even"`（`null` も同じ）はレシピのフチを一定の太さで描く。`flat` で方位のときは一番外のフチを光源側で細く影側で太くし、落ち影も付ける。既定 `"n"`。`"none"` は 400 で、フチなしは `outlines: []`） |
| see_through | null \| number（1〜5、既定 1。green key の上に描かれた透け衣装越しに背景が透ける量を何倍にするか。合成にだけ効き、保存する `alpha` は変えない） |
| saturation | number（0〜1、既定は catalog の `recipes[].deliver.defaults.saturation`（yukari は 1）。切り抜いた人物の彩度を [saturation](worker-protocol-payload-finish.md#saturation) と同じ曲線で圧縮してからフチを描くので、フチは `outlines` の色そのままになる。0 は圧縮しない。`keep_scene` には効かない。0 より大きいときは納品の `parameters.saturation` に残る。入力が描いた絵の [saturation](worker-protocol-payload-finish.md#saturation) の出力なら、この値は使わずその `strength` で圧縮する） |
| light | null \| `{scene, from?}`（下記） |

`light` は光源です。`scene` は `"sunset"`（夕日）か `"moon"`（月明かり）で必須、`from` は光が来る向き
（8 方位、省略は `"nw"`）です。`light` を省略すると、入力の絵の系譜（`refines_generation_id`）でいちばん近い
method `light` の redraw の `scene` と `from` を引き継ぎ、`stroke_light` を省略した紫縁もその向きに揃います。
`stroke_light` に `light` の `from`（引き継いだものを含む）と違う方位を明示すると `failed` で、
`"even"` / `null` は併用できます。紫縁の陰影を、下地を描き直したときの光の向きに合わせるための規則です。

切り抜きの asset（`alpha`: 8 bit グレー PNG、`depth`、作ったときの条件を書いた `cut`: json）は、入力の
Generation（納品の Generation ではない）に付きます。最初の deliver が作り、次の deliver は `cut` と現在の
条件（`matte` を含む）の一致を確かめて使い回し、違うときは作り直して同じ `(role, region)` を置換します。背景・紫縁・F 値だけを
変えた deliver は切り抜きをやり直しません。worker は asset を `GET /g/{generation uuid}/assets/{role}` で読みます。

deliver は出力の Generation に層の asset を付けます。いずれも出力と同じ寸法の PNG で、
dof が読みます。

| role | 内容 |
|---|---|
| layer-figure | 人物（前景色の推定後）。RGBA、alpha は切り抜き |
| layer-outline | フチと落ち影。RGBA。フチなしで影も無ければ全透明 |
| layer-backdrop | 背景。RGB。透過納品では付けない。`keep_scene` では元の場面 |

出力は納品の Generation 1 枚で、入力の Generation を
`refines_generation_id` で指します。入力にできるのは raw か描き直した絵と、それを入力にした [saturation](worker-protocol-payload-finish.md#saturation) の
出力で、それ以外の納品済みの絵と LayerDiffuse 由来の絵は受けません。saturation の出力を入力にすると、worker はその元の絵を
元の絵の切り抜きの asset で切り抜き、saturation の `strength` で人物を圧縮してからフチを描きます（圧縮は一度だけ。
`keep_scene` は `failed`）。chimera が検証するのは型だけで、組み合わせの妥当性（recipe が route を持つか等）は worker が
判定して `failed` にします。

`recolor` / `skin` / `keep_legwear` / `deliver_size` / `repin` / `stroke_shadow` と、`outlines` の行の `side` / `lean` は廃止したので、deliver の新しい Request に含めると 400 です。
彩度の圧縮をフチの前の段に分けるときは kind [saturation](worker-protocol-payload-finish.md#saturation) を使います。
これらを含む保存済みの payload は読めるままで、保存済みの deliver profile の本文は読むときにこれらのキーを除いて使います
（profile の展開、`promote-profile`、`get_preset`、profile の一覧）。catalog は既定を
`recipes[].deliver.defaults`、フチの既定と上限を `recipes[].deliver.outlines`（`{default: [{color, width}], max_count, max_width}`）、
`stroke_light` の選択肢を `recipes[].deliver.stroke_light`、`outline_style` の選択肢を `recipes[].deliver.outline_style`、`shadow_length` の選択肢を `recipes[].deliver.shadow_length`、フチの色の候補を `recipes[].deliver.outline_colors`（`[{name, label, color}]`）、`matte` の選択肢を `recipes[].deliver.matte`、`white_band` のフチを `recipes[].deliver.white_band`（`{color, width}`）、単色の初期値を
`recipes[].deliver.backdrop_color`（`#RRGGBB`）として公開し、WebUI のフォームのプリセットもここから取っています。
catalog の envelope の `schema_version` は 1・2・3 を受けます（3 は `deliver.dof` を持たず、最上位の `dof` 節を持つ）。

GUI が積む deliver は `backdrop` に加えて、フチの `スタイル` を `outline_style` に積みます。`立体` と `縫い目` なら `光の向き` の方位を
`stroke_light` に、`影の長さ` を `shadow_length` に積み、`二重線` と `平ら` なら `stroke_light: "even"` を積みます。
`outlines` は、フチの色がレシピの既定と違うときだけ、既定の行の一番外の色を替えて積みます。既定の色のときは worker が解決します。`光源` を選んだときだけ `light: {scene, from}` を積みます
（`from` は `光の向き` の値）。`backdrop` は選んだカードの模様名 → その文字列、`透過 PNG` → `null`、`単色` → 入力した
`#RRGGBB` です。

### deliver profile

profile は deliver options をまとめて一発で選ぶための、chimera 自身が持つ kind `deliver` の Preset です
（[domain-model-preset.md](domain-model-preset.md#preset)）。word（上の dial 語彙）が chagama 側で定義されるのに対し、
profile は「どの word / 数値をどう組み合わせるか」という、良かった結果から人間が育てる chimera 側の再利用単位です。

`payload.profile` は `{ name, version? }`。chimera は requests 行を作るときに（`src/lib/presets.ts` の
`applyDeliverProfile`、payload を hash する前）、source Generation の Request が持つ `recipe` でその profile を
解決し（`version` 省略は最新 `active` 版）、`payload.options = { ...profile.options, ...payload.options }`
（`payload.options` の同じキーが勝つ。明示 `null` も含めて勝つ）と展開してから hash・保存します。`profile` 自身も
解決した版で `{ name, version }` に書き換えて保存します。未知の profile 名 / 版は 404 で、queued 行は作られません。
worker が読むのは展開済みの `payload.options` だけで、`payload.profile` は見ません。

body の形は次の通りです。pose/costume/expression の Preset と違い、base への参照も patches も持たない全文上書きです。

``` json
{ "options": { "keep_scene": true, "backdrop": "dots" } }
```

`POST /api/v1/presets/promote-profile`（body `{ generation_id, name, note?, idempotency_key }`）が新しい版を作ります。
`generation_id` は `rating = good` かつ deliver request が産んだ Generation でなければならず、それ以外は 409 です。
body は、その deliver request が queued した時点の `payload.options`（profile 展開後、word はそのまま）を
そのまま複製します。`name` が既存ならその次の版、新しい名前なら version 1 です。既存の版は書き換えません。

## preset の移行

昇格（承認済み Generation → 名前と版の付いた patches）を chagama の PR 無しで
回せるようにするまでの段です。段は独立して merge でき、[worker-protocol.md](worker-protocol.md) の「段階 2 / 3 / 4」
（poll / WorkerHub / ref ごとの worktree）とは別軸なので、字で呼び分けます。

-   段階 A、pose の登録。publish 済み catalog の pose 名を `{ recipe_pose }` の参照として
    presets へ入れます（`POST /api/v1/presets/import`）。同じ `(recipe, kind, name)` が
    既にあれば飛ばすので、何度呼んでも同じ結果です。ただし最新 active 版の根が別の
    recipe pose なら、自名の `{ recipe_pose }` を根にした版を追記して付け替えます（`rerooted`）。本文は持たないので、この時点で
    chagama 側の動作は何も変わりません。
-   段階 B、pin と昇格。chimera が request に版を pin し、worker が pin された preset を
    解決して patches を `generation.patches` の前に畳みます。受領時 lint と
    preset の昇格（`POST /api/v1/presets/promote`）をここで入れ、worker は resolution の報告時に patches と pose レコードの
    fingerprint を送るようになります。
-   段階 D、worker の畳み込み。loop を ComfyUI の custom node pack の thread にします。
    GPU 機の常駐が ComfyUI 一つになり、deploy は custom_nodes の git pull と restart だけに
    なります。chimera 側の契約はここでは変わりません。

段階 D は deploy の作法を変えることを要求します。今 deploy は work を無条件に kill しますが、
ComfyUI の再起動は node pack や imaging が変わった deploy でしか起きません。つまり今は、
deploy で work が死んでも ComfyUI の生成は走り続け、再 claim した worker が state に残った
`comfy_prompt_id` を見て、ComfyUI がまだその prompt を知っていれば再投入せず待ちに戻ります。
走行中の生成が deploy を生き延びるのは、worker が別プロセスだからです。

worker が ComfyUI の thread になるとこれが成立しません。worker の再起動は必ず ComfyUI の
再起動で、走行中の生成はプロセスと一緒に死に、再 claim しても復帰先がありません。

代わりに deploy が drain します。restart の前に worker へ停止を伝え、worker は新しい claim を
止めて走行中の request を描き切ってから抜けます。復帰は失敗からの回復ですが、drain は
失敗を起こしません。今より良くなる方向で、GPU の仕事は 1 枚も捨てません。

drain は稀に起きることではなく毎回起きることです。今 ComfyUI を再起動するのは
`comfy_nodes` / imaging / `delivery_style.py` が変わった deploy だけですが、worker のコードが
ComfyUI のプロセスに import される以上、どこが変わっても再起動しないと反映されません。
段階 D では全 deploy が再起動になり、全 deploy が drain を待ちます。

再起動は選べなくなります。drain は loop を終わらせるので、drain したのに再起動しない
deploy は、箱から worker を消すだけで終わります。今の条件付き再起動は「node pack を
触ったときだけ」という最適化でしたが、段階 D では条件そのものが成立しません。段階 D の
代償は「走行中のレンダーが道連れになる」だけでなく、「再起動するかどうかの判断が deploy
から選択肢として消える」でもあります。

だから drain は安く済む形にします。待つのは走行中の request 1 件だけで、キュー全体ではありません。
新しい claim を止めて、今抱えている 1 件を描き切って抜けます。

drain が待てる時間には上限を置きます。上限を超えたら worker は走行中の request を release
（`PATCH { "status": "queued", "worker_id": ... }`）してから抜け、行は queued に戻って再起動後の
claim で拾われます。ここで失うのはその 1 枚の描き直しだけで、release があるので途絶の 5 分を
待つ必要もありません。上限の値は deploy の運用（生成中に当てるか）で決めるもので、契約には
入れません。

chimera 側の契約はこの段でも変わりません。drain は worker と deploy スクリプトの間の話で、
release は既に段階 D と独立に入っています。

`poses.py` と catalog publish はどの段でも残ります。pose 本文の組み立ては costume に依存
する条件分岐を持っていて、catalog が publish できるのはそれを実行した後の prompt ペア
だけです。それを chimera に保存すると `parameters.costume` の上書きが成立しなくなり、
分岐そのものをデータにすると chimera が prompt の語彙を解釈することになります
（[domain-model-preset.md](domain-model-preset.md#preset)）。catalog は pose 名に加えて recipe ごとの
`parameters` の可否、`patches` の語彙、model、canvas を運ぶ capability document でもあり、
chimera が patch を検証するのにこれが要ります。

リスクと対応:

-   preset が無審査で本番に入る。promote は `rating = good` の Generation からしか作れず、
    Rating は人間しか書けません。PR review より審査は厳しくなります。
-   agent が preset を壊す。promote は非破壊で新しい版を足すだけです。既存の版は残り、
    request 側が版を指名します。
-   base が動いて patches が当たらなくなる。text op は needle 不在で落ちますが、worker の
    claim 直後の probe が resolution を報告する前に落とし、request が `failed` になります。
    `derive_request` は pin の無い Request の patches を引き継がないので、この経路では
    request を積む前に 409 になります。`base_fingerprint` の突き合わせで、使う前に
    気付けるようにします。
-   chimera が落ちると preset を引けない。claim 自体 chimera を要するので、cache が効く窓は
    「claim 済みで preset 未解決の request」だけです。版が不変なので cache は素直に効きます。
