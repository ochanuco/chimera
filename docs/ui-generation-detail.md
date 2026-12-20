# UI: Generation Detail

1 枚の Generation の詳細画面です。

## Generation Detail

幅1100px以上では、左のペインに絵だけを最大の大きさで出し、右に幅440pxの列を置いて操作と情報を縦に並べます。
右の列は単独でスクロールし、ページ全体はスクロールしません。それ未満の幅では、絵を最上部に出し、その下に右の列の中身を同じ順に続けます。

``` text
[ IMAGE ] | 913sg9 ⧉                          11/25 12:01
[ IMAGE ] | 元 o3b450 ⧉   元絵 hbcc45 ⧉               元と比べる
[ IMAGE ] | [ ワークベンチで開く ] [リロール] [⋯]
[ IMAGE ] | [ bad | neutral | good ]          [🔖]
[ IMAGE ] | 描画    58 秒（待ち 12 秒）
[ IMAGE ] | モデル  hassaku-il-v22
[ IMAGE ] | 安全度  問題なし / 4 区分の細い帯
[ IMAGE ] | 検出    purple_hair 96  pantyhose 95 …
[ IMAGE ] | 公開    [投稿 URL] [記録] / 記録済みの URL
[ IMAGE ] | タグ    #portfolio × / [add tag] [+]
[ IMAGE ] | 判定 (N)
[ IMAGE ] | 同じ指示の 4 枚            [4 枚を並べて比べる]
[ IMAGE ] | ▢ ▢ ▢ ▢
[ IMAGE ] | ▸ prompt と指示文
[ IMAGE ] | ▸ 系譜
[ IMAGE ] | ▸ 記録
```

ページの`<title>`は`<short_id> · 詳細`です。この画面はワークベンチとリロールの見出しでは`詳細`と呼びます。

### 絵

cutout asset（描き直しの`cut: true`が付ける透明の切り抜き）を持つGenerationは、原寸の`GET /g/{short_id}/assets/cutout`を市松の上に出します。
originalがpurge済み（[domain-model-generation.md](domain-model-generation.md#original-の保持)）のGenerationは`GET /g/{short_id}/preview`（1024pxのpreview）を出します。

絵の下には小さな`--text-dim`の1行（画像meta欄）だけを置き、次を` · `でつなぎます。

-   画像の寸法とサイズ（`896×1440 · 76.7 KB`）
-   cutoutを出しているとき`切り抜き表示 · 元画像（緑背景）`（`元画像`は`/g/{short_id}/image`へのリンク。originalがpurge済みなら出しません）
-   purge済みのとき`原寸は破棄済み（preview のみ）`

### 見出しと系譜

1行目はshort_id（等幅、17px）とコピーボタン、右端に作成日時（JSTの`MM/DD HH:mm`）です。
その下の行に、このGenerationがredraw / deliver / repair / masked_redrawで書き換えた元のGenerationがあれば
`元 <short_id>`を、連鎖の起点の元絵が元と違えば`元絵 <short_id>`を並べます。short_idは`/g/{short_id}`へのリンクで、
それぞれにコピーボタンが付きます（`GET /api/v1/generations/{id}`の`refines_generation` / `root_generation`）。rawのGenerationには出しません。
`元`があるときは行の右端に`元と比べる`（12pxの本文の色のリンク）を置き、`/compare?ids=<元のshort_id>,<このshort_id>`を開きます。

### 操作

Generation Detailには生成要求を積む編集欄（描き直し・Repair・納品・ボケ）はありません。編集は[ワークベンチ](ui-workbench.md#workbench)で行います。
操作の行は、主ボタン`ワークベンチで開く`（`/work/{short_id}`、残りの幅をすべて使う）、副ボタン`リロール`（`/reroll/{short_id}`）、
`⋯`のアイコンボタンの順です。`リロール`は仕上げ済みの Generation か、recipe を持つ generate から作られた Generation にだけ出ます
（import など振り直せない元絵には出しません）。[枠](ui-workbench.md#枠)へはワークベンチの背景フェーズから入ります。

`⋯`はポップオーバー（`<details>`、外側のクリックか Escape で閉じる、`initPopoverClose`）で、基準の1項目を持ちます。
このGenerationがposeの基準 renderとしてpinされていれば`基準 <pose名>`を、されていなければ`基準にする`ボタンを出します。
ボタンは`POST /api/v1/generations/{id}/pose-reference`（[api-labels.md](api-labels.md#pose-reference-pin)）でpinし、その場で表示を`基準 <pose名>`に書き換えます。
recipe / poseはサーバーがGenerationの属するRequestから推測し、rating goodでないGenerationなどは拒否されます（[domain-model-preset.md](domain-model-preset.md#基準-render-の-pin)）。

その下の行は評価（bad / neutral / good を 1 つにつないだ部品、残りの幅）、`学習候補`ボタンと、タグ`lora:train`が付いた Generation の総数、ブックマークのアイコンボタンを並べます。
ブックマークは線の図形で、済みは塗りです。総数は`GET /api/v1/generations?tag=lora:train&limit=1`の`total`です。

`学習候補`は画風 LoRA の学習セットに入れる印で、付け外しの対象は表示中の Generation ではなく、その仕上げ連鎖の元絵（generate が産んだ raw render）です。
redraw・deliver・stage などのどの Generation で押しても、`data-id`が指す元絵に付き、押下の状態も元絵のタグから決まります。
元絵が generate でない連鎖（import など）にはボタンを出しません。
押すと元絵に`lora:train`を付け（`POST /api/v1/generations/{id}/tags`、`created_by: human`）、付いているときに押すと外します
（`DELETE /api/v1/generations/{id}/tags/by-name/lora%3Atrain`、[api-labels.md](api-labels.md#tags)）。
成功したあとに、同じ元絵を指すボタンすべての押下の状態と総数を書き換えます（ブックマークと同じく楽観更新はしません）。下のタグの行の表示は、ページを開き直すまで変わりません。

学習候補を出す連鎖には、その下に学習の行（`.gd-train-go`）を出します。左から、最後に終わった学習との差（`+増えた −外れた`、終わった学習が無ければ空）、方式の select（差分 / 一から）、epochs、`学習`ボタンです。
方式の既定は`GET /api/v1/trains/plan`の`default_mode`（親が無ければ差分は選べない）で、方式を変えると epochs がその方式の既定に戻ります。`学習`は確認のあと`POST /api/v1/trains`を打ち、押した後は`積んだ`に変わります。
学習候補を付け外すと、差と既定を`GET /api/v1/trains/plan`で引き直します。学習セットが 0 枚のとき、または同じ系列の train が queued か running のときは`学習`が押せません。後者では差の隣に待っている版の名前を出します。

### 見出しと値の表

続く表は、上から次の行です。値が無い行は出しません。

-   `描画`: このGenerationのComfyUI Jobの実行時間（`prompt_timings`の`execution_end_at - execution_start_at`。[worker-protocol-api.md](worker-protocol-api.md#timings)）。計測行が無ければ、終わった（done / failed）Requestの`finished_at - claimed_at`で代えます。
    どちらも無い（importなど）ときは行を出しません。後ろに`（待ち …）`として、Requestが積まれてから worker が取るまで
    （`claimed_at - created_at`）を添えます。書式は`42 秒` / `3 分 12 秒` / `1 時間 5 分`です。描画時間は Detail のページだけが引き、
    `GET /api/v1/generations/{id}`には載せません。
-   `モデル`: render_factsのcheckpoint名（複数なら` + `でつなぐ）。
-   `安全度`: [Safety](api-labels.md#safety)の判定。未採点は`未採点`だけです。
-   `検出`: 判定に使ったタガーのタグ。
-   `公開`: [Publication](domain-model-generation.md#publication)の記録。
-   `タグ`: 付与済みタグと追加フォーム。

#### 安全度と検出

`安全度`は、1行目に判定（`none`は`問題なし`、それ以外は`出さない`（赤塗り）・`センシティブ`（赤）・`注意`（黄）のピル）を出し、
`none`以外は判定の理由の1行を続けます。`block`は露出タグと`15%`、`sensitive`は`かなり際どい`の値や乳・股間のタグ（`15%`以上／`35%`以上）、
`caution`は尻・下着のタグ（`50%`以上）を値の大きい順に並べ、閾値を添えます。

その下に4区分（全年齢・少し際どい・かなり際どい・成人向け）を1区分1行で、区分名・高さ6pxの帯・%の順に並べます。
帯に色を付けるのは`かなり際どい`と`成人向け`だけで、全年齢と少し際どいは無彩色です。いちばん値の大きい区分は区分名と%を本文の色にします。
`かなり際どい`の帯には`15%`の位置に縦線の目盛りを置き、%の後ろに`/ 15%`を添えます。値が`15%`以上のとき、その行の文字が赤になります。

`検出`は保存されているタグを`名前 確率`（確率は整数の%）の小さなチップで、折り返して並べます。
`TAG_X_RISK`のタグを先に、露出・乳股間・尻下着・X で効きにくいの順、同じ区分内は確率順に並べ、残りのタグを確率順に続けます。
出すのは先頭の12件（`TAG_X_RISK`のタグが12件を超えるときはそのすべて）までで、残りは末尾の`ほか n 件`を押すとその場に広がります。
タガーは1枚に80件前後のタグを返すので、すべて並べると`公開`と`タグ`が画面の下へ押し出されるためです。
`TAG_X_RISK`のタグは、枠を露出と乳・股間が濃赤、尻・下着が赤にし、50%以上を太字にします。区分は X での見え方の経験則です。

%は小数1桁で、0.1%未満は`0%`です。同じピルをGalleryなどのサムネイル左上のバッジの下の段（`公開済み`の隣）にも出します。
採点済みのカードはサムネイル下端に4区分の3px帯を重ね、判定が`none`のカードにはホバー時だけ`際 93.1%`（`少し際どい`の値）を右下に出します
（`hover: none`の端末では常時表示）。Galleryの新着カードは
判定の保存後に`safety`メッセージで差し替わり、ピルと帯がリロードなしで現れます（[新着](ui-gallery.md#新着)）。判定が`block`のGenerationで
`記録`を押すと確認ダイアログを出し、`sensitive`では記録後にXのセンシティブ設定を付ける注意を出します。

#### 公開

`公開`は、先頭に`投稿 URL`のテキスト入力（空でも記録できる）と`記録`ボタンの追加フォームを置きます。その下には、
記録が1件以上あれば送信アイコン付きの`公開済み（N）`を出し、無ければ`未公開`を出します。記録済みのPublicationは
新しい順にすべて、1件1行で並べます。各行に置くものは次のとおりです。

-   日時`MM-DD HH:mm`（`--text-dim`）
-   URL（あればリンク、無ければ`URL なし`と埋め込み用のURL入力欄。長いURLは折り返す）
-   `削除済みにする`ボタン（[`deleted`](domain-model-generation.md#publication)の印を付ける。付いた行はURLに取り消し線を引いて`削除済み`のラベルを出し、ボタンは`戻す`に変わる）
-   `×`ボタン（誤って記録した行そのものを消す）

追加・URL入力・印の切り替え・削除のいずれも`/api/v1/generations/{id}/publications`・`/api/v1/publications/{id}`をfetchし、
リロードなしで行を書き換えます。

#### タグ追加

`タグ`の行には付与済みタグのチップ（各チップに`×`削除ボタン）とタグ追加フォームを置きます。
フォームは自由入力のテキスト欄で、入力のたびに`GET /api/v1/tags?q=`（前方一致）を引き、既存タグ名を`<datalist>`の候補として出します。未登録の名前を送ればそのタグを
作って付与します。追加・削除ともリロードせずチップを書き換えます。

### 判定

表の下に、このGenerationが[PairwiseJudgment](domain-model.md)の左右どちらかに出ているときだけ`判定 (N)`
を開いた`<details>`で出します。1判定1行で、この絵から見た結果（`勝ち` / `負け` / `引き分け`）、相手の
short_id（`/g/`へのリンク、rating付き）、seed、基準側だったときの`基準側`、判定日、Experimentが
残っていれば`実験`リンクを並べます。

### 同じ指示の N 枚

同じRequestに属する他のGeneration（`GET /api/v1/generations/{id}` の `siblings`）があるとき、右の列の下寄せで
`同じ指示の N 枚`（Nは表示中の1枚を含む）とサムネイル（`/g/{short_id}/preview`）の帯を出します。並びは作られた順で、どれを開いても同じです。
表示中の1枚は白い輪で囲み、リンクにしません。ほかは各`/g/{short_id}`へのリンクで、titleに出力のindex（`output N`）を出します。
見出しの右端に`N 枚を並べて比べる`（高さ28px・線の小さなボタン、`pointer: coarse`では操作の高さ）を置き、帯と同じ順のshort_idで
`/compare?ids=`を開きます。Compareの上限を超えるときは先頭の9枚を渡し、ラベルの枚数も9にします。

### 折りたたみ

最後に、既定で畳んだ3つの`<details>`を置きます。

-   `prompt と指示文`: Requestの指示文（`raw_instruction`、あれば）と、[Workflow](#workflow)
-   `系譜`: `親 (N)`・`子 (N)`・`兄弟 (N)`の FamilyCard の帯
-   `記録`: `仕上げの解決値`（あれば）、`要約`、`Semantic`（Raw JSONは畳む）、`ComfyUI Job`、`Git`、[Requests](#requests)（畳む）

#### 仕上げの解決値

`仕上げの解決値`は、このGenerationを産んだrequestの結果が`resolved_options`を持つとき
だけ出します。workerが解決した値（resolved）を1項目1行の表にし（`dof`はF値・ピント位置・ボケの範囲・
ファインダーの行に分け、`stroke_light`・`light`・`backdrop`はDeliverフォームと同じ語で、redrawの`method`・`scene`・`from`・`keep_regions`も表示（古いcanvas / lightの行を含む）。古いfinalizeの行もそのまま読めます）、
要求した`options`（requested）とresolvedの生JSONは既定で畳んだ`Raw JSON`に入れます。

#### 系譜

親・子・兄弟は、FamilyCard（サムネイル + タイプバッジ + short_id + 補足テキストの横並びカード、
`family-strip`）で表示します。関係は 素材参照（Generation → Request、`request_references`）と
仕上げ元（Generation → Generation、`generations.refines_generation_id`）の2種に分離されたまま
（CLAUDE.md の不変条件）で、画面上は用途別ではなく「親・子・兄弟」の3つにまとめます。
カードのリンク先は相手の `/g/{short_id}` です。Requestを相手にする関係は、そのRequestの最初のGeneration
（Jobのindex、出力のindexの昇順で先頭）を代表にし、カードに「via request」という補足を添えて、
Generation自身の関係と区別します。まだGenerationを持たないRequest（queued / running）はカードにしません。

-   親: ①このGenerationが属するRequestの素材（バッジ `Reference`、素材のGenerationカードに purpose/aspectを表示）②このGenerationが仕上げた元のGeneration（`refines_generation_id`、バッジ`Refinement`、Generationカード） ③このGenerationが属するRequestの結果にあたるRunの親Run（`parent_run_id`が指すRun）の結果Request（バッジ `Experiment`、`run #親 → run #自分`を表示、「via request」）
-   子: ①このGenerationを素材に使ったRequest（バッジ `Reference`、Requestの代表Generationカード。purpose/aspectを表示、「via request」） ②このGenerationを仕上げ元とするGeneration（バッジ `Refinement`、Generationカード） ③このGenerationが属するRequestの結果にあたるRunを`parent_run_id`とする子Runの結果Request（バッジ `Experiment`、`run #自分 → run #子`を表示、「via request」）
-   兄弟: 同じExperimentの他Run（親・子を除く、結果Requestを持つRunのみ）の結果Request
    （バッジ `Experiment`、「via request」）

`Experiment` バッジのカードは素材参照・仕上げ元のどちらでもない、ExperimentRun（`parent_run_id` /
`run_index`）から読み取り時に導出するだけの表示専用の軸です（CLAUDE.mdの2種統合禁止の対象外で、行を
作りません）。Reference / Refinement / Experiment はそれぞれ青・橙・紫の固定配色です。

#### Workflow

Workflowは`prompt と指示文`の中にあります。このGenerationの
ComfyJobから抽出したrender_facts（[domain-model-request.md](domain-model-request.md#comfyjob)参照）
を使い、`/g/{short_id}` だけを見て（ほぼ）同じワークフローを再現できるだけの
情報を読みやすいレイアウトで並べます:

``` text
Model       hassaku-il-v22
LoRA        sketch-worthyhuman.safetensors @0.8 (clip 0.6)
ControlNet  openpose.safetensors @0.7 · 0–0.8
Pass 1 · node 3
  832×1664 · empty latent
  dpmpp_2m / karras · 30 steps · cfg 5 · denoise 1 · seed 1234
  positive   [chip chip chip]
  negative   [chip chip]
Pass 2 · node 12 · continues pass 1
  image upscale lanczos → 1248×1824
  dpmpp_2m / karras · 20 steps · cfg 4 · denoise 0.45 · seed 1234
  positive   same as pass 1 (または差分チップ)
  negative   同上
Output      filename_prefix
Raw graph   （折りたたみ、生JSON）
```

`Model`行はcheckpointを`  +  `区切りで結合したもの（chain_passのように複数
checkpointを経由するグラフでは複数件）に続けて、clip/vaeがあればdimな行
（`clip: … · vae: …`）を添えます。`LoRA` / `ControlNet`行はrender_facts
の各要素を1行ずつ（無ければ表示しない）。

`Pass n`は`render_facts.samplers`の並び順（node id順）で、見出しに`node
<id>`を添えます。あるpassのlatentの`from_node_id`が別のpassのsamplerの
node idと一致する場合、「continues pass k」を見出しに追加します。latentの
行はkindに応じて「WxH · empty latent」「image upscale <method> → WxH」
「latent upscale <method> → WxH」「×<scale_by> (<method>)」のいずれかです。
positive/negativeは`PromptChips`コンポーネントで表示します。pass 2以降の行は直前のpassのプロンプトに対する
トークン差分（追加=緑枠、weight変化=黄枠バッジ、削除=取り消し線の別行）を表示し、
trim後に完全に同じ場合は「same as pass N」とだけ表示します。

graphが無い（未抽出）場合は `(no graph)` とだけ表示したうえで、Requestの
`prompt` / `negative_prompt` をpositive/negativeのチップとして、seedは
ComfyJobの`seed`列を表示するフォールバックにします。graphがあり、かつ
Requestの`prompt`（trim後）がpass 1のpositiveと異なる場合は、dimな
「request prompt differs」行と、折りたたみ`Request prompt`（Requestの
promptをpass 1のpositiveに対して差分表示したチップ）を追加します。

`Output`行は最初の（node id順）`SaveImage`の`filename_prefix`です。
末尾の折りたたみ`Raw graph`にはComfyJobの`graph`をそのままJSON整形して表示します。

#### フチのリスト

ワークベンチの納品フェーズの編集欄（`OutlineEditor`）です。`形`の`立体`（`outline_style: "extruded"`）と`平ら`（`"flat"`）を選び、
`立体`のときだけ`光の向き`（8方向のコンパス、向きが`stroke_light`）を出します。フチの色と太さはレシピの既定で、ここでは変えません。
初期値はcatalogの`deliver.defaults.outline_style`と`deliver.defaults.stroke_light`（向きのときだけ。それ以外は`n`）で、`既定に戻す`でそこへ戻します。

#### Requests

このGenerationを対象にした最新のrequest（すべての種類）を最大5件、新しい順に`<kind> status · created_at`の行として出します。
kindは`描き直し` / `納品` / `ボケ` / `repair` / `masked redraw`（古い行は`finalize`）で、`done`なら結果Generationへのリンク、
`failed`ならその`error`、worker が書いた`resolved_options`があればその要約を添えます。

各行は`data-request-id` / `data-request-status`を持ち、`/api/v1/requests/ws`
（段階3 WorkerHub、[worker-protocol-hub.md](worker-protocol-hub.md#段階-3-workerhub)参照）に
繋いだライブ接続が接続直後の`snapshot`と以後の`progress` / `status`を受けて、行内の
`.request-progress`に`phase step/total`（stepが無ければ`phase`のみ）を、`status`変化時は
行のクラスと表示statusを書き換えます。`done` / `failed`への遷移時は該当requestと
（`done`なら）結果Generationを取得し直し、ページ読み込み時と同じ結果リンク / errorをその場に
追加します。ページ読み込み後に新しく現れた行（送信直後の挿入）も
現れた時点でこの接続に登録され、まだ張っていなければソケットを開きます。WebSocketが張れない
環境でも静的な表示のまま壊れません（未対応・切断時は1秒→30秒のバックオフで再接続を試み続けます）。

このGenerationが`rating = good`で、かつdeliver requestが産んだものであるときだけ、一覧の上に
`profile に登録`フォーム（名前入力＋ボタン）を表示します。送信すると
`POST /api/v1/presets/promote-profile`を呼び、その場に`registered: <name>
v<version>`を表示します（リロードなし）。それ以外のGenerationにはこのフォームは出ません。
