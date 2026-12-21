# Domain Model: Preset

Preset のモデルです。

## Preset

承認済みの Generation から作られる、名前の付いた派生の正本です。base となる pose の
本文は chagama の `poses.py` に残り、Preset が持つのはその pose への参照と、
そこへ積んだ patches の列です（移行の段は
[worker-protocol-payload.md](worker-protocol-payload.md#preset-の移行)）。

pose の本文を chimera が持たないのは、組み立てが costume に依存する条件分岐
（gate 付きの splice、legwear の ban、shod 判定）を含むためです。catalog が publish
できるのはその分岐を通った後の prompt ペアだけで、それを保存しても
`parameters.costume` の上書きが成立しません。分岐そのものをデータとして chimera に
持たせると、chimera が prompt の語彙を解釈することになり、下の不変条件と衝突します。

Preset が解いているのは別の問題です。良かった生成の patches を名前と版の付いた
再利用可能な単位にすること。

主な属性:

``` text
id
recipe                yukari
kind                  pose | costume | expression | deliver
name                  lounge
version               1 以上。(recipe, kind, name) の中で単調増加
body_json             { recipe_pose } または { base, patches }
base_fingerprint      昇格時点の組み立て済み本文の digest（import 由来は null）
status                active | deprecated
source                import | promote
source_generation_id  promote の起点 Generation（import は null）
note
created_by            system | mcp | gui
created_at
reference             読み出し時に付く、(recipe, kind, name) の現行 pin。無ければ null
                       （「基準 render の pin」節）
```

`(recipe, kind, name, version)` が一意です。`recipe_ref` は持ちません。ブランチで
preset 空間を分けるのではなく、試したいものを新しい版として足し、request 側が版を
指名します。`recipe_ref` は node pack のコードのブランチ名だけを意味するようになります。

### body の形

`source = import` の行は chagama 側の pose への参照だけを持ちます。本文は
持ちません。

``` json
{ "recipe_pose": "lounge" }
```

import するのは pose だけです。catalog の `costumes` / `expressions` は名前の配列でしか
publish されておらず、参照にしても行が増えるだけで何も足しません。`kind` に
`costume` / `expression` が残っているのは、将来 chagama 側がそれらの base を
名前で公開したときに同じ形で載せられるようにするためです。

`source = promote` の行は prompt 本文ではなく「どの版に何を足したか」を持ちます。

``` json
{
  "base": { "recipe": "yukari", "kind": "pose", "name": "lounge", "version": 7 },
  "patches": [{ "target": "pose", "op": "append", "reason": "...", "value": "..." }]
}
```

起点 request の `parameters` のうち pose 以外の描き方（`costume` / `expression` /
`legwear` / `legwear_state` / `angle` / `framing`）と `generation.identity_override` も、
値があれば `parameters` / `identity_override` として版に載せます。patches が identity tag を
落とす版は、そのままでは worker の identity guard に止められるからです。

読み出しは解決済みの形で返します。`base` の連鎖を根まで辿り、根の `recipe_pose` 1件と、
根から指定版までの patches を順に並べた配列にします。`parameters` は根から順に重ね
（新しい版のキーが勝つ）、`identity_override` は最も新しい版の値を返します。参照を本文に解決して patches を
畳むのは worker 側の graph compiler で、`parameters.costume` の上書きは今まで通り
そこで効きます。

不変条件:

-   preset 行は物理削除しません。`deprecated` はラベルで、過去の request が指名した
    版は永久に引けます。
-   promote は既存の版を書き換えません。必ず新しい版を足します。
-   promote の起点 Generation は `rating = good` でなければなりません。Rating を書ける
    のは人間だけなので（[Rating](domain-model-generation.md#rating)）、preset の審査は人間に残ります。
-   chimera は preset の器の形だけを知り、patch の `op` の意味も pose の本文も
    解釈しません。器の形を知るのは、起点 Generation の Request から promote 後の body を
    組み立てるためです。
-   base の再現性は preset の版ではなく `git_commit` が担います。`recipe_pose` が指す
    本文は chagama の checkout の中にあり、版が固定するのは patches の層だけです。
    版が不変でも、指す先の pose は commit で動きます。
-   昇格できるのは、Request が patches を持つ generate 由来の Generation だけです。
    `generation.prompt` で全文上書きしたものと、redraw / deliver（と古い repair / masked_redraw）の
    出力は patches という概念を持たないので昇格できません。
-   昇格の入力になる patches は Request 行から取ります。`semantic.attributes.patches` は
    使いません。semantic の PUT は失敗しても生成が進み、MCP クライアントから後で
    書き換えられる場所でもあるので、正本になりません。
-   Request が記録する patches は request 自身の分だけで、pin された preset が持っていた
    patches は含みません。実際に適用された全体は「pin された版を解決した patches +
    Request の patches」で、この形なら昇格が preset 自身の patches を二重に取り込みません。
    Request は `preset_versions_json` と `patches_json` の2つで、何が適用されたかを
    重複なく記録します。
-   Request は自分が実際に解決した preset の版を記録します。`recipe_ref` はコードの
    ブランチしか指さないので、何が描かれたかを特定するのは
    `(git_commit, 解決済みの preset の版)` の組です。

### base が動くことへの備え

patches の text op（replace / remove）は本文の needle に依存し、needle が消えると worker
側で落ちます。base が参照である以上この結合は避けられないので、昇格した版にはその時点の
本文の digest を `base_fingerprint` として一緒に記録します。worker が resolution で
報告する同じ digest と突き合わせれば、その preset を使う前に「本文 X に対して昇格された
が worker は今 Y を組み立てる」と言えます。

digest の対象は pose レコードではなく、その pose を既定 costume で組み立てた prompt ペア
です。patches の needle が結び付いているのは組み上がった本文であり、組み立てには pose
レコード以外（style の共通部、costume の連結順序）も効くためです。既定 costume に固定
するのは、`parameters.costume` の上書きが正規の機能である以上、上書きして描いた本文の
digest を送ると「上書きした」と「base が動いた」が区別できなくなるからです。

``` text
sha256( canonical_json({ recipe, pose, positive, negative }) )
```

canonical JSON はキー昇順・空白なし・UTF-8 で、値は既定 costume での組み立て結果です。
chimera はこの文字列を不透明に保存し、突き合わせにしか使いません。既定以外の costume に
だけ効く編集の drift はここには出ませんが、その場合も needle 不在は worker の probe が
必ず捕まえます。

落ち方自体は静かではありません。worker は claim 直後の probe で patch の適用を試し、
落ちれば Job を1つも作らずに request を `failed` にします。fingerprint は、使おうとする
より前に気付くための層です。

### deliver プロファイル

pose/costume/expression が prompt 本文の派生なのに対し、kind `deliver` は
deliver request の `options`（docs/worker-protocol-payload.md「deliver」）をまとめて一発で
選ぶための、まったく別の問題を解いています。`options` の値は chagama が公開する
dial word か、chimera が検証しない数値で、chimera が語彙を持たないのは他の kind と同じ
ですが、base も patches も持ちません — 版ごと全文上書きの leaf です。

``` json
{ "options": { "keep_scene": true, "backdrop": "dots" } }
```

不変条件は pose/costume/expression と共有するものと、deliver 固有のものがあります。
kind `finalize` の preset と、その kind の基準 render の pin は migration 0036 が削除済みで、
新しく作れません。

-   行は物理削除しません。版は書き換えません。`promote` の起点 Generation は
    `rating = good` でなければなりません（他の kind と同じ、[Rating](domain-model-generation.md#rating)）。
-   base への参照も patches の層も持ちません。`resolvePreset` はこの body を見た時点で
    即座に返します — pose/costume/expression のように base を遡りません。
-   昇格の起点は「deliver request が産んだ Generation」であって、「Request が patches を
    持つ generate 由来の Generation」ではありません。その Generation の所属 Request
    （`kind = deliver`）が queued した時点の `payload.options`
    （profile 展開後、word は解決せずそのまま）を丸ごと body にします — 起点 Request の
    `patches_json` は見ません（そもそも持ちません）。
-   `base_fingerprint` は使いません（base という概念が無いので、base の drift を検知する
    対象がありません）。
-   request 側は `payload.profile = { name, version? }` で1つを指名し、chimera が
    その `options` を request 自身の `options` に下敷きとして展開します（明示キーが
    勝つ、明示 `null` を含む）。version 省略は最新 `active` 版です。

### 基準 render の pin

`preset_references` 行 1つが「この pose はこの render のように見えるべき」という基準を
指します。Preset の版が patches の積み重ねを表すのに対し、pin は版ではなく名前
`(recipe, 'pose', name)` に付きます — バージョンは差分の層、pin はその pose がどう見える
べきかという基準そのものだからです。MCP `set_pose_pin` が書き、`derive_request`（`replace_patches: true`、`seeds` に pin の seed）が
その基準の seed で recipe の既定（patches なし）を再度描かせます。GUI は
Generation Detail の「基準にする」から同じ pin を書けます（`POST
/api/v1/generations/{id}/pose-reference`）が、recipe/pose は指定せず、対象 Generation の
resolved raw Request から推測します（[api-labels.md](api-labels.md#pose-reference-pin)）。

pin できる Generation には条件があります。

-   `rating = good` でなければなりません（他の kind と同じ、[Rating](domain-model-generation.md#rating)）。
-   redraw / deliver（と古い repair）の出力は `resolveDerivationSource`（`derive_request` と同じ解決）で
    raw Generation まで遡ります。rating を見るのは指定した Generation 自身、pin する
    render とその seed は遡った先の raw Generation です。
-   遡った先の Request は「recipe/pose の素の render」でなければなりません: recipe が
    一致し、その pose を実際に描き、patches を持たず、その Request（kind = generate）が prompt / negative_prompt を上書きしていないこと。どれか1つでも外れれば
    409 で、満たさない条件は1回の呼び出しですべて列挙されます。
-   seed は遡った先の raw Generation を作った comfy_job の seed です。

再設定は現行の行を上書きしません。`superseded_at` で閉じてから新しい行を挿むので、
その pose に何を基準にしてきたかの履歴は消えずに残ります（Preset 本体と同じ、物理削除
しない不変条件）。

GUI の絵柄チェックが使う `buildPlainRenderRequest` は pin された seed（または明示した `seed`）で、その pose の既定
（`parameters: { pose }` のみ、costume は recipe が pose 既定を当てる、patches なし）を1件だけ描かせる generate request を
起票します。pose は Preset として存在すればよく、catalog に載っている必要はありません。
昇格（`POST /api/v1/presets/promote`）で作った pose も、pin された版を worker が解決して同じように描けます。
pin がまだ無い pose には `seed` を明示して呼ぶことで、最初の基準 render を
起こせます。
