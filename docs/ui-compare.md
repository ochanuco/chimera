# UI: Compare

Generation を並べて比べる画面です。

## Compare

複数GenerationのSemantic Metadataをdiff表示します。

対象は2〜9枚です（10件以上を渡すと先頭9件だけを表示し、警告を出します）。

Generationごとに縦カラムで並べ、各カラムはGalleryと同じ[GenerationCard](ui-gallery.md#gallery)です
（サムネイル・from-badge / 進捗ピル / 公開済み / 基準の各バッジ・rating/bookmark行、クリックで
`/g/{short_id}`へ遷移）。比較しながらその場でratingとbookmarkを変更できます。originalが
purge済みのGenerationも、GenerationCardが常にpreviewサムネイルを使うためそのまま表示できます。
採点済みのカードの下には安全性の1行を置きます。4区分の小さな積み上げ帯・`少し際どい`の%・先頭のカラムからの増減（pt。
下がれば緑、上がれば赤、先頭のカラムと基準が未採点のカラムは`—`）を並べます。判定のピルはカード側に出ます。

その下にsemantic比較テーブルを表示します。行は変更点（後述）、seed / created、
render_facts、summary、core 5項目（pose /
expression / outfit / style / composition）、strengths、defects、そして全
Generationのattributesキーの和集合（`patches` キーは変更点の `patches` 行と重複するため
除きます）。列は各Generationです。値がオブジェクトのattributeは1段だけ展開し、
全列のサブキーの和集合を `palette.sat` のような `key.subkey` 行として並べます
（各行は他のattributes行と同じ扱い）。同じキーが列によってオブジェクトとスカラー
／配列に分かれる場合は展開せず、従来どおり1行で表示します。

``` text
              abc123          xyz987
summary       a girl on...    a girl on...
pose          standing        sitting
expression    smiling         —
outfit        school uniform  school uniform
style         —               —
composition   —               —
strengths     —               —
defects       —               —
lighting      backlit         —
```

同じ行で全カラムの値が一致しない場合、その行を黄系ハイライトで軽く強調表示（diff）します。
semantic未解析（semantic_jsonがNULL）のGenerationは列全体が `(not analyzed)`
になります。値がnullの項目は `—` と表示し、attributes行はすべてのGeneration
で値なしの場合は行ごと表示しません（summary / core / strengths / defects の
固定行は常に表示）。

summary・core 5項目・strengths・defects・attributesの各セマンティック行では、
基準列という概念を置かず、各セルは自分自身の値だけを表示したうえで全レーン
（行内の実値セル全体）とのコンセンサスでトークンごとに3段階のハイライトを行い
ます（他列のテキストを埋め込むことはしません）。あるトークンが同じ行の他の全レ
ーンとも一致する場合はプレーン表示、一部のレーンとだけ一致する場合は黄、どのレ
ーンとも一致しない（そのレーン固有の）場合は緑でハイライトします。strengths /
defects / 配列形式のattributesは項目単位で同じ3段階の扱いをし、1行1項目で表示
します。`(not analyzed)`、`—` のセル、行内の実値が1個以下の場合、および差分が
無いセルはdiff装飾なしのプレーン表示です。テーブル上部にはこの3段階ハイライト
を説明する凡例を表示します。

`created` 行の直後・`summary` 行の直前には、各GenerationのComfyJobから抽出した
render_facts（[domain-model-request.md](domain-model-request.md#comfyjob)参照）を `render.checkpoint` /
`render.sampler` / `render.steps` / `render.cfg` / `render.denoise` / `render.canvas` /
`render.lora` / `render.controlnet` の行として並べます。値の表現はsemantic行と同じ
コンセンサス方式のトークンハイライトを使い、行内の値が全カラムで一致しない場合は
その行を黄系ハイライト（diff）します。ComfyJobにgraphが無いGenerationはそのカラムに
`(no graph)` を表示し、全カラムが値なしの列（render_facts行）はその行ごと表示しません。

#### 変更点

テーブルの先頭（seed行の前）に、各列が何を変えたかを示す行を置きます。
いずれもRequestに保存済みの値を表示するだけで、Compareが文面を生成することはありません。

- `instruction` 行: 各Generationが属するRequestの `raw_instruction` をそのまま表示します（無ければ `—`）。全列がnullなら行ごと表示しません
- `patches` 行: 各Requestの `patches_json` のうち、全列には含まれないpatchだけを列ごとに並べます。全列が持つpatchは親から継承されたものなので省きます（patchの同一判定はキー順に依存しないJSON比較）。patchは `target`（`prompt.positive.` は省略、`prompt.negative.` は `negative.` に短縮。例: `artist` / `negative.quality`）に続けて内容を表示します。`replace` で `old` / `value` が文字列なら old→value のトークン単位の差分（削除は赤の取り消し線、追加は緑）、それ以外のopは op と value を簡潔に表示します。`reason` があれば薄い色で後ろに付けます。固有patchの無い列は `（変更なし）`。どの列にも固有patchが無ければ行ごと表示しません

#### プロンプト全文

`render.positive` / `render.negative` 行（各Generationのpass 1の
positive/negativeプロンプト、値の表現はsemantic行と同じコンセンサス方式の
トークンハイライト）は、メインのテーブルには含めず、その下の既定で閉じた
`<details>`「プロンプト全文（差分）を表示」の中の別テーブルに並べます。いずれかの
Generationが2pass以上を持つ場合は、存在するpass indexごとに
`render.positive (pass 2)` / `render.negative (pass 2)` のように追加します
（全カラムが値なしの行は表示しません）。

#### 同一の行の省略

変更点の行を除き、全列の値が同一の行（`—` や `(not analyzed)` が全列に並ぶ
semantic行を含む）は既定で非表示です。テーブルの上に「全列同一:」として省略した行を
`seed=123` のように `行名=値` のチップで並べ（折り返しはチップの間）、「同一の行も
表示」チェックで表示に切り替えます。値は60文字を超えると `…` で切り詰め、全文は
`title` 属性に入れます。全列が値なし（`—` / `(not analyzed)` / `(no graph)`）の行は
末尾に「値なし:」として行名だけをまとめます。チェックの状態はlocalStorage（`chimera-compare-show-same`）
に保存します。

#### 固定表示

セルは長い値（JSONや長文のverdictなど）でも列幅を押し広げないよう、語の途中でも折り返します。

テーブルは縦横にスクロールできるコンテナに収め、ヘッダ行（short_id）とラベル列を
sticky固定します。固定セルは両テーマで不透明な背景色を持ち、スクロール中のセルが
透けません。ヘッダのshort_idは`/g/{short_id}`へのリンクで、カードのサムネイルと同じく
カーソルを乗せるとその画像をカーソル脇に拡大表示します。

Compareが書き込むのはrating/bookmarkだけで、ComfyUIへの生成要求も指示テキストの生成も行いません。

### Compare entry

Compareへの入口は、Galleryで絵を選ぶ選択モードと、Generation Detailの2つの直リンク（[見出しと系譜](ui-generation-detail.md#見出しと系譜)の`元と比べる`と
[同じ指示の N 枚](ui-generation-detail.md#同じ指示の-n-枚)の`N 枚を並べて比べる`）です。直リンクは`/compare?ids=`にshort_idを並べて開くだけで、
compare setには触れません。

#### 選択モード

Galleryのツールバーの`選んで比べる`を押すと選択モードに入ります。ボタンは主ボタンの塗りの`選ぶのをやめる`
（`aria-pressed="true"`）に変わり、もう一度押すかEscapeでモードを抜けます。モードはページの中だけの状態で、
リロードやページの移動をまたいで持ち越しません（選んだ絵はcompare setに残ります）。

モード中のカードは、サムネイルを押すとGeneration Detailへ遷移せず、その絵をcompare setに入れ外しします
（入れるとtelemetry `compare.add`、外すと`compare.remove`）。選んだカードはサムネイルを本文の色の3pxの輪で囲み、
右上の丸（28px）に選んだ順の番号（1, 2, 3…）を塗りで出します。外すと残りの番号を詰め直します。選んでいないカードは
サムネイルを少し薄くし（不透明度0.75）、右上の丸を輪だけで出します。評価とブックマークの行、`✎` / `↻`は場所を残して隠し、
サムネイルに重なるshort_idとバッジは押せなくしてサムネイルの操作に通します。サムネイルのリンクは`role="button"`・`aria-pressed`・
`aria-label="<short_id> を比較に入れる"`を持ち、EnterとSpaceで入れ外しします。

選択の印はカードのマークアップには持たせず、モード中にJSが`.card-media`の`data-compare-order`と`.thumb-link`のariaを付けます。
スケルトンの差し替え・[新着](ui-gallery.md#新着)の反映・`ids`一覧の無限スクロールで後から入ったカードにも、グリッドの追加を見て同じ印を付けます。

setは9枚までです。9枚の状態でほかのカードを押しても入れず、バーの枚数の欄を2秒だけ`選べるのは 9 枚まで`に差し替えます。

#### compare set とバー

compare setはsessionStorage（`chimera-compare-set`、タブ内限定、要素は`{ id, short_id }`）に置きます。

`#compare-bar`はLayoutが全ページの下端中央に浮かべるパネル（浮きの面・角丸12px・影、高さ56px、下から20px。
幅600px以下は下から12px）で、setが空でない間と選択モードの間だけ表示します。幅は中身に合わせ、画面の幅から左右16pxを引いた幅を上限にします。
表示中は`main`の下にバーが占める高さ（`--compare-bar-h`、76px）分の余白を足し、Generation Detailの
2ペインはその分だけ高さを縮めます。バーの中身は左から次の順です。

-   `N 枚を選択中`（選択モードの間は`N 枚を選択中（9 枚まで）`）。副文字で、入りきらなければ末尾を省略します
-   `解除`: setを空にします（telemetry `compare.clear`）。選択モードの外ではバーも消えます
-   `比べる`: `/compare?ids=...`（setの順のshort_id）へのリンク。主ボタンで、2枚に満たない間は`href`を外し`aria-disabled="true"`で薄く出します
    （telemetry `compare.open`）

別ページでsetを変えてからBackで戻った（bfcacheから復元された）ときもバーとカードの印を描き直します。
