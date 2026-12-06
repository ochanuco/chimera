# Experiment Agent: tool の振る舞い

MCP の各 tool の振る舞いです。

## tool の振る舞い

### catalog と Preset の読み取り

`list_catalog` / `get_catalog_pose` は、chagama が publish した recipe catalog のスナップショット（[api-preset.md「Recipe Catalog」](api-preset.md#recipe-catalog)）を読みます。
どちらも `recipe_ref` を省略すると `"production"` を見ます。

`list_catalog` は prompt 本文を含みません。
返すのは recipe ごとの pose / costume / expression の名前、recipe が持つ場合は `parts` と `identity_tags`、parameters、patches の語彙、deliver の dial 語彙（`dials`）、`deliver`（`defaults` / `dof` / `stroke_light` / `backdrop_color`。`deliver_generation` が省略した option をどう解決するか）と `redraw`（hires の既定 denoise を持つ `defaults`）、backdrop の一覧（`backdrops`）、git 情報です。
特定の pose の中身が要るときだけ `get_catalog_pose` でフルレコードを引きます。
パーツに分かれた recipe なら `parts` は順序付きの `{name, text}` の列で、text を連結すると positive prompt になります。
`reference` はその pose の現行の pin で、無ければ `null` です。

`list_presets` / `get_preset` は Preset（[domain-model-preset.md](domain-model-preset.md#preset)）の読み取り側です。
catalog が chagama のスナップショットであるのに対し、Preset は chimera 側の正本で版を持ちます。
`list_presets` は名前ごとに最新版を1行返し、既定は active のみ、`include_deprecated` で最新版が deprecated の名前も含めます。
`get_preset` は record と、昇格で作られた版なら base の連鎖を根から順に畳んだ patches を返します。
`version` を明示すれば deprecated の版も引けます。
kind `deliver` の Preset は record が `{options}`（`deliver_generation` の options、dial の語はそのまま）で、patches は常に `[]` です。
どちらのレスポンスにも現行の pin が `reference` で付きます。

### 基準 render の pin と昇格

`set_pose_reference` / `plain_render` は、「この pose はこう見えるべき」という基準を pin し、それを起点に同じ render を繰り返す tool のペアです（[domain-model-preset.md](domain-model-preset.md#基準-render-の-pin)）。
pin は `(recipe, pose)` の名前に付き、Preset の版には付きません。

`set_pose_reference` は `rating = good` の Generation を `(recipe, pose)` の pin にします。
redraw / deliver / repair 済みの Generation なら [derive_request](#derive_request) と同じ規則で raw の Generation まで遡りますが、rating は指定した Generation のものを見ます。
遡った先の Request が「素の render」（recipe が一致してその pose を描き、patches を持たず、起こした generate request が prompt / negative_prompt を上書きしていない）でなければ 409 で、満たさない条件は1つの 409 にまとめて返ります。
seed は遡った先の raw Generation の comfy_job から取り、記録が無ければ 409 です。
その `(recipe, pose)` の Preset がまだ無ければ 404 です。
再設定は現行の pin を `superseded_at` で閉じてから新しい行を足すので、それまでの pin も履歴として残り、レスポンスは閉じた pin を `superseded` で返します。
同じ引数での `idempotency_key` の再送は既存の pin を返し（`created: false`）、別の引数での再利用は 409 です。

`plain_render` は、その pin の seed（または明示した `seed`）で `recipe` / `pose` を patches なしの recipe 既定のまま描く generate request を1件積みます。
pose は Preset として存在すればよく（`promote_to_pose` で作った pose も含む）、catalog に載っている必要はありません。
その Preset が無いときと、`recipe_ref` の catalog が publish されていないときは 404、pin も `seed` も無ければ 409（`no reference pinned for ...; pass seed or set_pose_reference first`）です。
pin がまだ無い pose には、`seed` を渡して最初の基準 render を起こせます。
既定の `idempotency_key` は `plain:<recipe>:<pose>:<seed>:<catalog の git_commit>` なので、同じ commit のまま繰り返し呼んでも複製せず再送になります。
同じ seed と catalog でもう1件積むときは、`idempotency_key` を明示します。

`promote_to_pose` は、良かった生成をそのまま Preset の次の版にする tool です。
起点 Request から `recipe`、pin されていた preset の版（base）、`patches_json` の patches、pose レコードの fingerprint を取り、`{ base, patches }` を `(recipe, kind, name)` の次の版として足します。
`name` が既存なら新しい版、新しい名前ならその名前の version 1 で、`kind` の既定は `pose` です。
redraw / deliver / repair 済みの Generation は `derive_request` と同じ規則で raw まで遡りますが、rating は指定した Generation のものを見ます。

base は、その Generation を作った generate request が pin していた版です。
pin の無い Generation では `base_version` で明示し、どちらも無ければ 409（`no pinned preset for this generation; pass base_version`）です（chimera は base を推測しません）。
ほかに 409 になるのは、rating が good でないとき（`promote requires rating good`）、起点 Request が recipe を持たない graph-mode のとき、Request が patches を持たないとき（`promote requires a request with patches`。全文上書きと redraw / deliver / repair / masked_redraw の出力はここで弾かれます）です。
Rating を書けるのは人間だけなので、Agent が単独で preset を本番へ入れることはできません。
既存の版は書き換わらないため、昇格が過去の request の再現性を壊すこともありません。
`idempotency_key` の再送は既に作られた版をそのまま返し、同じキーで別の Generation や名前を渡すと 409 です。

`promote_to_profile` は、deliver request が産んだ rating good の Generation を kind `deliver` の Preset の新しい版にします（[worker-protocol-payload.md](worker-protocol-payload.md#deliver-profile)）。
`generation_id` が属する Request が `kind = deliver` であることを確かめ、その `payload.options`（profile 展開後、dial の語はそのまま）を新しい版の本文にします。
そういう request が無ければ 409（`generation is not a deliver-kind result; nothing to promote from`）、rating が good でなければ 409（`promote requires rating good`）です。
版の足し方と再送の扱いは `promote_to_pose` と同じです。
作った版は `deliver_generation` の `profile` で使います。

### Generation の読み取り

`list_generations` は、short_id をまだ持っていないときに起点の Generation を探す tool です。
フィルタはギャラリーと同じで自由に組み合わせられ、結果は新しい順、`limit` は既定 50、上限 200 です。
`published=true` は納品済み Generation の索引で、返る各 Generation は `look:<pose>` タグも持ちます（[domain-model-generation.md](domain-model-generation.md#publication)）。
`reference=true` は `set_pose_reference` で現在 pin されている Generation の索引です。
rating は人間の判定として読むもので、Agent が書くものではありません。

`get_generation` は、REST の `GET /api/v1/generations/{id}` と同じ `src/lib/generations.ts` を呼ぶ別窓口です。

`request` は、その Generation が属する Request です（`{id, short_id, kind, recipe, raw_instruction, prompt, negative_prompt, parameters, patches, preset_versions, git_commit, git_dirty, drawn_pose}`）。
`prompt` / `negative_prompt` は Request の先頭 Job の render_facts から取ります。
`siblings`（`{id, short_id, image_width, image_height, comfy_output_index}` の配列）は、同じ Request の他の Generation です。

`request.drawn_pose`（`{recipe, pose, reference}`）は、その Generation が描いた pose と、その pose の現行の pin です。
`reference` は `get_catalog_pose` と同じ形（pin が無ければ `null`）で、Request が pose を持たなければ `drawn_pose` 自体が `null` です。
`get_generation` の `pose_reference`（この Generation 自身が pin か）とは別物です。

`refines_generation`（`{id, short_id, rating}`）は、redraw / deliver / repair / masked_redraw の出力 Generation について、その `refines_generation_id` が指す元の Generation です。
raw Generation では `null` なので、仕上げ済みの ID だけ渡されても `get_generation` で元の Generation を引けます。

`get_generation` の `comfy_job.prompt_not_reusable` が null でない Generation（repair / masked_redraw の出力と、古い repair 付き finalize の出力）は、render_facts の prompt が mask 領域用に削られています。
これを generate の prompt として使わず、その Generation から `derive_request` を起こします（[api-generation.md](api-generation.md#generation-context)）。

`get_generation_lineage` は Request 単位で祖先と子孫を辿ります。
各ノードは `{depth, via, purpose_or_kind, request: {id, short_id, recipe, raw_instruction, created_at}, generations}` です。
祖先は「この Request が材料に使った Generation の Request」（`via: "reference"`、`purpose_or_kind` は素材参照の purpose）と「この Request の Generation が仕上げ元にした Generation の Request」（`via: "refinement"`、`purpose_or_kind` は仕上げた Request の kind、例えば `deliver`）の両方を含み、子孫はその逆方向です。
同じ Request を二度訪れず、`depth` 段目で止まります。

### derive_request

Experiment を経由しない単発の派生（「この Generation のポーズを少し変えて3枚」）は `derive_request` で積みます。
Experiment のサイクルに乗せるなら `create_experiment` / `create_run` を使います。

`derive_request` は既存の Generation を起点に `kind: "generate"` の requests 行を積みます。
`from_generation_id` が redraw / deliver / repair / masked_redraw 済みの Generation なら、`refines_generation_id` を generate の Request に着くまで辿って raw の Generation まで遡ってから起点にします。
仕上げの Request の `parameters` は仕上げの payload で、generate parameters ではないためです。
連鎖の途中の Generation が仕上げ元を持たない（辿れない）仕上げの Request なら 409 です。

起点 Request から引き継ぐのは `recipe`、`parameters`、`patches_json` の patches、`preset_versions_json` の preset の pin です。
`parameters` は上書きマージ、`patches` は既定で追記、`replace_patches: true` なら丸ごと置き換えます。
patches を Request から取るのは、`semantic.attributes.patches` が後から書き換わりうるためです（[domain-model-preset.md](domain-model-preset.md#preset)）。
Request の `patches_json` が持つのは request 自身の分（α）だけで、preset の分は pin が運びます。
引き継いだ pin は新しい payload の `generation.presets` に載り、`parameters` の該当 kind は Request に記録された `recipe_pose` ではなく pin の `name` に戻します。
Request の `parameters` は worker が preset を解決した後の値なので、そのままコピーすると pin が外れ、`lounge-relaxed@3` からの派生が素の `lounge` になります。
`identity_override` は起点から引き継がず、渡したときだけ `generation.identity_override` に載ります。

起点 Request が recipe を持たない graph-mode の Request なら 409 です。
起点 Request が patches を持ちながら preset の pin を持たず、その recipe に Preset がある場合も 409 です。
その patches は pin が入る前の preset 本文に対して書かれています。
worker は pin が無ければ現行の版を解決するので、そのまま引き継ぐと text op が needle 不在で落ち、request を積んでから失敗します。
`replace_patches: true` で現行の preset に対して組み直すか、pin を持つ Request を起点にします。
その recipe に Preset が1件も無ければ、patches はそのまま引き継ぎます。
引き継ぐ親の patches は文法検査せず、chimera は op の意味も読まないので、needle に依存する op だけを選り分けることはしません。
文法検査（[generation-request.md](generation-request.md#作成時の文法検査)）の対象は、この呼び出しで渡した `patches` だけです。
`seeds` を渡すなら要素数は `count` と一致しなければなりません。

`reference` は、起点 Generation への purpose `"derive"` の Reference として payload に載ります。
遡った場合は、指定した Generation への purpose `"derive"` / aspect `"delivered"` の Reference も併せて載ります。
レスポンスの `derived_from` には、指定した Generation（`requested`）と実際の起点 Generation（`source`）の両方の id / short_id が入ります。

表情、背景、ポーズだけを変える派生は、`prompt.positive` 全体の replace ではなく `prompt.positive.<part>` を target にした patch で書きます。
パーツ名は `get_catalog_pose` の `parts` です。
全文 replace は recipe の `identity_tags` を落としやすく、worker はそれを消す patches や prompt override を持つ request を failed にします。
identity を意図して変えるときだけ `identity_override` に理由を渡します。
`create_request` で generate の payload を手で組むときも同じ規則です（[worker-protocol-payload.md「prompt のパーツ単位 patch」](worker-protocol-payload.md#prompt-のパーツ単位-patch)、[「identity の上書き」](worker-protocol-payload.md#identity-の上書き)）。

### 仕上げ（redraw / deliver）

`redraw_generation` / `deliver_generation` は、`create_request(kind: "redraw" | "deliver", ...)` と同じ requests 行を積む専用窓口です。
`generation_id` を解決して `payload.generation_id` に short_id を詰め、`options`（deliver は `profile` も）を渡されたときだけ payload に載せます（`redraw_generation` は `options` が必須）。
options は REST の payload と同じ zod スキーマで検証します。
`create_request` で payload を手で組む代わりに、これらを使います。
どれも出力は source Generation を仕上げ元（`refines_generation_id`）とする Generation として記録されます。
options の語彙と既定値は [worker-protocol.md](worker-protocol.md) の「[redraw](worker-protocol-payload.md#redraw)」「[deliver](worker-protocol-payload.md#deliver)」節が正本です。

頼まれた絵を描いて渡すときの規定の流れは、WebUI ワークベンチのフェーズ順（描き直し › 彩度 › フチ › 背景）と同じです。下書きを描いて見せる → 選ばれた絵を `redraw_generation`（hires 2048）→ `saturation_generation` → `deliver_generation`（`backdrop: null` の透過、フチ）→ `stage_generation`（`frame: "default"` と柄の背景、枠）。stage の出力が仕上がりで、deliver の出力はフチだけで枠付きの背景を持ちません。lighting / dof / lens / photo は頼まれたときだけ足します。この流れは MCP の instructions（手順 8）と、redraw / saturation / deliver / stage の tool 説明にも出します。他の agent が MCP の説明だけで同じ所まで仕上げられるようにするためです。

`redraw_generation` は同じ seed で大きく描き直します。受ける method は `hires` だけで、長辺を `hires`（64 以上の整数、必須。ワークベンチは 2048 / 2560 / 3072）で渡します。`denoise` は省略すると 0.45 です。
入力は Anima の generate の出力だけで、納品済みの絵は受けません。

`deliver_generation` は切り抜いて背景・フチのリスト・光源などを付けます。フチの形は `outline_style` で、省略すると `outlines` が無ければ `extruded`（光の反対側へ押し出した立体のフチと影）、あれば `flat`（行どおり）です。`outlines` は内側から外側へ最大 6 本の `{color, width}` で、省略は catalog の既定、`[]` はフチも影もなしです。ボケは `dof_generation` が別 request で付けます。
切り抜きの asset（alpha / depth / cut）は最初の deliver が作って入力の Generation に付け、同じ絵への次の deliver は使い回します。
`light` を省略すると、系譜でいちばん近い `light` method の redraw の光源を引き継ぎ、紫縁の向きもそれに揃います。
`backdrop: null` は透過納品（`transparent: false` なら除く）で、`transparent: true` はその明示形です。
`dof_generation` は deliver の出力のうち層 asset を持つ絵だけを受け、`focus`（0〜1 の `[x, y]`）が必須です。`f_number`（1.4〜22）・`scope`（`figure` / `outline` / `backdrop` の bool）・`viewfinder`（off / on / both）の既定は `list_catalog` の最上位 `dof` 節です（[worker-protocol-payload-finish.md](worker-protocol-payload-finish.md#dof)）。
`lens_generation` は納品の絵（deliver・dof・lens の出力、ビューファインダーを重ねた絵は除く）を受け、`strength`（-1〜1、0 不可。正は魚眼、負は逆魚眼）と `center`（0〜1 の `[x, y]`）、`shape`（`fisheye` 画面全体 / `sphere` 球面フィルター）、`radius`（sphere の円の半径、短辺比 0.05〜1）の既定は `list_catalog` の最上位 `lens` 節です。ぼかしてから曲げる順で、lens の出力に dof はかけられません（[worker-protocol-payload-finish.md](worker-protocol-payload-finish.md#lens)）。
段階に分けるなら、`saturation_generation`（描いた絵の彩度をフチの前に圧縮するなら。`strength` の既定は `list_catalog` の最上位 `saturation` 節）→ 透過で deliver（saturation の出力なら同じ強さのままフチを描く）→ `stage_generation`（写真か柄に置く）→ `trail_generation`（光の軌跡をキャラに巻き付ける。入力は stage の出力だけ）→ `lighting_generation`（背景の光に合わせる）→ `dof_generation`（写真に置いた絵は写真の奥行きでぼけ、`stand_at` / `nearer` / `tilt` / `bokeh` も受ける）の順です。一度に済ませるなら `photo_generation` で、層 asset を持つ deliver の出力と、写真ページで登録した写真の short_id（`photo`）を受けます。看板にもピントを合わせたいなら `stand_at` と `focus` に看板の座標、キャラだけ映えさせるなら `focus: "subject"` のまま板を手前に置く（`place` を手前、または `nearer`）。顔にピントを合わせて体をぼかすなら `tilt`（0.3〜0.6 くらい）を付けて `focus` に顔の座標。夜の写真の街灯を玉ボケにするなら `bokeh`（0.6〜1）。既定は `list_catalog` の最上位 `photo` 節です（[worker-protocol-payload-finish.md](worker-protocol-payload-finish.md#photo)）。
省略した option の既定は `list_catalog` の `recipes[].deliver.defaults` です。

`deliver_generation` の `profile`（`{name, version?}`）は、source Generation の recipe の kind `deliver` の Preset を解決して options の土台にします。
展開は `create_request` の deliver payload と同じ処理を通ります（[deliver profile](worker-protocol-payload.md#deliver-profile)）。
options に同じキーがあればそちらが勝ち、明示の `null` も上書きとして扱います。

### create_experiment

バリアントを比べたいときの入口です。
指示1つにつき Experiment を1つ作り、比べたい案を arm として並べます。

``` json
{
  "name": "表情の比較",
  "recipe": "yukari",
  "parameters": { "pose": "lounge" },
  "seeds": [11, 22, 33],
  "arms": [
    { "label": "control" },
    { "label": "smile", "instruction": "少し笑う", "patches": [ { "target": "prompt.positive.expression", "op": "replace", "value": "smile", "reason": "笑顔に寄せる" } ] }
  ],
  "idempotency_key": "..."
}
```

`recipe` は `base_recipe`、`parameters`（`count` を含められる）と `seeds` は `base_parameters` になります。
`seeds` を渡すと全 arm が同じ seed で描画されるので、列が比べられます。このとき `count` は省略します。
arm は 1〜9 個で、`label` は呼び出しの中で一意にします。
`patches` は Run の `overrides.patches` と同じ形で、1つの arm では1つの側面だけを変え、prompt は `prompt.positive.<part>` の部品単位の target で書きます。
patches を持たない arm が control（基準）なので、control も arm として含めます。
patches は作成時に、既定の `recipe_ref` のカタログの文法で検査し、どれかの arm が違反していれば `arms.N.patches.M.field: message` の tool error にして、Experiment も Run も作りません。

arm は並び順に Run になります。
Run の `idempotency_key` は `{idempotency_key}:arm:{index}`、`objective` は `instruction`（省略時は `label`）、`variables` は `{ "arm": label }`、`overrides` は `{ "patches": patches ?? [] }` です。
作った Run の request ごとに WorkerHub へ `queued` を通知します。

同じ `idempotency_key` の再送は、何も作らず既存の Experiment と Run を返し、`created: false` になります。
同じキーを別の arms（件数かラベルが違う）で呼ぶと 409 です。
再送時に arm の Run が一部だけ欠けていれば、欠けた分だけを作ります。
文法検査は再送の判定の後に、これから作る arm にだけ行うので、受理済みの呼び出しの再送は、その後にカタログが変わっても既存の Experiment を返します。

結果の `experiment.url` は `/experiments/{short_id}` で、そのページの Compare セクションが arm を列に、seed を行の切り替えにして並べます（[ui-experiment.md](ui-experiment.md#experiment-view)）。
`compare_url` はそのセクションへのアンカー付きの URL です。

### sweep_patch

1つの patch 集合を、pin 済みの全 pose に一度に当てて pin と見比べたいときの入口です。

``` json
{
  "recipe": "yukari",
  "name": "表情を少し笑わせる",
  "patches": [ { "target": "prompt.positive.expression", "op": "replace", "value": "smile", "reason": "笑顔に寄せる" } ],
  "idempotency_key": "..."
}
```

`poses` を省くと、recipe の現在の pin（`preset_references`）と pose Preset の両方を持つ pose すべてが対象です。
pin があっても pose Preset が無い pose は対象から外し、結果の `skipped`（`[{ pose, reason }]`）に載せます。
`poses` を渡すときに pin か pose Preset の無い pose が含まれていれば、その pose を列挙した tool error にして何も作りません。
対象の pose が1つも残らない recipe も tool error です。

pose・pin・Preset・patches の検査はすべて何かを書く前に済ませるので、検査で落ちた呼び出しは Experiment も Run も request も残しません。

Experiment を1件作り、pose ごとに Run を1件ずつ作ります。control の Run は作りません。基準は pin 自身です。
Run の `overrides` は `{ "patches": patches, "parameters": { "pose": pose }, "seeds": [pin の seed] }`、`objective` は pose 名、
`variables` は `{ "arm": pose, "pose": pose }`、`idempotency_key` は `{idempotency_key}:pose:{index}` です。
Experiment の `base_recipe` は `recipe`、`base_parameters` は空です。
`patches` は `create_experiment` の arm の patches と同じ語彙と同じ作成時の文法検査を通ります。`identity_override` は受けません。

同じ `idempotency_key` の再送は何も作らず既存の Experiment と Run を返し、`created: false` になります。
同じキーを別の pose の構成で呼ぶと 409 です。再送時に Run が一部だけ欠けていれば、欠けた pose だけを作ります。

結果の `experiment.check_url` は `/check?sweep={short_id}` で、絵柄チェックの比較ビューアが右側に各 pose の sweep の結果を出します（[ui-workbench.md](ui-workbench.md#絵柄チェック)）。
`experiment.url` のページでは、Compare セクションが pose を列にした1行で並べます（[ui-experiment.md](ui-experiment.md#experiment-view)）。

### Experiment サイクルの tool

Run の代表 Generation を選んだあと、その Generation を見て次の一手を決める段になったら `get_generation` / `get_generation_lineage` を使います。

`create_run` の `overrides` は `{}` か `{"patches": [...]}` 形の diff だけを受け付けます。
各 patch は `{target, op, reason, ...}` で、`reason` は必須です。
target / op の語彙は recipe のもので、chimera は定義しません。
作成時には、既定の `recipe_ref` のカタログが公開する `patches` の文法（op の種類、op ごとの `value` / `old`、許可キー）で `overrides.patches` を検査し、違反は `overrides.patches.N.field: message` の tool error です（[generation-request.md](generation-request.md#作成時の文法検査)）。
値の制約や part の実在は worker が決めます。
`{"pose": "...", "costume": "...", "count": 1}` のような base_parameters 形のオブジェクトは 400（tool error）で拒否します。
生成パラメータは Experiment の `base_parameters` に属し、Run ごとには変わりません。
`variables` は、graph では表せない要因を平らな map で持つ任意の欄で（例 `{"prompt_variant": "socks-v2"}`）、Experiment の facts table に列として出ます。

Agent は `create_run` を呼ぶたびに、意図した Run 1件につき1つの `idempotency_key` を生成して渡します。
Run は削除できないため、レスポンスを失ってからキーなしで再試行すると重複 Run が恒久的に残ります。

`create_run` の結果は `run.request_id` を含みます。
Experiment に `base_recipe` があり status が active / stabilized なら、Run 作成と同じトランザクションで requests 行が自動起票され（[worker-protocol-resume.md「ExperimentRun 由来の generate」](worker-protocol-resume.md#experimentrun-由来の-generate)）、その id が入ります。
条件を満たさなければ `null` で、Agent は `create_request(kind: "generate", ...)` で明示的に積みます。

### requests キューに積む tool

requests 行を積む tool と、その行の `created_by` は次の通りです。

| tool | kind | created_by |
| --- | --- | --- |
| `create_experiment` / `create_run`（自動起票） | `generate`（`run_id` 付き、`idempotency_key` は `run:{run_id}`） | `system` |
| `create_request` | 指定した kind | `mcp` |
| `derive_request` / `plain_render` | `generate` | `mcp` |
| `redraw_generation` / `deliver_generation` / `dof_generation` / `lens_generation` / `photo_generation` / `stage_generation` / `trail_generation` / `lighting_generation` / `saturation_generation` | `redraw` / `deliver` / `dof` / `lens` / `photo` / `stage` / `trail` / `lighting` / `saturation` | `mcp` |

`create_experiment` / `create_run` 以外は `POST /api/v1/requests` と同じ `src/lib/requests.ts` の `createRequest` を通り、preset の pin と deliver profile の展開もそこで hash の計算より前に行います。
Run 作成の自動起票も同じ規則で pin してから hash を取るので、同じ内容の request はどの経路でも同じ hash になります。
worker から見える requests 行の形と claim / 状態遷移は、REST で積んだ行と変わりません。
新しく積んだ行は WorkerHub に `queued` として通知します（[worker-protocol-hub.md](worker-protocol-hub.md#段階-3-workerhub)）。
スリープ中の GPU 機もこのとき起こすので、積んだ直後に `get_gpu_status` が `sleeping` / `waking` でも、行は起床後に claim されます（[worker-protocol-hub.md](worker-protocol-hub.md#gpu-機の起床)）。

`create_request` は kind ごとの payload 封筒（generate なら `schema_version` / `request` / `generation`）を REST と同じ規則で検証し、`created_by` は受け取りません。
generate の `generation.patches` は、`recipe_ref`（省略時は既定）のカタログが文法を公開していれば、その文法でも検査します（[generation-request.md](generation-request.md#作成時の文法検査)）。
同じ `idempotency_key` に同じ kind / payload を渡すと元の行を返し（`created: false`）、別の kind / payload を渡すと 409 です。
この再送の規則は requests 行を積むすべての tool に共通です。
`get_request` / `list_requests` は読み取りだけで、claim はしません。

### Observation と Publication

`list_observations` / `get_observation` / `record_observation` は Observation（[domain-model-experiment.md](domain-model-experiment.md#observation)、[api-preset.md](api-preset.md#observation)）の窓口です。
Observation は Experiment / Run と同じ一時記録で、作られてから 14 日で消えます（[domain-model-experiment.md「一時記録の期限」](domain-model-experiment.md#一時記録の期限)）。
試行の結果として残すものは Generation の semantic に書き、評価は人間の rating に任せます。記録は履歴であって現行の規則ではありません。
各 reason は観測した pose / seed / タグブロック / canvas に限った話で、タグ一般についての主張ではありません。

`record_observation` は pose と component の少なくとも一方を必須とし、`observed_at`（import 由来の記録日の欄）は受けません。
記録しても pose recipe は変わりません。
Observation は append-only で、先の Observation を覆すときは `supersedes_id` で指し、先の行は書き換えも削除もしません。
`idempotency_key` は記録したい観測ごとに新しく渡します。
同じキーの再送は既に作った行を返し、同じものを測り直して同じ結果が出たときも別の観測として別のキーを使います。

`record_publication` は Publication（[domain-model-generation.md](domain-model-generation.md#publication)、[api-labels.md](api-labels.md#publication)）を1件追記するだけの tool で、X への投稿そのものはしません。
`url` は省略でき、後から `PATCH /api/v1/publications/{id}` や Generation Detail 画面で埋められます。
`idempotency_key` は記録したい投稿ごとに新しく渡し、同じキーの再送は既に作った行を返します。
