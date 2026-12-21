# train（画風 LoRA の学習）

GPU 機の worker が画風 LoRA を学習する request です。Generation は作りません。決定の理由は [ADR 0002](adr/0002-train-request-for-style-lora.md) にあります。

## payload

| 項目 | 型 | 中身 |
|---|---|---|
| `lora` | string | LoRA の系列名。`yukari-style`（HF の repo 名と同じ） |
| `name` | string | 版の名前。`<lora>-<積んだ日 JST の YYYYMMDD>`で、同じ名前が既にあれば`-2`、`-3`を付ける |
| `mode` | `incremental` / `scratch` | 差分学習か、一からの学習か |
| `parent` | `{request_id, name}` / null | 差分学習の元にした版（終わった train）。`incremental`では必須、`scratch`では null |
| `generation_ids` | string[] | 積んだ時点で`lora:train`が付いていた raw（generate が産んだ元絵）のうち、自分か子孫が good で original が残っているものの id。1 件以上で、重複しない |
| `epochs` | int（1〜100） | 周回数。省略すると作成時に mode の既定（差分 4、一から 10）で埋め、保存する payload には必ず入る |

未知のキーは 400 です。

## claim

train を取れるのは、claim の`kinds`に`train`を書いた worker だけです。`kinds`を省略したときの全種に train は入りません
（[Claim](worker-protocol-api.md#claim)）。worker が WebSocket の`hello`で送る`kinds`にも同じ規則があり、`hello`を送らない worker には train の`queued`を通知しません。

## 完了

`PATCH /api/v1/requests/{id}`の`done`に、`generation_ids`の代わりに次の`result`を添えます。形が違えば 400 です。

| 項目 | 型 | 中身 |
|---|---|---|
| `name` | string | 版の名前 |
| `hf_repo` | string | 例 `ochanuco/yukari-style` |
| `hf_branch` | string | 例 `nightly` |
| `hf_revision` | string | 置いた commit |
| `sha256` | string | ファイルの SHA-256（小文字 16 進 64 桁） |
| `comparison_request_ids` | string の配列（空でもよい、重複不可） | 比較の絵を描いた generate request の id。新しい版と今の版を、固定したポーズと seed で描く |

train 以外の kind に、この形の`result`は付けられません（`generation_ids`が必須のまま）。

## 作成

- `POST /api/v1/trains`（GUI の入口）: 今の`lora:train`から payload を組んで積みます。本体は`{mode?, epochs?, idempotency_key}`だけで、学習セット・親・名前はサーバーが決めます（[api-request.md](api-request.md#trains)）。
- `POST /api/v1/requests`と MCP `create_request`: 組み終えた payload を渡して積みます。
- 最初の版（手で回した v2）は、`kind: "train"`に`status: "done"`と`result`を添えて作ります。import と同じく worker を通さない記録で、train だけが受けます。`status: "done"`には`result`が必須で、queued の train や他の kind に`result`は付けられません。実行は`scripts/seed-train-v2.mjs`です。
