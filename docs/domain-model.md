# Domain Model

## 文書の構成

Domain Model の詳細は次の文書に分けています。

- [domain-model-experiment.md](domain-model-experiment.md): Experiment、ExperimentRun、ExperimentPromotion、Observation、PairwiseJudgment のモデルです。
- [domain-model-preset.md](domain-model-preset.md): Preset のモデルです。
- [domain-model-request.md](domain-model-request.md): Request と ComfyJob のモデルです。
- [domain-model-generation.md](domain-model-generation.md): Generation と、それに付く asset、関係、ラベルのモデルです。

## Overview

中心となる生成階層は以下です。

``` text
Experiment → ExperimentRun → Request → ComfyJob → Generation
```

Request は worker への生成要求 1 件で、generate / redraw / deliver / dof / lens / photo / stage / trail / lighting / saturation / import の
どれも（古い行は repair / masked_redraw / finalize もある）、Generation は必ず Request に属します。Run の結果は `requests.run_id` が Run を指す
Request で、Run が Request を包含するのではなく、Request が Run を参照します。

ただし、本システムの重要部分は階層そのものではなく、生成探索に存在する複数種類の
関係を意味ごとに分離することです。以下の2種類を統合してはいけません。

``` text
Generation ── 素材参照（RequestReference） ──▶ Request
Generation ── 仕上げ元（refines_generation_id） ──▶ Generation
```

  関係             意味
  ---------------- ----------------------------------------------
  素材参照         過去Generationの何を生成材料として利用したか
  仕上げ元         この Generation が、どの Generation を redraw / deliver / dof / lens / photo / stage / trail / lighting / saturation（と古い repair / masked_redraw）したものか

## Summary

Generation は Claude が生成する `summary` / semantic metadata を持ちます。

## Semantic Metadata

Core は固定し、拡張属性を許可します。

``` json
{
  "schema_version": 1,
  "summary": "...",
  "core": {
    "pose": null,
    "expression": null,
    "outfit": null,
    "style": null,
    "composition": null
  },
  "strengths": [],
  "defects": [],
  "attributes": {}
}
```

Core は Claude / API 間の安定した共通語彙です。判断不能な値は `null`
とします。

`attributes` は lighting、camera angle、stockings
等、将来追加される任意の semantic 情報を保持します。

schema version を必須とし、将来の変更時に過去 Generation 全件を強制
migration しない設計とします。
