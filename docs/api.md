# Management API

## 文書の構成

Management API の詳細は次の文書に分けています。

- [api-request.md](api-request.md): requests キューの Request と、その下の ComfyJob の API です。
- [api-experiment.md](api-experiment.md): Experiment のサイクル（Experiment、Run、Promotion）と PairwiseJudgment の API です。
- [api-preset.md](api-preset.md): Preset、Observation、Recipe Catalog の API です。
- [api-generation.md](api-generation.md): Generation の ingest と asset、Generation Context の API です。
- [api-generation-search.md](api-generation-search.md): Generation の検索と、系譜・リロール・ワークベンチ・タイムラインの API です。
- [api-labels.md](api-labels.md): Generation に付ける semantic metadata、公開、safety、pin、タグ、bookmark、rating の API です。

## Principles

APIは以下の利用者を想定します。

``` text
Python CLI  → Write / ingest
Claude Code → Read context / semantic update
Web GUI     → Read / user mutation
```

認証はCloudflare Accessで行い、アプリ独自認証は実装しません。

クライアント実装上の注意:

-   Cloudflare がライブラリ既定の User-Agent（Python urllib
    等）をブロックすることがあるため、明示的な User-Agent
    ヘッダーを送ること。
-   `references` / `refinement` / `story` は request.json
    と同様、キー省略と明示的な `null` のどちらも「該当なし」として受理する。
    `refinement` と `story` は値の形を問わず受理して無視する（Story と再試行の関係は廃止済み）。
-   D1 が一時的に応じないとき（D1 の overloaded）は、503 と `Retry-After`（秒）を
    `{"error": {"code": "d1_overloaded"}}` で返す。D1 は負荷と関係なく 1〜2 分ほど
    応じないことがあるので、クライアントは `Retry-After` 以上待って再試行し、数分は諦めない。
    1 つの API が複数の文を順に書くことがあり、途中の文で断られると前の文は残るので、
    再試行するのは冪等な呼び出し（GET / PUT / DELETE と idempotency_key つき）だけにする。

代表的な流れ:

``` text
POST /api/v1/requests                     # 生成リクエスト登録（idempotency_key 必須）
PUT  /api/v1/requests/{id}/resolution     # worker が解決済みの値を報告
POST /api/v1/requests/{id}/jobs           # ComfyJob 登録
POST /api/v1/jobs/{id}/generations        # 画像 ingest（multipart: metadata + image）
GET  /api/v1/generations?tag=...          # 検索
GET  /api/v1/generations/{id}/context     # Claude 向け軽量 context
PUT  /api/v1/generations/{id}/semantic    # semantic metadata 保存
POST /api/v1/experiments/{id}/runs        # 検証試行の記録（overrides / evaluation / decision）
POST /api/v1/experiments/{id}/promotions  # 安定条件を chagama へ昇格する記録
```

Request / Job 作成と ingest は冪等で、同一 idempotency_key / 同一 (job, output_index)
の再送は既存を返します。この Write / ingest を呼ぶのは、chimera の requests
キューから request を claim した worker（GPU 機の `comfy-recipes watch`）が起動する
chagama の `comfy-recipes generate` CLI（`chagama` パッケージ、
`request.json` 契約は [generation-request.md](generation-request.md)、requests
キューとの関係は [worker-protocol.md](worker-protocol.md) 参照）です。

## Canonical Routes

人間向け:

``` text
/g/{short_id}
/b/{short_id}    # Request の short_id。最初の Generation の /g/ へ 302
/reroll/{short_id}   # リロール画面（仕上げ済みの id は元絵の /reroll/ へ 302）
```

Experiment の人間向けパスは `/experiments/{short_id}` です。

Claudeはcanonical URLを受け取った後、context
APIへ解決可能な設計とします。

## Idempotency

以下は必須です。

-   ComfyJob create
-   Generation ingest
-   Request create（同じキーで `kind` / payload が異なれば409。
    [worker-protocol-resume.md](worker-protocol-resume.md)「idempotency と再実行の再開」参照）

ネットワークエラー後の再送で重複レコードを作らないこと。

Generation ingest はGeneration ID / R2
keyを決定的に扱い、R2成功・D1失敗等から再実行可能にします。

ExperimentRun create の `idempotency_key` は任意です。Run
は期限まで消えないため、Agent
がレスポンスを失って作成の成否が分からなくなった場合の再送手段として使います。
人間がGUIから作る場合や一回限りのcurlなど、再送保護を必要としない経路も
引き続きキーなしで使えるようにするため、他の必須の経路と異なりキーを必須にはしません。

Publication create（`POST /api/v1/generations/{id}/publications`、MCP
`record_publication`）の `idempotency_key` も同じ理由で任意です。
