# ADR-007　注册与准入解析域独立建模、FTS5 检索与磁共振 UDI 落地

**状态**　已采纳（Accepted），2026-12-01。承接 [ADR-002 界面技术栈](ADR-002-ui-stack.md)、[ADR-003 Cloudflare D1 选型](ADR-003-cloudflare-d1.md)、[ADR-004 海关贸易快照发布](ADR-004-trade-publication.md)、[ADR-005 V2 统计与实体门户](ADR-005-v2-statistics-and-entity-portal.md) 与 [ADR-006 极简发布界面](ADR-006-minimalist-publication-ui.md)。

## 背景

既有 V2 门户的注册与产品静态种子存在三处缺口：一是 `02` 创新审批与 `03` 优先审批仅停留在表层列表，缺少面向 CMDE 公示页、NMPA 获批通稿和《产品技术审评报告》PDF 的结构化解析、页码摘录溯源与审评阶段隔离；二是 `packages/shared/src/v2-seed.ts` 中的磁共振 UDI-DI 仍为占位编号（`06971928370016`、`06971928370023`、`06971928370108`），且 `uMR 880` 错挂了 `uMR Jupiter` 的注册证号 `国械注准20223061141`（实测应为 `国械注准20213060700`）；三是国家药监局全量 UDI 发布包达 567 万行（SQLite 约 3.99 GB），超出 Cloudflare D1 免费上限 8 倍，不适合在 Demo 阶段全量裸导，也不宜将非结构化审评解析再双写投影到 `catalog_record`。

## 决定

1. **核心范围收口与 V3.0 最小字段权威（D1、D2）**：
   - 后端仅落地 `02` 创新审批解析、`03` 优先审批解析和 `05` 磁共振 5 条真实 UDI；`01` 普通注册证、`24` 审查指导原则和 `28` 药监年报沿用现有 V2 种子，不新建后端表，不做宏观年报对账、800 张常规注册证抽样或全量分类目录树/税号对照表。
   - 以《医疗器械产业数据系统指标体系 V3.0 简报》为唯一字段权威，只落最小必要字段，不引入 V20.0 异议期结论、专利号、灭菌/植入/温湿度、27 位医保码或 MR 安全状态等冗余列。保留 D1 `indicator` 表 V12 编码兼容（`02` 对应 `INN-029` / `INN-030`，`03` 对应 `REG-025`，`05` 对应 `REG-022`），并在 `apps/web/src/content/system-v3.ts` 与 `mapper-02`/`mapper-03` 补标解析文本形态（`▲` / `text`、`mixed`）。
2. **离线解析管线、精选样本与轻量仓库留证（D3、D4、D7）**：
   - 采用离线/本地解析 CMDE 公示页、NMPA 获批通稿和《产品技术审评报告》PDF，产出结构化 JSON 与原件溯源（官方 URL、SHA-256 哈希、页码锚点、原文摘录），存放在 `data/registrations/{source_docs,special_reviews,mri_udi}.json` 与 D1 `reg_source_document`。
   - 仓库内不存放大体积 PDF 二进制文件，不引入 Cloudflare R2，总增量控制在 2 MB 以内。
   - Demo 样本采用精选深度解析集：创新审批 15 项（2 项公示中、4 项审评中、9 项已获批）与优先审批 12 项（覆盖全部 5 类法定优先情形），其中 6 项附《产品技术审评报告》PDF 页码摘录与直链。强约束审评阶段隔离：非 `approved` 记录的 `approval_year` 与 `approval_date` 必须为 `null`，严禁公示数与获批数混加。
3. **磁共振真实 UDI 替换与错挂证号纠偏（D5）**：
   - 直采国家药监局 `udi.nmpa.gov.cn` 5 条真实磁共振 UDI-DI：联影 `uMR Jupiter`（`06971576830336` / `国械注准20223061141`）、联影 `uMR 880`（`06971576830268` / `国械注准20213060700`）、万东 `i_Vision 1.5T`（`06938964322125` / `国械注准20223060064`）、东软 `NeuMR Luna`（`06970167442248` / `国械注准20253062737`）和西门子 `MAGNETOM Vida`（`04056869039176` / `国械注进20193060345`）。
   - 替换 `packages/shared/src/v2-seed.ts` 中的占位 DI 与 `uMR 880` 错挂证号，保持既有 `V2_SEED_STATISTICS` 哈希不变，同步更新受影响的测试断言。
4. **D1 独立领域表直出、FTS5 零全表扫描与首读幂等自举（D6、D8）**：
   - 新增迁移 `apps/api/migrations/0011_reg_special_and_udi.sql`，建立 `reg_source_document`、`reg_special_review`、`reg_udi_item` 3 张独立业务表及专属 FTS5 全文索引 `reg_search_fts`（`unicode61`），**不向 `catalog_record` 双写投影**。
   - 对外提供 `/api/registrations/special-reviews`、`/api/registrations/special-reviews/:id`、`/api/registrations/summary`、`/api/registrations/udi` 和 `POST /api/registrations/import` 5 个接口；全站检索 `GET /api/search` 在原有单次 `db.batch()` 中并发附加 `reg_search_fts` 与精确编号查询，不增加数据库往返。API 集成测试通过 `EXPLAIN QUERY PLAN` 强制校验筛选走索引、全文检索走 FTS5，拒绝全表扫描。
   - 写入采用双轨机制：离线同步脚本 `scripts/sync-reg-to-d1.mjs`（支持 `--dry-run` / `--apply-local` / `--apply-remote`）负责本地与远端 D1 幂等同步；后端首读幂等自举 `ensureRegSeededOnce(db)` 复用 `v2-store.ts` 的 `WeakMap` 单飞去重模式，空库自动灌入 `@mdes/shared` 种子，消除冷启动空库风险。管理端 `/admin/import` 经 `POST /api/registrations/import` 支持 `02`/`03`/`05` 轻量 JSON 预览校验与单事务写入。
5. **前台全站联动、写实视觉与离线 Demo 同构（D9、D10）**：
   - `/regulation/registrations` 独立设立「创新审批」「优先审批」重点 Tab，保留「注册证书」「审查指导原则」兼容；`/products` 与 `/products/:slug` 接入真实 UDI 接口并配写实医疗影像配图；`/enterprises/:slug` 挂载企业创新/优先管线与 UDI；`/system/02`、`03`、`05` 接入实时 ECharts 图表；`apps/web/src/demo/demo-api.ts` 提供同构实现保障离线单文件 `mdes-demo.html` 可用。
   - 全站继续遵守 ADR-006 极简文案与 ITEI 语义 Token 规范，不放装饰性编号或占位框，所有数据图使用 ECharts；所有分批证据记入 [MDES 注册与准入解析模块开发工作记录](../MDES_注册与准入解析模块开发工作记录.md)。

## 影响

注册与准入解析域与 V2 目录解耦，无双写同步负担，D1 增量控制在 2 MB 以内，查询走索引与 FTS5 避免高读行开销。线上 Workers + D1 与离线单文件 `mdes-demo.html` 共享同一套 `@mdes/shared` 类型与校验规则。数据模型详见 [DATA_MODEL.md](../DATA_MODEL.md)，接口契约详见 [API.md](../API.md)，需求与验收详见 [PRD.md](../PRD.md) 与 [ACCEPTANCE.md](../ACCEPTANCE.md)。
