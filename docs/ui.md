# UI Design

## 文書の構成

Web GUI の詳細は次の文書に分けています。

- [ui-components.md](ui-components.md): 画面の部品と、見た目のトークンです。
- [ui-gallery.md](ui-gallery.md): Gallery と GenerationCard の画面です。
- [ui-compare.md](ui-compare.md): Generation を並べて比べる画面です。
- [ui-generation-detail.md](ui-generation-detail.md): 1 枚の Generation の詳細画面です。
- [ui-workbench.md](ui-workbench.md): ワークベンチと、そこから開く仕上げの画面です。
- [ui-experiment.md](ui-experiment.md): Experiment と A/B Judge の画面です。
- [ui-pages.md](ui-pages.md): ナビの「その他」から開くページと Bookmarks です。

## Core Principle

> 画像が主役。メタデータと系譜は必要になったときだけ見せる。

Progressive disclosure
を基本とし、Git、prompt、semantic、provenance等を一覧画面へ詰め込みません。

人間の通常フローは以下です。

``` text
見る → 選ぶ → Claudeに渡す
```

Web GUI は ComfyUI へ到達せず、prompt も書きません。GUI が積むのは semantic 判断を伴わない
再実行（redraw / deliver）と、[絵柄チェック](ui-workbench.md#絵柄チェック)の pin 再描画と、[参考画像](ui-pages.md#参考画像references)の解析 reference とそこから描く reference_render の requests 行だけで、
Compare は semantic metadata の diff を表示するところまでです（不変条件の正本は
[architecture.md](architecture.md#web-gui)、requests の契約は [worker-protocol.md](worker-protocol.md)）。

## Navigation

トップレベル導線は、ブランド `Chimera`（`/gallery` へのリンク）に続けて次の項目です。

``` text
Chimera
ギャラリー
ブックマーク
ワークベンチ
その他（実験 / 絵柄チェック / 写真 / 参考画像 / 統計）
```

`その他` は `<details><summary>`によるドロップダウンです。開くと
`実験` `絵柄チェック` `写真` `参考画像` `統計` の5リンクを持つパネルが summary の直下に現れます。
パネル外クリックまたは
Escapeで閉じます（キュー状態pill・[絞り込みパネル](ui-gallery.md#gallery)と共通の挙動、`initPopoverClose`）。

現在地に対応するナビ項目には`aria-current="page"`を付け、浮きの面（`--raised`）で塗ります。ほかの項目は副文字の色です。`/gallery`ではGallery、`/bookmarks`ではBookmarks、`/work` 配下（`/work/{short_id}`含む）ではワークベンチ、`/experiments` 配下
（`/experiments/{short_id}` `/experiments/{short_id}/ab`含む）と`/check`・`/stats`・`/photos`・`/references`では`More`のsummaryが
アクティブになります。`/compare`はGalleryの`選んで比べる`から入る
導線なのでGalleryをアクティブにします。`/g/{short_id}`はどの項目もアクティブになりません。

幅600px以下では、ブランド `Chimera` を隠し（`ギャラリー` と同じリンク先のため）、ナビの水平パディングを4px・項目の左右を8px・文字を0.8remに詰めて、幅390pxに収めます。
各リンクと`More`のsummaryはタップ領域確保のため`min-height: 2.75rem`のフレックスボックスにします。

### キュー状態

ナビ右端（`margin-left: auto`）に、キュー（[requests](api-request.md#request)）の状態を示す
pillを置きます。`GET /api/v1/requests/summary`で初期表示し、以後はGalleryのnew
arrivalsと同じ共有 viewer WebSocket（`/api/v1/requests/ws`）の`status` /
`snapshot`メッセージを合図に再取得します。ページ非表示から復帰した
とき、およびpillを開いたときにも再取得します。

pillはdotとテキストで状態を表します。

-   dot: workerが1台以上接続していれば緑、未接続かつ待ちがあれば黄、それ以外は灰
-   テキスト: `実行中 N` `待ち N` `失敗 N`（直近24h）を該当する分だけ`·`区切りで並べ、
    待ちがあってworker未接続なら`worker なし`を追加する。全て0のときはdotのみ（テキスト
    無し、パディングを詰める）
-   幅600px以下では日本語ラベルと区切りを落とし、色分けした数字だけを表示する

pillは`<details><summary>`で開閉し、開くと`More`と同じ見た目のパネルが現れます。パネルは
1行 = 1グループで、redraw/deliver/repair/masked_redraw（と古いfinalize）は仕上げ元Generationが属するRequest単位、
run_idを持つgenerateはExperiment単位、run_idの無いgenerateはrequest単位にまとめます
（集計規則は[api-request.md](api-request.md#summary)）。各行はサムネイル・Request（仕上げ元のRequest）または
Experimentのshort_id・kind別件数・状態別件数を表示し、遷移先（仕上げ元Requestの最初の
Generation `/g/{short_id}` またはExperiment詳細 `/experiments/{short_id}`）があればリンク、
無ければリンクなしの行です。パネルは表示・
遷移専用で、redraw/deliverのような再実行やcancelledなどの操作は一切持ちません。パネル
末尾に接続中のworkerを1台1行（`worker r44-4608692 · 20:22 から`。ビルドはversion、無ければcommitの先頭7文字、
どちらも無ければ`版不明`。時刻は接続時刻のローカルの`HH:MM`）と、chimera自身のビルド（`chimera <tag か version id の先頭8文字>`）を出します。
worker未接続のときは`worker 未接続`です。グループが無ければ
「キューは空です」と表示します。

パスと内容の対応:

| パス | 内容 |
|---|---|
| `/` | `/gallery` へのリダイレクト |
| `/gallery` | [Gallery](ui-gallery.md#gallery) |
| `/compare?ids=a,b` | [Compare](ui-compare.md#compare)（2〜9枚の semantic metadata 比較） |
| `/b/{short_id}` | `short_id` を持つ Request の最初の Generation（Job の index、出力の index の昇順で先頭）の `/g/{short_id}` へ 302 でリダイレクトする。該当する Request か Generation が無ければ 404 ページ |
| `/g/{short_id}` | [Generation Detail](ui-generation-detail.md#generation-detail)（Generation の canonical URL） |
| `/check` | [絵柄チェック](ui-workbench.md#絵柄チェック) |
| `/experiments`, `/experiments/{short_id}` | [Experiment View](ui-experiment.md#experiment-view) |
| `/experiments/{short_id}/ab` | [A/B Judge View](ui-experiment.md#ab-judge-view) |
| `/bookmarks` | [Bookmarks](ui-pages.md#bookmarks) |

`/b/{short_id}` は、過去に Discord などへ貼られた URL を壊さないための入口です。
Request の `short_id` から最初の Generation の `/g/` へ 302 で飛ばします。
系譜全体の走査は MCP の `get_generation_lineage` の担当で、GUI の Generation Detail は
隣接する 1 段の親・子・兄弟だけを見せます（[Generation Detail](ui-generation-detail.md#generation-detail)）。

## Responsive / Density

一覧の密度は画像の大きさと列数で調整し、カードにmetadataを足して上げることはしません。
semantic情報はDetailに置きます。

ブレークポイントは3段です。

| 幅 | 挙動 |
|---|---|
| 1100px以上 | Generation Detailが絵と幅440pxの列の2ペイン。Gallery / Bookmarksのグリッドは6列。Galleryのツールバーは1行（60px）でsticky |
| 1100px以下 | Detailは縦一列。グリッドは4列（800px以下は190px以上の幅で入るだけ並べる） |
| 600px以下 | ナビ・反映ピルのタップ領域を2.75rem以上に広げ、キュー状態pillは数字だけにする。Galleryのツールバーは折り返してstickyにせず、ポップオーバーはツールバーの左端から開く |

カードの操作（評価・bookmark・`✎` / `↻`）の大きさは幅ではなくポインタで決め、操作の高さ（36px、`pointer: coarse`では44px）に揃えます。

レールのあるページ（Gallery）では、幅601px以上のときnavの右にもレールの幅を空け、キュー状態pillをレールの列の左に置きます。

## Telemetry

UI/UXを改善するため、人間がブラウザ上で行った操作のログをPostHogに送ります。
MCP / APIを直接叩くエージェントの操作はブラウザを通らないため対象外です。

`POSTHOG_KEY` secret（`wrangler secret put POSTHOG_KEY`）を設定すると有効になります。
未設定の場合、`/assets/telemetry.js`は何も初期化しない空のJSを返し、telemetryは完全に
無効になります。`POSTHOG_HOST`は省略時`https://us.i.posthog.com`です。

Cloudflare Accessで認証されたメールアドレス（`Cf-Access-Authenticated-User-Email`
ヘッダ）があれば`posthog.identify`でそのユーザーとして識別します。ヘッダが無い
リクエスト（Access境界の外、またはヘッダ未設定）は匿名のままです。

autocapture・pageview・pageleaveに加えセッションリプレイも有効化していますが、
リプレイの記録自体はPostHog側のプロジェクト設定でも有効化が必要です。

イベント名は「名詞.動詞」の形にしています。`ui.error`は各操作が失敗したときの
共通イベントで、`action`にどの操作が失敗したかを記録します。

| event | properties | 発火箇所 |
| --- | --- | --- |
| `rating.set` | `generation_id`, `rating`, `previous` | Generationのrating変更（`initRating`） |
| `bookmark.toggle` | `kind`, `id`, `bookmarked` | bookmarkの切り替え（`initBookmark`） |
| `experiment.status` | `experiment_id`, `from`, `to` | Experimentのstatus遷移（`initExperimentStatus`） |
| `tag.add` | `kind`, `id`, `tag` | tag追加（`initTagAdd`） |
| `tag.remove` | `kind`, `id`, `tag_id` | tag削除（`initTagRemove`） |
| `publication.add` | `generation_id`, `has_url` | Publicationの追加（`initPublicationAdd`） |
| `publication.url` | `generation_id`, `has_url` | PublicationのURL入力（`initPublicationUrlSave`） |
| `publication.remove` | `generation_id`, `has_url` | Publicationの削除（`initPublicationRemove`） |
| `publication.deleted` | `generation_id`, `deleted` | Xのポストを削除済みにする印の切り替え（`initPublicationDeleted`） |
| `pose_reference.set` | `generation_id`, `from`（絵柄チェックのときだけ`style_check`） | Generation Detailの`基準にする`（`initPoseReference`）、絵柄チェックの`pin を差し替える` |
| `promote_profile.submit` | `generation_id`, `name`, `version` | Generation Detailの`profile に登録`（`initPromoteToProfile`） |
| `style_check.render` | `recipe`, `pose`, `axis`, `value`（行列のときだけ`angle` / `framing`と語） | 絵柄チェックの描き直しと行列の`列を描く` / `描く`（`initStyleCheck`） |
| `queue.open` | `counts` | [キュー状態](#キュー状態)pillを開く（`initNavQueue`） |
| `queue.group.click` | `kinds`, `has_request` | キュー状態パネルの行クリック（`navQueueRow`） |
| `judge.pick` | `experiment_id`, `verdict`, `seed`, `index`, `judged`, `duplicate`（既判定時のみ） | A/B judgeの投票（`initAbJudge`） |
| `compare.add` | `generation_id`, `count` | [選択モード](ui-compare.md#選択モード)でカードをcompare setに入れる |
| `compare.remove` | `generation_id`, `count` | 選択モードでカードをcompare setから外す（`initCompareBar`） |
| `compare.clear` | `count` | compareバーの`解除`（`initCompareBar`） |
| `compare.open` | `count` | compareバーの`比べる`でCompareへ遷移（`initCompareBar`） |
| `gallery.filter` | filter-formの各入力値 | Galleryのfilter送信（`initGalleryFilter`） |
| `gallery.view` | `view`, `bad` | Gallery / Bookmarksのview切り替え・bad表示トグル（`initGalleryView`） |
| `gallery.pending_apply` | `new_count`, `hidden_count`, `source`（`strip` / `pill`） | [Gallery pending changes](ui-gallery.md#gallery-pending-changes)の反映（`applyGalleryPending`） |
| `trail.template_select` | `template` | [ワークベンチ](ui-workbench.md#workbench)の 5 軌跡でテンプレートを選ぶ（`initWorkbench`） |
| `ui.error` | `action`, `message`, `status`, 該当操作のprops | 上記操作の失敗時 |
