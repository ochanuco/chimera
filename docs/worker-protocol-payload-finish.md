# Worker Protocol: payload（仕上げ）

dof、lens、photo、stage、lighting、trail、saturation の payload です。

## dof

納品の Generation の層（`layer-figure` / `layer-outline` / `layer-backdrop`）から、被写界深度ボケの絵を作る worker 実行です。

``` json
{
  "kind": "dof",
  "payload": {
    "generation_id": "abc123",
    "options": { "focus": [0.82, 0.55], "f_number": 2.8, "scope": { "backdrop": true }, "viewfinder": "off" }
  }
}
```

`generation_id` は UUID / short_id のどちらでもよく、`options` は必須です。受けるキーは次のとおりで、それ以外は 400 です。

  options        型
  -------------- --------------------------------------------------------------------------
  focus          [x, y]、各 0〜1（入力画像の幅・高さに対する割合）。必須
  f_number       1.4〜22、省略は 2.8（小さいほど強くぼける）
  scope          {figure?, outline?, backdrop?}（ぼかす層。省略したキーは true。すべて false は 400）
  viewfinder     "off"（省略時） \| "on" \| "both"
  stand_at       写真に置いた絵だけ。[x, y] \| null（photo と同じ）
  nearer         写真に置いた絵だけ。0〜1（photo と同じ）
  tilt           写真に置いた絵だけ。-1〜1（photo と同じ）
  bokeh          写真に置いた絵だけ。0〜1（photo と同じ）
  focal_length   写真に置いた絵だけ。レンズ名（photo と同じ）

奥行きは入力の元絵（`refines_generation_id` を deliver の入力へたどった絵）の `depth` asset を使います。無いか古ければ
worker が作って元絵に付けます（`cut` asset と同じ仕組み）。ボケは ComfyUI の graph で流し、背景 → フチ → 人物の順に、
オンの層だけぼかして重ねます。人物は人物の奥行き、フチは隣の人物の奥行き、背景は最も遠い面として扱います。
`viewfinder` の `"on"` は三分割グリッド・`focus` の位置のピント枠・下部のシャッター速度と F 値のバーを重ねた画像で、
`"both"` は重ねない画像と重ねた画像の 2 枚（`-dof` と `-viewfinder`）を出します。

入力にできるのは層 asset を持つ deliver の出力と、[saturation](#saturation)・[stage](#stage)・[trail](#trail)・[lighting](#lighting) の出力、切り抜き済みの描き直しの出力です。切り抜き済みの描き直しには、その redraw 自身の `depth` を使います。層の無い古い納品の絵、
dof の出力、それ以外は worker が `failed` にします（納品し直す）。trail の出力（lighting を挟んでも）は `layer-front` をキャラの上に重ねます。stage で写真に置いた絵（trail や lighting を挟んでも）は
[photo](#photo) と同じく写真の奥行きでぼかし、板の位置と高さは stage の `place` / `height` を使います。そのときだけ
`stand_at` / `nearer` / `tilt` / `bokeh` / `focal_length`（意味と既定は photo と同じ）を受け、`scope` は使いません。それ以外の絵にこの 5 つを
付けると worker が `failed` にします。柄の stage は納品の元絵の奥行きを使います。透過納品の絵に dof をかけた出力も透過のままです。出力は納品の Generation
（`is_delivered`）で、入力を `refines_generation_id` で指し、redraw・deliver・dof の入力にはなりません
（`viewfinder` を重ねていない絵は [lens](#lens) の入力になります）。chimera が検証するのは型だけです。

catalog は最上位の `dof` 節に `f_number`（`min` / `max` / `default` / `stops`）、`scope` の既定（`figure` / `outline` /
`backdrop` の bool）、`viewfinder`（`{"values": ["off", "on", "both"], "default": "off"}`）、`focus` の説明、
`guide_radius_per_f` を公開します。

## lens

納品の絵を魚眼（または逆魚眼）レンズで歪めた絵を作る worker 実行です。dof と同じく別 request で重ね、順番は
dof → lens に固定します（lens は何回でも重ねられます）。

``` json
{
  "kind": "lens",
  "payload": {
    "generation_id": "abc123",
    "options": { "center": [0.5, 0.85], "strength": 0.7 }
  }
}
```

`generation_id` は UUID / short_id のどちらでもよく、`options` は省略できます。受けるキーは次のとおりで、それ以外は 400 です。

  options        型
  -------------- --------------------------------------------------------------------------
  center         [x, y]、各 0〜1（入力画像の幅・高さに対する割合）。省略は [0.5, 0.5]
  strength       -1〜1、0 は 400。省略は 0.7。正は魚眼 / 膨らみ、負は逆魚眼 / すぼまり
  shape          "fisheye"（省略時） \| "sphere"
  radius         sphere のときだけ。0.05〜1（短辺に対する割合）、省略は 0.3。fisheye に付けると 400

歪みは ComfyUI の graph（`YukariLens`）で、納品の絵 1 枚をフチ・背景ごと曲げます。正の `strength` は入力を普通の
（rectilinear な）写真とみなして等距離射影の魚眼へ写し直し、`center` のものが膨らんで周辺が縮みます（`center` から
いちばん遠い角は動かず、そこでの半画角が `strength` × 75°）。負の `strength` はその逆写像で、中心が縮んで周辺が
伸び、画面の外を読まない分だけ拡大して切り詰めます。

`shape: "sphere"` は球面フィルターです。`center` を中心とする半径 `radius` の円の内側だけを、正面から見た半球に
貼ったように歪め、正の `strength` でボールのように膨らみ、負ですぼまります（`|strength|` は歪みなしとの混ぜ具合）。
円の外は元のピクセルのままです。

入力にできるのは納品の絵（deliver・dof・lens の出力）と、切り抜き済みの描き直しの出力です。納品していない絵と、`viewfinder` を重ねた dof の絵
（`"on"` の出力と `"both"` の 2 枚目）は worker が `failed` にします。lens の出力に dof はかけられません（奥行きと層が
ずれるので、ぼかしてから曲げる）。透過納品の絵の出力も透過のままです。出力は納品の Generation（`is_delivered`）で、
入力を `refines_generation_id` で指し、lens の入力にだけなります。photo の出力も lens の入力になります。chimera が検証するのは型だけです。

catalog は最上位の `lens` 節に `strength`（`min` / `max` / `default`）、`center`（`default` と説明）、`shape`
（`values` / `default`）、`radius`（`min` / `max` / `default` と説明）を公開します。

## photo

納品の絵のキャラとフチを 1 枚の平らな板（アクリルスタンド）として写真の中に立て、写真の奥行きで被写界深度ボケをかける
worker 実行です。写真は [写真ページ](ui-pages.md#写真photos) で登録した Generation を使います。

``` json
{
  "kind": "photo",
  "payload": {
    "generation_id": "abc123",
    "options": { "photo": "ph0t0s", "place": [0.3, 0.92], "height": 0.6, "stand_at": [0.78, 0.4], "focus": [0.78, 0.38], "f_number": 2.0 }
  }
}
```

`generation_id` は UUID / short_id のどちらでもよく、`options` は必須です。受けるキーは次のとおりで、それ以外は 400 です。
座標はすべて写真の幅・高さに対する割合（0〜1）で、出力は写真と同じ大きさです。

  options        型
  -------------- --------------------------------------------------------------------------
  photo          背景にする写真の Generation（UUID / short_id）。必須
  place          [x, y]。板の下辺の中央（スタンドの台座）を置く位置。y は 1.5 まで（1 より大きいと台座が画面の下に出て足が切れ、板を大きく見せられる）。省略は [0.5, 0.95]
  height         0.05〜1.5。板の高さ（写真の高さに対する割合）。省略は 0.7
  stand_at       [x, y] \| null。この点の写真の奥行きに板を立てる（例: 看板と同じ距離）。null / 省略は板自身の台座の位置
  nearer         0〜1。板をカメラ側へ寄せる量（正規化した奥行き）。省略は 0
  bokeh          0〜1。ピントの外れた写真の明るい点（夜の街灯など）を丸い光の玉にする強さ。省略は 0
  tilt           -1〜1。板を傾け、上端を台座よりこれだけ奥へ（負なら手前へ）。省略は 0
  focus          "subject"（省略時、板。傾けたときは板の中ほど）\| [x, y]（その点。板の上ならその高さの板の奥行き）
  f_number       1.4〜22、省略は 2.8
  focal_length   撮るレンズのフルサイズ換算の焦点距離の名前（catalog の `photo.focal_length.values`）。省略は "85mm"

入力にできるのは層 asset（`layer-figure` / `layer-outline`）を持つ deliver か saturation の出力と、切り抜き済みの描き直しの出力だけで、その背景（`layer-backdrop`）は写真に
置き換わります。写真の奥行きは写真の Generation の `depth` asset を使い、無いか古ければ worker が作って写真に付けます
（`cut` asset と同じ仕組み）。写真は奥行きで 24 枚の層に切り、層ごとにその奥行きのレンズ形のボケをかけて奥から重ね（手前のボケた物のボケは奥の景色にかぶさって広がる）、板は行ごとの奥行きで同じボケをかけるので、
看板と同じ奥行きに立てた板は看板と一緒にピントが合います。`tilt` を付けると板の奥行きが行ごとに変わるので、
顔の点にピントを合わせると、その下の体がだんだんボケます。
ボケの大きさは実際のレンズに合わせます。板を身長 1.5m のキャラとみなして、ピント面の 1mm が何 px かを決め、
口径（焦点距離 ÷ F 値）をその縮尺で写したものを無限遠のボケの直径とします。奥行きは視差（奥の端 = 無限遠）として読み、
各点のボケはその |奥行き − ピント| ÷ ピント 倍です。板を大きく（アップに）するほど、またレンズが長いほど同じ景色が大きくボケます。
選べるレンズは worker の catalog が決めるので、増やしても chimera 側の変更は要りません。板は写真の上に重ね、写真の手前の物で隠しません。
出力は納品の Generation（`is_delivered`）で、入力を `refines_generation_id` で指し、lens の入力になります。
chimera が検証するのは型と、MCP では写真の Generation が在ることだけです。

catalog は最上位の `photo` 節に各 option の既定と説明（`height` / `nearer` は `min` / `max` も）、`f_number`、
`focal_length`（`{"values": [...], "default": "85mm"}`）を公開します。`dof.photo` 節にも同じ `focal_length` が載ります。

## stage

納品の絵のキャラとフチの層を、ぼかさずに新しい背景へ置く worker 実行です（ワークベンチの「4 背景」）。写真に置くか、
背景の柄（または単色）に影付きで置くかのどちらかで、出力は層 asset を持ち続けるので、続けて [trail](#trail)・[lighting](#lighting)・
[dof](#dof) をかけられます。

``` json
{
  "kind": "stage",
  "payload": {
    "generation_id": "abc123",
    "options": { "photo": "ph0t0s", "place": [0.6, 1.15], "height": 1.05 }
  }
}
```

`generation_id` は UUID / short_id のどちらでもよく、`options` は省略できます（既定の柄に置く）。受けるキーは次のとおりで、
それ以外と、二組を混ぜたものは 400 です。`frame` は柄の組です。

  options        型
  -------------- --------------------------------------------------------------------------
  photo          写真の Generation（UUID / short_id）。あれば写真に置く
  place          photo のときだけ。[x, y]（photo kind と同じ）。省略は [0.5, 0.95]
  height         photo のときだけ。0.05〜1.5（photo kind と同じ）。省略は 0.7
  backdrop       photo が無いときだけ。背景の柄の名前（catalog の `backdrops`）か "#RRGGBB"、または "random"（下の「柄のランダム」）。省略は deliver の既定
  shadow_from    photo が無いときだけ。"n" … "nw" \| null。影を落とす光の向き。null は影なし、省略は透過納品の光の向き（無ければシーンの光の向き）
  light          photo が無いときだけ。{scene: "sunset" \| "moon", from?} \| null。背景を染めるシーン。省略は系譜の最も近い light redraw を引き継ぎ、null はなし
  frame          photo が無いときだけ。キャラを背景の箱に入れる指定（下の「frame」）か "default"（下の「既定の枠」）。省略は箱なし

### 柄のランダム

deliver と stage の `backdrop` に `"random"` を書くと、chimera が Request を作るときに、絵の recipe の柄
（catalog の `recipes[].deliver.backdrops`、無ければトップレベルの `backdrops`。仕上げ元を raw の Generation までさかのぼった
recipe で引く）のうち、夜の柄（`night: true`）を除いたものから 1 つを選んで置き換えます。夜の柄は名前で書けば使えます。保存される payload と worker が読む payload には選んだ柄の名前だけが残り、
`"random"` は残りません。柄は `idempotency_key` の SHA-256 から選ぶので、同じキーの再送は同じ柄になり、既存の行がそのまま返ります
（その間に catalog の柄の並びが変わったときだけ、別の柄になって 409 になりえます）。deliver profile の本文に `"random"` があれば、
profile を展開した後に置き換えます。柄を公開していない catalog では 400 です。

### 既定の枠

stage の `frame` に `"default"` を書くと、chimera が Request を作るときに、ワークベンチの 4 背景の`枠あり`と同じ既定の枠
`{"box": [0.05, 0.05, 0.95, 0.95], "sides": {"top": "out", "right": "out", "bottom": "out", "left": "out"}}`
（`src/lib/request-rules.ts` の `DEFAULT_STAGE_FRAME`）に置き換えます。線・縁・紙・余白は書かないので、下の「frame」のとおり
worker が catalog の `stage.frame` の既定で埋めます。影は `shadow_from` を省略すれば納品の光の向き（無ければシーンの光の向き）から付くので、
`{"backdrop": "random", "frame": "default"}` で「柄はランダム・枠あり・影あり」になります。

### frame

柄に置くときだけ、キャラとフチを背景の中の箱に入れて、枠の外へ頭などをはみ出させられます。chimera は defaults を埋めず、
省略したキーは worker が埋めます。座標はすべて、入力の納品の絵のキャンバスに対する分数（x は幅、y は高さ。範囲 -1〜2）です。

  frame.         型
  -------------- --------------------------------------------------------------------------
  box            必須。[x0, y0, x1, y1]（x0 < x1、y0 < y1）。背景を描く箱
  sides          {top, right, bottom, left}、各 "cut" \| "out" \| "behind"。省略した辺は top = "out"、ほかは "cut"
  line           {color?: "#RRGGBB", width?: 0〜5, pattern?: "solid" \| "slash"} \| null。width は入力の絵の長辺に対する %。0 と null は線なし。
                 pattern は線の柄（下の 3）
  rim            {color?: "#RRGGBB", width?: 0〜5} \| null。line の内外に沿う縁。width は長辺に対する %（片側の幅）。0 と null は縁なし
  paper          "#RRGGBB"。箱の外の色
  canvas         [x0, y0, x1, y1]、各値は同じ座標か null。出力の範囲。null の辺は下の自動で、全部 null は省略と同じ。
                 向かい合う辺が両方数のときだけ x0 < x1、y0 < y1
  expand         boolean \| {top?, right?, bottom?, left?: boolean}。省略した辺は true。辺ごとに、自動の canvas を納品のキャンバスより
                 外へ広げてよいか（下の 5）。数で固定した canvas の辺には効かない
  strokes        [{mode: "erase" \| "restore", width: 0 超〜20, points: [[x, y], ...]}]。width はペン径（長辺に対する %）、
                 points は 1〜2000 点（各座標 -1〜2）。最大 200 本、全体で 20000 点まで

`photo` と一緒には送れません（400）。範囲の逆転と点の総数は型では見えないので、chimera が組み合わせとして検査します。

下から上へ、次の順に合成します。

1.  canvas 全体を paper で塗ります。
2.  box の中に背景を box の大きさで描きます（柄は box の大きさでレンダリングし、`#RRGGBB` なら単色）。柄の座標は box の長辺で割った値で
    原点は左上なので、柄の細かさは box の長辺に比例します。
3.  box の辺を中心に枠を描きます。枠は外側の rim・line・内側の rim の 3 本で、辺をまたいで中央に置きます。
    line の太さを w、rim の太さを r（どちらも width / 100 × 長辺の px）とし、B = w/2 + r とします。rim の色でリング
    [box − B, box + B) を塗り、その上に line の色でリング [box − w/2, box + w/2) を塗ります。どちらも画素の中心で判定するハードエッジです。
    line の pattern が "slash" なら、line のリングをまず paper の色で塗り、その上に line の色で「/」の 2 本組を描きます。
    出力の画素の中心 (c + 0.5, r + 0.5) について u = (x + y) / √2、phase = u mod (2.2w) とし、s1 = 0.2 × 2.2w、s2 = s1 + 0.34w、
    太さ t = 0.14w として、被覆率は s ∈ {s1, s2} の max(clip(min(phase − s, s + t − phase) + 0.5, 0, 1)) です。向きはどの辺でも「/」で、
    キャンバス全体の縞をリングで切り抜いたものです。斜線が見えるのは width が 1.2 以上のときです。rim は pattern を取りません。
4.  キャラ（`layer-figure`）とフチ（`layer-outline`）を納品の絵と同じ位置に、keep-mask m（0〜1）を掛けて重ねます（フチが下）。
    -   m の初期値は、"cut" の辺ごとの半平面です。境界は枠の内縁（box の辺を B だけ内側へ寄せた位置。枠が無ければ辺そのもの）で、
        半平面は無限に続きます（下の辺を切ると、box の x の範囲の外でもその y より下は消えます）。縁はアンチエイリアスせず、
        画素の中心が残る側にあれば残します。"out" の辺は切らず、線に重なったキャラは線の上に描きます。
    -   "behind" の辺は、半平面の後に、その辺の枠の帯の下だけ m を 0 にします。帯は角まで含み、box の辺を px で x0, y0, x1, y1 とすると
        top [x0−B, x1+B)×[y0−B, y0+B)、right [x1−B, x1+B)×[y0−B, y1+B)、bottom [x0−B, x1+B)×[y1−B, y1+B)、left [x0−B, x0+B)×[y0−B, y1+B) です
        （画素の中心で判定）。帯の外のキャラは box の内外とも残るので、枠がキャラの上を通って見えます。B が 0 なら "out" と同じです。
    -   strokes を順に当てます。erase は m = m·(1−a)、restore は m = m + (1−m)·a です（a はアンチエイリアスしたペンの被覆率。丸い端と丸い継ぎ目）。
        mask の canvas に、erase を不透明の `destination-out`、restore を白の `source-over` で描くのと同じです。
    -   最終的なキャラの alpha は元の alpha × m なので、restore で元から無い所にキャラが増えることはありません。
5.  出力は canvas の範囲だけです。canvas が省略されたときは、m を掛けた後のキャラかフチの alpha が 0 を超える画素の bbox と、
    box を B だけ広げた矩形との和に、長辺の 4% の余白を足した範囲にします。px へは外向きに丸め、辺ごとに、expand が true なら -1 / 2、
    false なら 0 / 1（納品のキャンバスの端）に収めます。最後に canvas で数を与えた辺だけを、その値（px は round(x×W)）に置き換えます。
    worker は null の辺を埋めた canvas を出力の `parameters.frame.canvas` と `resolved_options` に記録します。

写真に置くときは photo kind と同じ置き方（キャラとフチを 1 枚の板として拡大縮小）で、出力は写真と同じ大きさです。
柄に置くときは納品の大きさのままで、シーンがあれば背景を deliver と同じくそのシーンの色に染め、影もシーンの色で背景に描きます。
シーンが無ければ影はフチの層に半透明の黒として混ぜます（背景ありの納品はもう影を持っているので、
省略時は足しません）。入力にできるのは層 asset を持つ deliver か saturation の出力（ふつうは透過納品）と、切り抜き済みの描き直しの出力だけで、それ以外は worker が
`failed` にします。切り抜き済みの描き直しを入力にしたときの影は、`shadow_from` を明示したときだけ付けます（省略は影なし）。出力（`-set`）は納品の Generation（`is_delivered`）で、入力を `refines_generation_id` で指し、
キャンバス大の `layer-figure` / `layer-outline` / `layer-backdrop` を asset に持ちます。写真に置いたときは写真を
`background` の参照に持ちます。chimera が検証するのは型と、MCP では写真の Generation が在ることだけです。

catalog は最上位の `stage` 節に各 option の既定と説明を公開します。

## lighting

stage で置いた絵のキャラとフチを、その背景の光に合わせる worker 実行です（ワークベンチの「6 光」）。背景だけ暗い・
色が違うといった浮きを抑えます。

``` json
{
  "kind": "lighting",
  "payload": { "generation_id": "abc123", "options": { "direction": "ne", "strength": 0.7 } }
}
```

  options        型
  -------------- --------------------------------------------------------------------------
  direction      "n" … "nw" \| null。その側から陰影を付ける。null / 省略は露出と色味だけ
  strength       0〜1、省略は 0.7
  scene          "sunset" \| "moon" \| null。そのシーンの光で照らす。null / 省略はなし

板のまわり（長辺の 6% の帯）の背景を環境光として読み、キャラとフチの露出と色かぶりをそちらへ寄せます（linear で
`(環境光の輝度 / 0.35) ^ (0.4 × strength)` 倍、0.35〜1.15 に収める。色かぶりは strength 1 で半分）。`direction` が
あれば、先に redraw の `light` 下塗りと同じ陰影（平らな奥行き、シルエットからの法線）を付け、明るい側を背景の
いちばん明るい光の色で染めます。`scene` があれば代わりにそのシーンの light 下塗りの陰影と色で照らし（`direction` の既定は nw）、
柄の背景も deliver と同じくそのシーンの色に染めます。写真の背景は変えません。入力にできるのは stage・trail の出力と、deliver・saturation の出力、切り抜き済みの描き直しの出力です。背景の無い入力（透過納品、切り抜き済みの描き直し）では環境光の
合わせを飛ばし、`direction` か `scene` だけで照らします（どちらも無ければ worker が `failed` にします）。lighting の出力（stage の出力からかけ直す）は worker が `failed` にします。出力（`-lit`）は納品の Generation で、照らした
`layer-figure` / `layer-outline` と `layer-backdrop`（シーンで柄を染めたとき以外は元のまま）を asset に持ち、trail の出力を照らしたときは入力の `layer-front` も持ちます。[dof](#dof) の入力になります。

catalog は最上位の `lighting` 節に `direction` と `strength` を公開します。

## trail

stage で置いた絵に、キャラに巻き付く光の軌跡を描く worker 実行です（ワークベンチの「5 軌跡」）。軌跡は 4 つの点を通り、
前の区間はキャラの上を横切り、裏の区間はキャラの後ろ（背景）を通ります。

``` json
{
  "kind": "trail",
  "payload": { "generation_id": "abc123", "options": { "template": "tsu", "rule": "split" } }
}
```

  options        型
  -------------- --------------------------------------------------------------------------
  template       string。catalog の `trail.templates[].name`。省略は `trail.default_template`（`"tsu"`）
  points         4 つの [x, y]。各座標は -1〜2 で、stage の絵の幅・高さに対する割合（枠の外にも置ける）。省略は template のもの
  front          4 つの boolean。各点がキャラの前か。省略は template のもの
  path           "curve" \| "line"。点を centripetal Catmull-Rom の曲線でつなぐか折れ線でつなぐか。省略は "curve"
  rule           "both" \| "split" \| "start"。どの区間が前に出るか（下記）。省略は "both"
  width          1〜15。絵の長辺に対する %。省略は 5
  color          "#rrggbb"。省略は catalog の `recipes[].trail.color`
  head           "light" \| "sparkle"。先端の形。省略は "light"
  head_at_end    boolean。先端を終点（4 つ目の点）に置く。false なら始点。省略は true
  in_frame       boolean。stage に枠があるとき、裏の区間を枠の箱の中に収める。省略は true
  seed           0〜2^31-1 の整数。省略は worker が選んで記録する

`rule` は、隣り合う 2 点の間の区間（3 つ）ごとに前後を決めます。`both` は両端の点がどちらも前のときだけ前、`split` は
両端の前後が違う区間を真ん中で切り替え、`start` は区間の始点に従います。

入力にできるのは stage の出力だけです。それ以外（trail の出力も）は worker が `failed` にします。chimera が検証するのは
型と範囲だけで、`options` の未知のキーは 400 です。`template` の名前が catalog にあるかは worker が見ます。出力は納品の
Generation（`is_delivered`）で、入力を `refines_generation_id` で指し、`layer-figure` / `layer-outline` と、軌跡の裏の
区間を塗り込んだ `layer-backdrop`、キャラの上に重ねる前の区間の `layer-front`（RGBA）を asset に持ちます。Request の
`parameters` は `{kind: "trail", base_generation: <入力の short_id>, ...解決した options}` で、`result.resolved_options` に
選んだ seed を含むすべての option が残ります。出力は [lighting](#lighting)（lighting の出力も `layer-front` を持つ）・
[dof](#dof)（`layer-front` をキャラの上に重ねる）・[lens](#lens)（納品の絵として）の入力になり、[photo](#photo) の入力にはなりません。

描く物は 2 段で決まります。まず plan が、options・絵の寸法・背景が明るいか（`layer-backdrop` の平均輝度 0.3R+0.59G+0.11B が 150 を
超えるか）から、描く順に並べた図形（本体・先端）と前の区間の多角形を、mulberry32 の乱数で作ります。次にそれを画素に塗ります。
ワークベンチのプレビューは同じ plan を JavaScript で組むので、同じ `seed` なら worker と同じ粒が同じ位置に並びます。plan の一致は
chagama の `tests/fixtures/trail_plan.json` を両方のテストが読んで確かめます（chimera は `test/fixtures/trail_plan.json` に写しを置く）。
画素への塗り方は違う（worker は numpy、プレビューは Canvas 2D）ので、縁のぼかしはわずかに違います。

catalog は最上位の `trail` 節にテンプレートと範囲を、各 recipe の `trail` 節に既定の色を公開します。chimera はそのまま
`list_catalog` に通し、ワークベンチのテンプレートの一覧とスライダーの範囲もここから取ります。

``` json
"trail": {
  "templates": [{"name": "tsu", "label": "つ", "points": [[x, y], …（4 つ）], "front": [false, false, true, true]}, …],
  "default_template": "tsu",
  "paths": ["curve", "line"],
  "rules": ["both", "split", "start"],
  "heads": ["light", "sparkle"],
  "width": {"min": 1, "max": 15, "default": 5},
  "point_range": [-1, 2]
}
```

テンプレートは tsu（つ）・tsu-mirror（逆つ）・z（Z）・s（S）・crescent（三日月）・diagonal（斜め）・feet（足元）・rise（昇る）です。
`recipes[i].trail` は `{"color": "#6f5c78"}`（yukari）と `{"color": "#ab6331"}`（akari）で、フチの外側の色を暗くしたものです。

## saturation

人物の彩度を圧縮する worker 実行です。絵は描き直しません。入力によって 2 通りに動きます。

- raw か描き直した絵（ワークベンチの「2 彩度」）: 人物をフチなしの透過で切り抜き、[deliver](worker-protocol-payload.md#deliver) の `saturation` と同じ
  曲線で圧縮します。中身は `outlines: []`・透過・`saturation: strength` の deliver と同じで、切り抜きの asset も入力の絵に
  付けて使い回します。この出力を deliver すると、同じ切り抜きと同じ強さでフチを描いた納品になります（「3 フチ」）。
- deliver の出力（`saturation: 0` で納品した絵）: 層ごとに圧縮し直します（下記）。deliver は既定で人物を圧縮してからフチを
  描くので、圧縮済みの納品は受けません。

``` json
{
  "kind": "saturation",
  "payload": { "generation_id": "abc123", "options": { "strength": 0.8 } }
}
```

  options        型
  -------------- --------------------------------------------------------------------------
  strength       0〜1、省略は catalog の `saturation.strength.default`（1.0）。圧縮の曲線の補正に掛ける重みで、0 は元のまま、1 は deliver の旧 repin と同じ

`options` の未知のキーは 400 です。`generation_id` は UUID / short_id のどちらでもよく、stage・trail・lighting・dof・lens・photo・
saturation の出力と、deliver の `saturation` が 0 より大きい納品（曲線が二重にかかる）は worker が `failed` にします
（chimera が検証するのは型だけです）。

deliver の出力では、`layer-figure` と `layer-outline` の両方に同じ彩度の圧縮曲線を別々にかけます（フチの色も対象）。圧縮する範囲は
各層の alpha から取り、`layer-backdrop` はそのまま通して、層を重ね直した納品の絵を出します。紫のフチ `#885b80` は strength 1 で
`#7e6988` になります。deliver の既定のフチはこの `#7e6988` です。

出力は納品の Generation（`is_delivered`）で、入力を `refines_generation_id` で指し、`parameters` に `kind: "saturation"`・
`base_generation`・`strength` を残します。描いた絵からの出力は `layer-figure` と全透明の `layer-outline` を持つフチなしの透過納品、
deliver の出力からの出力は deliver と同じ層を持ちます。どちらも続けて [stage](#stage)・[photo](#photo)・[dof](#dof) の入力にできます。

catalog は最上位の `saturation` 節に `strength` の範囲と既定（`{"strength": {"min": 0, "max": 1, "default": 1.0}}`）を公開します。ワークベンチのスライダーの初期値もここから取ります。
