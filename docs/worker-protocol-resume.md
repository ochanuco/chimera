# Worker Protocol: 再実行の再開

idempotency による再実行の再開です。

## idempotency と再実行の再開

### キーの導出

| 対象 | idempotency_key | 備考 |
|---|---|---|
| requests 行 | 積む側が作る | GUI はボタン押下ごとに 1 つ生成（`gui:{kind}:{generation_short_id}:{uuid}`）し応答が返るまで再送に使い回す（リロールは元絵と回ごとの `reroll:{元絵の id}:{回番号}`）、brain は request ごとに 1 つ、[reference_render](worker-protocol-payload-reference.md#reference_render) が積む generate は `reference_render:{reference_render の request id}` |
| Job | `request:{request_id}:job:{index}` | worker が導出。`index` は request 内の 0 始まり |
| Generation | キー無し。`(comfy_job_id, comfy_output_index)` の unique | `comfy_job_id` は chimera の Job UUID（ComfyUI の prompt_id ではない） |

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
