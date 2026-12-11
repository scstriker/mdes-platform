# API — MDES Demo Phase 1

Base path: `/api`。共享类型见 `packages/shared/src/types.ts`，错误码见 `packages/shared/src/errors.ts`。

## 错误响应

除 `/api/health` 外，所有错误都返回统一结构：

```json
{ "error": { "code": "NOT_FOUND", "message": "indicator not found: TRD-999", "params": { "resource": "indicator", "id": "TRD-999" } } }
```

- `code`：错误码，见下表。界面文案由前端按 `code` 与 `params` 生成（`apps/web/src/lib/api/errors.ts`）。
- `message`：给开发者看的英文说明，不直接展示给用户。
- `params`：生成文案所需的参数，没有时为 `{}`。

| code | HTTP | 场景 | params |
|---|---|---|---|
| `FILE_REQUIRED` | 400 | 导入没有上传文件，或 JSON 体缺少 `csvText` / 不是合法 JSON | — |
| `EMPTY_CSV` | 400 | CSV 没有内容，或只有表头 | — |
| `MISSING_HEADER` | 400 | 缺少必需列 | `header` |
| `ROW_LIMIT_EXCEEDED` | 400 | 数据行数超过上限（CSV 默认 5000，`IMPORT_MAX_ROWS`；注册解析批量导入上限 200） | `max`、`actual` |
| `REG_QUERY_INVALID` | 400 | 注册域查询枚举或年份参数非法（`channel`、`stage`、`apply_year`、`approval_year`） | `param`、`value` |
| `REG_PAYLOAD_INVALID` | 400 | 注册与 UDI 轻量 JSON 导入负载不合法或包含未通过校验的记录 | `field`、`reason`、`error_count`（可选） |
| `CSV_IMPORT_FORBIDDEN` | 403 | 普通 CSV 写入关闭，或请求缺少有效管理员令牌 | `reason` |
| `NOT_FOUND` | 404 | 指标、审评记录或路由不存在 | `resource`、`id` |
| `INTERNAL_ERROR` | 500 | 意外异常（如数据库不可用）；不暴露内部细节 | — |

CSV 行错误不走上表，而是放在导入结果的 `errors` 里，见「POST /import/csv」。

查询参数采用宽松处理：非法的 `limit` / `offset` 回落到默认值，格式不对的 `batch_id` 查不到数据，都不报错。

## GET /health

```json
{ "ok": true, "db": "ok" }
```

数据库不可用时返回 **503**：`{ "ok": false, "db": "error", "error": { "code": "INTERNAL_ERROR", … } }`。

## GET /clusters

Returns `{ items: Cluster[] }`，按 `code` 排序。`Cluster = { code, name, subsystem_id }`。

## GET /indicators

Query：`phase?=phase1|later`、`cluster?=TRD`。

Returns `{ items: IndicatorListItem[] }`，按 `id` 排序。列表不含 `spec_json` 长文。

| 字段 | 说明 |
|---|---|
| `id`、`cluster_code`、`name`、`phase`、`update_freq`、`source_kind`、`phase_scope` | 指标元数据 |
| `obs_count` | 观测值条数（一次 LEFT JOIN 聚合） |
| `latest_period` | 最近期间，按字符串取最大值；没有观测值时为 `null` |
| `automation` | 采集方式，取自 `spec_json.automation`（如「全自动」「半自动」「人工整理」「授权/专题论证」），供目录筛选；空时为 `null` |

## GET /indicators/:id

Returns 一条 `Indicator`：列表字段加 `spec_json`（V12 长文本字段：`business_value`、`definition`、`source`、`collect_method`、`usage`、`automation`、`note`）。不存在时 404 `NOT_FOUND`。

## GET /observations

| Query | 说明 |
|---|---|
| `indicator_id` | 指标编号 |
| `period` | 期间，精确匹配 |
| `period_from` | 起始期间（含），按字符串比较：`2024-02` 含 `2024-02`、`2024-03`… |
| `period_to` | 截止期间（含）；以它为前缀的子期间也算在内：`2024` 含 `2024-12` |
| `geo` | 地域，精确匹配（如 `CN`、`110000`） |
| `batch_id` | 导入批次号，用于「查看本批次数据」 |
| `q` | 多词项关键词检索（按空白分词，全部命中；匹配指标编码/名称、期间、地域编码及中文省市名、维度键值及中文标签、数值文本、单位与批次号） |
| `limit` | 每页条数，默认 100，最大 500 |
| `offset` | 偏移，默认 0 |

Returns：

```json
{ "items": [Observation], "total": 37, "limit": 100, "offset": 0 }
```

- `total` 是符合筛选条件的总条数，不受 `limit` / `offset` 影响。
- `items` 按 `period desc, id desc` 排序；`id` 为字符串（库里是自增整数）。

## GET /search

全站动态数据库统一检索接口。后端在调用 `ensureV2SeededOnce(db)` 与 `ensureRegSeededOnce(db)` 后，将观测值、指标、V2 统计与目录实体（`search_fts`）以及注册准入与 UDI（`reg_search_fts` 与精确证号/UDI-DI/受理号匹配）放入**同一次 `db.batch()`** 并发执行，不增加额外数据库往返。

| Query | 说明 |
|---|---|
| `q` | 多词项关键词检索（空白分隔，全部命中）；为空时返回空结果集 |
| `limit` | 每组最多返回条数，默认 12，最大 50 |

Returns（`GlobalSearchResult`）：

```json
{
  "query": "uMR Jupiter",
  "observations": { "items": [ObservationSearchHit], "total": 0 },
  "indicators": { "items": [IndicatorListItem], "total": 0 },
  "v2_hits": [UnifiedSearchHit],
  "reg_hits": [
    {
      "id": "innov:2022-CQZ2200057",
      "kind": "innovation",
      "title": "磁共振成像系统",
      "subtitle": "上海联影医疗科技股份有限公司 · 已获批",
      "code": "国械注准20223061141",
      "region": "上海",
      "stage": "approved",
      "href": "/regulation/registrations?tab=innovation&id=innov%3A2022-CQZ2200057",
      "source_label": "国家药监局（NMPA）"
    },
    {
      "id": "06971576830336",
      "kind": "udi",
      "title": "磁共振成像系统（uMR Jupiter）",
      "subtitle": "上海联影医疗科技股份有限公司 · 国械注准20223061141",
      "code": "06971576830336",
      "href": "/products/umr-jupiter",
      "source_label": "国家药监局 UDID"
    }
  ]
}
```

- `observations.total` 与 `GET /api/observations?q=...` 的 `total` 完全同源一致。
- `reg_hits` 最多返回 `limit` 条去重结果，精确编号（`reg_no` / `udi_di` / `acceptance_or_batch_no`）优先于 `reg_search_fts` `bm25` 召回；`q` 为空时 `reg_hits` 为 `[]`。
- `reg_hits[].kind` 取值 `'innovation' | 'priority' | 'udi'`；仅 `innovation` 与 `priority` 返回 `stage`（`'publicized' | 'under_review' | 'approved' | 'withdrawn'`）。`udi` 项存在 `model_slug` 时 `href` 指向 `/products/<model_slug>`，否则指向 `/products?channel=udi&q=<udi_di>`。

## POST /import/csv

线上请求须携带 `Authorization: Bearer <管理员令牌>` 或 `X-Admin-Token`。Worker 使用 `CSV_IMPORT_ADMIN_TOKEN` 校验凭据，校验通过后才读取上传内容。

Body：`multipart/form-data` 的 `file` 字段，**或** JSON `{ filename, csvText }`。

CSV 规则（前后端共用 `packages/shared/src/csv.ts`）：

- 必需列：`indicator_id`、`period`，以及 `value_num` / `value_text` 至少一列。可选列：`geo`（缺省 `CN`）、`unit`、`dims`（JSON 对象字符串）。列名不区分大小写，顺序不限。
- 按 RFC 4180 解析：双引号包裹的字段可含逗号与换行，`""` 表示一个双引号；兼容 BOM 与 CRLF。
- 行号是表格行号：表头为第 1 行，空行也计数。

处理方式：

- 文件级问题（`FILE_REQUIRED`、`EMPTY_CSV`、`MISSING_HEADER`、`ROW_LIMIT_EXCEEDED`）返回 400 错误体，不建批次。
- 其余情况都会建一个批次并返回 **200**。批次与全部观测值放进同一次 D1 `db.batch()`（单事务）写入，每 500 行一条批量插入；中途失败整体回滚，不留半批数据，返回 500 `INTERNAL_ERROR`。
- 校验失败的行跳过，其余行照常写入；所有行都失败时批次状态为 `failed`，同样记录在导入历史里。

Returns：

```json
{
  "batch_id": "8906a7d3-…",
  "status": "completed_with_errors",
  "row_ok": 9,
  "row_err": 1,
  "errors": [{ "line": 5, "code": "UNKNOWN_INDICATOR", "params": { "indicator_id": "TRD-099" } }]
}
```

`status`：`completed`（全部成功）/ `completed_with_errors`（部分失败）/ `failed`（全部失败）。

行错误码：

| code | 场景 | params |
|---|---|---|
| `REQUIRED_FIELD_MISSING` | `indicator_id` 或 `period` 为空 | `field` |
| `UNKNOWN_INDICATOR` | 指标编号不在指标目录中 | `indicator_id` |
| `INVALID_VALUE_NUM` | `value_num` 不是有限数字（不允许单位、千分位） | `value` |
| `DIMS_INVALID_JSON` | `dims` 不是合法 JSON | — |
| `DIMS_NOT_OBJECT` | `dims` 不是 JSON 对象 | — |
| `VALUE_MISSING` | `value_num` 与 `value_text` 都为空 | — |

每行只报第一个错误。前端示例文案：「第 5 行：指标编号 TRD-099 不存在，请核对指标目录后重试」。

## GET /import/batches

最近 50 个批次，按时间倒序：`{ items: ImportBatch[] }`，`ImportBatch = { id, filename, status, row_ok, row_err, errors_json, created_at }`，`errors_json` 与导入结果的 `errors` 结构相同。

## GET /stats

概览页统计：

```json
{
  "indicators": { "total": 99, "phase1": 30, "phase1_with_data": 5 },
  "observations": { "total": 10, "latest_period": "2024-03" },
  "clusters": [
    { "code": "TRD", "name": "进出口贸易（TRD）", "phase1": 5, "phase1_with_data": 5, "later": 2, "observations": 10 }
  ],
  "latest_batch": { "id": "…", "filename": "trd_sample.csv", "status": "completed", "row_ok": 10, "row_err": 0, "created_at": "…" }
}
```

- `phase1_with_data`：至少有一条观测值的一期指标数。
- `latest_period`：全部观测值的最大期间（数据截止期间），没有数据时为 `null`。
- `clusters` 按 `code` 排序，覆盖全部 7 个簇；`latest_batch` 没有导入记录时为 `null`。

## 贸易一期接口（待开发）

以下路径已包含 `/api` 前缀。贸易接口沿用现有中文错误体，响应契约由 `@mdes/shared` 提供。金额字段以美元计，份额与 CR 以百分数计，HHI 采用 0–10,000 刻度。

### POST /api/trade/import

本地管理端以 `multipart/form-data` 提交 UTF-8 JSON 字段 `manifest` 和原始证据。通常使用 `file` 上传海关原始 CSV。如果整个查询范围在官网明确显示无记录且无法下载 CSV，则使用 `emptyEvidence` 上传含查询条件与空结果的 PNG 截图。管理端在本机保留原件，Worker 根据接收字节计算 SHA-256。示例清单对应隔离验收库里的单码单月进口。

```json
{
  "dictVersion": "202601",
  "month": "2024-01",
  "flow": "import",
  "currency": "USD",
  "grouping": "product",
  "hs8": ["90181100"],
  "emptyHs8": []
}
```

`flow` 取 `import` 或 `export`。`grouping` 取 `product`（商品全国合计）、`partner`、`regime` 或 `region`。`hs8` 是实际请求集合。`emptyHs8` 是其中由海关明确返回无记录的税号，清单与官网结果一同归档。缺行本身不构成无记录证明。

仅上传 `emptyEvidence` 时，`emptyHs8` 必须与请求的 `hs8` 集合一致；提交一张覆盖本次查询范围的截图，回执以截图字节计算 `sourceSha256`，`rowCount` 为 0。若官网另有表头空 CSV，以 `file` 随截图交付。带明细的 CSV 同时声明其他税号无记录时，可多次提交同名 `emptyEvidence` 文件字段，分别对应补查截图。数据员核对截图上的查询条件与编码，服务端保存证据及摘要。尚无证明的税号从 `emptyHs8` 去除，列为待补采；HTML 错误页与下载失败也计入待补采。

有效请求返回 HTTP 200，包含 `batchId`、`sourceSha256`、`rowCount`、`coverage` 和 `status`。有 CSV 时 `sourceSha256` 为 CSV 原件摘要，附加证据摘要随批次保存。`coverage` 使用三个 HS8 数组：`received`、`confirmedEmpty`、`missing`。批次已接收而全月尚未齐备时为 `staged`，整月成功发布后为 `published`。相同范围、内容与覆盖声明的重传返回原批次；重传历史批次保留当前已发布版本。已发布范围收到修订时，按该覆盖集合整体替换。通用观测值 CSV 沿用原入口。

清单、编码或单位不符合约定时返回 HTTP 400，标出字段或 CSV 行号；修订与既有批次范围部分重叠时返回 HTTP 409 并指出冲突覆盖范围。校验失败时保留当前已发布结果。本期写入路由（`POST /api/trade/import`、`POST /api/trade/import-bulk`、`POST /api/trade/publish`）默认关闭，公开部署返回 HTTP 403 `TRADE_WRITE_DISABLED`；仅在受控本地管理环境显式开启 `ENABLE_TRADE_WRITE=1`（且为本机回环地址）或配置 `TRADE_WRITE_TOKEN` 并携带有效管理令牌时允许写入。`GET /api/trade/batches` 支持 `batchIds` 逗号分隔精确批量回查终态。

### POST /api/trade/import-bulk

用于接收 `monthFlag="1"` 年度/多月分列海关原始 CSV（或整窗无记录截图）并按 `数据年月` 自动无损拆解为单月候选批次，所有拆解出的月度批次共享母文件 `sourceSha256`。`multipart/form-data` 包含 `manifest`（支持 `months: string[]` 与 `probeVerifiedZero?: boolean`）、`file`、可选 `emptyEvidence` 及 `deferPublish`（默认 `true`，仅暂存不触发逐月重算）。自动按当年 `trade_hs_year_applicability` 过滤当年适用税号集。

### POST /api/trade/publish

Body：`{ "dictVersion": "202601" }`（可选）。扫描指定字典下全部已完成双流向四分组覆盖且对账一致的暂存月份，执行 **1 次** 全周期（月度、季度、YTD、完整年度）快照生成与 `trade_release` 乐观锁切换，返回 `{ dictVersion, published, releaseId, newlyPublishedMonths, publishedMonths, availablePeriods, reconciliationNotes }`。

### GET /api/trade/overview

`period` 支持月（`2024-12`）、季度（`2024-Q4`）、年度（`2024`）和截至指定月的年内累计（`2024-YTD-09`）。省略时返回最新已发布月份；空库返回 HTTP 200、`status: "empty"`、`period: null` 和空数据。显式请求未发布期间返回 HTTP 404；期间格式错误返回 HTTP 400。

| 已发布响应 | 含义 |
| --- | --- |
| `status`、`period`、`source`、`dictVersion`、`releaseId` | 状态为 `published`，来源为 `china_customs`。同一期间的图表、详情与导出引用同一发布版本。 |
| `coverage`、`sourceBatches` | 实际覆盖月份和税号数。列出来源批次标识及原件摘要，可在本地档案定位原件。 |
| `totals`、`trend`、`annualTrend`、`narrativeSummary`、`categories` | `totals` 返回进口、出口、进出口总额（`totalUsd`）、差额及各自可比同比；`trend` 为期内月度序列；`annualTrend` 为跨年年度/YTD 序列（含 `isPartial` 与同窗口期同比）；`narrativeSummary` 为区分相邻期“同比”与跨多年“区间变化”的确定性研判文段。 |
| `partners`、`concentration`、`regimes`、`regions`、`hsItems` | 按海关原码和来源名称提供伙伴、方式及注册地分布；`hsItems` 含同单位第一数量同比（`importQty1YoyPct` / `exportQty1YoyPct`，异构单位返回 `null`）。 |

例如，以下是 AC-013 单码隔离库的**目标响应节选**。其中的金额来自验收金标准。同比百分数约定 `25` 表示 25%，基期未知时用 `null`。

```json
{
  "period": "2024",
  "dictVersion": "202601",
  "source": "china_customs",
  "totals": {
    "importUsd": 20375226,
    "exportUsd": 89723246,
    "totalUsd": 110098472,
    "balanceUsd": 69348020,
    "importYoyPct": null,
    "exportYoyPct": null,
    "totalYoyPct": null
  }
}
```

查询只读取已发布快照。收件样例与归档方式见[海关原件采集规程](海关原件采集规程.md)，发布前后各接口的可见结果见[后端功能设计](贸易后端功能设计.md)。验收使用 AC-013 至 AC-021。

## 注册与准入解析及磁共振 UDI 接口

以下路径已包含 `/api` 前缀，对应 D1 迁移 `0011_reg_special_and_udi.sql`（见 [DATA_MODEL](DATA_MODEL.md) 与 [ADR-007](decisions/ADR-007-registration-parsing-and-udi.md)）。共享类型与校验器由 `packages/shared/src/registration.ts` 导出，线上 Worker 与离线 `demo-api.ts` 共用同一份契约。所有读接口在首读时自动调用 `ensureRegSeededOnce(db)` 幂等自举，不向 `catalog_record` 双写。

通用约定：
- `limit` / `offset` 延续宽松回落策略：默认 `limit = 50`（最小 `1`，最大 `200`），默认 `offset = 0`。
- 枚举与年份查询参数严格校验：`channel` 仅接受 `innovation` 或 `priority`；`stage` 仅接受 `publicized`、`under_review`、`approved`、`withdrawn`；`apply_year` 与 `approval_year` 仅接受 4 位整数。非法值返回 HTTP 400 `REG_QUERY_INVALID`（`params: { param, value }`）。
- `has_review_report` 仅接受 `1` / `true` / `0` / `false`，其余值返回 HTTP 400 `REG_QUERY_INVALID`。
- 阶段口径强制隔离：`review_stage !== 'approved'` 时，`approval_year` 与 `approval_date` 恒为 `null`，严禁公示数与获批数混算。

### GET /api/registrations/special-reviews

分页筛选查询 `02` 创新审批与 `03` 优先审批结构化记录。

| Query | 类型 | 说明 |
| --- | --- | --- |
| `channel` | `'innovation' \| 'priority'` | 可选；筛选通道类型，省略返回两个通道 |
| `stage` | `'publicized' \| 'under_review' \| 'approved' \| 'withdrawn'` | 可选；筛选审评阶段 |
| `category` | `string` | 可选；精确匹配 `product_category` |
| `region` | `string` | 可选；精确匹配 `region`（省份/地区） |
| `apply_year` | `integer` | 可选；按申请或公示年度精确匹配 |
| `approval_year` | `integer` | 可选；按获批年度精确匹配（仅命中 `review_stage = 'approved'`） |
| `enterprise_slug` | `string` | 可选；精确匹配 `enterprise_slug`（供 `/enterprises/:slug` 调用） |
| `has_review_report` | `'1' \| 'true' \| '0' \| 'false'` | 可选；筛选是否附带《产品技术审评报告》PDF 原件 |
| `q` | `string` | 可选；关键词检索，走 `reg_search_fts`（`entry_kind IN ('innovation', 'priority')`）+ 精确 `reg_no` / `acceptance_or_batch_no` 命中，禁止 `%LIKE%` 全表扫描 |
| `limit` | `integer` | 默认 `50`，范围 `1`–`200` |
| `offset` | `integer` | 默认 `0`，最小 `0` |

排序规则：无 `q` 时按 `apply_or_publicity_date DESC, id ASC`；携带 `q` 时精确编号命中优先，其后按 `reg_search_fts` `bm25` 相关性升序与 `apply_or_publicity_date DESC` 排序。

Returns（`200 OK`，`RegSpecialReviewListResponse`）：

```json
{
  "items": [
    {
      "id": "innov:2022-CQZ2200057",
      "channel_type": "innovation",
      "v3_seq": "02",
      "indicator_id": "INN-030",
      "acceptance_or_batch_no": "CQZ2200057",
      "product_name": "磁共振成像系统",
      "product_category": "医学影像",
      "applicant_name": "上海联影医疗科技股份有限公司",
      "enterprise_slug": "united-imaging",
      "region": "上海",
      "apply_year": 2022,
      "apply_or_publicity_date": "2022-03-15",
      "review_stage": "approved",
      "approval_year": 2022,
      "approval_date": "2022-08-31",
      "reg_no": "国械注准20223061141",
      "reason_or_highlight": "全球首款 5.0T 全身临床超高场磁共振成像系统",
      "primary_doc_id": "doc:nmpa:2022-08-31-umr-jupiter",
      "review_report_doc_id": "doc:cmde-pdf:CQZ2200057",
      "batch_id": null,
      "updated_at": "2026-12-01T00:00:00.000Z",
      "primary_doc_summary": {
        "doc_id": "doc:nmpa:2022-08-31-umr-jupiter",
        "doc_type": "nmpa_approval_notice",
        "title": "国家药监局批准磁共振成像系统创新产品注册申请",
        "source_org": "NMPA",
        "source_url": "https://www.nmpa.gov.cn/...",
        "published_date": "2022-08-31"
      },
      "review_report_summary": {
        "doc_id": "doc:cmde-pdf:CQZ2200057",
        "doc_type": "cmde_review_report_pdf",
        "title": "磁共振成像系统（CQZ2200057）产品技术审评报告",
        "source_org": "CMDE",
        "source_url": "https://www.cmde.org.cn/...",
        "published_date": "2022-09-20",
        "page_count": 12,
        "excerpt_page": "第 1 页"
      }
    }
  ],
  "total": 15,
  "limit": 50,
  "offset": 0,
  "scope_notice": "当前为国家药监局及器审中心精选深度解析样本（创新 15 项、优先 12 项），公示阶段与正式获批分开统计，不代表全国全量注册证总数。"
}
```

- `review_report_summary` 在该记录无《产品技术审评报告》PDF 时为 `null`。

### GET /api/registrations/special-reviews/:id

获取单条创新或优先审批记录的完整解析详情、原件全文摘录、审评报告 PDF 溯源及按 `reg_no` 关联的磁共振 UDI-DI 列表。

Returns（`200 OK`，`RegSpecialReviewDetail`）：

```json
{
  "item": {
    "id": "innov:2022-CQZ2200057",
    "channel_type": "innovation",
    "v3_seq": "02",
    "indicator_id": "INN-030",
    "acceptance_or_batch_no": "CQZ2200057",
    "product_name": "磁共振成像系统",
    "product_category": "医学影像",
    "applicant_name": "上海联影医疗科技股份有限公司",
    "enterprise_slug": "united-imaging",
    "region": "上海",
    "apply_year": 2022,
    "apply_or_publicity_date": "2022-03-15",
    "review_stage": "approved",
    "approval_year": 2022,
    "approval_date": "2022-08-31",
    "reg_no": "国械注准20223061141",
    "reason_or_highlight": "全球首款 5.0T 全身临床超高场磁共振成像系统",
    "primary_doc_id": "doc:nmpa:2022-08-31-umr-jupiter",
    "review_report_doc_id": "doc:cmde-pdf:CQZ2200057",
    "batch_id": null,
    "updated_at": "2026-12-01T00:00:00.000Z"
  },
  "primary_doc": {
    "doc_id": "doc:nmpa:2022-08-31-umr-jupiter",
    "doc_type": "nmpa_approval_notice",
    "title": "国家药监局批准磁共振成像系统创新产品注册申请",
    "source_org": "NMPA",
    "source_url": "https://www.nmpa.gov.cn/...",
    "source_sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    "published_date": "2022-08-31",
    "page_count": null,
    "excerpt_page": null,
    "excerpt_text": "...",
    "parsed_json": {},
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  "review_report_doc": {
    "doc_id": "doc:cmde-pdf:CQZ2200057",
    "doc_type": "cmde_review_report_pdf",
    "title": "磁共振成像系统（CQZ2200057）产品技术审评报告",
    "source_org": "CMDE",
    "source_url": "https://www.cmde.org.cn/...",
    "source_sha256": "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210",
    "published_date": "2022-09-20",
    "page_count": 12,
    "excerpt_page": "第 1 页",
    "excerpt_text": "...",
    "parsed_json": {},
    "parser_version": "v1",
    "fetched_at": "2026-12-01T00:00:00.000Z"
  },
  "linked_udi": [
    {
      "udi_di": "06971576830336",
      "issuing_agency": "GS1",
      "reg_no": "国械注准20223061141",
      "product_name": "磁共振成像系统",
      "model_spec": "uMR Jupiter",
      "package_level": "最小销售单元（1 套）",
      "enterprise_name": "上海联影医疗科技股份有限公司",
      "enterprise_slug": "united-imaging",
      "model_slug": "umr-jupiter",
      "category_code": "06-09-03",
      "category_label": "磁共振成像系统",
      "publish_date": "2022-09-20",
      "source_url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928",
      "batch_id": null,
      "updated_at": "2026-12-01T00:00:00.000Z"
    }
  ]
}
```

- `:id` 不存在时返回 HTTP 404 `NOT_FOUND`（`params: { resource: "special_review", id }`）。
- `review_report_doc` 无审评报告时为 `null`；`linked_udi` 无关联 UDI 时为 `[]`。`parsed_json` 在响应中解析为 JSON 对象。

### GET /api/registrations/summary

返回 `02` 创新审批、`03` 优先审批与 `05` 磁共振 UDI 的实时聚合汇总，供 `/regulation/registrations` 与 `/system/02`、`03`、`05` 渲染图表。

| Query | 类型 | 说明 |
| --- | --- | --- |
| `channel` | `'innovation' \| 'priority'` | 可选；省略时返回全部三块汇总，指定时仍返回同一顶层结构并可按需聚焦对应通道 |

Returns（`200 OK`，`RegSummaryResponse`）：

```json
{
  "scope_notice": "当前为国家药监局及器审中心精选深度解析样本（创新 15 项、优先 12 项），公示阶段与正式获批分开统计，不代表全国全量注册证总数。",
  "innovation": {
    "total": 15,
    "by_stage": {
      "publicized": 2,
      "under_review": 4,
      "approved": 9,
      "withdrawn": 0
    },
    "with_review_report": 5,
    "by_apply_year": [{ "year": 2022, "count": 3 }],
    "by_approval_year": [{ "year": 2022, "count": 3 }],
    "by_category": [{ "category": "医学影像", "total": 5, "publicized": 0, "under_review": 1, "approved": 4 }],
    "by_region": [{ "region": "上海", "total": 5, "approved": 4 }]
  },
  "priority": {
    "total": 12,
    "by_stage": {
      "publicized": 3,
      "under_review": 6,
      "approved": 3,
      "withdrawn": 0
    },
    "with_review_report": 1,
    "by_apply_year": [{ "year": 2026, "count": 7 }],
    "by_approval_year": [{ "year": 2025, "count": 2 }],
    "by_category": [{ "category": "医学影像", "total": 2, "publicized": 0, "under_review": 1, "approved": 1 }],
    "by_region": [{ "region": "浙江", "total": 2, "approved": 1 }]
  },
  "udi": {
    "total": 5,
    "distinct_reg_nos": 5,
    "distinct_enterprises": 4,
    "by_category": [{ "category_code": "06-09-03", "category_label": "磁共振成像系统", "count": 5 }],
    "by_enterprise": [{ "enterprise_name": "上海联影医疗科技股份有限公司", "enterprise_slug": "united-imaging", "count": 2 }]
  },
  "review_report_pdf_total": 6
}
```

- 上述 JSON 仅示意结构与字段类型，具体阶段、年份、类别与地区计数以数据库实时聚合结果为准。
- `by_approval_year` 严格只统计 `review_stage === 'approved'` 且 `approval_year !== null` 的记录，按年份升序排列；`by_apply_year` 按年份升序排列；`by_category` 与 `by_region` 按 `total DESC` 排序。

### GET /api/registrations/udi

查询 `05` 磁共振真实 UDI-DI 列表，供 `/products`、`/products/:slug`、`/enterprises/:slug` 与 `/system/05` 调用。

| Query | 类型 | 说明 |
| --- | --- | --- |
| `reg_no` | `string` | 可选；先经 `normalizeRegNo` 去空格与全角标点规范化后精确匹配 |
| `enterprise_slug` | `string` | 可选；精确匹配 `enterprise_slug` |
| `model_slug` | `string` | 可选；精确匹配 `model_slug` |
| `category_code` | `string` | 可选；精确匹配 `category_code`（如 `06-09-03`） |
| `q` | `string` | 可选；走 `reg_search_fts`（`entry_kind = 'udi'`）+ 精确 `udi_di` / `reg_no` 命中 |
| `limit` | `integer` | 默认 `50`，范围 `1`–`200` |
| `offset` | `integer` | 默认 `0`，最小 `0` |

排序规则：`publish_date DESC, udi_di ASC`。

Returns（`200 OK`，`RegUdiListResponse`）：

```json
{
  "items": [
    {
      "udi_di": "06971576830336",
      "issuing_agency": "GS1",
      "reg_no": "国械注准20223061141",
      "product_name": "磁共振成像系统",
      "model_spec": "uMR Jupiter",
      "package_level": "最小销售单元（1 套）",
      "enterprise_name": "上海联影医疗科技股份有限公司",
      "enterprise_slug": "united-imaging",
      "model_slug": "umr-jupiter",
      "category_code": "06-09-03",
      "category_label": "磁共振成像系统",
      "publish_date": "2022-09-20",
      "source_url": "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928",
      "batch_id": null,
      "updated_at": "2026-12-01T00:00:00.000Z"
    }
  ],
  "total": 5,
  "limit": 50,
  "offset": 0
}
```

### POST /api/registrations/import

供管理端 `/admin/import` 提交 `02`/`03` 结构化解析 JSON 或 `05` 最小字段 UDI JSON，支持预检模式（`dry_run: true`）和原子幂等写入（`dry_run: false`）。单次请求总记录数上限为 `200`（`source_docs.length + special_reviews.length + udi_items.length <= 200`），超限返回 HTTP 400 `ROW_LIMIT_EXCEEDED`。

Request（`application/json`，`RegImportPayload`）：

```json
{
  "target": "special_reviews",
  "filename": "cmde_innov_2026_batch19.json",
  "dry_run": true,
  "source_docs": [],
  "special_reviews": [],
  "udi_items": []
}
```

- `target`：必填，取值 `'special_reviews' | 'udi' | 'bundle'`。
- `filename`：可选，缺省为 `'registrations_import.json'`。
- `dry_run`：可选布尔值，缺省 `false`。
- 校验规则：调用 `@mdes/shared` 的 `validateSpecialReviewPayload` 与 `validateUdiPayload`，并核验 `primary_doc_id` / `review_report_doc_id` 存在于本次 `source_docs` 或既有 D1 `reg_source_document` 中，核验每份 `source_doc` 的 `source_sha256` 为 64 位十六进制字符串且 `source_url` 为 `https://` 有效链接。

响应约定：
1. **顶层格式错误或目标集合为空**：返回 HTTP 400 `REG_PAYLOAD_INVALID`（`{ error: { code: "REG_PAYLOAD_INVALID", message, params: { field, reason } } }`），不建批次。
2. **`dry_run: true`（预检模式）**：无论是否存在记录级错误均返回 HTTP 200，不写入 D1、不建批次：

```json
{
  "dry_run": true,
  "batch_id": null,
  "status": "valid",
  "counts": {
    "source_docs": 1,
    "special_reviews": 2,
    "udi_items": 0
  },
  "errors": []
}
```

存在记录级错误时 `status` 为 `"invalid"`，`errors` 列出全部问题项：`[{ "section": "special_reviews", "index": 0, "id": "innov:...", "field": "approval_year", "reason": "non-approved review must have null approval_year" }]`。

3. **`dry_run: false`（原子写入模式）**：
   - 若存在任意记录级校验错误，原子拒绝本次写入，返回 HTTP 400：

```json
{
  "error": {
    "code": "REG_PAYLOAD_INVALID",
    "message": "registration import payload failed validation (1 error)",
    "params": { "field": "special_reviews[0].approval_year", "reason": "non-approved review must have null approval_year", "error_count": 1 }
  },
  "errors": [
    { "section": "special_reviews", "index": 0, "id": "innov:...", "field": "approval_year", "reason": "non-approved review must have null approval_year" }
  ]
}
```

   - 全部记录通过校验后，在**同一次 `db.batch()` 事务**内写入 `import_batch`（`status = 'completed'`）、按主键幂等 `ON CONFLICT DO UPDATE` 写入目标领域表并刷新对应 `reg_search_fts` 条目；返回 HTTP 200：

```json
{
  "dry_run": false,
  "batch_id": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "status": "completed",
  "counts": {
    "source_docs": 1,
    "special_reviews": 2,
    "udi_items": 0
  },
  "errors": []
}
```

验收使用 AC-022 至 AC-026。

