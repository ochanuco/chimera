# Worker Protocol

chimera を control plane、GPU 機を worker とする配置での repo をまたぐ契約です。requests
キューのスキーマ、状態遷移、API、generate / redraw / deliver の payload（repair / masked_redraw と finalize は読み取り専用）、`recipe_ref`
を定めます。段階 2（poll 方式）と段階 3（WorkerHub による push）の両方を対象とし、いずれも本番で稼働しています。

決定の経緯は oolong `notes/2026-09-05_note-comfyui-recipes-mac-off-the-path.md`。

## 文書の構成

Worker Protocol の詳細は次の文書に分けています。

- [worker-protocol-api.md](worker-protocol-api.md): requests キューの API です。
- [worker-protocol-payload.md](worker-protocol-payload.md): generate、finalize、redraw、deliver の payload と、preset の移行です。
- [worker-protocol-payload-finish.md](worker-protocol-payload-finish.md): dof、lens、photo、stage、lighting、trail、saturation の payload です。
- [worker-protocol-payload-reference.md](worker-protocol-payload-reference.md): reference、reference_render と、読み取り専用の repair、masked_redraw の payload です。
- [worker-protocol-resume.md](worker-protocol-resume.md): idempotency による再実行の再開と、ExperimentRun 由来の generate です。
- [worker-protocol-hub.md](worker-protocol-hub.md): 段階 3 の WorkerHub と、GPU 機の起床です。

## 配置と責務

``` text
brain（Mac の Claude Code / MCP client の Agent / Human）
  │  request を積む・結果を読む            ← chimera としか話さない
  ▼
chimera（Cloudflare Workers + D1 + R2）     control plane。判断はしない
  │  requests キュー / GUI / MCP
  ▲  poll（段階 2）/ WebSocket push（段階 3）
  │
worker（Windows GPU 機、LAN）
  ├── comfy-recipes watch                  requests を claim して実行し、結果を ingest
  └── ComfyUI localhost                    worker からしか到達できない
```

  主体      持つもの                                                                     持たないもの
  --------- ---------------------------------------------------------------------------- ---------------------------------------------
  brain     生成意図の解釈、request.json、rating / semantic の読み書き                   ComfyUI への経路
  chimera   requests 行と派生 preset の正本、claim / 状態遷移、GUI、MCP                  生成の判断、graph の解釈、prompt 本文の解釈
  worker    recipe の checkout、preset の解決と lint、graph 構築、ComfyUI 実行、ingest   Experiment の意味論、evaluation

Mac から ComfyUI への経路は LAN でも持ちません。「直 POST 禁止」は構造で担保されます。

## requests テーブル

``` text
id                TEXT PRIMARY KEY            UUIDv7
kind              TEXT NOT NULL               generate | finalize | redraw | repair | masked_redraw | deliver | dof | lens | photo | stage | trail | lighting | saturation | reference | reference_render
status            TEXT NOT NULL               queued | running | done | failed | cancelled
payload_json      TEXT NOT NULL               kind ごとの payload（後述）
payload_hash      TEXT NOT NULL               kind + 正規化 payload の SHA-256（idempotency 再送の一致判定）
recipe_ref        TEXT NOT NULL DEFAULT 'production'
run_id            TEXT REFERENCES experiment_runs(id)   ExperimentRun 由来の generate のみ
worker_id         TEXT                        claim した worker
worker_version    TEXT                        claim した worker のビルド（claim の worker_version）
attempt           INTEGER NOT NULL DEFAULT 0  claim された回数
max_attempts      INTEGER NOT NULL DEFAULT 3
claimed_at        TEXT
heartbeat_at      TEXT
finished_at       TEXT
error             TEXT                        failed の理由（worker が書く）
result_json       TEXT                        done の結果（後述）
idempotency_key   TEXT NOT NULL UNIQUE
created_by        TEXT NOT NULL               brain | mcp | gui | system
created_at        TEXT NOT NULL
updated_at        TEXT NOT NULL
```

backfill 行（「[ExperimentRun 由来の generate](worker-protocol-resume.md#experimentrun-由来の-generate)」の移行手順）の
id だけは例外で `bf-{run_id}` を使います。一度きりの移行専用の値で、以後 chimera が発行する id
はすべて UUIDv7 です。

index: `(status, created_at)`（claim の走査）、`run_id`、`worker_id`。

requests 行は物理削除しません。`cancelled` は queued からだけ入れる終端で、GUI
の誤操作を取り消すためのものです。

### 状態遷移

``` text
queued ──claim──▶ running ──PATCH done──▶ done
  │                  │
  │                  ├──PATCH failed──▶ failed
  │                  │
  │                  ├──PATCH queued（release）──▶ queued（attempt < max_attempts）
  │                  │                          └▶ failed（attempt >= max_attempts）
  │                  │
  │                  └──heartbeat 途絶──▶ queued（attempt < max_attempts）
  │                                    └▶ failed（attempt >= max_attempts、error = "heartbeat timeout"）
  └──PATCH cancelled──▶ cancelled
```

heartbeat 途絶の判定は「`status = running` かつ `heartbeat_at` が 5 分より古い」です。段階 2
では cron を持たず、claim の直前に stale 行を戻します（claim を呼ぶ worker が
いる限り回収され、いなければ回収の必要もありません）。段階 3 では WorkerHub の
alarm が同じ規則で回収します。

release は worker が自分から手放す遷移で、途絶の判定を待たずに同じ結果へ行きます。
再起動から戻った worker は、自分が落ちたことを知っている唯一の主体です。それを閾値で
推測させると、回線が一瞬切れただけの worker から仕事を取り上げないための 5 分の余裕と、
自分の再起動を早く申告したいという要求が、同じつまみの取り合いになります。申告できる
なら閾値は触りません。`worker_id` が claim 時のものと一致する `running` 行だけが対象で、
attempt の扱いは途絶と同じ規則です。

戻す先を queued にするのは、途絶の大半が worker の再起動・回線断で、生成自体は
やり直せるためです。ただし再実行が重複 Job を作ってはいけないので、worker
は Job の `idempotency_key` を requests 行の `id` から導出します（後述）。

## GUI

段階 2 の GUI は requests 行を積むことと status を表示することだけです。

- Generation Detail には積む form が無く、最新 request の status（queued / running / done / failed）と、done なら出力 Generation へのリンクを出す。
  request は [ワークベンチ](ui-workbench.md#workbench)（`POST /api/v1/requests`、`kind = redraw` / `deliver` / `saturation` / `stage` / `trail` / `lighting` / `dof`、`created_by = gui`）から積む。
- 参考画像 (`/references`, [ui.md](ui-pages.md#参考画像references)): 画像を [Create Reference](worker-protocol-api.md#create-reference) に送って `kind = reference`
  を積み（`created_by = gui`）、解析の done の candidates から選んだタグと seed を [Create Reference Render](worker-protocol-api.md#create-reference-render)
  に送って `kind = reference_render` を積む（`created_by = gui`）。GUI は prompt を書かず、選べるのは worker が抽出した候補だけ。
- redraw / deliver は Generation 単位でしか積めない（複数 Generation をまとめて積む画面は無い）。
- 進捗の step 表示は段階 3。
- 絵柄チェック (`/check`, [ui.md](ui-workbench.md#絵柄チェック)): 全ポーズ（カタログの pose と Preset だけの pose、`src/lib/style-check.ts`
  の `listStyleCheckPoseNames`）の pin を、今のカタログ既定でもう一度描く。`POST
  /api/v1/style-check/{recipe}` が pin を持つ pose ごと（body の `pose` で 1 つに絞れる）に `buildPlainRenderRequest`（MCP
  `plain_render` と同じ組み立て — pin の seed・recipe 既定のまま patches なし）で
  `kind = generate` を積む（`created_by = gui`）。GUI は prompt を一切書かない。pin が無い
  pose は skip され、応答にその旨が残る。idempotency key は描画内容のハッシュ
  `style-check:<recipe>:<pose>:<sha256>`（git commit は含めない）なので、描画内容が同じ間の
  連打は積み直さず既存行を返す。既定 recipe_ref のカタログ PUT 後にも同じ処理が自動で走る。

- リロール (`/reroll/{short_id}`, [ui.md](ui-workbench.md#リロール)): 元絵（raw Generation）の generate payload から
  `request.seeds` と `experiment` を外し、`request.count = 4` にして `kind = generate` を積む（`created_by = gui`、
  `recipe_ref` は元の Request と同じ）。recipe・parameters・patches・presets・references・semantic は元のまま
  なので、worker から見れば seed だけ違う通常の generate である。`requests.reroll_of_generation_id` に元絵の id を
  持ち、元絵 1 枚につき回ごとに 1 件。idempotency key は `reroll:<元絵の id>:<回番号>` で、`POST
  /api/v1/generations/{id}/reroll`（[api.md](api-generation-search.md#reroll)）は直近の回が queued / running の間は既存行を返すので連打しても積み直さない。

GUI が積んでよい操作の範囲は [architecture.md](architecture.md#web-gui) の Web GUI
Responsibilities を参照してください。Compare が比較表示のみである点は変わりません。

## MCP

`/mcp` の tool のうち requests 行を積むもの（`create_run` の自動起票、`create_request`、`derive_request`、
`plain_render`、`redraw_generation` / `deliver_generation` / `dof_generation` / `lens_generation` / `photo_generation` / `stage_generation` / `trail_generation` / `lighting_generation` / `saturation_generation`）は、REST と同じ
規則で行を作ります。worker から見える行の形と claim / 状態遷移は REST 由来の行と変わりません。
tool ごとの契約と `created_by` は
[experiment-agent-tools.md「requests キューに積む tool」](experiment-agent-tools.md#requests-キューに積む-tool) が正本です。

## 注意

- worker は `generation.graph` を受け取った場合そのまま ComfyUI へ流します。request の
  書き手を自分のエージェント以外に広げる場合は、graph モードを worker 側で許可制にし、
  chimera 側でも `created_by` ごとに `generation.graph` の受理可否を設ける。
- `recipe_ref` は preset が chimera に移った後は「何が描かれたか」を特定しません。特定するのは
  `(git_commit, 解決済みの preset の版)` の組で、worker は resolution を報告するときに解決した版を
  記録します。`recipe_ref` が指すのはコードのブランチだけになります。
- `recipe_ref` は origin のブランチ名に限ります。段階 2 の worker は自分の checkout
  のブランチと一致する `recipe_ref` だけを受け、違えば `failed`
  （error: `recipe_ref not served: {ref}`）にします。watch プロセス自身がその checkout
  から動いているため、実行中に別 ref を checkout する仕組み（ref ごとの worktree）は
  段階 4 のリリース経路と一緒に入れます。段階 4 以降は `git fetch origin` の後
  `origin/{recipe_ref}` を commit に解決してから detached で checkout します。照合対象は
  checkout 後のブランチ名ではなく解決前の remote ref で、解決できなければ `failed`
  （error: `recipe_ref not found: {ref}`）、解決した commit は `result.recipe_commit` に
  記録します。ローカルブランチや任意 commit は受けません。既定の `production` は
  昇格 PR の merge でしか動かないブランチです。
- Service Token の期限切れは claim / heartbeat の 403 として現れます。worker は
  ログに出して poll を続け、chimera 側は何もしません。
- `redraw` / `deliver` は `payload.generation_id` が指す Generation
  自身の画像を読みます（[worker-protocol-payload.md](worker-protocol-payload.md) 参照）。価値の印が無い Generation の original は保持期間ジョブが消すので
  （`docs/domain-model-generation.md`「original の保持」）、purge 済みの行
  （`original_purged_at` 非 null）は original を読めません。chimera は request の作成自体を 409（`original_purged`）で拒否し、queued
  行は作られません。`generate` request（derive_request 含む）はこの制限を受けません。
- 古い Generation には original が lossless WebP のものがあり
  （`docs/domain-model-generation.md`「original の保持」）、`GET /api/v1/generations/{id}/context` が
  返す元画像は PNG とは限りません。worker は元画像の bytes を format-agnostic に扱い（PNG
  metadata の有無を前提にしない）、生成グラフが要る場面（例: hires-chain の base）は
  常に `comfy_job.graph` から取ります。
