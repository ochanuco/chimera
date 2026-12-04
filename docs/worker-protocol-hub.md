# Worker Protocol: WorkerHub と GPU 機の起床

段階 3 の WorkerHub と、GPU 機の起床です。

## 段階 3: WorkerHub

WorkerHub（Durable Object、Hibernation API、単一インスタンスを `idFromName('global')`
で運用）に worker と GUI が outbound で WebSocket を張り、requests 行の作成を push、
worker から status / progress を返します。**socket は合図と進捗の通知路であって、
正本は D1 のままです。claim / PATCH の HTTP 契約（段階 2）は変わりません** — push は
それの前倒しにすぎず、socket が繋がっていなくても poll だけで段階 2 と同じに動きます。

### エンドポイント

``` text
GET /api/v1/worker/ws      worker 用アップグレード。Access の Service Token、アプリ内認証は無し
GET /api/v1/requests/ws    GUI viewer 用アップグレード
```

いずれも WebSocket アップグレードでない場合は 426 `{ "error": { "code": "upgrade_required", "message": "..." } }`
を返します。`role`（worker / viewer）はエンドポイントのパスで決まり、chimera 側のルーティングが
WorkerHub に渡すマーカーで、client 側からは指定できません。

permessage-deflate 等の WebSocket 拡張は一切ネゴシエートしません。フレームは常に生の
JSON テキストです。

### メッセージ

worker → hub:

``` text
{"type":"hello","worker_id":"<hostname>","kinds":["generate","deliver"],"version":"r44-4608692","commit":"<40桁の sha>"}   最初の1通
{"type":"progress","request_id":"...","phase":"submit|sampling|ingest|deliver","step":12,"total":28,"message":"..."}
{"type":"ping"}
```

`hello` の `kinds` は省略可（省略した worker は全 kind の `queued` を受け取る）。
`version`（release のビルド名）と `commit` は省略可で、null も受けます。release を持たない dev checkout は `version` を送りません。
hub は接続ごとに保持し、`/state` と viewer の `snapshot`、`GET /api/v1/requests/summary` の `workers` に載せます。
`progress` の `step` / `total` / `message` は任意。`ping` は Hibernation の
auto-response（`ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'))`）
が DO を起こさずに `{"type":"pong"}` を返すので、通常は `webSocketMessage` まで届きません。

hub → worker:

``` text
{"type":"hello_ack","server_time":"<ISO>"}                                  hello への応答
{"type":"queued","request_id":"...","kind":"...","recipe_ref":"..."}        新規 / 再キュー時
```

hub → viewer:

``` text
{"type":"snapshot","progress":[...],"workers":[{"worker_id":...,"kinds":...,"connected_at":...}]}   接続直後
{"type":"progress","request_id":"...","worker_id":"...","phase":"...","step":...,"total":...,"message":...,"at":"<ISO>"}
{"type":"status","request_id":"...","status":"queued|running|done|failed|cancelled","kind":"..."}
{"type":"generation","generation_id":"...","short_id":"...","request_id":"...","refines_generation_short_id":"..."|null,"created_at":"<ISO>"}
{"type":"safety","generation_id":"...","short_id":"..."}
```

`generation` は Generation ingest (`POST /api/v1/jobs/{job_id}/generations`, worker-protocol.md
の外、[api.md](api-generation.md#generation-ingest)) が新しい行を作ったときだけ送ります。同じ
`(comfy_job_id, comfy_output_index)` の再送（200、既存行を返すだけ）では送りません。
`refines_generation_short_id` はそのGenerationが`refines_generation_id`を持つときだけ
non-nullです（[domain-model.md](domain-model-generation.md#generation)）。Gallery のカードを差し込むための
通知で、`snapshot`と違いDO storageにキャッシュを持たず、接続中のviewerへその場でbroadcast
するだけです（接続前に届いたものは取りこぼします — Gallery は元々ページ読み込み時点の
一覧を持っているので、取りこぼしても再読み込みで揃います）。

`safety` は `PUT /api/v1/generations/{id}/safety` が判定を保存したあとに送ります
（[api.md](api-labels.md#safety)）。判定は `generation` の通知より数秒遅れて届くので、Gallery が
取得済みのカードのバッジを更新するための通知で、`generation` と同じくその場でbroadcastするだけです。

未知の `type` は無視します。パースできないフレームも無視します。viewer から来たメッセージは
（`type` を問わず）常に無視します — viewer は読み取り専用です。

### broadcast の規則

- `queued` は接続中の worker のうち、`kinds` にその `kind` を含むものだけに送ります。
  `hello` をまだ送っていない worker（`kinds` 未設定）は全 kind を受け取ります。
- `status` は接続中の viewer 全員に送ります（`kinds` によるフィルタはありません）。
- `generation` も接続中の viewer 全員に送ります。view（raw/refined/all）による絞り込みは
  viewer 側（GUI）の仕事で、hub は素通しします。
- DO storage には `progress:<request_id>` に最新の progress を1件だけ持ちます。viewer が
  後から繋いだときの `snapshot` はここから組み立てます。`status` が done / failed /
  cancelled を運ぶと、そのエントリを削除します（完了した request の進捗をいつまでも
  返さないため）。

### alarm（stale running の回収）

`hello` の受信、または内部 `/notify` の呼び出しのたびに、alarm が未設定なら
`ctx.storage.setAlarm(now + 60s)` します。`alarm()` は `requeueStaleRunning`
（`src/lib/requests.ts`、`claimRequest` と共有する同一の SQL — `status = running` かつ
`heartbeat_at` が5分より古い行を、`attempt < max_attempts` なら `queued` に、それ以外は
`error = "heartbeat timeout"` で `failed` にする）を実行し、`queued` に戻った行は
worker へ `queued` を、`failed` になった行は viewer へ `status` を broadcast してから、
自身を `now + 60s` で再スケジュールします。段階 2 と同じ回収規則を、claim を待たずに
定期的にも走らせるだけで、判定条件そのものは変えません。

### 再接続

worker / GUI とも close イベントで 1秒 → 2秒 → 4秒 …と倍々に増やし、上限60秒でリトライします
（GUI は上限30秒）。worker は再接続後、繋がっていなかった間に届いたはずの `queued` を
取りこぼしている可能性があるため、一度だけ `POST /api/v1/requests/claim` を呼んで
追いつきます（以後は通常どおり push を待つ）。

アップグレード時の 403 は Service Token の期限切れです。worker は既存の claim /
heartbeat の 403 と同様にログへ出して再接続を続け、chimera 側は何もしません。

## GPU 機の起床

GPU 機はジョブも入力も無い状態が 10 分続くと自分でスリープし、寝ている間は claim にも
WorkerHub への接続にも来られません。どの経路のジョブも requests 行として chimera に積まれ、
WorkerHub に `queued` として通知されるので、起こす役は WorkerHub が担います。wol API
（docker01）の `POST /wake` を叩くのは WorkerHub だけです。
状態機械は `src/lib/gpu-wake.ts`、配線は `src/worker-hub.ts` にあります。

起床手順は DO の storage に 1 本だけ持ちます。

- 始まり: `status = queued` の `queued` 通知が届いたとき。`done` で作る `kind = import` は対象外です。
  手順が進行中なら何もしないので、一斉投入でも `/wake` は 1 回です。直近 30 秒以内に worker を見ていれば始めません。
- 送信: alarm が送ります（タイムアウト 5 秒）。200（online）も 202（起動を開始）も成功です。
  成功後の 30 秒は送りません。30 秒経ってもまだ worker が来ていなければ、もう一度送ります。
- 再送: 非 2xx（429・5xx を含む）とタイムアウトは、5 秒 → 10 秒 → 20 秒 …と倍にし、60 秒を上限に alarm で再送します。
  429 に `Retry-After` があればそれに従います。
- 終わり: worker の claim（`POST /requests/claim`。返す行が無い 204 も含む）か、WebSocket の接続・`hello` を観測した時点です。
  claim で stale 行を戻すときは `worker_seen` を先に届け、claim した worker のために起こさないようにします。
- 諦め: 手順を始めてから 5 分を超えても worker が来なければ、ログに残して手順を捨てます。wol 側も offline を Discord に通知します。
- 自己修復: alarm のたびに、手順が無く、queued 行が 2 分以上残り、running 行が無く、
  直近 2 分に worker を見ていなければ、手順を始め直します。諦めてから 30 分は自己修復では始めません（新しい投入では始めます）。

DO の alarm は 1 つしか持てないので、stale running の回収（60 秒ごと）と起床の送信時刻のうち、早い方に合わせて設定します。
投入する側は起床の成否を待たず、失敗しても行の作成は成功します。

wol API の origin は Worker の secret `WOL_BASE_URL` に持たせます。認証は Cloudflare Access の
service token `wol_client` で、secret `WOL_CLIENT_ID` / `WOL_CLIENT_SECRET` に持たせます
（1Password `chabatake-services/wol`）。3 つのどれかが欠ければ起床手順を始めません。MCP `get_gpu_status` は wol API の `GET /status`（state は online /
going_to_sleep / sleeping / offline / waking）をそのまま返します。
