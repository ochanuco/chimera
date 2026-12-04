# Domain Model: Request と ComfyJob

Request と ComfyJob のモデルです。

## Request

chimera を control plane、GPU 機を worker とする配置（[worker-protocol.md](worker-protocol.md)）の
ジョブキュー1行です。worker が claim して実行し、結果を ingest してから状態を書き戻します。

主な属性:

``` text
id
short_id          /b/{short_id} の Request の短縮 ID
kind              generate | redraw | deliver | dof | lens | photo | stage | trail | lighting | import（finalize / repair / masked_redraw は古い行を読むためだけに残る）
status            queued | running | done | failed | cancelled
payload_json
payload_hash
recipe_ref
run_id
worker_id
attempt
max_attempts
claimed_at
heartbeat_at
finished_at
error
result_json
idempotency_key
created_by        brain | mcp | gui | system
created_at
updated_at
recipe            worker が解決した recipe。graph-mode は NULL
raw_instruction
parameters_json   解決済み parameters（kind / pose / prompt_patch を含む）
patches_json
pose_fingerprint
preset_versions_json
git_commit
git_dirty
reroll_of_generation_id   リロールの元絵（raw Generation）の id。リロールで積んだ generate だけが持ち、元絵 1 枚につき回ごとに 1 件（0040 以降。複数可）
```

`recipe` 以降の列は生成前に worker が報告する解決済みの値です
（[worker-protocol.md](worker-protocol.md)）。実際に送った prompt / negative は Request に持たず、
Job の `graph` / `render_facts` を正とします。素材参照は `request_references` に持ちます
（[素材参照](domain-model-generation.md#素材参照)）。

`run_id` は `kind = generate` で、ExperimentRun から自動起票された行にだけ付きます。
`payload` は kind ごとの request.json v1 相当の内容（generate）または
`{ generation_id, options }`（redraw / deliver / dof / lens / photo / stage / trail / lighting / saturation、古い repair / masked_redraw / finalize）です。契約全体（状態遷移、API、payload
の形、idempotency の導出）は [worker-protocol.md](worker-protocol.md) が正本です。

不変条件:

-   requests 行は物理削除しません。`cancelled` は `queued` からだけ入れる終端です。
-   Run の結果は `requests.run_id` が Run を指す done の generate Request です（1 Run に高々 1 件）。
-   ExperimentRun 作成時、Experiment に `base_recipe` があり status が
    active / stabilized なら、Run の INSERT と同じトランザクションで
    kind=generate の requests 行を自動起票します（1 Run につき1回で、`idempotency_key = run:{run_id}` を使います）。Experiment に `base_generation_id`
    もあれば、この自動起票 payload には `references: [{ generation_id,
    purpose: "rebuild" }]` が付きます（未設定なら `references` キー自体を省きます）。

### Timings

生成時間の計測は 3 表に持ちます。時刻は worker 機の epoch ミリ秒（INTEGER）で、所要時間は保存せず導出します
（`node_timings.duration_ms` だけ挿入時に `ended_at - started_at` を計算して持つ）。

-   `request_attempt_timings`: 1 試行 1 行。`UNIQUE (request_id, attempt, version)`。`version` は計測方式（v1 / v2）、
    `source` は出所（worker / comfy_history / requests）、`status` は done / failed / cancelled / released。
    `env_json`（ComfyUI バージョン・argv・attention・GPU など）、`cold_load`（0 / 1 / NULL）、`worker_id` を持つ。
-   `prompt_timings`: 試行の ComfyUI prompt ごと。`attempt_timing_id` は `ON DELETE CASCADE`、`comfy_job_id` は
    `comfy_prompt_id` から引いた Job（無ければ NULL）。`purpose` / `resumed` と、submitted / execution_start / execution_end /
    outputs_ready / ingested の各時刻、`status`（success / error / interrupted / unknown）。
-   `node_timings`: prompt ごとのノード。`PRIMARY KEY (prompt_timing_id, node_id)`、`role` に index。`cached = 1` のノードは時刻を持たない。
    `step_ms_json` はサンプラーの step ごとの ms。

同じ (request_id, attempt, version) の再送は、子行ごと削除して入れ直します。計測行が無い Request は集計時に v1（source `requests`）として
`finished_at - claimed_at` を所要時間とみなします。受け口は [worker-protocol-api.md](worker-protocol-api.md#timings)、集計は [ui-pages.md](ui-pages.md#統計stats) です。

## ComfyJob

ComfyUI への実際の1リクエストです。

現在の運用では、9枚生成時にキューへ9回投入されるため、次の関係になります。

``` text
1 Request = 9 ComfyJobs
```

が基本です。

将来1 ComfyJobから複数outputが生成される可能性を許容します。

``` text
Request 1:N ComfyJob
ComfyJob 1:N Generation
```

主な属性:

``` text
id
request_id
source_generation_id
comfy_prompt_id
seed
index
status
graph
render_facts_json
created_at
updated_at
```

`source_generation_id` は redraw / deliver / dof / lens / photo / stage / trail / lighting / saturation（と古い repair / masked_redraw / finalize）の Job で仕上げ元の Generation を指します。

`graph` は ComfyUI に投稿した prompt グラフ（JSON）です。Job のレコード単体から
`/prompt` へ再投稿して生成を再現できるようにするために保存します。

`render_facts_json` は `graph` から抽出した派生データ（checkpoint / models /
sampler ごとの steps・cfg・denoise・seed・prompt・latent / canvas / lora /
controlnet / seed / output のキャッシュ、`version` フィールドで抽出ロジックの
バージョンを持つ）です。`graph` を PATCH した時点で抽出して保存しますが、
それ以前に `graph` だけが入った既存行のために NULL も許容し、その場合は
最初の読み取り時に抽出して書き戻します（遅延キャッシュ、一括バックフィルは
しません）。保存済みの `version` が現在の `RENDER_FACTS_VERSION`
未満（v1キャッシュのように `version` フィールド自体が無い場合を含む）も
同様に「未抽出」扱いとし、最初の読み取り時に再抽出して書き戻します。
抽出ロジックとルールは `src/lib/render-facts.ts` / [api-request.md](api-request.md#comfyjob) 参照。
