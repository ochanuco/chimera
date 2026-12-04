# Management API: Experiment

Experiment のサイクル（Experiment、Run、Promotion）と PairwiseJudgment の API です。

## Experiment

Experiment は検証テーマの単位です（詳細は `domain-model.md` の Experiment
/ ExperimentRun / ExperimentPromotion 参照）。`{id}` はUUID / short_id
のどちらでも受けます。

### Create Experiment

``` text
POST /api/v1/experiments
```

``` json
{
  "name": "黒タイツ+薄紫ソックスの分離",
  "description": "結月ゆかりの脚部で黒タイツと薄紫ソックスを安定して分離する",
  "base_recipe": "dq3",
  "base_generation_id": "..."
}
```

`status` は常に `active` で作成されます。`base_generation_id`
はUUID / short_idのどちらでも受け、保存するのはUUIDです。存在しなければ404です。

`base_parameters` は語彙を解釈しないJSONオブジェクトですが、`seeds` だけは検証します。
`seeds` は0以上の整数1〜16個の配列で、指定するとこのExperimentの全Runが同じseedで描画され
（自動起票するrequestの `request.seeds` にこの配列、`request.count` にその件数が入り、
generation.parametersには入りません）、`count` を併記する場合は `seeds` の件数と
一致させます。形が違う、または件数が食い違う場合は、作成・PATCHとも400です。

### List Experiments

``` text
GET /api/v1/experiments
```

主なquery:

``` text
status
bookmark
limit
offset
```

`status` に候補外の値を渡すと400です。

`updated_at` DESC順です。Run / Promotion の作成・更新でも Experiment
の `updated_at` が進みます。

``` json
{
  "items": [
    {
      "id": "...",
      "short_id": "abc123",
      "name": "...",
      "description": "...",
      "note": null,
      "status": "active",
      "base_recipe": "dq3",
      "base_generation_id": "...",
      "bookmark": false,
      "created_at": "...",
      "updated_at": "...",
      "completed_at": null,
      "run_count": 3,
      "latest_run": {
        "id": "...",
        "run_index": 3,
        "created_at": "...",
        "evaluation_overall": "fail"
      }
    }
  ]
}
```

### Get Experiment

``` text
GET /api/v1/experiments/{id-or-short-id}
```

List item と同じフィールドに加え、`tags` と `runs`（`run_index`
昇順。各 Run に `request` / `generation` が付く）、`promotions` を返します。

``` json
{
  "id": "...",
  "short_id": "abc123",
  "name": "...",
  "description": "...",
  "note": null,
  "status": "active",
  "base_recipe": "dq3",
  "base_generation_id": "...",
  "bookmark": false,
  "created_at": "...",
  "updated_at": "...",
  "completed_at": null,
  "tags": ["legwear"],
  "run_count": 1,
  "runs": [
    {
      "id": "...",
      "experiment_id": "...",
      "run_index": 1,
      "parent_run_id": null,
      "generation_id": "...",
      "overrides": { "pose": { "hip_rotation": 4 } },
      "objective": "...",
      "evaluation": null,
      "decision": null,
      "note": null,
      "created_at": "...",
      "updated_at": "...",
      "request": { "id": "...", "short_id": "...", "thumbnail_url": "...", "thumbnail_generation_short_id": "..." },
      "generation": { "id": "...", "short_id": "..." }
    }
  ],
  "promotions": []
}
```

### Update Experiment

``` text
PATCH /api/v1/experiments/{id-or-short-id}
```

``` json
{
  "status": "stabilized"
}
```

許可されていない status 遷移（`domain-model.md` の Experiment
遷移表参照）は409です。

`base_generation_id` はUUID / short_idのどちらでも受け、存在しなければ404です。
明示 `null` でクリアできます。

## ExperimentRun

### Create Run

``` text
POST /api/v1/experiments/{id}/runs
```

``` json
{
  "overrides": {
    "patches": [
      { "target": "prompt.positive", "op": "append", "value": ", light purple thighhigh socks", "reason": "ソックスの縁を明示する" }
    ]
  },
  "objective": "ソックスとタイツの境界を明確にする",
  "parent_run_id": "...",
  "idempotency_key": "..."
}
```

`run_index` は Experiment 内で自動採番されます。Run の結果の Request は `requests.run_id` で引きます。
`batch_id` は受け付けず、渡すと 400 です（`batch_id is no longer supported; runs link to requests via run_id`）。
作成時点の Run にはまだ結果の Request が無いので、`generation_id` を渡すと 409 です。

`idempotency_key` は省略可能です。渡した場合、同じキーの再送は新規作成せず既存
Run を返します（新規作成は201、再送は200）。同じキーを別の Experiment へ渡すと
409です（そのキーは既に他所で使われています）。

`overrides` は `{}` か `{"patches": [...]}` のどちらかで、それ以外のキーが
トップレベルにあると400です。各 patch は `target` / `op` / `reason`
を持つオブジェクトで、いずれも非空文字列である必要があります（`value` /
`old` の有無・型は封筒では検証しません）。`pose` / `costume` のような生成パラメータは
overrides ではなく Experiment の `base_parameters` に属します。同じ検証は
PATCH /api/v1/experiment-runs/{id} と Promotion の `promoted_overrides`
にも適用されます。作成時にはさらに、既定の `recipe_ref` のカタログが `patches` の文法を公開していれば
その文法でも検査し、違反は `overrides.patches.N.field: message` の形で400です（PATCH と
`promoted_overrides` には掛けません。[generation-request.md「作成時の文法検査」](generation-request.md#作成時の文法検査)）。

`variables` は省略可能な、キー文字列 → `string | number` のフラットな
マップです（ネストしたオブジェクト・配列・真偽値・null は400）。プロンプトの
バリアント名など、グラフからは読み取れない要因を CLI / 人間が書き添えるための
注記で、`overrides` と違い結果が付いた後でも
PATCH /api/v1/experiment-runs/{run_id} で変更できます（`variables: null`
でクリア）。Experiment View の facts テーブルでは `variables.<key>` という
追加列として表示されます。

レスポンスは Run の各フィールドに加え `request_id` を含みます。Experiment に
`base_recipe` があり status が active / stabilized なら、この Run 作成と同じ
トランザクションで chimera が `kind = generate` の requests 行を自動起票し、
その id が入ります。それ以外は `null` です
（[worker-protocol-resume.md](worker-protocol-resume.md)「ExperimentRun 由来の generate」）。

### List Runs

``` text
GET /api/v1/experiments/{id}/runs
```

``` json
{ "items": [ /* Get Experimentの`runs`と同じ形 */ ] }
```

### Get Run

``` text
GET /api/v1/experiment-runs/{run_id}
```

Run の各フィールドに加え、`request` / `generation` と以下を返します。

``` json
"experiment": {
  "id": "...",
  "short_id": "abc123",
  "name": "...",
  "status": "active",
  "base_recipe": "dq3"
}
```

### Update Run

``` text
PATCH /api/v1/experiment-runs/{run_id}
```

``` json
{
  "evaluation": {
    "overall": "fail",
    "aspects": { "pose": "pass", "anatomy": "pass", "clothing": "fail", "composition": "pass" },
    "notes": ["sock/tights boundary is ambiguous"]
  },
  "decision": {
    "action": "retry",
    "reason": "legwear separation failed",
    "next_overrides": { "prompt": { "positive_append": ["distinct sock cuff"] } }
  }
}
```

`generation_id` はUUID / short_idのどちらでも受け、attach専用でnullを受けません。`batch_id` は受け付けず400です。`evaluation`
/ `decision` / `variables` は明示nullでクリアできます。

409のケース:

-   結果の Request が付いた、または Generation がattach済みのRunで `overrides` を変更しようとした
-   既にattach済みの `generation_id` を別のものへ付け替えようとした
-   結果の Request が無い Run、または結果の Request に属さない Generation へ `generation_id` を付けようとした

## ExperimentPromotion

### Create Promotion

``` text
POST /api/v1/experiments/{id}/promotions
```

``` json
{
  "source_run_id": "...",
  "target_path": "recipes/yukari/legwear.py",
  "note": "..."
}
```

`target_repository` の既定値は `chagama` です。`promoted_overrides`
省略時は `source_run_id` の Run の overrides をそのまま昇格対象とします。`status`
は常に `proposed` で作成されます。

### List Promotions

``` text
GET /api/v1/experiments/{id}/promotions
```

``` json
{ "items": [ /* Promotionの配列 */ ] }
```

### Get Promotion

``` text
GET /api/v1/promotions/{promotion_id}
```

### Update Promotion

``` text
PATCH /api/v1/promotions/{promotion_id}
```

``` json
{
  "status": "applied",
  "commit_sha": "a1b2c3d",
  "pull_request_url": "https://github.com/.../pull/12"
}
```

`pull_request_url` は `http` / `https` のみ受け付けます。保存値は Web GUI の
リンクとして描画されるため、実行可能なスキームを保存時点で弾きます。

409のケース:

-   `proposed` 以外からの status 遷移（`applied` / `rejected` は終端）
-   `proposed` 以外の状態で `promoted_overrides` を変更しようとした

Experiment の tag / bookmark は Tags / Bookmark 章の endpoint を使います。

## PairwiseJudgment

同じseedのbaseline run / arm runの生成結果を人間が盲検で対比較した結果です。
Web GUIの `/experiments/{id}/ab` (A/B Judge View, [ui-experiment.md](ui-experiment.md#ab-judge-view)参照)
から作られます。

### Create Judgment

``` text
POST /api/v1/experiments/{id}/judgments
```

``` json
{
  "baseline_run_id": "...",
  "arm_run_id": "...",
  "seed": 12345,
  "left_generation_id": "...",
  "right_generation_id": "...",
  "verdict": "right"
}
```

`left_generation_id` / `right_generation_id`
はA/B画面が表示時にランダムに割り当てた向きで、`verdict`
はその向きに対する回答（`left` / `right` / `tie`）です。レスポンスは以下を返します。

``` json
{
  "id": "...",
  "experiment_id": "...",
  "baseline_run_id": "...",
  "arm_run_id": "...",
  "seed": 12345,
  "left_generation_id": "...",
  "right_generation_id": "...",
  "baseline_generation_id": "...",
  "verdict": "right",
  "winner": "arm",
  "judged_at": "...",
  "reveal": {
    "left": { "run_id": "...", "run_index": 1, "role": "baseline" },
    "right": { "run_id": "...", "run_index": 2, "role": "arm" },
    "render_diff": [
      { "column": "checkpoint", "baseline": "yukari-v3", "arm": "yukari-v4" },
      {
        "column": "positive",
        "baseline": "1girl, outdoors",
        "arm": "1girl, outdoors, smiling",
        "delta": "+smiling"
      },
      { "column": "variables.prompt_variant", "baseline": null, "arm": "socks-v2" }
    ]
  }
}
```

`winner`は`verdict`と`baseline_generation_id`（作成時に各Generationの所属Requestから
決めたbaseline側のGeneration）から導いた`baseline` / `arm` / `tie`です。Experiment / Run が
期限で消えた後のjudgmentは`experiment_id` / `baseline_run_id` / `arm_run_id`がnullになります。

`reveal` は判定後（このレスポンスと、Judgment Summary の
`pairs[].render_diff`）にだけ現れます。A/B画面自体は判定前に確定情報を
一切埋め込みません（盲検を保つため）。`render_diff` は baseline run /
arm run それぞれの render_facts サマリ（`RENDER_FACT_COLUMNS` に続けて
`positive` / `negative`（pass 1 の prompt テキスト）、`variables` は
`variables.<key>` という列名で合流）を比較し、値が異なる列だけをこの順で
返します（`src/lib/render-facts.ts` の `diffFactSummaries`）。`positive` /
`negative` の列は `baseline` / `arm` の生テキストに加えて、
`promptDelta`（`src/lib/render-facts.ts`）が作るコンパクトなトークン差分を
`delta` に持ちます（追加トークンは `+token`、削除は `-token`、重み変化は
`w:(token before→after)`、両セクションは ` · ` で連結。差分が無ければ
`delta` フィールド自体を省略）。

400のケース:

-   `baseline_run_id` と `arm_run_id` が同じ
-   `baseline_run_id` / `arm_run_id` が別のExperimentのRun
-   baseline run と arm run が同じ request を指している
-   `left_generation_id` / `right_generation_id`
    がbaseline runのrequestとarm runのrequestから一つずつになっていない
-   `left_generation_id` / `right_generation_id` の `seed` が `seed` フィールドと一致しない

409のケース:

-   `baseline_run_id` / `arm_run_id` のいずれかに結果の Request（`requests.run_id` がその Run を指す done の generate Request）が無い
-   同じ `(baseline_run_id, arm_run_id, seed)` に対する2回目のjudgment

### List Judgments

``` text
GET /api/v1/experiments/{id}/judgments
```

``` json
{ "items": [ /* Create Judgmentのレスポンスと同じ形の配列, judged_at昇順 */ ] }
```

### Judgment Summary

``` text
GET /api/v1/experiments/{id}/judgments/summary
```

``` json
{
  "pairs": [
    {
      "baseline_run_id": "...",
      "baseline_run_index": 1,
      "arm_run_id": "...",
      "arm_run_index": 2,
      "win": 3,
      "loss": 1,
      "tie": 0,
      "total": 4,
      "render_diff": [
        { "column": "checkpoint", "baseline": "yukari-v3", "arm": "yukari-v4" }
      ]
    }
  ],
  "runs": [
    {
      "run_id": "...",
      "run_index": 1,
      "request_id": "...",
      "generation_count": 9,
      "rating": { "good": 4, "neutral": 3, "bad": 0, "unrated": 2 }
    }
  ]
}
```

`win` / `loss` / `tie` はarmから見た結果（`win` =
armが選ばれた数）です。`pairs`は実際にjudgmentがあるbaseline/armの組だけを持ちます。`runs`は
Experimentの全Run（結果のRequestが無いRunも`request_id: null`、`generation_count: 0`
で含む）で、`rating`はそのRunの結果Requestに属する全Generationの評価内訳です（未評価は
`unrated`）。
