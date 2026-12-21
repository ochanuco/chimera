# UI: Gallery

Gallery と GenerationCard の画面です。

## Gallery

目的:

-   良い画像を探す
-   過去Generationを再利用する
-   Rating / Bookmarkを付ける

nav直下に1行のツールバー（高さ60px）を持ちます。デスクトップではnavの下にstickyで、狭い幅では折り返します。
幅600px以下ではstickyにせず、ページと一緒に流します。スクロール中に上に残るのはnavと日付見出しだけです。

``` text
[ 納品以外 | 納品 | すべて ] │ (bad も表示) (途中を隠す) (段階: すべて ▾) (絞り込み)     41 枚 [選んで比べる]
```

左から、`view`の切り替え（[部品](ui-components.md#部品)の切り替え）、区切り線、bad と途中を隠すのチップ、段階のポップオーバー、
`絞り込み`パネル、右寄せで枚数と`選んで比べる`の副ボタンです。チップは on のとき明るい枠と文字になり、塗りません。
枚数は同じ絞り込みのタイムライン（枠ごとの枚数）の合計で、タイムラインを持たない`ids`指定の一覧では出しません。
そのときは`選んで比べる`が右端に寄ります。狭い幅では折り返し、`選んで比べる`は次の行の左端に出ます。
`選んで比べる`は比べる絵を選ぶ選択モードに入ります（[Compare entry](ui-compare.md#compare-entry)）。

`view` は3値の切り替えです。ラベルは `納品以外` / `納品` / `すべて` で、既定は `view=all`（raw / 仕上げ済み両方）、
`view=raw`（redraw/deliver/repair/masked_redrawの出力ではない raw Generationのみ）、
`view=refined`（仕上げ済みの出力のみ）へ絞り込めます。判定は Generation の
`refines_generation_id`（[domain-model-generation.md](domain-model-generation.md#generation)）です。

「bad も表示」は既定で隠している bad rating の Generation を表示に加えるトグルです
（`bad=1`）。未評価・good・neutralの Generation は常に表示します。

「途中を隠す」は仕上げの連鎖の先端だけを出すトグルです（`tip=1`、API の`tip=true`）。
bad でない続き（その Generation を仕上げ元にする Generation）がある Generation を隠すので、
ワークベンチで積んだ絵は最後のフェーズの出力だけが残ります。採用しなかった候補は先端なので残ります。
view / bad と同じく他の絞り込みをまたいで保持し、新着のライブ反映も止めません。

`絞り込み`パネル（`<details>`。いずれかの項目に値が入っているときは開いた状態で描画）と段階のポップオーバーは
パネル外クリックまたはEscapeで閉じます（nav の `More` / キュー状態pill と共通の挙動、
`initPopoverClose`）。幅600px以下ではどちらもツールバーの左端から開き、画面の幅に収めます。`絞り込み`パネルは次を持ちます。

``` text
ID（複数可、改行またはカンマ区切り、short_id と UUID の混在可）
Tag
Rating
Bookmarked only
公開済みのみ
基準のみ
モデル系統（anima / il / moss / 不明、複数選択は OR）
```

「公開済みのみ」は`published=true`（[api-generation-search.md](api-generation-search.md#generation-search)）で、少なくとも1件
[Publication](domain-model-generation.md#publication)を持つGenerationだけに絞ります。「基準のみ」は
`reference=true`（[api-generation-search.md](api-generation-search.md#generation-search)）で、いずれかのpose の基準 render として
pin されているGenerationだけに絞ります（[domain-model-preset.md](domain-model-preset.md#基準-render-の-pin)）。
どちらも他のフィルタと同じくview/badトグルをまたいで保持され、いずれかの項目に値が入っているかの
判定にも数えます。

「モデル系統」は`model`（`anima` / `il` / `moss` / `unknown`）で、チェックボックスは同じキーを
繰り返して送ります（リンクはカンマ区切りの1値）。`unknown`は系統が決まらない Generation
（`model_family`が NULL）です。

フェーズはパネルに入れず、`段階: <選択>`のポップオーバー（`details.phase-menu`）にチップとして並べます。
見出しは、選んでいなければ`すべて`、1つならその名前、2つ以上なら`<先頭> ほか N`です。中はワークベンチのフェーズ列と同じ順に
元絵 › 描き直し › 彩度 › フチ › 背景 › 軌跡 › 光 › ボケ をつなぎ、区切り線の下にレンズ / 写真合成 / 取り込みを置きます。
チップは押すたびにその値を`phase`（カンマ区切り、複数選択は OR）に足し引きするリンクで、ほかの絞り込みと
view / bad を保ちます。選んでいる間だけ「解除」が出ます。パネルの検索は選択中の`phase`を hidden で送り直します。
フェーズはその Generation の Request の`kind`に対応し、`generate`は generate / finalize、`redraw`は
redraw / repair / masked_redraw、それ以外は同名の kind です（対応表は`src/lib/phases.ts`）。`model`も
`phase`も[api-generation-search.md](api-generation-search.md#generation-search)の絞り込みで、タイムラインと枠範囲にも同じ値が渡ります。

日付範囲 / ComfyUI Job ID / original filenameによる絞り込みはパネルに置かず、
`GET /api/v1/generations`のqueryとしてMCP/APIから使います（[api-generation-search.md](api-generation-search.md#generation-search)）。

`ID`の指定を解決した結果がGeneration 1件だけになったとき（他の指定と組み合わせた結果も
含む）は一覧を描画せず`/g/{short_id}`へ直接遷移します。0件・2件以上のときは通常どおり
一覧を表示します。`ID`を指定した検索は`view`とbad非表示を無視し、指定したGenerationだけを
返します。

`ids`指定の一覧（タイムラインを持たない）は無限スクロールです。グリッド末尾の「もっと見る」
リンクが画面に入ると次ページを自動でフェッチしてグリッドへ追記します（JS無効環境ではリンクとして
機能します）。タイムラインのある一覧は次の「Gallery timeline」のとおり、全件分の枠を先に並べます。

詳細ページからBackで戻ったときの復元は、`ids`指定の一覧では`history.state`の`galleryUntil`
（読み込んだ末尾カードのカーソル）で`until=`付きの1回のフェッチに置き換えて追記し、記録したカードを
同じ画面位置へ戻します。サーバーは`cursor`から`until`のカーソルが指すGenerationまで（上限2000件）を
1つの結果として返します。タイムラインのある一覧の復元は「Backによる復元」を参照してください。

### Gallery timeline

一覧は生成時刻（`created_at`）をJST（UTC+9）の15分枠に区切って見せます。枠のキーはJSTの壁時計で
`2026-10-06T21:45`と書き、Generationのない枠は表示しません。

各カードのroot（`.card`）に所属する枠のキーを`data-slot`として持ちます（`?partial=card`の
ライブ用フラグメントも同じ）。グリッド（`[data-gallery-grid]`）の中では、JST日付が変わるカードの
直前に日付見出し、枠が変わるカードの直前に枠見出しを全幅（`grid-column: 1 / -1`）で挟みます。
カードの大きさと6 / 4 / autoの列数は見出しの有無で変わりません。

``` text
10月6日（火）  397 枚 · 49 枠      ← 日付見出し。nav と toolbar の下に sticky（幅600px以下は nav の下）
21:45–22:00 · 12 枚                ← 枠見出し
[card] [card] ...
```

見出し（`data-date-header="2026-10-06"` / `data-slot-header="2026-10-06T21:45"`）は、先頭ページ分を
サーバーが、残りをクライアントが描画します。枚数はクライアントが埋めます。

#### 枠を先に並べる

画像は遅れて読み込まれても、カードの枠は最初から全件分あり、読み込みで位置がずれません。

-   サーバーは`GET /api/v1/generations/timeline`（[api-generation-search.md](api-generation-search.md#generation-timeline)）と同じ結果
    （一覧と同じ絞り込み。`ids`指定は対象外）を`<script type="application/json" id="gallery-timeline-data">`
    としてグリッドの直前に埋め込みます。ページ読み込み後の往復なしに全体の並びが決まります
-   サーバーが描画する本物のカードは先頭ページ（`at=`のときはその枠から始まるページ）だけです。
    クライアントは、そのページの最後の枠の残り、それより古い全枠、`at=`のときはそれより新しい全枠について、
    日付見出し・枠見出しと、その枠の枚数ぶんのスケルトン（`.card.card-skeleton[data-slot]`）を1回の
    `insertAdjacentHTML`でまとめて並べます。`at=`のとき新しい側のスケルトンは先頭の前に入りますが、
    先頭ページの先頭カードが同じ画面位置に残るようスクロールを補正します。`.load-more` / `.load-newer`
    リンクはこのとき取り除きます（JS無効環境ではリンクのまま機能します）
-   スケルトンは子要素を持たない1要素で、サムネ領域（`--thumb-ar`）と固定高の`card-row`を擬似要素で
    作ります。実カードの`card-row`も同じ固定高（`--card-row-h`）で、ratingとbookmarkの1行
    （`--card-rate-h`、操作の高さ`--ctl-h`と同じ36px、`pointer: coarse`では44px）と上下8pxのパディングの合計です。
    枠線も含めて実カードと外寸が一致します。サムネ領域の塗りは`--bg-elevated`の単色で、アニメーションはありません
-   画面の上下1.5画面ぶんに入った枠でスケルトンが残っているものを、隣り合う枠をまとめて1リクエスト
    （最大200枚。1枠が200枚を超えるときはその枠だけ）で取得し、スケルトンを同じ位置のカードと1対1で
    置き換えます。同時に最大3リクエストで、画面中央に近い順に取ります。取得は
    `/gallery?slot_from=<枠キー>&slot_to=<枠キー>&partial=1`（現在のURLの絞り込みをそのまま引き継ぐ。
    [api-generation-search.md](api-generation-search.md#gallery-slot-range)）で、スクロール・リサイズ・反映のたびに判定します。失敗した
    枠は時間を置いてもう一度試します
-   返ったカードの数が枠の枚数と違うとき（取得の間にデータが変わった場合）は、返ったぶんでその枠の
    スケルトンを置き換え、枠見出しの枚数とレールを直します。ここだけは小さな位置ずれが起こりえます。
    すでにその枠にある本物のカード（反映した新着など）は重複させません

右端にはビューポートに固定した縦のレール（幅56px。幅480px以下では44px）を置きます。
グリッドを含む`.container`は右に`--rail-w`分の余白を取るのでカードには重なりません。レールは
compare barがあるときはその上までに収まり、z-indexはsticky toolbarより上・pending pill / compare
barより下です。レールがあるページではブラウザのスクロールバーを隠します（ホイール・キー・タッチでのスクロールはそのまま）。

-   位置は新しい方からの累積枚数の割合で、一番上が最新です
-   日付ラベル（`10/6`）を各日の最初の枠の位置に、20枚以上の枠にドットを置きます。ラベルが14px未満で
    重なるときは古い方を隠します
-   つまみはスクロールに追従します。画面最上部に見えているカード（スケルトンを含む）の`data-slot`と、
    その枠の中での順番から割合を求めます
-   hover / ドラッグ中は`10月6日（火） 15:45–16:00`と`21 枚`のバブルを出します
-   ドラッグ / クリック / キーのジャンプは、その枠の見出しまでスクロールするだけです（枠内は枚数で
    補間して、そのカードの位置まで）。枠は常にDOMにあるのでページ遷移も追加読み込みもなく、着いた先の
    カードは近づいた時点で上の手順で埋まります
-   レールはフォーカスでき（`role="slider"`）、上下 / PageUp / PageDownキーで約2%ずつ動きます

`ids`指定の一覧はタイムラインもレールも持たず、上の無限スクロールのままです。

#### at=

`/gallery?at=2026-10-06T21:45`は、その枠の終端（JSTの22:00）より前で最新のGenerationから先頭ページを
描画します（絞り込みは有効のまま。`ids`・`cursor`・`after`と併用したときは無視します）。
クライアントはそれより新しい枠のスケルトンを上に並べ、見ている位置をその枠に保ちます。ブックマークした
`at=`のURLは、同じ枠が最初に見える位置で開きます。グリッドには`data-gallery-at`が付きます。

`after=<カーソル>`（新しい方向の1ページ）は`/gallery`の`partial=1`として残していますが、タイムラインの
クライアントは使いません。

#### Backによる復元

カードのサムネイルをクリックした時点（と`pagehide`）で、そのカードの枠キー・枠内の順番・短いIDと画面上の
位置を`history.state`（`galleryAnchorSlot` / `galleryAnchorIndex` / `galleryAnchor` /
`galleryAnchorTop`）へ記録します。Backによる再訪（`back_forward`。リロードや通常の遷移では復元しません）では、
全件分の枠を並べたあとで、そのカードが同じ画面位置に来るようスクロールします（短いIDが残っていればそれを、
なければ枠キーと枠内の順番で探します）。カードは通常の埋め込みで順次埋まります。

### Gallery pending changes

`/gallery`では、新着のGenerationとbadにしたカードの非表示を、グリッドへ即座には反映しません。
操作中のカードが手元で動かないよう件数だけを知らせ、利用者がボタンを押したとき（またはページを
再読み込みしたとき）にまとめて反映します。

#### 新着

対象は`ids`・Tag・Rating・Bookmarked only・公開済みのみ・基準のみ・モデル系統・フェーズのいずれも指定していない既定表示だけで
（`view`・`bad`は絞り込みに数えません）、その条件下でだけクライアントはviewer WebSocket
（`/api/v1/requests/ws`、[worker-protocol-hub.md](worker-protocol-hub.md#段階-3-workerhub)）を開き
（[Generation Detail](ui-generation-detail.md#generation-detail)のRequestsで説明したrequest live接続を共有します）、
`generation`メッセージを受けます。

現在の`view`で受理できるものだけを扱います — `raw`は`refines_generation_short_id`が
nullのものだけ、`refined`はnon-nullのものだけ、`all`は両方です。既にグリッドに表示済みか
反映待ちに積んだshort_idは無視します。受理したら`GET /g/{short_id}?partial=card`（Gallery一覧と
同じ`GenerationCard`フラグメント）を取得し、反映待ちに積みます。

判定（[Safety](api-labels.md#safety)）は新着の通知より数秒遅れて保存されるため、`safety`メッセージを受けると
該当short_idのカードを取得し直し、反映待ちのカードはそのHTMLを、グリッド上のカードはカードごと
差し替えて、センシティブなどのバッジをリロードなしで出します。カードの初回取得の最中に届いた
`safety`は、その取得が終わった直後に1回だけ取得し直します。

#### bad

badを隠している間（`bad=1`も`ids=`も指定していないとき）、カード上でratingを
badにすると、カードはその位置のまま不透明度0.4（hover時0.75）になり、反映待ちに数えます。
反映前にbad以外へ付け直すと元の表示に戻り、反映待ちからも外れます。Bookmarksでは何も隠しません。

#### 反映

反映待ちが1件以上あると、グリッドの直前に全幅の帯（枠線・角丸10px・`--accent`文字・0.85rem/600・
高さ2.75rem以上）を出し、`新着 N 件 · bad M 件を隠す`（0件の側は省きます）と表示します。帯が
navとツールバーの下（スマホでツールバーが流れ去った後はnavの下）へスクロールアウトしている間は、同じ文言のピル（`--accent`地・`#10131c`文字・
角丸999px・`0.4rem 1rem`パディング・影付き、新着があるときは上矢印アイコン付き。幅600px以下では
2.75rem以上の高さ）をその直下中央に浮かべます。

帯かピルを押すと、新着を到着の古い順にグリッド先頭へ挿入し（＝新しいものが一番上に来ます）、
薄くしたbadのカードを取り除きます。「途中を隠す」では、挿入した新着の仕上げ元のカードも取り除きます。新着を挿入したときは最上部へスクロールします
（telemetry `gallery.pending_apply`）。新着が属する枠の見出しがなければ作り、`at=`で開いた一覧でも
同じようにグリッド先頭へ入れます。タイムラインの枚数は反映の直後に取得し直します（枠のスケルトンの
数はそのままで、本物のカードが増減ぶんを埋めます）。

ソケットが切れたときの再接続は同じ接続を使う[Generation Detail](ui-generation-detail.md#generation-detail)の
request live更新と同じ指数バックオフ（1s→2s→…上限30s）です。

### GenerationCard

Generation のサムネイルはどのページも`GenerationCard`（`src/ui/components/GenerationCard.tsx`）で出します。ギャラリー・ブックマーク・
Compare の列・[絵柄チェック](ui-workbench.md#絵柄チェック)の pin と結果・[`/work`](ui-workbench.md#work)・ワークベンチの候補の帯が使い、
どこでも short_id のコピー・bookmark・rating をその場で操作できます。rating / bookmark / コピーは class と data 属性を拾う
ページ共通の委譲ハンドラが動かすので、カードごとの JS はありません。bookmark を切り替えると同じ Generation の bookmark ボタンを
すべて揃え、`chimera:bookmark` を投げます（rating の`chimera:rating`と同じ）。

-   `学`ボタン: rating と bookmark の間に置く学習候補の切り替え（`lora_train`を持つ一覧のカード、つまりギャラリーとブックマークだけ）。
    押すとその Generation の連鎖の元絵に`lora:train`を付け外しし、同じ元絵を指すボタンをすべて揃えます。
    連鎖がまだ good でない（`data-good="false"`）ときに付けると、先にそのカードの Generation の rating を good にしてからタグを付けます。外すときは rating を変えません。
    元絵の original が消えているカードには、`lora:train`が付いていないかぎり出しません。
    元絵が generate でない連鎖には出しません（[Generation Detail](ui-generation-detail.md#generation-detail)）。
-   `compact`: 帯や行に並べる小さい版。行の文字とボタンを詰め、`✎` / `↻` は省きます。幅は置く側が決めます。
-   `href`: サムネイルの行き先。既定は`/g/{short_id}`、`/work`では`/work/{short_id}`です。
-   子要素: カードの下端に足す行（`card-extra`）。絵柄チェックの seed、`/work`の状態と recipe に使います。
-   JS で組むカード（ワークベンチの帯・絵柄チェックの結果）は、ページに置いた`<template data-generation-card-template>`
    （`GenerationCardTemplate`）を`buildGenerationCard`が複製して値を埋めます。マークアップの正は JSX の`GenerationCard`だけです。

サムネイルは`/g/{short_id}/preview`で、cutoutを持つGenerationではその切り抜きから作った透明のWebPです
（[architecture.md](architecture.md)「R2」）。サムネイルの背景は常に市松なので、透明部分はそのまま透けて見えます。
ギャラリー、タイムライン、ブックマーク、Compare、ワークベンチのミニサムネイルが同じ`/preview`を使うため、どこでも切り抜きが見えます。

カードはサムネイル1枚と、その下の1行（rating と bookmark）です。カード自体は箱を持たず、サムネイルの角を8pxで丸めます。
`compact`だけは面と線の箱に入れます。

サムネイルは[Generation Detail](ui-generation-detail.md#generation-detail)への素のリンク`<a href="/g/{short_id}">`で、その上に次を重ねます。

-   左下: short_id。下端の暗いぼかしの上に等幅で出し、文字そのものがボタンです。クリックするとクリップボードへコピーし、
    0.9秒間`--good`色に変えて末尾に✓を出します。
-   左上: バッジを上から積みます。どれも浮きの暗い半透明の地（`rgba(21,21,23,0.85)`）・角丸4px・高さ20px・12pxの文字です。
    上の段（`.thumb-badges-top`）は、このGenerationがredraw/deliver/repair/masked_redrawで書き換えた元のraw Generationが
    あるときの`元 <short_id>`バッジ（副文字、short_idは等幅）と、このGenerationを対象にした最新のredraw/deliver/repair/masked_redraw
    （と古いfinalize）request（JSONのフィールド名は`refinement_request`）の進捗ピル（後述）です。下の段（`.thumb-badges-bottom`）は、
    安全度の判定が none 以外のときの安全度バッジ、[Publication](domain-model-generation.md#publication)が1件以上あるときの送信アイコン付き
    `公開済み`、pose の基準 render として pin されているときの`基準 <pose名>`（[domain-model-preset.md](domain-model-preset.md#基準-render-の-pin)）を横に並べます。
    `元`バッジはクリックで元のshort_idをコピーし（遷移しない）、コピー後はshort_idと同じく0.9秒間`--good`色に変えて✓を出します。
    サムネイルのリンク内なので`<button>`ではなく`role="button"`・`tabindex="0"`の`<span>`で、Enter / Spaceでも動きます。
-   右上: `✎`（`/work/{short_id}`、ワークベンチ）と、仕上げ元の無い（raw の）カードだけ`↻`（`/reroll/{short_id}`、[リロール](ui-workbench.md#リロール)）。
    操作の高さの正方形のアイコンボタンで、ポインタを載せたときとフォーカスがあるときに出し、ホバーの無い端末では常に出します。

下の行は、bad / neutral / good を1つにつないだ評価（選ばれた項目だけその評価の色で塗り、文字は暗くする）と
操作の高さの正方形のbookmarkボタン（線のしおりの図形で、済みは塗り）です。`card-row`の高さは`--card-row-h`で固定し、
バッジなどで変わりません。読み込み前のスケルトンと同じ外寸にするためです（[Gallery timeline](#gallery-timeline)）。

Galleryの[選択モード](ui-compare.md#選択モード)の間は、サムネイルが遷移せずcompare setの入れ外しになり、下の行と`✎` / `↻`は場所を残して隠れます。
選んだ順の番号と輪はカードのマークアップではなく、モード中にJSが付けるdata属性とCSSで出します。

`compact`のカードは幅が7rem前後なので、short_idを12pxに、評価とbookmarkを高さ28px（`pointer: coarse`では36px）に詰め、
評価は頭文字（`b` / `n` / `g`）だけを見せます（ボタンの文字は読み上げ用に残します）。`✎` / `↻`は出しません。

進捗ピル（`rgba(18,18,20,0.86)`地・`--border`の1px枠・角丸999px、テキストはstatusごとに
色分け）はkind（`描き直し`/`納品`/`repair`/`masked redraw`、古い行は`finalize`）とstatusから組み立てます。

``` text
納品 · queued                          ← --accent
repair · running 3/10                  ← --neutral（step/totalはprogressメッセージが届いてから）
masked redraw · done → xyz789          ← --good、xyz789は等幅
描き直し · failed                      ← --bad
```

`[data-request-id]`要素なので、[Generation Detail](ui-generation-detail.md#generation-detail)のrequest live更新が
受ける同じ`progress`/`status`メッセージでその場更新されます（runningの`progress`は
`step`/`total`が分かっている間だけ`kind · running step/total`に、doneになった時点で結果の
short_idを取得して`kind · done → <short_id>`に差し替えます）。

カード表示例:

``` text
┌──────────────────────┐
│ 元 abc123      ✎ ↻ │  ← 元: rawを書き換えた出力のときだけ。✎ ↻ はホバー / フォーカス時
│ 納品 · queued        │  ← redraw/deliver/repair/masked_redraw requestがあるときだけ
│ 公開済み             │  ← Publicationが1件以上あるときだけ
│                      │
│ xyz789               │  ← short_id。クリックでコピー
└──────────────────────┘
[ bad | neutral | good ] [学] [しおり]
```

Bookmarks / Compareも同じカードコンポーネントを使い、from-badge / 公開済みピルは
表示します。

表示しないもの（サムネイルクリックで[Generation Detail](ui-generation-detail.md#generation-detail)を開けば見られます）:

-   画像メタ（解像度/ファイルサイズ）
-   タグ
-   commit hash
-   prompt全文
-   git diff
-   semantic全文
-   ComfyUI workflow
