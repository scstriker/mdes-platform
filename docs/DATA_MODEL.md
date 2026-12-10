# Data Model — MDES Demo Phase 1

存储为 Cloudflare D1（SQLite），表结构见 `apps/api/migrations/0001_init.sql`，选型见 `docs/decisions/ADR-003-cloudflare-d1.md`。

类型约定：

- JSON 字段存 `text`，带 `json_valid` 约束，用 `json_extract` / `json_each` 读写；
- 主键 uuid 存 `text`，由 Worker 用 `crypto.randomUUID()` 生成；
- 时间存 ISO 8601 `text`，例如 `2026-11-10T08:00:00.000Z`。

## Core（一期使用）

### subsystem

| Column | Type | Notes |
|---|---|---|
| id | text PK | 默认 `med` |
| name | text | |

### indicator_cluster

| Column | Type | Notes |
|---|---|---|
| code | text PK | TRD / REG / … |
| name | text | |
| subsystem_id | text FK | default med |

### indicator

| Column | Type | Notes |
|---|---|---|
| id | text PK | TRD-001 |
| cluster_code | text FK | |
| name | text | |
| phase | text | phase1 / later |
| update_freq | text | |
| source_kind | text | pub / wind / topic / mixed / unknown |
| phase_scope | text | 一期承诺口径 |
| spec_json | text（JSON） | V12 长文本字段打包 |

### import_batch

| Column | Type | Notes |
|---|---|---|
| id | text PK（uuid） | |
| filename | text | |
| status | text | completed / completed_with_errors / failed；批次与观测值在同一次 `db.batch()`（单事务）里写入，状态一次写定 |
| row_ok | integer | |
| row_err | integer | |
| errors_json | text（JSON） | 行错误 `[{ line, code, params }]`，见 docs/API.md |
| created_at | text（ISO 8601） | |

Indexes: `(created_at)`.

### observation

| Column | Type | Notes |
|---|---|---|
| id | integer PK autoincrement | API 按字符串返回 |
| indicator_id | text FK | |
| period | text | e.g. 2024-01 / 2024 |
| geo | text | CN / province code |
| dims | text（JSON） | 自由维度 |
| value_num | real | nullable |
| value_text | text | nullable |
| unit | text | |
| batch_id | text FK | |
| object_ref | text | 预留挂底座对象 |
| created_at | text（ISO 8601） | |

Indexes: `(indicator_id, period)`, `(batch_id)`.

## Reserved

- `entity_enterprise` / `entity_product` / `entity_license`
- `document` / `document_chunk`：知识库；本轮不存向量（无 `embedding` 列），二期另行选型
- `agent_run` / `tool_call_log`

## 中国海关贸易一期（目标模型）

海关原件是金额的来源，月度事实是聚合依据，发布快照是前台的读取入口。本节描述下一次 D1 迁移的目标。上文的通用观测值和导入批次已存在。

| 对象 | 一条记录代表什么 | 标识和读取方式 |
| --- | --- | --- |
| 税号字典 | 一个版本内的一个中国商品，保存 HS8、HS6、原名称、一级类别和来源 CSV 摘要 | 主键为 `(dict_version, hs8)`，编码按文本保存。`202601` 版的 164 个 HS8 对应 117 个 HS6、11 个一级类别。按 HS8 归类，同一个 HS6 可跨类别。 |
| 贸易导入批次 | 一份原始文件和一次查询范围。关联 `import_batch.id`，保存原件 SHA-256、归档引用、月份、流向、币种、分组和请求税号集合 | 查询范围由字典版本、月份、流向、币种、分组和排序去重后的 HS8 集合确定。同范围、同原件且覆盖声明和证据一致时，重试返回原批次。 |
| 税号覆盖记录 | 某批请求一个 HS8 的结果 | 按批次和 HS8 记录“已取得”“官网明确无记录”或“待补采”。没有返回的税号须有明确空结果才可计入已覆盖。原件和对应清单由本机管理端归档。 |
| 月度事实 | 一个 HS8 在当月、单流向、单分组中的一条官方统计值 | 业务键为字典版本、月、流向、HS8、分组和分组代码。商品全国合计使用固定分组代码 `ALL`。记录海关原码和原名、美元金额、第一及第二数量和各自单位、来源批次。候选版本与已发布版本分开存放。 |
| 期间快照 | 一版可供用户读取的月度、季度、年度或年内累计结果 | 按字典版本、期间和发布版本定位，附覆盖月份及来源批次集合。当前发布指针按字典版本、期间建立唯一索引。 |

### 汇总与精度

`product` 给出全国商品合计。`partner`、`regime`、`region` 分别描述伙伴、贸易方式和收发货人注册地；四种分组对同一笔贸易进行了不同汇总，查询必须指定分组。进口按原产国或地区，出口按目的国或地区。两侧均保存原始海关伙伴编码和名称。

来源档案区分数据 CSV 与官网空结果证据。两者均按原始字节取摘要，覆盖记录关联对应证据。一个税号在当年不适用时，字典另记年版目录依据；这一状态不计为海关明确无记录。参见[海关原件采集规程](海关原件采集规程.md)。

金额按原件精度以定点数累计，对外契约使用美元。界面最后换算为亿美元。数量只在同一税号、相同计量顺序和相同单位内相加。缺报为 `null`，原件明确给出的零保留为 `0`。HS8 按统计年份对照后使用，记录回溯年份和不可比项。

### 修订与发布

1. 保存原件和查询范围，校验表头、美元单位与覆盖记录，分块写入候选版本。同一月、流向和分组内，各批次按互不重叠的 HS8 集合划分。修订同一范围时以新文件整体替换该范围，旧文件仍可按哈希定位。
2. 两个流向、四个分组都覆盖当期清单后生成月快照。季度和年度只在所需月份齐备时生成，累计值使用从一月至截止月的连续月份。修订已发布月份时，重算该月所属期间及以其为上年同期的比较值。
3. 在短 D1 事务中切换已校验的快照和对应 TRD 派生观测值。发布时校验计算所基于的上一版本，若已有另一修订先发布，基于最新版本重算。读取端能看见旧版或新版中的一个完整版本。

迁移追加在 `0001_init.sql` 之后（现包含 `0002_trade_schema.sql` 至 `0007_trade_hs_2022_2026_applicability.sql`）：
- `0007_trade_hs_2022_2026_applicability.sql` 登记 `202601` 字典在 `2022–2026` 各年度税则适用性（`2022` 年 `90189080` 手术机器人标为 `applicable = 0` 并附 `2023 年自 90189099 析出增列` 依据，`2022` 年适用 163 码，`2023–2026` 适用全量 164 码）；
- `trade_current_snapshot.payload_json` 与 `trade_period_snapshot.payload_json` 同步物化 `totals.{totalUsd, totalYoyPct}`、跨年序列 `annualTrend`、`hsItems[].{importQty1YoyPct, exportQty1YoyPct}` 及确定性研判文段 `narrativeSummary`，使门户与报告导出保持 `O(1)` 单行主键读取；
- 已有观测值继续保留原批次；新生成的 `TRD-001/002/005/006/007` 记录标明来源与发布版本，修订时只替换对应的派生记录。大跨度多期间发布通过 `0008_trade_publish_staging.sql`（`trade_publish_staged_snapshot`、`trade_publish_staged_observation`）先分批暂存完整结果，再于单次原子事务内切换 `trade_release`、`trade_active_scope`、`trade_current_snapshot`（含同步全库跨年趋势）与 `observation`；并发导入通过 `0009_trade_import_slot_uniqueness.sql`（`trade_active_hs8_slot` 主键 `(dict_version, month, flow, grouping, hs8)`）在数据库层原子阻止重复或重叠覆盖。字段传输和错误约定见 [API](API.md)，发布决策见 [ADR-004](decisions/ADR-004-trade-publication.md)。

## 注册与准入解析域（0011 独立领域表）

迁移文件 `apps/api/migrations/0011_reg_special_and_udi.sql` 追加在 `0010_v2_statistics_entities.sql` 之后，严格按《指标体系 V3.0 简报》最小字段落地 `02` 创新审批解析、`03` 优先审批解析与 `05` 磁共振真实 UDI（决策见 [ADR-007](decisions/ADR-007-registration-parsing-and-udi.md)）。该域采用独立领域表直出，**不向 `catalog_record` 双写投影**，通过 `reg_search_fts` 支撑零全表扫描检索；原件留证只存结构化 JSON、原文摘录、页码锚点、官方 URL 和 SHA-256 哈希，不存大 PDF 二进制，仓库增量小于 2 MB。

### reg_source_document

保存 CMDE 公示页、NMPA 获批通稿、《产品技术审评报告》PDF 及 NMPA UDID 详情页的溯源元数据与结构化解析结果。

| Column | Type | Notes |
|---|---|---|
| `doc_id` | text PK | 稳定文档标识，如 `doc:cmde-pdf:CQZ2200057` |
| `doc_type` | text NOT NULL | `'cmde_publicity'` \| `'nmpa_approval_notice'` \| `'cmde_review_report_pdf'` \| `'nmpa_udi_detail'` |
| `title` | text NOT NULL | 原件标题 |
| `source_org` | text NOT NULL | `'CMDE'` \| `'NMPA'` \| `'NMPA-UDID'` |
| `source_url` | text NOT NULL | 官方可核验链接（禁止占位或虚构链接） |
| `source_sha256` | text NOT NULL | 原件/规范化摘录的 64 位十六进制 SHA-256 哈希（幂等重放校验键） |
| `published_date` | text | 官方发布日期 `YYYY-MM-DD`，可空 |
| `page_count` | integer | PDF 总页数（非 PDF 文档为 `NULL`） |
| `excerpt_page` | text | 关键摘录页码锚点，如 `'第 4 页'`，可空 |
| `excerpt_text` | text NOT NULL DEFAULT `''` | 原文核心摘录 |
| `parsed_json` | text NOT NULL DEFAULT `'{}'` | 结构化解析结果，`CHECK (json_valid(parsed_json))` |
| `parser_version` | text NOT NULL DEFAULT `'v1'` | 解析器版本 |
| `fetched_at` | text NOT NULL | 采集/解析时间（ISO 8601） |

Indexes: `reg_source_doc_type_date_idx (doc_type, published_date DESC)`。

### reg_special_review

保存 `02` 创新医疗器械特别审查与 `03` 优先审批记录。

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | 规范化主键，如 `'innov:2022-CQZ2200057'`、`'priority:CQZ2400150'` |
| `channel_type` | text NOT NULL | `'innovation'`（`02`） \| `'priority'`（`03`） |
| `v3_seq` | text NOT NULL | `'02'` \| `'03'`，必须与 `channel_type` 一一对应 |
| `indicator_id` | text NOT NULL | 兼容 V12 `indicator` 表：`02` 非获批用 `'INN-029'`、已获批用 `'INN-030'`；`03` 用 `'REG-025'` |
| `acceptance_or_batch_no` | text NOT NULL | 受理号或 CMDE 公示期号 |
| `product_name` | text NOT NULL | 产品名称 |
| `product_category` | text NOT NULL | 产品类别 |
| `applicant_name` | text NOT NULL | 申报企业或注册人名称 |
| `enterprise_slug` | text | 关联 `/enterprises/:slug`；仅填写 `v2-seed.ts` 已有企业 slug（`united-imaging`、`mindray`、`iray`、`sonoscape`、`microport`、`wandong`），未收录企业为 `NULL` |
| `region` | text NOT NULL DEFAULT `''` | 省份或地区 |
| `apply_year` | integer NOT NULL | 申请或公示年度 |
| `apply_or_publicity_date` | text NOT NULL | 申请或公示日期 `YYYY-MM-DD` |
| `review_stage` | text NOT NULL | `'publicized'`（公示中） \| `'under_review'`（审评中/进入通道） \| `'approved'`（已获批） \| `'withdrawn'`（撤回/终止） |
| `approval_year` | integer | 获批年度；`review_stage != 'approved'` 时必须为 `NULL`，严禁与公示年度混算 |
| `approval_date` | text | 获批日期 `YYYY-MM-DD`；`review_stage != 'approved'` 时必须为 `NULL` |
| `reg_no` | text | 已获批且公开可查时的正式注册证号，可空 |
| `reason_or_highlight` | text NOT NULL DEFAULT `''` | 核心创新点摘要（`02`）或法定优先审批理由（`03`） |
| `primary_doc_id` | text NOT NULL FK | 引用 `reg_source_document(doc_id)` |
| `review_report_doc_id` | text FK | 引用 `reg_source_document(doc_id)`，无《产品技术审评报告》PDF 时为 `NULL` |
| `batch_id` | text FK | 引用 `import_batch(id)`，种子初始化时可为 `NULL` |
| `updated_at` | text NOT NULL | 最近更新时间（ISO 8601） |

Indexes:
- `reg_special_channel_stage_date_idx (channel_type, review_stage, apply_or_publicity_date DESC)`
- `reg_special_enterprise_idx (enterprise_slug, channel_type)`
- `reg_special_category_year_idx (channel_type, product_category, apply_year DESC)`
- `reg_special_reg_no_idx (reg_no)`

### reg_udi_item

保存 `05` 磁共振真实 UDI-DI 明细，严格按 V3.0 最小字段建模（不含灭菌、植入、温湿度、27 位医保码和 MR 安全状态等冗余列）。

| Column | Type | Notes |
|---|---|---|
| `udi_di` | text PK | 最小销售单元产品标识（14 位数字） |
| `issuing_agency` | text NOT NULL DEFAULT `'GS1'` | 发码机构 |
| `reg_no` | text NOT NULL | 正式注册证号（与 `reg_special_review.reg_no` 关联） |
| `product_name` | text NOT NULL | 产品名称 |
| `model_spec` | text NOT NULL | 规格型号 |
| `package_level` | text NOT NULL | 包装层级说明 |
| `enterprise_name` | text NOT NULL | 生产企业或注册人名称 |
| `enterprise_slug` | text | 关联 `/enterprises/:slug`，未收录企业为 `NULL` |
| `model_slug` | text | 关联 `/products/:slug`（`umr-jupiter`、`umr-880`、`toumai-mt-1000`），未收录型号为 `NULL` |
| `category_code` | text NOT NULL | 器械分类编码，如 `'06-09-03'` |
| `category_label` | text NOT NULL DEFAULT `'磁共振成像系统'` | 类别中文名 |
| `publish_date` | text | UDID 发布日期 `YYYY-MM-DD`，可空 |
| `source_url` | text NOT NULL | `udi.nmpa.gov.cn` 官方详情直链 |
| `batch_id` | text FK | 引用 `import_batch(id)`，种子初始化时可为 `NULL` |
| `updated_at` | text NOT NULL | 最近更新时间（ISO 8601） |

Indexes: `reg_udi_reg_no_idx (reg_no)`、`reg_udi_enterprise_idx (enterprise_slug)`、`reg_udi_model_idx (model_slug)`。

### reg_search_fts

专属 SQLite FTS5 虚拟表（`tokenize='unicode61'`），用于支撑 `/api/registrations/special-reviews`、`/api/registrations/udi` 和 `/api/search` 的关键词检索，消除 `%LIKE%` 全表扫描。

| Column | Indexed | Notes |
|---|---|---|
| `entry_id` | `UNINDEXED` | `reg_special_review.id` 或 `reg_udi_item.udi_di` |
| `entry_kind` | `UNINDEXED` | `'innovation'` \| `'priority'` \| `'udi'` |
| `href` | `UNINDEXED` | 前台直达路由 |
| `title` | indexed | 产品名称 |
| `code` | indexed | 注册证号、受理号或 UDI-DI |
| `applicant` | indexed | 申报企业或注册人名称 |
| `category` | indexed | 产品类别或分类编码 |
| `region` | indexed | 省份或地区 |
| `tokens` | indexed | 规范化补充词元（中英文/数字分界词元 + 中文一元/二元词组，沿用 `v2-store.ts` 的 `buildFtsAliasesText` 规则） |

### 自举、离线同步与一致性约束

1. **首读幂等自举（`ensureRegSeededOnce(db)`）**：按 `WeakMap<object, Promise<void>>` 并发去重（失败自动清除缓存以允许重试），检查 `reg_special_review` 与 `reg_udi_item` 行数；空库时从 `@mdes/shared` 导出的标准种子常量分批 `db.batch()` 写入 3 张业务表并构建 `reg_search_fts`。
2. **离线批量同步（`scripts/sync-reg-to-d1.mjs`）**：读取 `data/registrations/{source_docs,special_reviews,mri_udi}.json`，调用 `@mdes/shared` 校验全部必填字段、外键引用与 SHA-256 合法性，生成幂等 `ON CONFLICT DO UPDATE` 与 FTS5 重建事务；支持 `--dry-run`、`--apply-local`、`--apply-remote`，重复执行保持行数与内容哈希不变。
3. **写路径事务一致性**：`POST /api/registrations/import` 在 `dry_run = false` 且全部记录通过校验后，在同一次 `db.batch()` 中写入 `import_batch`、幂等更新目标业务表并刷新对应 `reg_search_fts` 条目。

