# Worker Protocol: payload（参考画像ほか）

reference、reference_render と、読み取り専用の repair、masked_redraw の payload です。

## reference

参考画像を解析する worker 実行です。画像をタグに読み替え、構図・仕草・表情・レッグウェアの候補を result に書きます。
描きはしません。描くのは、GUI が候補から選んで積む [reference_render](#reference_render) です。

``` json
{
  "kind": "reference",
  "payload": { "recipe": "yukari" }
}
```

  payload        型
  -------------- --------------------------------------------------------------------------
  recipe         当てる recipe の名前
  seed           0 以上の整数、省略可。古い行だけが持つ。worker は使わない

payload の未知のキーは 400 です。参考画像は payload に持たず、R2 の `references/{request_id}` に置きます。
GUI は [Create Reference](worker-protocol-api.md#create-reference) で Request と画像を一緒に作ります。`POST /api/v1/requests` でも
`kind = reference` を積めますが、画像が無いので worker は読めません。

worker は claim した reference を次の順に処理します。

1. 参考画像を [Reference Image](worker-protocol-api.md#reference-image) の GET で読む
2. タグに読み替え、候補を組む
3. 参考画像を WD tagger に掛け、[Reference Safety](worker-protocol-api.md#reference-safety) に PUT する。判定できない・PUT が失敗したときは
   参考画像を DELETE する。解析に失敗して retry に回すときはどちらもしない
4. reference を done にする

chimera も reference の Request が done / failed / cancelled になった時点で参考画像を消します。PATCH の done / failed / cancelled、
release で `attempt >= max_attempts` になった failed、heartbeat 途絶で failed になった行（claim の直前と WorkerHub の alarm）の
全てが対象で、queued に戻る遷移では消しません。done で判定が none / caution の参考画像だけは消さずに残します。
どの経路でも残ったものは、置かれてから 24 時間を過ぎると cron（1 時間ごと）が消します（[architecture.md「R2」](architecture.md#r2)）。
参考画像は長くても 24 時間しか残らないので、再解析はできません。

done の `result` は次の形です。`generation_ids` は常に空です。

``` json
{
  "generation_ids": [],
  "pose": "coffee",
  "candidates": [
    { "tag": "from above", "part": "framing_tags", "score": 0.25, "kept": true, "d1": null, "applied": true },
    { "tag": "looking up", "part": "gesture", "score": 0.11, "kept": false, "d1": 0.53, "applied": true },
    { "tag": "leaning forward", "part": "gesture", "score": 0.02, "kept": false, "d1": null, "applied": false }
  ],
  "applied": { "framing_tags": ["from above"], "gesture": ["looking up"] },
  "dropped": ["…"]
}
```

  result         型
  -------------- --------------------------------------------------------------------------
  pose           常に `yukari_persona`。chimera は読まない
  candidates     候補グループ（と追加の仕草の表）に属し score 0.05 以上のタグ全部と、それ未満でも kept か既定で採用するタグ。worker が常に外すタグは入らない
                 `part` は当てる part、`score` は tagger の確率、`kept` は tagger の閾値を超えたか、`d1` は d1 に聞いたタグだけ
                 yes の確率で、聞いていなければ null、`applied` は worker の既定で採用するか
  applied        part 名 → 既定で採用するタグの配列（candidates の `applied: true` と同じ）。タグは重みを付けない素の名前（`from above`）
  dropped        tagger が残したが採用しなかったタグの配列
  figure         人物の姿勢。骨格が取れなければ null。`points`（骨格の座標）と `aspect`（参考画像の幅 / 高さ）に加え、人物を切り抜けたときは
                 `cut`（切り抜いたモデル: `anime` か、写真向けの `photo`）と `silhouette` / `lineart` / `depth`（base64 PNG）を持つ。
                 切り抜けなければ `cut` が null で、絵は持たない。GUI はこれで選べるポーズの写し方を決める

chimera は candidates を [reference_render](#reference_render) の作成時の検査と GUI の表示に読みます。画像そのものとそのハッシュはどこにも記録しません。

## reference_render

解析済みの reference の候補から選んだタグで描く worker 実行です。描く土台は `yukari_persona`（基本キャラクター）です。
`yukari_persona` は、どの pose も下に敷く 3 つの層だけでできていて、pose・アングル・画角・表情を持ちません。

- キャラクター層: 結月ゆかりそのもの（キャラ名・作品名のタグ、髪・瞳・髪飾り、うさぎフードのカーディガン）
- カスタマイズ層: このプロジェクトの定番（タイツ、ネイル、体型、顔、目の形、画風、artist タグ）
- 制作層: 処理に要るもの（品質・人数のタグ、deliver が切り抜く緑背景）

用意済みの pose では描けない新しい pose を参考画像のタグだけで探るためで、既存の pose を土台にするとその pose の中身がタグとぶつかります。
legwear のタグを選ぶと、カスタマイズ層のタイツをそのタグで置き換えます。`yukari_persona` は worker の内部にあり、カタログの pose には出ません。
worker は選ばれたタグから `yukari_persona` への part patch を組んで通常の
[generate](worker-protocol-payload.md#generate) を積むだけで、自分では描きません。描くのは積んだ generate で、普通の Generation になります
（reroll・derive・lineage がそのまま効きます）。1 つの reference から何度でも積めます。

``` json
{
  "kind": "reference_render",
  "payload": {
    "reference_request_id": "0192d3a8-…",
    "pose": "yukari_persona",
    "seed": 123456,
    "applied": { "framing_tags": ["from above"], "gesture": ["looking up", "leaning forward"] }
  }
}
```

  payload                型
  ---------------------- --------------------------------------------------------------------------
  reference_request_id   元の reference の Request id（UUID）
  pose                   常に `base`
  seed                   0 以上の整数、省略可。積む generate の seed で、省略時は worker が乱数で決める
  applied                part 名 → 当てるタグの配列。空の part は持たない

作れるのは [Create Reference Render](worker-protocol-api.md#create-reference-render) だけで、`POST /api/v1/requests` と MCP `create_request` は 400 です。
タグを元の解析結果と照らす検査がそこにしか無いためです。

worker は claim した reference_render について `kind = generate` を積み（`created_by = system`、
`idempotency_key = reference_render:{reference_render の request id}`、`semantic.attributes.reference` に
`source_request` / `pose` / `applied`）、done にします。再実行で同じキーを送れば既存の generate が 200 で返るので、
generate は 1 件にとどまります。done の `result` は次の形です。

``` json
{ "generation_ids": [], "generate_request_id": "0192d3a9-…", "generate_request_short_id": "k3x9ab" }
```

## repair

部分描き直し機能の廃止により、`kind = repair` は作れません（`POST /api/v1/requests` も MCP `create_request` も 400）。
作成が止まる前に積まれた行は読み取りと表示だけが動き、その出力 Generation は
`refines_generation_id` で元の Generation を指す描き直しの候補として残ります。
worker は queued の行を従来の契約のまま取れます。

## masked_redraw

`kind = masked_redraw` も [repair](#repair) と同じく作れません。既存の行と出力 Generation は
読み取り専用で、出力は元の Generation を変更せずに作られた新しい Generation です。
