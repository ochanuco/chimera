# UI: その他のページ

ナビの「その他」から開くページと Bookmarks です。

## 統計（/stats）

生成時間と生成数の集計ページです。`GET /api/v1/stats`（[api-request.md](api-request.md#timings)）と同じ集計を SSR し、表と素の SVG の折れ線で出します
（チャートライブラリは使いません）。ヘッダに期間リンク（7d / 14d / 30d / 90d / 全期間、既定 30d、`requests.created_at` の窓）と、
cold load の含める / 除くトグル（`?period=&cold=include|exclude`、既定は含める）を置きます。

-   件数: Generation 数、rating 別（good / neutral / bad / 未評価）、公開済み、kind / recipe / pose 別（pose は上位 10 件、残りは「その他」）、
    GPU 時間（v2 と comfy_history の実行時間の合計。計測行の無い Request は claim→完了の合計を「概算」として別表示）、
    Generation あたり平均、good 1 枚あたりの所要時間
-   kind 別の所要時間: 日別（JST）の median を v1 / v2 の 2 系列で
-   区間の内訳（v2）: kind ごとに 投入前 / 待ち / 実行 / 後処理 / 残り の median・p90・n
-   ノード role 別の実行時間: checkpoint と canvas（render facts 由来、無ければ unknown）ごとの median・p90・n。cached ノードは除く
-   サンプラーの step 別時間: role ごとの step index 別 median の折れ線と、step 1 と step 2..n の median の比較
-   環境別の実行時間（v2）: ComfyUI バージョン・attention・argv ごとの kind 別 execute median と n

## 学習（/trains）

画風 LoRA の学習（kind `train`、[worker-protocol-payload-train.md](worker-protocol-payload-train.md)）を積むページです。ナビの「その他」から入ります。

-   学習セットは積んだ時点の `lora:train` から決まります。ページに出す枚数、最後に終わった学習からの増減（`+N` は緑、`−M` は赤）、親の版名と次の版名は `GET /api/v1/trains/plan` と同じ計画から作ります。
-   選べるのは方式（差分 / 最初から）と周回数だけです。方式の既定は計画の `default_mode`（親が無ければ差分は選べない）で、方式を変えると周回数がその方式の既定（差分 4、最初から 10）に戻ります。`学習` は確認のあと `POST /api/v1/trains` を打ち、成功するとページを開き直します。学習セットが 0 枚のとき、または同じ系列の train が queued か running のときは押せません。
-   増えた絵（緑の枠）と外れた絵（赤の枠）のサムネイルを並べ、それぞれ `/g/<short_id>` に張ります。
-   履歴は train の request の新しい順 10 件（版名、状態、作成時刻）です。
-   学習候補の付け外しは、詳細ページ、ギャラリー、ブックマークのカードで行います。

## 写真（/photos）

納品の絵をアクスタのように立てる背景の写真（[worker-protocol-payload-finish.md](worker-protocol-payload-finish.md#photo)）を登録するページです。ナビの「その他」から入ります。

-   アップロード: ファイルを選ぶと、ブラウザが向き（EXIF）を直し、長辺 3072px まで縮めて PNG にしてから、既存の REST で
    `kind = import`（`status: done`、`created_by: gui`、`parameters: {kind: "photo"}`）の Request、Job 1 件、Generation 1 枚として登録します。
    idempotency_key は元ファイルの SHA-256 なので、同じ写真を送り直しても増えません
-   一覧: `parameters.kind = photo` の import の Generation を新しい順に最大 60 件、サムネイルと short_id（コピーボタン付き）で出します。
    この short_id を `photo_generation` の `photo` に渡します
-   GUI は写真を登録するだけで、photo request は積みません（MCP / REST から積む）。ワークベンチの背景フェーズからも同じ手順で登録できます

## 参考画像（/references）

参考画像を解析し、抽出したタグから選んで yukari に当てて描くページです（[worker-protocol-payload-reference.md「reference」「reference_render」](worker-protocol-payload-reference.md#reference)）。
ナビの「その他」から入ります。

### `/references`

-   アップロード欄はファイルだけで、補足文は置きません。ブラウザが写真と同じく向き（EXIF）を直し、長辺 3072px まで
    縮めて PNG にしてから、`POST /api/v1/references` で解析の `kind = reference` を積み、その reference のページへ移ります。
    idempotency_key はボタン押下ごとに `gui:reference:{uuid}` を 1 つ作り、同じ押下の再送に使い回します（ファイルを変えると作り直します）
-   ページ上でクリップボードの画像（png / jpeg / webp）を貼り付けると、ファイル欄に入り、選んだ画像の縮小表示が出ます
-   移る前に、長辺 768px の JPEG をこのタブの sessionStorage（`reference-preview:{request id}`）に置きます。参考画像のページはそれがあるときだけ
    参考画像を出します。サーバーは解析の後に画像を消すので、別のタブや端末では出ません。サーバーから参考画像を取ることはしません
-   一覧: reference を新しい順に最大 30 件。行は short_id（その reference のページへのリンク）・解析の状態・作成時刻・描いた回数で、failed なら error も出します。
    error が traceback を含むときは、一覧でも各ページでも例外の行（最後の空でない行）だけを出します

### `/references/{short_id}`

ワークベンチ（[/work/{short_id}](ui-workbench.md#workshort_id)）と同じ組み立てです。右の操作パネル（`wb-panel`）で選び、左（`wb-compare`）に描いた絵を出します。

-   解析が queued / running の間は、パネルに「解析待ち」「解析中」と worker の進捗（WorkerHub の progress）を出し、4 秒ごとに状態を確かめ、
    done になったらページを読み直してタグを出します。failed / cancelled なら error を出し、描く操作は出しません
-   タグ: 解析の candidates を part ごとのチップ（`wb-pill`）で出します。worker が既定で採用したもの（`applied: true`）は ON、
    そうでない候補は OFF で薄く（破線）出し、`score / d1`（d1 に聞いていなければ `–`）を添えます。どのチップも押すと ON / OFF が切り替わります。
    自由入力の欄はありません（選べるのは worker が抽出した候補だけ）
-   pose を選ぶ欄はありません。描く土台は常に `yukari_persona`（pose を持たない基本キャラクター）で、worker の内部にあります
-   ポーズ: `写さない` / `ざっくり` / `しっかり` の `wb-radio-pill` で、参考画像のポーズの写し方を選び、`pose_follow`（`off` / `loose` / `firm`）として送ります。
    既定は `しっかり`。ざっくりは骨格だけ、しっかりは深度で手前と奥まで写し、顔と髪はタグに任せます。
    解析が人物を切り抜けなかった（result の `figure` に `depth` が無い）ときは `しっかり` を選べなくし、既定を `ざっくり` にして、その旨を添えます。
    骨格も取れなかった（`figure` が null）ときは `写さない` だけを選べるようにし、その旨を添えます
-   seed は空なら送らず、worker が乱数で決めます（placeholder `ランダム`）
-   「描く」は ON のチップを part ごとにまとめて `POST /api/v1/references/{id}/renders` に送り、`kind = reference_render` を積みます。
    idempotency_key は押下ごとに `gui:reference_render:{uuid}` を 1 つ作り、失敗した押下の再送に使い回します（チップ・ポーズ・seed を変えると作り直します）。
    何度でも描けます
-   描いた絵: この reference の reference_render を新しい順に、render → generate → Generation と辿って [GenerationCard](ui-gallery.md#generationcard)（compact）で並べ、
    カードの下に seed・当てたタグを出します。まだ Generation の無い render は状態のタイル（待機中 / 処理中 / 描画中 / 失敗）を出します。
    待つものがある間は 4 秒ごとに `?partial=renders`（一覧の HTML だけ）で差し替え、選んでいるチップはそのまま残します
-   GUI は prompt を書きません。part patch と prompt を組むのは worker です

## Bookmarks

ブックマークした対象を素早く呼び出します。

``` text
実験
Generations
```

BookmarkはFavoriteではなく再利用・再訪のための導線です。どの対象も1操作で切り替えます。
Generationはカードと Generation Detail にしおりのアイコンボタンを、
ExperimentはExperiment一覧の行とExperiment詳細に🔖を置きます。

GenerationsセクションはGalleryと同じ3-way view switch（`納品以外` / `納品` /
`すべて`）を持ちますが、既定は`view=refined`（納品済みの出力）です。bad非表示の
トグルはありません。Experimentsセクションにはこの切り替えはありません。

Generationsセクションのカードは[GenerationCard](ui-gallery.md#gallery)でGalleryと共通です（bad非表示との
組み合わせは無いため、[Gallery pending changes](ui-gallery.md#gallery-pending-changes)のbadの扱いはありません）。

Generationsは48件ずつ読み込み、Galleryのタイムラインが無いときと同じ無限スクロール（末尾の`もっと見る`を
`partial=1`で取得して追記）と、詳細から戻ったときの復元（`until`）を使います。カードが下に伸び続けるので、
実験のセクションを上に置きます。
