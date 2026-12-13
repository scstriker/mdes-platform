# 什么关系能支持什么结论

[专题目录](README.md) · [问答协议](02-protocol.md)

**本体在这里承担两项职责**。先规定“注册事项、证书、型号、包装”各自代表什么，再把“允许沿哪条关系回答哪种问题”交给程序检查。页面导航可以比统计归因宽松。看到型号详情里有海关税号，允许跳转到品类统计，仍然无法按该税号计算型号销量。

## 1　从一期真实结构出发

| 已有对象 | 能复用的内容 | 二期要补的缺口 |
|---|---|---|
| [V3 指标字典](../../../apps/web/src/content/system-v3.ts) 与 [观测表](../../../apps/api/migrations/0001_init.sql) | 33 项业务序号、粒度、禁推断说明和既有工程代码 | 把机器规则移至共享包，前台生成说明。契约 `indicator_id` 取两位 V3 原号，保留缺号。D1 的 `observation.indicator_id` 及 `reg_special_review.indicator_id` 以 `legacy_indicator_id` 接入，不能直接等值连接 |
| [目录、关系与成果版本](../../../apps/api/migrations/0010_v2_statistics_entities.sql) | `catalog_record`、`entity_relation`、`statistic_version`、检索索引、观测修订列 | 旧关系主键只有起点、终点和类型，不能容纳多版时态与多证据。保留导航边，增加独立的断言版本和证据关联。观测有修订号仍需另验发布状态 |
| [注册与 UDI](../../../apps/api/migrations/0011_reg_special_and_udi.sql) 与 [证号纠正](../../../apps/api/migrations/0012_fix_umr880_cert_and_reg_indexes.sql) | 专门的审评记录、原件摘要、包装与型号字段 | 更新操作会替换现值。发布前冻结原行、出处和校验值，不能用今天的行回放去年的询问。空的型号别名不得按产品通用名强接 |
| [贸易快照](../../../apps/api/migrations/0002_trade_schema.sql) 与 [空结果证据](../../../apps/api/migrations/0003_trade_evidence.sql) | 具体期次、来源批次和对账日志 | `trade_batch_evidence` 仅覆盖特定空结果，不能当通用原件库。海关版本号与全平台发布号分别保留 |
| [预留知识及运行日志](../../../apps/api/migrations/0001_init.sql) | `document`、`document_chunk`、`agent_run`、`tool_call_log` | 补文件版本、访问范围、页表定位、引用链和脱敏策略。表存在不能证明已有可检索全文或可用 Agent |

例如 `ENT-086` 同时出现在 13 和 14，而 16 的旧代码数组为空。映射表至少按 `(v3_seq, legacy_indicator_id, metric_id, mapping_version)` 审定，兼容代码为空时由新取数器提供。每个指标另列法域、可见范围、已发布期次、颗粒度、覆盖状态和可实施操作。只要没有合格取数器，目录条目就只能解释定义。

## 2　对象、关系与反例

以下关系为建议的查询语言，复用前两套方案的 ID。证号和 slug 都保留为外部查找键。企业角色、产品系列、型号及配置分别使用 `org_id`、`family_id`、`product_id`、`variant_id`。准入对象与审评事件分用 `access_id` 和 `event_id`。分类概念另有词表、版本及层级。

| 起点 → 谓词 → 终点 | 合法操作 | 需要阻断的推断 |
|---|---|---|
| 法人 → 担任指定角色 → 准入对象 | 按法域、角色、时点列注册人或申请人 | 申请人自动当制造商、集团自动当法人 |
| 准入对象 → 覆盖 → 型号/配置，包装 → 标识 → 配置 | 查证号、型号、包装，按对象分别去重 | 一条 DI 算一张证，一张证仅一个型号 |
| 审评事件 → 涉及 → 准入对象 | 按通道和阶段分组，区分审评结论日和行政决定日 | 受理、公示或建议准予直接算作批准 |
| 型号 → 被采购于 → 标包，设备 → 启用于 → 机构 | 标包与启用证据分别查看 | 中标即装机，整包价格即单台裸机价 |
| 产品类别 → 关联 → 指导原则/标准版本 | 给出范围匹配、证据、适用时间及待核条件 | 同类标准自动等于某配置已检测合格 |
| 型号 → 属于 → 品类 → 对照 → 税号 | 带词表版本、映射方向及覆盖说明查看品类背景 | 税号金额回填企业或型号。整机、零件分别全额归因 |
| 法人 → 纳入 → 合并报表范围 → 披露 → 收入或机构 | 依合并主体和财年计算，分别核机构角色 | 两地上市重复计数、机构注册地等同销售地 |
| 报告图 → 固定引用 → 统计版本 → 引用 → 原件或切片 | 复现某年报告表述 | 使用最新值悄悄替换原图 |

**已有数据里的两个陷阱。** [一期目录种子](../../../packages/shared/src/v2-seed.ts) 里有 `mdl-umr-jupiter → complies_with → std-yy-9706-233-2021`。导入时保留原标签并标为待核，只有独立证据能确认对应版本、样机、条款和结论时，才允许输出相应层次的符合性陈述。[FDA K250246 摘要 Table 1](https://www.accessdata.fda.gov/cdrh_docs/pdf25/K250246.pdf#page=7) 将同名的 K233673 器械列作对比器械。可记录有向的 `cites_predicate`，两条申报数不能充当两款型号数，也无法据此把美国参数复制到中国配置。

## 3　把一段证据变成可撤回的事实

建议在数据层复用统一的发布清单、源记录与证据台账。问答侧仅需要以下投影，不另建一套主数据。

| 投影 | 必填内容和约束 |
|---|---|
| 事实版本 | `assertion_id, rev, subject_type, subject_id, predicate, object_id` 或 `typed_value + unit` 二选一，再加 `jurisdiction, qualifiers, valid_from, valid_to, recorded_at, superseded_at, review_state`。业务有效期与平台可知期分开，统一左闭右开。未知起点不可推为从来有效 |
| 证据关联 | `assertion_id, rev, evidence_id, role`，证据指向 `source_record_id, source_version, sha256, locator, access_scope`。角色为支持、反证、背景。文档定位到页码、表名、行列，数据定位到主键、字段及版本。原件摘要与全文校验分开 |
| 发布成员 | `release_id, resource_kind, resource_id, revision, digest, coverage, published_at`。同一轮只能使用一次解析的清单，其中包括事实、字典、规则、成果及各领域快照的版本。索引按发布号和资源键查询 |
| 依赖表 | `derived_id, derived_rev, input_kind, input_id, input_rev, transform_version`，对输入键建反查索引。计算结果记录公式、输入切片及排除原因。只允许无环依赖 |

以下是**抽取候选**。原件摘要记录在 [source_docs.json](../../../data/registrations/source_docs.json)，字段 `source_sha256` 是仓库声明的原件校验值，本例未重新下载该文件验签。短 ID 是示意键，生产由统一台账分配。

```json
{
  "assertion_id": "example-field-01", "rev": 1,
  "subject_type": "Product", "subject_id": "mdl-umr-jupiter",
  "predicate": "nominal_static_field", "typed_value": "5.0", "unit": "T",
  "jurisdiction": "CN", "qualifiers": {"document_date":"2022-08-26","variant_id":null},
  "valid_from": null, "valid_to": null,
  "recorded_at": "2026-12-01T00:00:00Z", "superseded_at": null,
  "review_state": "candidate",
  "evidence": [{
    "evidence_id":"example-cmde-p4", "role":"supports",
    "source_record_id":"doc:cmde-pdf:CQZ2200057", "source_version":"parser-v1",
    "sha256":"30c23de374ab1dd2a67f15cddd57c57b3efe90acfb8c702442a1bb668bec5d88",
    "locator":"parsed_json.field_strength / PDF p.4", "access_scope":"review"
  }]
}
```

核验员对照[原件](https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4)审定后，可发布“该版报告记载的主磁场强度”。缺少现行配置证据时仍不能回答“所有在售版本都是这个参数吗”。如限定条件相同却有相反记录，保留两条及其出处，阻断自动选优。日期、单位、测试条件或软件版本不同则分列。核验人与发布人对高影响映射分开记录。

## 4　指标契约要明确分子、分母与缺数

| 指标或工具指标名 | 合法计算 | 停止计算的条件 |
|---|---|---|
| `review_count`（01/02/03） | 固定样本版本，按通道及互斥阶段去重计审评记录。若问获批事件，再按批准日和相应事件去重 | 混合申请年和批准年、精选样本外推全国、事项数换成有效证数 |
| `annual_trade`（38） | 图表取原系列值。业务复算按月、方向、互斥维度和适用税号对精确金额聚合，最后换算展示。按期次分离实际、初步、预测、估算 | 不可相加的累计区间、单月混累计、不同分组重复加、缺税号适用表或原始精度不足 |
| `overseas_share`（13/14/16） | 冻结样本，按合并集团和财年去重。设同口径可用集团集为 S，占比 = 100 × Σ境外收入 / Σ总营收，两个求和均限 S。可由同一份经审定年报直接取得分母，仍按 14 的口径注册 | 分母非正、分部与集团混算、币种未统一、按客户地区与按经营地口径混合、未经确认的可变样本。只披露企业占比时不能算加权总占比 |
| `overseas_sites`（16） | 以主体、地点、职能、时点列明机构，研发中心按有证据的基地 ID 去重，给出证据日期 | 法人仅有注册地址、未披露职能、将未披露当作零、把历年出现次数当作存量 |

收入趋势默认展示固定样本，另列各期有效数/应有数、排除名单和口径变更。财年不齐先分组，未审定换算方式不合并。同比要求同一可比集且基期为正，占比变化用百分点。以**虚构算例**说明，甲为 20/100，乙为 60/400，加权为 16.00%，简单平均为 17.50%。若甲另在港上市不再增加一行。乙下一年缺境外收入时，不发布两家趋势。改报连续可比的甲必须重新标注样本并经用户确认。

## 5　DIKW 如何落在已有三层页面

- **D 原始证据**进入指标层来源抽屉。保存版本、来源、内容摘要及指纹，有授权才归档原件。原文中的指令按文档内容处理。
- **I 规范信息**来自清洗的指标记录和按固定规则发布的统计成果。例如样本中创新通道已批准 9 条。数值可复算，样本范围不可省略。
- **K 经审定的知识**包括有证据的关系、适用条件及研究结论。保留作者、有效期和反证，引用报告意见时明确为该报告判断。D/I/K 都可能过时，层级不代表可信度。
- **W 本次研判**仅在答复中呈现，用事实、解释、缺口三栏区分。保存问答记录不会自动进入知识索引。要沉淀，研究员重新提交原始证据、核定范围并发布新的事实版本。

源记录修订时，发布事务同时写入变更清单。后台按反向依赖逐层标记需复核的当前结果、缓存及检索片段，重新核验后再提升发布指针。任务延迟时，读侧先核对输入修订号，发现不一致即阻断。历史清单保持可回放并显示更正提示。遇撤权按当前权限遮蔽。溯源语义可按 [W3C PROV-O](https://www.w3.org/TR/prov-o/#wasDerivedFrom) 输出派生关系，保留抽取或统计活动与责任主体。
