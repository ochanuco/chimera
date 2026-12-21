---
status: accepted
date: 2026-12-21
decision-makers:
  - ochanuco
---

# Experiment 系の記録を休ませず、ドメインごと取り除く

## 要約

ラウンドの作業記憶として持っていた Experiment / ExperimentRun / ExperimentPromotion / Observation / PairwiseJudgment を、使われないまま残さず、API・MCP の tool・画面・テーブルごと取り除く方式を選び、休眠させて残す方式を退けた。ラウンドは `derive_request` と、Generation への人間の rating で回っていて、これらの記録を誰も読み書きしていなかったためである。構造化した実験の記録がまた要るなら作り直すことは受け入れる。

## 背景と課題

chimera は、ラウンドの作業記憶を Experiment / Run / Observation として持ち、最後に触られてから 14 日で消す設計だった。実際のラウンドは、`derive_request` で派生した request を積み、人間が Generation に rating を付け、Agent が rating と semantic を読んで次の一手を決める流れで回っている。

本番の D1 には、30 秒ほどの間に作られた Experiment が 4 件と Run が 16 件あるだけで、Observation、PairwiseJudgment、ExperimentPromotion は 0 件だった。コード側は、API の経路、MCP の tool 12 個、画面 3 つ、`requests.run_id`、`/check?sweep=` の表示、14 日の期限切れ処理を、使われないまま維持していた。

## 判断の決め手

- 試行の証拠は Generation の semantic と rating が持ち、二重に記録しないこと
- 読まれないコードと表を残して、保守と読み手の負担を増やさないこと
- 取り除く前の記録を失わないこと

## 検討した選択肢

1. 画面と tool を残し、使われないまま休ませる
2. ドメイン全体を取り除く

## 決定

選択肢 2 を選んだ。取り除くものは次のとおり。

- テーブル: `experiments`、`experiment_runs`、`experiment_tags`、`experiment_promotions`、`observations`、`pairwise_judgments`
- `requests.run_id`（外部キーを持つため、`requests` を作り直す migration で外す）
- API: `/api/v1/experiments`、`/api/v1/experiment-runs`、`/api/v1/observations`、`/api/v1/promotions`
- MCP の tool: `list_experiments`、`get_experiment`、`create_experiment`、`sweep_patch`、`create_run`、`get_run`、`attach_generation`、`set_evaluation`、`set_decision`、`record_observation`、`list_observations`、`get_observation`
- 画面: `/experiments`、`/experiments/{short_id}`、`/experiments/{short_id}/ab`、`/check?sweep=`
- 14 日の期限切れ処理（`scheduled` ハンドラの `expireTemporaryRecords`）

取り除く前に、本番の D1 の該当テーブルを chimera の外へ書き出してある。

migration は deploy が適用する。行の入ったテーブルを落とすので、migration に `allow-row-loss` を宣言し、deploy は `production-approval` の承認で止まる。

request の payload に残る `experiment` ブロックは、chimera は解釈しない。リロールだけが、そこにある `overrides.patches` を `generation.patches` へ移す。

### 結果

- 良い点: 試行の記録の置き場が Generation の semantic と rating の 1 か所になる。
- 良い点: MCP の tool と画面、期限切れ処理が減り、`requests` から外部キーが 1 つ減る。
- 悪い点: Run 単位の evaluation、decision、A/B の盲検判定を残す仕組みが無くなる。構造化した実験の記録が要るなら、作り直す。
- 悪い点: 書き出した記録は D1 の外にあり、chimera の画面では読めない。
