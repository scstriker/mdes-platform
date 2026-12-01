# MDES 注册与准入解析模块开发工作记录

- 启动日期：`2026-12-01`
- 基线分支与起点提交：`main` @ `6905660`
- 实施分支：`feat/reg-admission`
- 架构决策记录：[ADR-007 注册与准入解析域独立建模、FTS5 检索与磁共振 UDI 落地](./decisions/ADR-007-registration-parsing-and-udi.md)
- 权威契约文档：[PRD.md](./PRD.md)、[DATA_MODEL.md](./DATA_MODEL.md)、[API.md](./API.md)、[ACCEPTANCE.md](./ACCEPTANCE.md)

## 一、实施目标、锁定共识与架构拍板

本轮在 `main` @ `6905660` 之上交付 MDES「注册与准入解析与磁共振 UDI」生产可用 Demo，采用垂直切片 TDD 与分批原子提交推进，同时完整保留既有 Cloudflare Workers + D1 + Pages、海关贸易 5 年实采快照、V2 列式不可变统计和 ITEI 极简发布界面底座。

### 1. 十项锁定共识（D1–D10）

| 序号 | 决策项 | 锁定内容（强制执行） | 工程落点 |
| :---: | :--- | :--- | :--- |
| D1 | 核心范围 | 后端只落地 `02` 创新审批解析、`03` 优先审批解析和 `05` 磁共振 5 条真实 UDI；`01`/`24`/`28` 沿用现有 V2 种子，不新建后端表。 | `0011_reg_special_and_udi.sql`（3 表 + 1 FTS5） |
| D2 | 权威口径与最小字段 | 以《指标体系 V3.0 简报》为唯一权威，只落最小字段（不引入 V20.0 冗余列），保留 D1 `indicator` 表 V12 编码兼容（`INN-029`/`INN-030`/`REG-025`/`REG-022`）；`system-v3.ts` 与 `mapper-02`/`03` 补标文本解析（`▲` / `mixed`）。 | `packages/shared/src/registration.ts`、`system-v3.ts`、`mapper-02/03/05` |
| D3 | `02`/`03` 解析管线 | 离线/本地解析 CMDE 公示页、NMPA 获批通稿和《产品技术审评报告》PDF，输出原件溯源（URL/SHA-256/页码摘录）与结构化解析 JSON，双轨入库。 | `data/registrations/`、`reg_source_document`、`sync-reg-to-d1.mjs` |
| D4 | Demo 样本规模 | 创新 15 项（2 公示中 + 4 审评中 + 9 已获批）+ 优先 12 项（覆盖 5 类法定优先情形），严格分列审评阶段（未获批项 `approval_year = null`，禁止与获批混加），6 项附审评报告 PDF 原文页码摘录与直链。 | `data/registrations/special_reviews.json`、`source_docs.json` |
| D5 | `05` 磁共振真实 UDI | 采自 `udi.nmpa.gov.cn` 的 5 条真实磁共振 UDI-DI（联影 `uMR Jupiter`、`uMR 880`，万东 `i_Vision 1.5T`，东软 `NeuMR Luna`，西门子 `MAGNETOM Vida`），彻底替换 `v2-seed.ts` 占位 DI 与 `uMR 880` 错挂证号（实测 `国械注准20213060700`），同步更新 3 处测试断言。 | `data/registrations/mri_udi.json`、`v2-seed.ts`、3 处测试 |
| D6 | D1 独立领域表直出 | `0011` 新建独立领域表与 `/api/registrations/*` 专属接口，不向 `catalog_record` 双写投影；前台与 `/api/search` 按域并发聚合查询。 | `0011`、`routes/registrations.ts`、`routes/search.ts` |
| D7 | 轻量仓库留证 | `data/registrations/` 与 `reg_source_document` 仅存 JSON、摘录、页码锚点、官方 URL 和 SHA-256 哈希，不入大 PDF 二进制，不引入 R2，仓库总增量小于 2 MB。 | `data/registrations/*.json` |
| D8 | 入库与运维路径 | 以 `scripts/sync-reg-to-d1.mjs` 一键同步本地/远端 D1 为主，后端辅以 `ensureRegSeededOnce(db)` 首读幂等自举；`/admin/import` 支持 `02`/`03` 解析 JSON 轻量预览写入与 `05` 最小字段导入。 | `scripts/sync-reg-to-d1.mjs`、`admin/import.tsx`、`POST /api/registrations/import` |
| D9 | 前台深度集成 | `/regulation/registrations` 设立「创新审批」「优先审批」重点 Tab（保留「注册证书」「审查指导原则」）；`/products` 与 `/products/:slug` 接入新 UDI 接口；`/api/search` 单次 `db.batch()` 聚合新表；`/enterprises/:slug` 挂载企业管线与 UDI；`/system/02`/`03`/`05` 接实时图表；`demo-api.ts` 同构。 | 6 个前台页面、`routes/search.ts`、`demo-api.ts` |
| D10 | 方案去冗余与记录落盘 | 删去旧方案宏观统计附录、年报对账、800 常规证与分类树/Crosswalk；重写本地架构方案并在仓库维护本开发工作记录。 | 本地 `inbox/` 架构方案 + 本文件 |

### 2. 三项关键架构拍板与开源参考

- **零全表扫描与零空库冷启动**：`0011` 同步建立专属 `reg_search_fts`（FTS5 `unicode61`）消除 `%LIKE%` 全表扫描；API 侧通过 `ensureRegSeededOnce(db)` 首读幂等自举兜底空库。
- **Git 卫生前置清理**：独立提交清理 41 个历史截图文件（约 15 MB），通过 `.gitignore` 隔离 `inbox/`、`docs/notes.md`、`docs/Git分支清理与状态分析指南_OCR版.pdf`、`docs/itei-design-system/` 和 `docs/software-development-docs/`。
- **写实视觉与极简文案红线**：产品详情页配医疗影像写实图替代空白区，统计图表只用 ECharts，严守 ITEI 语义 Token 与 `style-rules.test.ts`、`copy-cleanliness.test.ts` 零违规门禁。
- **6 个 GitHub 开源同类实现采纳结论**：采纳 `pipeworx-io/mcp-china-medical-devices` 的版本幂等 Upsert 与剥离隐私做法；以 `Chekila/china-medical-device-data-pipeline`（全量 567 万行 UDI 占 3.99 GB SQLite）量化佐证 D4/D5 收口决策；采纳 `Alynxiao/china-medical-device-regs` 的离线 JSON 化与哈希防重；对标 `RASAAS/docmcp-knowledge` 的 D1/Workers 监管文本直出架构；采纳 `cyanheads/openfda-mcp-server` 的分批 `db.batch()` 与 Schema 校验；借用 `FDA/openfda` 按证号关联审批与 UDI 的思路并舍弃重型 Luigi/ES 栈。

## 二、分批提交台账

| 批次 | 提交标题与核心交付范围 | 验证状态 | Commit SHA |
| --- | --- | --- | --- |
| Batch 0a | `chore(git): remove legacy 15MB screenshot baselines`：独立清理 `docs/screenshots/{baseline,phase1,target-ui}/` 共 41 个历史截图文件 | 已提交 | `b18b1b8` |
| Batch 0b | `docs(reg): ignore local reference assets and initialize dev worklog`：更新 `.gitignore` 隔离本地参考目录、按 D1–D10 重写本地 `inbox/` 架构方案文档并初始化本开发工作记录 | 已提交 | `d1de7bf` |
| Batch 1 | `docs(reg): add ADR-007 and update PRD/DATA_MODEL/API/ACCEPTANCE contracts`：新增 `ADR-007`，补齐 `FR-012`–`FR-015`、`NFR-004`、`0011` 数据模型、`/api/registrations/*` 与 `/api/search` 契约及 `AC-022`–`AC-026`，通过 `validate_docs.py`（退出码 0） | 已提交 | `40afa3d` |
| Batch 2 | `feat(shared,data): add registration V3.0 contracts, validators, and verified CMDE/UDI seed datasets`：交付 `packages/shared/src/registration.ts` 与 `tests/registration.test.ts`、3 份核验 JSON 种子（`61,927 B`）、修正 `v2-seed.ts` 5 条磁共振 UDI 与 `uMR 880` 证号，并接入 `errors.ts` 与 `types.ts`（TDD Seam 1） | 已提交 | `c7f82a3` |
| Batch 3 | `feat(api,sync): add D1 0011 registration schema, FTS5 store, and idempotent sync CLI`：交付 `0011` D1 迁移、`reg-store.ts`（含 `ensureRegSeededOnce` 与 FTS5 词元检索）、`scripts/sync-reg-to-d1.mjs` 与 `reg-sync.test.ts`（TDD Seam 3） | 已提交 | `212683f` |
| Batch 4 | `feat(api): add /api/registrations routes, /api/search batch aggregation, and EXPLAIN QUERY PLAN gates`：交付 5 个 `/api/registrations/*` 接口、`/api/search` 单次 `db.batch()` 聚合 `reg_hits`、D5 测试更新与 7/7 `EXPLAIN QUERY PLAN` 索引/FTS5 门禁（TDD Seam 2） | 已提交 | `b519aa1` |
| Batch 5 | `feat(web): integrate registration parsing, real MRI UDI visuals, live summary charts, and demo parity`：完成 6 个前台页联动、写实磁共振配图、`mapper-02/03/05` 升级、轻量 JSON 导入与 `demo-api.ts` 同构（TDD Seam 4） | 已验证（本批提交） | 待 Batch 6 回填 |
| Batch 6 | 更新 `08` E2E、新增 `09-registration-parsing-udi.spec.ts`、多视口截图自查与全仓门禁收口 | 待开始 | — |

## 三、分批验证与门禁证据

### Batch 0：Git 卫生清理与文档基线

- **Batch 0a 实测**：`git add -- docs/screenshots/baseline docs/screenshots/phase1 docs/screenshots/target-ui` 后提交 `b18b1b8`，确认 41 个文件全部删除。
- **Batch 0b 实测**：`.gitignore` 新增 5 条本地参考资产忽略项，未影响任何已跟踪文档；`inbox/MDES 注册与准入模块可行性分析与架构设计.md` 已按 D1–D10 完成去冗余重写（本地保留，不纳入版本库）。

### Batch 1：契约文档与可追溯校验

- **变更范围**：新增 [ADR-007](./decisions/ADR-007-registration-parsing-and-udi.md)，更新 [PRD.md](./PRD.md)（`FR-012`–`FR-015`、`NFR-004`）、[DATA_MODEL.md](./DATA_MODEL.md)（`0011` 三张独立业务表 + `reg_search_fts` + 索引与自举机制）、[API.md](./API.md)（5 个 `/api/registrations/*` 专属接口、`GET /api/search` 单次 `db.batch()` 聚合 `reg_hits` 及 `REG_QUERY_INVALID` / `REG_PAYLOAD_INVALID` 错误码）、[ACCEPTANCE.md](./ACCEPTANCE.md)（`AC-022`–`AC-026`）。
- **校验实测**：`python docs/software-development-docs/scripts/validate_docs.py .` 退出码 `0`（0 个错误；仅 1 条既有 `SECURITY.md` 启发式提示）。
- **互链与写作检查**：确认 `ADR-007` 与 4 份契约文档中的 `FR` / `NFR` / `AC` 编号、字段名与错误码相互一致，新写内容无残留空话或禁用词。

### Batch 2：`@mdes/shared` 与真实数据基线

- **变更范围**：新增 `packages/shared/src/registration.ts`、`packages/shared/tests/registration.test.ts`、`data/registrations/{source_docs,special_reviews,mri_udi}.json`；更新 `packages/shared/src/index.ts`、`packages/shared/src/errors.ts`（新增 `REG_QUERY_INVALID`、`REG_PAYLOAD_INVALID`）、`packages/shared/src/types.ts`（`GlobalSearchResult` 增加可选 `reg_hits`）与 `packages/shared/src/v2-seed.ts`（彻底替换占位 DI `06971928370016`/`023`/`108`，将 `uMR 880` 修正为 `国械注准20213060700` 并新增 `reg-cert-20213060700` 关联边，既有统计快照哈希零改动）。
- **核验数据集规模**：`data/registrations/` 总计 `61,927 B`（约 `60.5 KB`，远低于 2 MB 上限），包含 `source_docs.json`（31 份原件、`34,026 B`，含 7 份实测 HTTP 200 CMDE《产品技术审评报告》PDF）、`special_reviews.json`（27 项、`24,465 B`：创新 15 项〔2 公示中、4 审评中、9 已获批〕+ 优先 12 项〔3 公示中、6 审评中、3 已获批，覆盖 5 类法定情形〕，非获批项 `approval_year` 与 `approval_date` 均为 `null`）与 `mri_udi.json`（5 条真实磁共振 UDI-DI、`3,436 B`）。31 份原件 SHA-256 摘要经独立 `hashlib.sha256` 逐一核验通过。
- **测试与构建实测**：`npm test -w @mdes/shared` 通过（7 套件 / 72 用例，含 `registration.test.ts` 14/14 与 `copy-cleanliness.test.ts` 7/7）；`npm run build -w @mdes/shared`（`tsc --noEmit`）退出码 `0`。

### Batch 3：D1 `0011` 迁移与离线同步

- **变更范围**：新增 `apps/api/migrations/0011_reg_special_and_udi.sql`（3 张独立领域表 `reg_source_document`、`reg_special_review`、`reg_udi_item` + 复合与关联索引 + `reg_search_fts` FTS5 `unicode61`，零 `catalog_record` 双写）、`apps/api/src/reg-store.ts`（`ensureRegSeededOnce` 冷启动幂等自举、分批 `db.batch()` 幂等 Upsert、中英文分界与二元中文 FTS5 词元生成及 `prepareRegSearchStatements`）、`scripts/sync-reg-to-d1.mjs`（支持 `--dry-run` / `--apply-local` / `--apply-remote`）与 `apps/api/tests/reg-sync.test.ts`。
- **同步预检与测试实测**：`node scripts/sync-reg-to-d1.mjs --dry-run` 退出码 `0`，核验 `31` 份原件、`27` 条审评（创新 `15` + 优先 `12`）、`5` 条磁共振 UDI 与 `7` 份审评报告 PDF，输出确定性幂等 SQL `97` 条（单句最大 `1,733 B <= 85,000 B`，摘要 `sha256: 30453d1b20b9ef18d6af9bc2a387662f0f8b8e77e800047787ee9c500cb5ab49`）。`apps/api/tests/reg-sync.test.ts` 4/4 通过，覆盖篡改 SHA-256、悬空外键、非获批填写年份 fail-closed 拦截及 Miniflare 本地 D1 双次重放幂等校验。

### Batch 4：Worker API 与执行计划门禁

- **变更范围**：新增 `apps/api/src/routes/registrations.ts`（完整实现 `GET /api/registrations/special-reviews`、`:id`、`summary`、`udi` 及 `POST /api/registrations/import` 5 个接口）与 `apps/api/tests/reg-api.test.ts`；更新 `apps/api/src/app.ts`（挂载 `registrationRoutes`）、`apps/api/src/routes/search.ts`（并发 `ensureV2SeededOnce` + `ensureRegSeededOnce`，在同一次 `db.batch()` 中聚合 `prepareRegSearchStatements` 返回 `reg_hits`）及 `apps/api/tests/v2-statistics-catalog.test.ts`（同步 D5 断言至 `06971576830336` 与 `国械注准20213060700` / `06971576830268`）。
- **测试、执行计划与构建实测**：`npm test -w @mdes/api` 通过（14 套件 / 104 用例全绿），其中 `reg-api.test.ts` 包含 7/7 `EXPLAIN QUERY PLAN` 门禁，验证全部列表筛选命中复合索引、关键词检索命中 `reg_search_fts`（FTS5），零全表扫描；`npm run build -w @mdes/api`（`tsc --noEmit`）退出码 `0`。

### Batch 5：前台联动、样式文案门禁与离线包

- **变更范围**：在 `apps/web/` 下新增 4 个文件（写实磁共振配图 `public/images/products/{umr-jupiter-5t,umr-880-3t}.png`、`src/pages/admin/reg-json-import.tsx`、`tests/reg-portal-and-demo.test.tsx`）并更新 25 个文件（`system-v3.ts`、`mapper-02/03/05`、API 客户端与错误码、`demo-api.ts` 全量同构、搜索索引与弹层/搜索页、`/regulation/registrations`、`/products`、`/products/:slug`、`/enterprises/:slug`、`/system`、`/system/:seq`、`/admin/{overview,import}`、`inline-demo.mjs` 及前端极简测试）；未触碰 `apps/web/e2e/`。
- **视觉素材核验**：`umr-jupiter-5t.png`（`880×657`，`310,925 B`）与 `umr-880-3t.png`（`880×657`，`240,998 B`）均为写实临床磁共振配图，零文字、零标志与零水印，仅用于对应产品详情页。
- **测试、构建与离线包实测**：`npm test -w @mdes/web` 通过（16 套件 / 98 用例全绿，含 `style-rules.test.ts` 13/13 与 `reg-portal-and-demo.test.tsx` 6/6，D5 断言同步更新）；`npm run build -w @mdes/web`（`tsc --noEmit && vite build`）退出码 `0`，确认 `apps/web/dist/404.html` 不存在且两张配图已输出至 `dist/images/products/`；`npm run build:demo -w @mdes/web` 退出码 `0`，产出 `apps/web/dist-demo/mdes-demo.html`（`3,962,059 B` / `3.78 MB`），`0` 处未内联 `/images/products/` 引用。

### Batch 6：全仓 E2E 回归与多视口截图自查（待执行）

- `npm run e2e`（`01`–`09` 含 WCAG 2.1 AA）及桌面 `1440×900` / 手机 `390×844` 浅深主题截图自查：待运行。
