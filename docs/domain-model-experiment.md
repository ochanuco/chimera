# Domain Model: Experiment

Experiment、ExperimentRun、ExperimentPromotion、Observation、PairwiseJudgment のモデルです。

## Experiment

1つの検証テーマです。例えば「結月ゆかりの脚部で黒タイツと薄紫ソックスを安定して分離する」のように、base
recipe に対する override を変えながら反復し、安定した条件を
chagama へ昇格させるまでを1単位として扱います。

主な属性:

``` text
id
short_id
name
description
note
status
base_recipe
base_generation_id
base_parameters_json
bookmark
created_at
updated_at
completed_at
```

`base_parameters_json` の語彙は [experiment-agent.md](experiment-agent.md#base_parameters) を参照。

status の候補と遷移:

``` text
active     → stabilized, abandoned
stabilized → promoted, active, abandoned
promoted   → active
abandoned  → active
```

`active` を離れた時点で `completed_at` が立ち、`active`
に戻すと消えます。`stabilized → promoted` では最初に完了した時刻を保ちます。許可されていない遷移は409です。
status は遷移を受け付けますが、Experiment の終わり方ではありません。Experiment は下記「一時記録の期限」で
消えて終わり、agent が status を `stabilized` / `promoted` に進める必要はありません。

過去の生成系譜を辿るときは、過去の Experiment を「再開」するより、過去
Generation を Reference として新しい Experiment / Request
に取り込み、現在の prompt / recipe で rebuild します。Experiment
自体の再開は、この rebuild とは別に、`abandoned` / `promoted` から
`active` への status 遷移として扱います。

`base_generation_id`（nullable）はこの rebuild 元の Generation です。設定すると、
自動起票される各 Run の request にも purpose `rebuild` の Reference として渡ります
（下記 Request 節）。あくまで各 request payload への伝播であり、素材参照
（`request_references`）そのものは相変わらず唯一の永続化された material relation です。

### 一時記録の期限

Experiment / ExperimentRun / Observation は一回のラウンドの作業記憶で、一時記録です。最後に触られてから
14 日（`TEMPORARY_RECORD_RETENTION_DAYS`、`src/lib/temporary-records.ts`）を過ぎると、1 時間ごとの cron が
消します。試行の結果として残るのは Generation（画像、prompt、parameters、系譜、rating、semantic、
Publication）と PairwiseJudgment で、試行の証拠は Generation の semantic と rating です。

最後に触られた時刻は次のとおりです。

-   Experiment: `experiments.updated_at`。Run の作成・更新、judgment、Run の結果 Request の完了で進みます
    （`touchExperiment`）。Run の `updated_at` がそれより新しければ、そちらを使います。
-   Observation: `created_at`（Observation は書き換えません）。

Experiment を消すときは、Run・ExperimentPromotion・Experiment の tag と一緒に消し、消す前に永続側からの
参照を NULL にします。`requests.run_id`、`pairwise_judgments` の `experiment_id` / `baseline_run_id` /
`arm_run_id`、他の Experiment の Run の `parent_run_id`、他の Promotion の `source_run_id` です。
Observation を消すときは、それを指す `supersedes_id` を NULL にします。Generation と R2 の画像には
触りません。1 回の cron で消す件数には上限があり、残りは次の回に消えます。

## ExperimentRun

Experiment 内の1回の試行です。`run_index` は Experiment
内で1から連番、`(experiment_id, run_index)` は一意です。
Run の結果は、`requests.run_id` が Run を指す Request です。

主な属性:

``` text
id
experiment_id
run_index
parent_run_id
generation_id
overrides_json
objective
evaluation_json
decision_json
note
variables_json
created_at
updated_at
```

`overrides` は base recipe に対する差分だけを保持し、recipe
全体は保存しません。`parent_run_id` は「どの Run を受けて次を試したか」を表します。

Run の結果の Request は `requests.run_id` で Run を参照します。Generation 側に
experiment_run_id は持たせません。

`overrides` / `evaluation` / `decision` は typed schema を持たない
JSON blob です。評価軸は Experiment や評価者ごとに変わるため、DB
カラムに分解しません。将来 typed schema を載せられるよう、API
境界では任意の JSON オブジェクトを受けます。

`overrides` の実際の語彙は chagama の patch 形式
（`generation.patches` と同じもの）で、chimera はそのまま保存・返却します。
patch の意味づけは chagama 側の唯一の実装に集約され、chimera 側に翻訳層を持ちません。
chimera が見るのは次の2つだけです。

-   封筒の形。`overrides` は `{}` か `{"patches": [...]}` で、pose sweep の Run だけが
    これに `"parameters": {"pose": "<pose 名>"}` と `"seeds": [<seed>]`（seed は1つだけ）を足せます。
    それ以外のトップレベルキーと、`parameters` の `pose` 以外のキーは400で拒否します。各 patch は
    `target` / `op` / `reason` を持つオブジェクトで、いずれも非空文字列であることまでを検証します
    （`reason` は全 patch で必須）。base_parameters 相当の生成パラメータ（`costume` など）が
    overrides に紛れ込む事故を型で防ぐのが目的です。
-   pose sweep。Experiment の `base_parameters` は pose も seed も持たず、Run が自分の pose と seed を
    `overrides` に持つ Experiment を pose sweep と呼びます（専用のカラムやフラグは持たず、Run の
    `overrides.parameters.pose` で判別します）。Run の generate payload は、`overrides.parameters.pose` と
    `overrides.seeds` があればそれを Experiment の共有値より優先し、worker に渡す
    `experiment.overrides` には `patches` だけを残します。pose も seed も持たない Run は従来どおりです。
-   文法。Run の作成時に限り、`overrides.patches` を chagama がカタログの `patches` ブロックに
    公開する文法（target の class ごとの op、op ごとの `value` / `old`、許可キー）で検査します
    （[generation-request.md「作成時の文法検査」](generation-request.md#作成時の文法検査)）。カタログや文法が
    無いとき、文法に載っていない target は検査せず、値の制約・dial の語・part の実在・needle の有無は
    chagama 側の実装に属します。

封筒の検証は `promoted_overrides`（ExperimentPromotion）にも適用します。文法の検査は
Run の作成時だけで、`PATCH /experiment-runs/{id}` と `promoted_overrides` には掛けません。
`evaluation` / `decision` はどちらの検証も通さず、引き続き完全に自由記述です。

overrides の例:

``` json
{
  "patches": [
    { "target": "prompt.positive", "op": "append", "value": ", light purple thighhigh socks", "reason": "ソックスの縁を明示する" },
    { "target": "prompt.negative", "op": "remove", "old": "bare legs", "reason": "..." },
    { "target": "render.cfg", "op": "set", "value": 4.5, "reason": "..." }
  ]
}
```

evaluation の例:

``` json
{
  "overall": "fail",
  "aspects": { "pose": "pass", "anatomy": "pass", "clothing": "fail", "composition": "pass" },
  "notes": ["sock/tights boundary is ambiguous"]
}
```

decision の例:

``` json
{
  "action": "retry",
  "reason": "legwear separation failed",
  "next_overrides": { "prompt": { "positive_append": ["distinct sock cuff"] } }
}
```

`action` は `retry` / `accept` / `stabilize` / `abandon` を想定しますが
enum化しません。

`variables` はグラフ（`render_facts`、ComfyJob 参照）からは表現できない
factor を CLI / 人間が書き添えるための、キー文字列 → `string | number`
のフラットな注記です（プロンプトのバリアント名など）。overrides
と違ってこれは provenance（何がその生成結果を生んだか）ではなく単なる
ラベル付けなので、`overrides` のように attach 後は不変、という制約を
持ちません。結果が付いた後でも自由に変更できます。

不変条件:

-   ExperimentRun は Experiment と一緒に期限で消えます（上記「一時記録の期限」）。
-   結果の Request が付いた、または Generation が attach された Run の `overrides`
    は変更できません（409）。条件を変えるなら新しい Run を作ります。
-   attach 済みの Generation を別のものに付け替えることはできません（409）。同じ
    id の再送は冪等です。attach できるのは Run の結果の Request に属する Generation だけです。
-   `variables` に上記の制約はありません（いつでも変更・クリア可能）。

## ExperimentPromotion

「この Experiment のこの条件を chagama へ昇格させる」という意思決定と結果の記録です。chimera
が recipe を書き換えることを意味しません。

主な属性:

``` text
id
experiment_id
source_run_id
promoted_overrides_json
status
target_repository
target_path
commit_sha
pull_request_url
note
created_at
updated_at
completed_at
```

status の候補:

``` text
proposed
applied
rejected
```

`proposed` からのみ確定でき、`applied` / `rejected`
は終端です（409）。`commit_sha` / `pull_request_url`
は作成後に更新できます（作成時点では未定でよい）。

不変条件:

-   ExperimentPromotion は Experiment と一緒に期限で消えます（上記「一時記録の期限」）。
-   確定済み Promotion の `promoted_overrides` は変更できません（409）。

## Observation

「あるパラメータについて何を試して何が起きたか」の記録です。ラウンド中の作業記憶で、
作られてから 14 日で消えます（[一時記録の期限](#一時記録の期限)）。試行の結果として残るのは
Generation の semantic と rating です。

主な属性:

``` text
id                idempotency_key から作る SHA-256
character         yukari
pose              観測した pose。module 全体の観測なら null
component         costumes / prompt_style / recipe 等。pose 単位なら null
parameter         振った対象（タグ、重み、設定）
value             試した値
outcome           accepted | rejected | inconclusive
reason            観測されたこと
seed              その観測を取った seed。無ければ null
render_id         worker 側の id。chimera は不透明に持つ
generation_ids    観測の材料になった Generation（解決できたものだけ）
recipe            古い recipe に帰属する記録だけ入る
observed_at       過去に取り込んだ行の記録日。新しい行は null
supersedes_id     この記録が撤回する Observation
source            mcp | gui（import は過去に取り込んだ行にだけ残る）
created_at
```

不変条件:

-   Observation は編集しません。後の実験が前の結論を覆したときは、古い行を書き換えず
    `supersedes_id` を持つ新しい行を足します。行は期限で消え、消えた行を指す
    `supersedes_id` は NULL になります。
-   `id` は `idempotency_key` から作ります。内容から作ると、byte 一致する再測定が
    黙って消えます。同じ pose の同じ parameter を同じ value で測り直して同じ結果が出たら、
    それは再現の記録であって独立した観測です。区別するのは呼び出し側が渡す key です。
    再送は同じ key なら同じ行を返します。
-   `pose` と `component` の少なくとも一方が必要です。どちらも持たない記録は
    Observation ではありません。
-   Observation は履歴であって現在の規則ではありません。
-   どの `reason` も、その pose / seed / tag ブロック / canvas の下での観測であって、
    タグ一般についての主張ではありません。「`boss` のブロックの下で `smug` を 1.4 に
    すると得意げに読めた」は、このプロジェクトの他のどこかでの `smug` 1.4 について
    何も言っていません。引くときは過去の一データ点として扱います。

## PairwiseJudgment

同じ seed の baseline run / arm run の生成結果を人間が盲検で対比較した記録です。Web GUI の
A/B Judge View（[ui-experiment.md](ui-experiment.md#ab-judge-view)参照）でのみ作られます。

主な属性:

``` text
id
experiment_id
baseline_run_id
arm_run_id
seed
left_generation_id
right_generation_id
verdict
baseline_generation_id
judged_at
```

verdict の候補:

``` text
left
right
tie
```

`left_generation_id` / `right_generation_id` は表示時にランダムに割り当てた向きで、`verdict`
はその向きへの回答です。この向き付けにより、GUI 上で人間が baseline / arm のどちらを見ているか
判別できません（盲検性）。作成時に、各 Generation の所属 Request が baseline run / arm run のどちらの
結果 Request かを突き合わせ、baseline 側を `baseline_generation_id` に記録します。API の `winner` は
`verdict` と `baseline_generation_id` から導くので、Run が期限で消えた後も判定の意味が残ります。

PairwiseJudgment は永続記録です。Experiment / Run が期限で消えると `experiment_id` / `baseline_run_id` /
`arm_run_id` は NULL になり、残るのは2枚の Generation、seed、baseline 側、verdict、判定時刻です。
変えた条件は各 Generation の Request（patches、parameters）と semantic から読みます。

不変条件:

-   `(baseline_run_id, arm_run_id, seed)` は一意です。同じ組み合わせへの2回目の judgment は409です。
-   `baseline_generation_id` は `left_generation_id` / `right_generation_id` のどちらかです。
-   PairwiseJudgment は物理削除しません。
