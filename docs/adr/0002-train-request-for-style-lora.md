---
status: accepted
date: 2026-12-21
decision-makers:
  - ochanuco
---

# 画風 LoRA の学習を request の種類 train で受け、GUI の Go で積む

## 要約

画風 LoRA の学習を chimera で受け持つにあたり、request の種類 `train` を足し、学習セットを積んだ時点の一覧として記録する方式を選び、worker が積まれた後でタグを読み直す方式を退けた。版ごとに、どの絵から学習したかを後から確かめるためで、request の payload が数百件の id で大きくなることは受け入れる。

## 背景と課題

ゆかりの画風 LoRA の学習は、GPU 機の worker が chimera の request として実行する。学習候補は、絵の画面のボタンで付け外しするタグ `lora:train` で、元をたどった先の raw の絵に付く。

ここで決めるのは次の 4 つである。

- request に何を書くか
- 差分学習と一からの学習を誰が決めるか
- 最初の版（v2）をどう記録に入れるか
- GUI が学習を積んでよいか

## 判断の決め手

- 版ごとの学習セットを、タグが後で変わっても確かめられること
- 差分学習か一からかの判断を、owner がタグの増減を見て下せること
- GUI が prompt を書かないという今の決まりを崩さないこと

## 検討した選択肢

1. 積んだ時点の学習セットを payload に一覧で書く
2. payload にはタグの名前だけを書き、worker が学習を始める時点でタグを読み直す

## 決定

選択肢 1 を選んだ。

### request の項目

`train` の payload には、次の項目を書く。

| 項目 | 中身 |
|---|---|
| `lora` | LoRA の系列の名前。たとえば `yukari-style`。HF の repo 名と同じにする |
| `name` | 版の名前。積んだ日付から作る。たとえば `yukari-style-20261221` |
| `mode` | `incremental`（差分学習）か `scratch`（一からの学習） |
| `parent` | 差分学習の元にした版。親の train request の id と、版の名前を書く。一からの学習では空にする |
| `generation_ids` | 積んだ時点で `lora:train` が付いていた raw の絵の id の一覧 |
| `epochs` | 周回数。既定は、差分学習で 4、一からの学習で 10 |

worker は、学習が終わると結果に次の値を書く。

- 版の名前
- HF の repo と branch（`nightly`）と revision
- ファイルの SHA256
- 比較の絵を描いた generate request の id の一覧（`comparison_request_ids`、空でもよい）

### 差分学習か一からか

既定の親は、最後に終わった `train` request である。GUI は、親の学習セットと今のタグを比べ、増えた枚数と外れた枚数を出す。外れた絵があれば、既定を `scratch` にする。増えただけなら、既定を `incremental` にする。定期的に学び直したいときは、owner が `scratch` を選べる。

### 最初の版

v2 は、手で回して学習した版である。v2 を終わった `train` request として一度だけ入れ、最初の親にする。中身は次のとおり。

- 学習セット: 66 枚
- HF の revision: `main` の `c5db85b`

### GUI が積んでよいこと

GUI が `train` を積むときに選べるのは、`mode` と `epochs` だけにする。学習セットはタグから作り、prompt は書かない。GUI が積んでよい再実行の一覧（`CLAUDE.md`）に `train` を足す。

選択肢 2 だと、積んでから学習が始まるまでの間にタグが変わった場合、何で学習したかが request から分からない。

### 結果

- 良い点: 版ごとの学習セットが request に残る。どの絵がどの版に入っているかを、親をたどって確かめられる。
- 良い点: タグを外した絵が入った版を、親の学習セットとの比較で見つけられる。そこで一から学び直すかを判断できる。
- 悪い点: payload が学習セットの枚数に比例して大きくなる。数百件の id でも D1 の 1 行に収まるが、一覧の画面では payload を展開しない。
- 悪い点: v2 だけは、手で入れた記録になる。
