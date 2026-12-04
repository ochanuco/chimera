# Worker Protocol: 再実行の再開

idempotency による再実行の再開と、ExperimentRun 由来の generate です。

## idempotency と再実行の再開

### キーの導出

  対象            idempotency_key                                    備考
  --------------- -------------------------------------------------- -----------------------------------------
  requests 行     積む側が作る                                       GUI はボタン押下ごとに 1 つ生成（`gui:{kind}:{generation_short_id}:{uuid}`）し応答が返るまで再送に使い回す（リロールは元絵と回ごとの `reroll:{元絵の id}:{回番号}`）、brain は request ごとに 1 つ、Run 由来は `run:{run_id}`、[reference_render](worker-protocol-payload-reference.md#reference_render) が積む generate は `reference_render:{reference_render の request id}`
  Job             `request:{request_id}:job:{index}`                 worker が導出。`index` は request 内の 0 始まり
  Generation      キー無し。`(comfy_job_id, comfy_output_index)` の unique   `comfy_job_id` は chimera の Job UUID（ComfyUI の prompt_id ではない）

worker は Job / Generation のいずれにも uuid4 を持ち込まず、requests 行の
`id` から全部を導出します。state.json はキャッシュであって正本ではなく、失っても
chimera への再送だけで同じ行に戻れます。

`(comfy_job_id, comfy_output_index)` の `comfy_job_id` は chimera が発行した Job の
UUID です。ComfyUI の prompt_id は `comfy_jobs.comfy_prompt_id` に別途記録する外部
識別子で、再実行で変わっても dedup には影響しません。同じ Job に対して 2 回目の
ComfyUI 実行が走り、同じ `comfy_output_index` を ingest すれば既存 Generation を 200 で
返します（画像は差し替えません）。

### Resolution

claim した worker は、生成の前に解決済みの値を Request へ報告します。

``` text
PUT /api/v1/requests/{id}/resolution
```

``` json
{
  "recipe": "yukari",
  "raw_instruction": "…",
  "parameters": { "pose": "lounge" },
  "patches": [{ "target": "prompt.positive.pose", "op": "append", "reason": "…" }],
  "pose_fingerprint": "…",
  "preset_versions": [{ "kind": "pose", "name": "lounge", "version": 3 }],
  "git_commit": "abc1234",
  "git_dirty": false,
  "references": [{ "source_generation_id": "…", "purpose": "pose", "aspect": "composition", "instruction": "…" }],
  "worker_id": "…"
}
```

- 必須は `parameters` だけで、他は省略 / null 可（graph-mode の `recipe` は null）。`patches` が空でないとき `pose_fingerprint` は必須で、無ければ 400。`preset_versions` の省略は「触らない」
- `references[].source_generation_id` は `generation_id` でも受理し、UUID / short_id のどちらでも渡せる。無い Generation は 404。`purpose = rebuild` は保存しない（仕上げ元は Job の `source_generation_id` で表す）
- Job がまだ無い間は何度でも上書きできる。Job が 1 件でもあるときは、同じ値の再送だけが 200 で、違う値は 409
- `worker_id` が claim と違えば 409。cancelled の Request は 409
- Request の status は変えない（claim と `PATCH` が持つ）

応答は `{ "id", "short_id", "status", "jobs": [...] }` です。`jobs[]` は再開に必要な情報で、
各 Job の `index` / `seed` / `status` / `comfy_prompt_id` と ingest 済み `generations[]` を含みます。

``` json
{
  "id": "...", "short_id": "...", "status": "running",
  "jobs": [
    { "id": "...", "index": 0, "seed": 123, "status": "ingested", "comfy_prompt_id": "...",
      "generations": [{ "id": "...", "comfy_output_index": 0 }] },
    { "id": "...", "index": 1, "seed": 456, "status": "created", "comfy_prompt_id": null,
      "generations": [] }
  ]
}
```

`graph` は含めません（recipe と seed から再構築でき、同じ graph に戻るのは snapshot test が担保します）。

### Job

``` text
POST /api/v1/requests/{id}/jobs
{ "idempotency_key": "request:{request_id}:job:{index}", "seed": 123, "index": 0, "source_generation_id": "…" }
```

- resolution を報告する前は 409
- `kind` が redraw / deliver（と古い repair / masked_redraw / finalize）のとき `source_generation_id` は必須（無ければ 400、無い Generation は 404）。generate / import では指定できない（400）。UUID / short_id のどちらでも渡せる。1 Request に source の違う Job を持てる
- 新規は 201 で `{ id, request_id, seed, index, status: "created", comfy_prompt_id: null, source_generation_id, generations: [] }`。同じ `idempotency_key` の再送は 200 で同じ形に現在の `status` と ingest 済み `generations[]` を載せる
- ingest は `POST /api/v1/jobs/{jobId}/generations`。Generation は Job の Request と `source_generation_id`（`refines_generation_id`）を引き継ぐ

worker は `status = ingested` の Job を飛ばし、それ以外を記録済み `seed` で再実行します。

### 再開の手順

worker が claim した requests 行（`attempt >= 2`）に対して:

1. `PUT /api/v1/requests/{id}/resolution` を同じ値で再送し、`jobs[]` を得る
2. `status = ingested` の Job は飛ばす
3. 残りの Job について `POST /requests/{id}/jobs` を同じキーで再送し、返った `seed` で生成
4. ingest は通常通り。既存 `(comfy_job_id, comfy_output_index)` は 200 で戻る
5. 全 Job が ingested になったら `PATCH /requests/{id}` に `done`

redraw / deliver の再実行も同じ規則です。

## ExperimentRun 由来の generate

案: 一本化する。Run を作ると chimera が `kind = generate` の requests 行を自動起票し、
worker は requests だけを見ます。

- 起票のタイミングは `POST /api/v1/experiments/{id}/runs`（MCP `create_run` も同じ関数）で、
  Experiment に `base_recipe` があり status が active / stabilized のときだけ。Run の INSERT と
  requests 行の INSERT は D1 の batch で 1 トランザクションにし、片方だけが残る状態を
  作りません。
  無い Run は起票されず、後から Experiment に `base_recipe` を付けても自動では
  起票されません（`POST /api/v1/requests` で明示的に積む）。
- payload は今 `watch.build_request` が Run から組み立てているものと同じ
  `schema_version: 1` の request.json を chimera 側で作ります。`base_parameters`
  の `count` を `request.count` に抜き、残りを `generation.parameters` に入れ、
  `objective` を `request.instruction` と `semantic.summary` に写します。
  語彙の解釈はしません（詰め替えだけ）。
- `idempotency_key` は `run:{run_id}`。Run が期限で消えるまで、1 Run につき起票は 1 回です。
- `GET /api/v1/experiment-runs?pending=true` は残しますが、migration 後は
  「requests 行を持たない Run」だけを返します。backfill 直後は空で、
  以後も Run 作成時に自動起票される限り空です。段階 1 の watch（このエンドポイントを
  poll する版）が移行後も box で動き続けていても、同じ Run を requests 版と二重に
  実行することはありません。worker の切り替えが済んだら状況確認用の読み取りに留めます。
- 移行: requests テーブルを作る migration で、結果をまだ持たず Experiment が
  active / stabilized の既存 Run について requests 行を backfill します
  （`created_by = system`、payload は同じ規則）。順序は次の通りで、どの時点でも同じ Run を
  2 つの worker が取ることはありません。
  1. box で段階 1 の watch を止める（logon タスクを無効化）
  2. chimera で migration（テーブル作成 + backfill）を適用し、`pending=true` の条件変更を
     含む Worker を deploy する。この間 box には worker がいない
  3. box で `comfy-recipes work` を起動する
  migration と deploy の間に段階 1 の watch が動いていても、`pending=true` は backfill
  済みの Run を返さないので二重実行にはなりません（1 を省いた場合の保険）。

並存させない理由: worker が 2 つのキューを見ると、優先順位・heartbeat・失敗の記録が
2 系統になり、段階 3 の push も 2 種類になります。Run から request への詰め替えは
機械的で、chimera がやっても「判断しない」境界を越えません。
