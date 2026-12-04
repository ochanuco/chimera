# UI: Experiment View

Experiment と A/B Judge の画面です。

## Experiment View

検証テーマ単位で「何を試し、どう変え、何が良かったか」を追う画面です。

`/experiments` は一覧です。表示する軸:

``` text
name
status
run count
latest run
latest result
updated_at
bookmark
```

status で絞り込めます。

`/experiments/{short_id}` は詳細です。Experiment概要（Base Recipe / Base
Generation（サムネイル付きリンク） / Tag / 各時刻）、Runの一覧、
Promotionの順に並べます。

Runsセクションの先頭には、Runが1件以上あるとき Compare セクション（`#experiment-compare`）を置きます。
Run（行）× seed（列）のマトリクスで、Experimentが描いた全Generationを並べます。

-   行はRunを`run_index`順に最大9件並べ、超えた分は「先頭 N 件の Run だけを表示しています
    （ほか M 件）」と注記します。行見出しは`variables.arm`があればその値、なければ`#<run_index>`です。
-   列はseedで、`base_parameters.seeds`の順に並べ、続けてRunのGenerationにだけ現れるseedを
    出現順に足します。seedは最大16個なので、幅が足りないときはマトリクスが横スクロールします。
-   セルは、そのRunの結果Requestのうち、その列のseedを持つGenerationです。
    Gallery / Bookmarks / Compareと同じ`GenerationCard`で描きます（サムネイル、安全性の細帯とピル、
    ホバー時の際どさ表示、short_idのコピー、ブックマーク、ratingボタン）。カードのデータは
    マトリクス全体のGenerationをまとめて`queryGenerations`で引いたもの（100件ごとに1回）です。
    そのseedのGenerationがまだ無い（生成中・失敗）セルは、カードと同じ外寸の「生成待ち」の破線枠にします。
-   Runが1件でも出します（1行×seed数のセル）。
-   pose sweep（全Runが`overrides.parameters.pose`を持つExperiment）は、Runごとにposeとseedが違うので、列をposeにした1行で出します。見出しはpose名、セルはそのRunの結果の最初のGeneration（pinのseedで描いたもの）です。

マトリクスの下に、seed別の詳細として、Runを列にした[Compare](ui-compare.md#compare)の表
（`#experiment-compare-detail`）を、Runが2件以上あるときだけ置きます。
`/compare`と同じ`CompareView`（カード、全列同一バー、差分表、プロンプト全文の折りたたみ、
ヘッダのhoverプレビュー）を使います。

-   列はRunを`run_index`順に最大9件並べ、超えた分はマトリクスと同じ注記を出します。
    列見出しは`variables.arm`があればその値、なければ`#<run_index>`です。
-   各列のGenerationは、選んだseedと同じseedを持つ、そのRunの結果Requestの
    Generationです。そのseedのGenerationがまだ無い列は、別のseedの画像を代わりに出さず、
    「生成待ち」のプレースホルダ列（値はすべて`—`で、差分の対象にしない）にします。
-   選ぶseedはquery `?seed=`で、省略時は`base_parameters.seeds`の先頭、なければ最初に
    Generationを持つ列のそのGenerationのseedです。Runの結果に現れるseedが2種類以上あるときは、
    各seedへのリンクを並べたスイッチャーを出します（現在のseedはリンクにしない）。
-   変更点の行は、Generationが属するRequestではなくRunから取ります。`instruction`は
    `objective`、`patches`は`overrides.patches`で、全列に共通のpatchは省き、patchを持たない
    列は`（変更なし）`と表示します。
-   `Compare で開く`リンクは、選ばれたGenerationのshort_idを`/compare?ids=`に並べます
    （2件以上あるとき）。

Compareセクションの下のRunsには、少なくとも1つのRunがrender_factsまたはvariablesを
持つときだけ facts テーブル（`exp-facts`）を表示します。列は
`run | checkpoint | sampler | steps | cfg | denoise | canvas | lora | controlnet`
に続けて、全Runの`variables`キーの和集合（アルファベット順）を1キー1列で追加した
ものです。値は各Runのrender_factsサマリと`variables`から取り、値なしは `—`。
baseline（`run_index`が最小のRun）以外の行では、baselineと異なる値のセルを
黄系ハイライト（`exp-facts-diff`）し、表の下に「#<baseline run_index> と異なるセルを強調」という凡例を出します。テーブルの2番目のtbodyには、
`overrides.patches`を持つRunごとにpatch単位の行（`#<run_index>` /
`<target> <op> <value>`、replaceは`<old> → <value>`）を並べます。

3番目のtbody（`exp-facts-prompts`）には、各Runのpass 1のpositive/negative
プロンプトを`PromptChips`で表示します。
baseline runは値があるものだけ（`#<run_index> positive` / `#<run_index>
negative`の行、値がnullなら行ごと省略）。baseline以外のRunは、そのRunの
プロンプトがbaselineのものと異なるときだけ行を出し、baselineに対する
トークン差分（追加=緑枠、weight変化=黄枠バッジ、削除=取り消し線）として
表示します。

各Runで最も重要なのは「前回から何を変えたか」です。`overrides.patches`
（chagamaのpatch語彙、[domain-model-experiment.md](domain-model-experiment.md#experimentrun)参照）は
それ自体がbase recipeへの差分なので、leaf diffではなくRunのpatch一覧をそのまま出し、
`parent_run_id`（未指定なら直前の`run_index`）のRunが基準です。基準Runと同一のpatch
（JSON同値）はそのまま、基準Runになくこの Run で加わった patch は
`+`、基準Runにありこの Run で消えた patch は `-`
で印を付けます。override全文は折りたたみます。`overrides.patches`
の形を認識できないRunだけleaf diffを表示します。

``` text
#1  PASS なし
    初期 overrides
      prompt.positive  append  , light purple thighhigh socks

#2  FAIL
    #1 からの変更
      prompt.positive  append  , light purple thighhigh socks
    + render.cfg       set     4.5
    thumbnail / evaluation / decision
```

Runに紐づくGenerationがあればそのサムネイル、なければ結果Request
の最初のGenerationを1枚出します。サムネイルとその下の`request <short_id>`リンクは、いずれもその
Generationの`/g/{short_id}`へ遷移します。evaluation / decision
は固定schemaを持たないJSONなので、`overall` / `aspects` / `notes`、`action` /
`reason` / `next_overrides` を認識できたときだけ整形し、それ以外はJSONのまま見せます。

status の変更は詳細画面のselectから行います。Experiment / Run / Promotion
の削除UIは持ちません。

baseline（`run_index`が最小のRun）以外の各Runには、baselineとの `A/B vs #<baseline
run_index>` リンクが付きます（両Runに結果Requestがある場合のみ）。リンク先はA/B Judge
Viewです。

RunsとPromotionsの間に `A/B` セクションがあります。judgmentがある baseline/arm
の組ごとに1行（`#<baseline run_index> vs #<arm run_index>`、armの勝ち数 / baselineの勝ち数
/ tie数 / 合計）、行はそのペアのA/B Judge Viewへリンクします。judgmentがなければ
「No judgments yet.」。その下にRunごとのrating内訳表（生成数 / good / neutral / bad /
unrated、結果Requestの無いRunも0件で表示）が並びます。

### A/B Judge View

`/experiments/{id}/ab?baseline=<run_id>&arm=<run_id>` は、baseline runとarm
runのGenerationを人間が盲検で1対1に対比較する画面です
（[domain-model-experiment.md](domain-model-experiment.md#pairwisejudgment)のPairwiseJudgment参照）。

対象は両Runの結果Requestに共通するseedのみです（同じseedのGenerationが両方に存在する組）。
multi-output jobで同一seedに複数枚あるときは、Request内で最初に作られた1枚だけを対象にします。
既にjudgment済みのseedは対象から除きます。

表示のたびにサーバー側でどちらをleftに置くかをランダムに決めます。画面には現在のGenerationペア
と `seed` 値だけを出し、Run名 / objective / short_id / rating
などbaseline・arm判別につながる情報は一切出しません。画像クリックでオリジナル画像を新しいタブで開きます。

投票は3つのボタン（A / 同等 / B）またはキーボードショートカット（`1` /
`←` = A、`2` / `→` = B、`0` / `t` = 同等）で行います。投票すると即座に次のペアへは進まず、
判定結果の reveal（PairwiseJudgment作成レスポンスの `reveal`、
[api-experiment.md](api-experiment.md#pairwisejudgment)参照）を1行で表示します：
`A = #<left.run_index> (<left.role>) · B = #<right.run_index> (<right.role>)`
に続けて、`render_diff` の各エントリを並べます。`delta`
を持つエントリ（`positive` / `negative`）は ` · <column>: <delta>`、
それ以外は ` · <column>: <baseline> → <arm>`（差分が無ければ
` · 事実の差なし`）です。すでに判定済み（409）の
場合は reveal の代わりに「already judged」とだけ出します。reveal表示中は投票
ボタンを無効化し、「Next」ボタン（キーボードは Enter / Space）を押すと次のペアへ
進んでreveal表示を隠します。全seedを判定し終えたペアでもreveal自体は表示され、
Nextを押すと完了メッセージとExperiment詳細への戻りリンクの状態に遷移します。
`baseline` / `arm` が未指定・不正・別Experiment・結果Requestの無いRunを指すときは、
ペア画面の代わりに警告文を表示します。
