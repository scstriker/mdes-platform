# MDES 注册与准入解析模块开发工作记录

- 启动与收口日期：`2026-12-01` 至 `2026-12-02`
- 基线分支与起点提交：`main` @ `6905660`
- 实施分支：`feat/reg-admission`
- 架构决策记录：[ADR-007 注册与准入解析域独立建模、FTS5 检索与磁共振 UDI 落地](./decisions/ADR-007-registration-parsing-and-udi.md)
- 权威契约文档：[PRD.md](./PRD.md)、[DATA_MODEL.md](./DATA_MODEL.md)、[API.md](./API.md)、[ACCEPTANCE.md](./ACCEPTANCE.md)

## 一、实施目标、锁定共识与架构拍板

本轮在 `main` @ `6905660` 之上交付 MDES「注册与准入解析与磁共振 UDI」生产可用 Demo，采用垂直切片 TDD 与分批原子提交推进，同时完整保留既有 Cloudflare Workers + D1 + Pages、海关贸易 5 年实采快照、V2 列式不可变统计和 ITEI 极简发布界面底座。

### 1. 十项锁定共识（D1–D10）

| 序号 | 决策项 | 锁定内容（强制执行） | 工程落点 | 最终状态 |
| :---: | :--- | :--- | :--- | :---: |
| D1 | 核心范围 | 后端只落地 `02` 创新审批解析、`03` 优先审批解析和 `05` 磁共振 5 条真实 UDI；`01`/`24`/`28` 沿用现有 V2 种子，不新建后端表。 | `0011_reg_special_and_udi.sql`（3 表 + 1 FTS5） | 已验收 |
| D2 | 权威口径与最小字段 | 以《指标体系 V3.0 简报》为唯一权威，只落最小字段（不引入 V20.0 冗余列），保留 D1 `indicator` 表 V12 编码兼容（`INN-029`/`INN-030`/`REG-025`/`REG-022`）；`system-v3.ts` 与 `mapper-02`/`03` 补标文本解析（`▲` / `mixed`）。 | `packages/shared/src/registration.ts`、`system-v3.ts`、`mapper-02/03/05` | 已验收 |
| D3 | `02`/`03` 解析管线 | 离线/本地解析 CMDE 公示页、NMPA 获批通稿和《产品技术审评报告》PDF，输出原件溯源（URL/SHA-256/页码摘录）与结构化解析 JSON，双轨入库。 | `data/registrations/`、`reg_source_document`、`sync-reg-to-d1.mjs` | 已验收 |
| D4 | Demo 样本规模 | 创新 15 项（2 公示中 + 4 审评中 + 9 已获批）+ 优先 12 项（3 公示中 + 6 审评中 + 3 已获批，覆盖 5 类法定优先情形），严格分列审评阶段（未获批项 `approval_year = null`，禁止与获批混加），7 项附实测 HTTP 200 审评报告 PDF 原文页码摘录与直链（超 6 项基线）。 | `data/registrations/special_reviews.json`、`source_docs.json` | 已验收 |
| D5 | `05` 磁共振真实 UDI | 采自 `udi.nmpa.gov.cn` 的 5 条真实磁共振 UDI-DI（联影 `uMR Jupiter`、`uMR 880`，万东 `i_Vision 1.5T`，东软 `NeuMR Luna`，西门子 `MAGNETOM Vida`），彻底替换 `v2-seed.ts` 占位 DI 与 `uMR 880` 错挂证号（实测 `国械注准20213060700`），同步更新 4 处测试与 E2E 断言。 | `data/registrations/mri_udi.json`、`v2-seed.ts`、4 处测试 | 已验收 |
| D6 | D1 独立领域表直出 | `0011` 新建独立领域表与 `/api/registrations/*` 专属接口，不向 `catalog_record` 双写投影；前台与 `/api/search` 按域并发聚合查询。 | `0011`、`routes/registrations.ts`、`routes/search.ts` | 已验收 |
| D7 | 轻量仓库留证 | `data/registrations/` 与 `reg_source_document` 仅存 JSON、摘录、页码锚点、官方 URL 和 SHA-256 哈希，不入大 PDF 二进制，不引入 R2，仓库总增量 `61,927 B`（远小于 2 MB）。 | `data/registrations/*.json` | 已验收 |
| D8 | 入库与运维路径 | 以 `scripts/sync-reg-to-d1.mjs` 一键同步本地/远端 D1 为主，后端辅以 `ensureRegSeededOnce(db)` 首读幂等自举；`/admin/import` 支持 `02`/`03` 解析 JSON 轻量预览写入与 `05` 最小字段导入。 | `scripts/sync-reg-to-d1.mjs`、`admin/import.tsx`、`POST /api/registrations/import` | 已验收 |
| D9 | 前台深度集成 | `/regulation/registrations` 设立「创新审批」「优先审批」重点 Tab（保留「注册证书」「审查指导原则」）；`/products` 与 `/products/:slug` 接入新 UDI 接口；`/api/search` 单次 `db.batch()` 聚合新表；`/enterprises/:slug` 挂载企业管线与 UDI；`/system/02`/`03`/`05` 接实时图表；`demo-api.ts` 同构。 | 6 个前台页面、`routes/search.ts`、`demo-api.ts` | 已验收 |
| D10 | 方案去冗余与记录落盘 | 删去旧方案宏观统计附录、年报对账、800 常规证与分类树/Crosswalk；重写本地架构方案并在仓库维护本开发工作记录。 | 本地 `inbox/` 架构方案 + 本文件 | 已验收 |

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
| Batch 5 | `feat(web): integrate registration parsing, real MRI UDI visuals, live summary charts, and demo parity`：完成 6 个前台页联动、写实磁共振配图、`mapper-02/03/05` 升级、轻量 JSON 导入与 `demo-api.ts` 同构（TDD Seam 4） | 已提交 | `1c55067` |
| Batch 6 | `test(e2e,web): fix search ranking and detail N+1, update 08 E2E and add 09 registration/UDI E2E suite`：修复 `/search` 型号排序与 `?id=` 详情 N+1，更新 `08` E2E，新增 `09` 注册解析与 UDI E2E（27 用例含 20 项 WCAG 2.1 AA），扩展 `page-screenshots.cjs` 并完成全仓门禁 | 已提交 | `f07b38e` |

本工作记录终稿由收口提交 `docs(reg): finalize development worklog with Batch 6 SHA and full verification evidence` 独立归档。

## 三、分批验证与门禁证据

### Batch 0：Git 卫生清理与文档基线

- **Batch 0a 实测（`b18b1b8`）**：`git add -- docs/screenshots/baseline docs/screenshots/phase1 docs/screenshots/target-ui` 提交后，41 个历史截图文件全部从版本库移除，仓库瘦身约 15 MB。
- **Batch 0b 实测（`d1de7bf`）**：`.gitignore` 新增 5 条本地参考资产忽略项，未影响任何已跟踪文档；`inbox/MDES 注册与准入模块可行性分析与架构设计.md` 已按 D1–D10 完成去冗余重写（本地保留，不纳入版本库）。

### Batch 1：契约文档与可追溯校验（`40afa3d`）

- **变更范围**：新增 [ADR-007](./decisions/ADR-007-registration-parsing-and-udi.md)，更新 [PRD.md](./PRD.md)（`FR-012`–`FR-015`、`NFR-004`）、[DATA_MODEL.md](./DATA_MODEL.md)（`0011` 三张独立业务表 + `reg_search_fts` + 索引与自举机制）、[API.md](./API.md)（5 个 `/api/registrations/*` 专属接口、`GET /api/search` 单次 `db.batch()` 聚合 `reg_hits` 及 `REG_QUERY_INVALID` / `REG_PAYLOAD_INVALID` 错误码）、[ACCEPTANCE.md](./ACCEPTANCE.md)（`AC-022`–`AC-026`）。
- **校验实测**：`python docs/software-development-docs/scripts/validate_docs.py .` 退出码 `0`（0 个错误；仅 1 条既有 `SECURITY.md` 启发式提示）。
- **互链与写作检查**：确认 `ADR-007` 与 4 份契约文档中的 `FR` / `NFR` / `AC` 编号、字段名与错误码相互一致，新写内容无残留空话或禁用词。

### Batch 2：`@mdes/shared` 与真实数据基线（`c7f82a3`）

- **变更范围**：新增 `packages/shared/src/registration.ts`、`packages/shared/tests/registration.test.ts`、`data/registrations/{source_docs,special_reviews,mri_udi}.json`；更新 `packages/shared/src/index.ts`、`packages/shared/src/errors.ts`（新增 `REG_QUERY_INVALID`、`REG_PAYLOAD_INVALID`）、`packages/shared/src/types.ts`（`GlobalSearchResult` 增加可选 `reg_hits`）与 `packages/shared/src/v2-seed.ts`（彻底替换占位 DI `06971928370016`/`023`/`108`，将 `uMR 880` 修正为 `国械注准20213060700` 并新增 `reg-cert-20213060700` 关联边，既有统计快照哈希零改动）。
- **核验数据集规模**：`data/registrations/` 总计 `61,927 B`（约 `60.5 KB`，远低于 2 MB 上限），包含 `source_docs.json`（31 份原件、`34,026 B`，含 7 份实测 HTTP 200 CMDE《产品技术审评报告》PDF）、`special_reviews.json`（27 项、`24,465 B`：创新 15 项〔2 公示中、4 审评中、9 已获批〕+ 优先 12 项〔3 公示中、6 审评中、3 已获批，覆盖 5 类法定情形〕，非获批项 `approval_year` 与 `approval_date` 均为 `null`）与 `mri_udi.json`（5 条真实磁共振 UDI-DI、`3,436 B`）。31 份原件 SHA-256 摘要经独立 `hashlib.sha256` 逐一核验通过。
- **测试与构建实测**：`npm test -w @mdes/shared` 通过（7 套件 / 72 用例，含 `registration.test.ts` 14/14 与 `copy-cleanliness.test.ts` 7/7）；`npm run build -w @mdes/shared`（`tsc --noEmit`）退出码 `0`。

### Batch 3：D1 `0011` 迁移与离线同步（`212683f`）

- **变更范围**：新增 `apps/api/migrations/0011_reg_special_and_udi.sql`（3 张独立领域表 `reg_source_document`、`reg_special_review`、`reg_udi_item` + 复合与关联索引 + `reg_search_fts` FTS5 `unicode61`，零 `catalog_record` 双写）、`apps/api/src/reg-store.ts`（`ensureRegSeededOnce` 冷启动幂等自举、分批 `db.batch()` 幂等 Upsert、中英文分界与二元中文 FTS5 词元生成及 `prepareRegSearchStatements`）、`scripts/sync-reg-to-d1.mjs`（支持 `--dry-run` / `--apply-local` / `--apply-remote`）与 `apps/api/tests/reg-sync.test.ts`。
- **同步预检与测试实测**：`node scripts/sync-reg-to-d1.mjs --dry-run` 退出码 `0`，核验 `31` 份原件、`27` 条审评（创新 `15` + 优先 `12`）、`5` 条磁共振 UDI 与 `7` 份审评报告 PDF，输出确定性幂等 SQL `97` 条（单句最大 `1,733 B <= 85,000 B`，摘要 `sha256: 30453d1b20b9ef18d6af9bc2a387662f0f8b8e77e800047787ee9c500cb5ab49`）。`apps/api/tests/reg-sync.test.ts` 4/4 通过，覆盖篡改 SHA-256、悬空外键、非获批填写年份 fail-closed 拦截及 Miniflare 本地 D1 双次重放幂等校验。

### Batch 4：Worker API 与执行计划门禁（`b519aa1`）

- **变更范围**：新增 `apps/api/src/routes/registrations.ts`（完整实现 `GET /api/registrations/special-reviews`、`:id`、`summary`、`udi` 及 `POST /api/registrations/import` 5 个接口）与 `apps/api/tests/reg-api.test.ts`；更新 `apps/api/src/app.ts`（挂载 `registrationRoutes`）、`apps/api/src/routes/search.ts`（并发 `ensureV2SeededOnce` + `ensureRegSeededOnce`，在同一次 `db.batch()` 中聚合 `prepareRegSearchStatements` 返回 `reg_hits`）及 `apps/api/tests/v2-statistics-catalog.test.ts`（同步 D5 断言至 `06971576830336` 与 `国械注准20213060700` / `06971576830268`）。
- **测试、执行计划与构建实测**：`npm test -w @mdes/api` 通过（14 套件 / 104 用例全绿），其中 `reg-api.test.ts` 包含 7/7 `EXPLAIN QUERY PLAN` 门禁，验证全部列表筛选命中复合索引、关键词检索命中 `reg_search_fts`（FTS5），零全表扫描；`npm run build -w @mdes/api`（`tsc --noEmit`）退出码 `0`。

### Batch 5：前台联动、样式文案门禁与离线包（`1c55067`）

- **变更范围**：在 `apps/web/` 下新增 4 个文件（写实磁共振配图 `public/images/products/{umr-jupiter-5t,umr-880-3t}.png`、`src/pages/admin/reg-json-import.tsx`、`tests/reg-portal-and-demo.test.tsx`）并更新 25 个文件（`system-v3.ts`、`mapper-02/03/05`、API 客户端与错误码、`demo-api.ts` 全量同构、搜索索引与弹层/搜索页、`/regulation/registrations`、`/products`、`/products/:slug`、`/enterprises/:slug`、`/system`、`/system/:seq`、`/admin/{overview,import}`、`inline-demo.mjs` 及前端极简测试）。
- **视觉素材核验**：`umr-jupiter-5t.png`（`880×657`，`310,925 B`）与 `umr-880-3t.png`（`880×657`，`240,998 B`）均为写实临床磁共振配图，零文字、零标志与零水印，仅用于对应产品详情页。
- **审查修复与测试实测**：补齐注册证深链（`?q=...&tab=cert`）、历史 `?q=<证号>` 回落、`expandOverrides` 可折叠状态及 `demo-api.ts` 重复 ID 校验一致化；`npm test -w @mdes/web` 当批 16 套件 / 98 用例全绿（Batch 6 增至 101 用例），`style-rules.test.ts` 13/13 通过。

### Batch 6：检索排序与 N+1 修复、E2E 回归及多视口截图自查（`f07b38e`）

- **变更范围（7 个文件）**：
  - `apps/web/src/lib/search/search-index.ts` 与 `apps/web/tests/scoped-search.test.ts`：调整 `queryAllPublicGrouped` 分组排序，将规范 `产品型号`（`uMR Jupiter`、`uMR 880`）置顶，其后紧接 `reg_hits` 建议与静态回退项，兼顾 `/search?q=磁共振` 前 8 条主型号展示与跨库召回。
  - `apps/web/src/pages/registrations/index.tsx` 与 `apps/web/tests/reg-portal-and-demo.test.tsx`：携带 `?id=...` 深链时仅展开命中条目，将详情接口请求由 15/12 次 N+1 降至 1 次，同时保留无聚焦 ID 且结果数不超过 2 条时的自动展开及手动折叠控制。
  - `apps/web/e2e/08-v2-portal-acceptance.spec.ts`：同步更新 D5 真实磁共振 UDI-DI（`06971576830336` 对应 `国械注准20223061141`、`06971576830268` 对应 `国械注准20213060700`）及优先审批真实记录（`CQZ2400150` / `Spin MRI`）。
  - `apps/web/e2e/09-registration-parsing-udi.spec.ts`：新增 27 个端到端用例，覆盖 AC-022 至 AC-026 的 7 项功能验收流与 20 项多视口双主题 WCAG 2.1 AA 无障碍及零横向溢出检查。
  - `apps/web/scripts/page-screenshots.cjs`：扩展支持 `/regulation/registrations`、`/products`、`/products/umr-jupiter`、`/enterprises/united-imaging`、`/system/02` 目标路由及可选 `ONLY_PAGES` 过滤，保留既有路由不变。

## 四、最终全仓验收门禁实测结果

在 `feat/reg-admission`（HEAD `f07b38e`）执行全部 6 项自动化验收门禁，全部退出码 `0`：

1. **`npm test`**：**37 套件 / 277 用例全绿**（0 失败，0 跳过）。
   - `@mdes/shared`：7 套件 / 72 用例（含 `registration.test.ts` 14/14、`copy-cleanliness.test.ts` 7/7）。
   - `@mdes/api`：14 套件 / 104 用例（含 `reg-sync.test.ts` 4/4、`reg-api.test.ts` 含 7/7 `EXPLAIN QUERY PLAN` 索引与 FTS5 门禁、`v2-statistics-catalog.test.ts` D5 断言更新）。
   - `@mdes/web`：16 套件 / 101 用例（含 `style-rules.test.ts` 13/13、`reg-portal-and-demo.test.tsx` 8/8、`scoped-search.test.ts`、`core-query-pages-minimal.test.tsx`、`research-pages-minimal.test.tsx`）。
2. **`npm run build`**：退出码 `0`（shared、web、api 全量类型检查与构建通过）；确认 `apps/web/dist/404.html` 与 `apps/web/public/404.html` 均不存在，写实磁共振配图输出至 `apps/web/dist/images/products/`。
3. **`npm run build:demo -w @mdes/web`**：退出码 `0`，产出 `apps/web/dist-demo/mdes-demo.html`（`3,962,127 B` / `3.78 MB`），`0` 处未内联 `/images/products/` 引用，`6` 处 `data:image/png;base64` 内联；离线 `file://` Playwright 核验通过（15 项创新、12 项优先、5 条 UDI、2 张 `/system/02` ECharts SVG、写实磁共振配图 `880×657` 正常加载，0 `pageerror`）。
4. **`npm run e2e`**：**9 规格 / 206 用例全部通过**（耗时 `15.0 min`，0 失败，0 跳过）；独立复核在全新本地 D1（`0001`–`0011`）重跑 `06`、`08`、`09` 39/39 通过（耗时 `3.1 min`）。

| E2E 规格文件 | 通过数 | 核心覆盖内容 |
| --- | :---: | --- |
| `01-readme-acceptance.spec.ts` | 6/6 | 首页、指标目录与基础业务验收 |
| `02-shell.spec.ts` | 10/10 | 公共外框、页眉搜索弹层、`/` 快捷键与 390 px 零横向溢出 |
| `03-resilience.spec.ts` | 4/4 | 异常降级、重试与竞态防护 |
| `04-a11y.spec.ts` | 140/140 | 全站既有路由桌面/手机 × 浅/深色 WCAG 2.1 AA 零违规 |
| `05-refactor-alignment.spec.ts` | 4/4 | `/system` 轴线、两屏首页与旧锚点重定向 |
| `06-review-regressions.spec.ts` | 7/7 | `/search?q=磁共振` 主型号置顶与既有回归检查 |
| `07-trade-backend.spec.ts` | 3/3 | 真实海关入库、发布与导出验收 |
| `08-v2-portal-acceptance.spec.ts` | 5/5 | 5 项核心验收流、D5 真实磁共振 UDI 与优先审批记录 `CQZ2400150` |
| `09-registration-parsing-udi.spec.ts` | 27/27 | AC-022 至 AC-026 端到端功能（7 项）+ 5 目标路由 × 2 视口 × 2 主题 WCAG 2.1 AA 及零横向溢出（20 项） |

5. **`node scripts/sync-reg-to-d1.mjs --dry-run`**：退出码 `0`，`dataBytes: 61,927`（`< 2 MB`），31 份原件、27 条审评（创新 15〔2/4/9〕+ 优先 12〔3/6/3〕）、5 条 UDI、7 份审评报告 PDF，输出确定性幂等 SQL `97` 条（单句最大 `1,733 B`），摘要 `sha256: 30453d1b20b9ef18d6af9bc2a387662f0f8b8e77e800047787ee9c500cb5ab49`。
6. **`python docs/software-development-docs/scripts/validate_docs.py .`**：退出码 `0`（0 个错误，仅 1 条既有 `SECURITY.md` 提示）。
7. **占位清理与仓库卫生核查**：`docs/screenshots/` 目录彻底移除；本轮自查截图均保存于仓库外临时目录，零入库；`git grep 0697192837` 确认全仓零正向占位 DI（仅余 5 处负向防回归测试断言）。

## 五、多视口浅深主题视觉截图核验（20/20 通过）

在实时本地 Worker API 与 `dist-e2e` 预览环境下，通过 `apps/web/scripts/page-screenshots.cjs` 采集全部 5 条目标路由 × 桌面 `1440×900` / 手机 `390×844` × 浅/深色共 20 张实机截图（保存于仓库外本地诊断目录，不纳入版本库），完成全量 20 张目视检查与 10 张独立跨主题抽检：

| 核验路由 | `1440×900` 浅色 | `1440×900` 深色 | `390×844` 浅色 | `390×844` 深色 |
| --- | --- | --- | --- | --- |
| `/regulation/registrations` | 创新/优先 Tab 与阶段分列清晰 · 通过 | 对比度与深色 Token 正常 · 通过 | 零页面溢出 · 通过 | 零页面溢出 · 通过 |
| `/products` | 5 条真实磁共振 UDI 与官方直链完整 · 通过 | 深色表格对比度清晰 · 通过 | 响应式卡片无截断 · 通过 | 响应式卡片无截断 · 通过 |
| `/products/umr-jupiter` | 写实磁共振图与真实 UDI 卡片清晰 · 通过 | 深色页眉 `ITEI` 文字标与配图正常 · 通过 | 零横向溢出 · 通过 | 零横向溢出 · 通过 |
| `/enterprises/united-imaging` | 创新管线与 2 条磁共振 UDI 正常 · 通过 | ECharts 与列表正常 · 通过 | 零页面溢出 · 通过 | 零页面溢出 · 通过 |
| `/system/02` | 实时聚合 ECharts 双图清晰 · 通过 | 深色图表与坐标轴清晰 · 通过 | 零横向溢出 · 通过 | 零横向溢出 · 通过 |

非阻塞版式观察（均无遮挡、无裁切、无溢出违规）：
- 桌面 `1440 px` 下 `/regulation/registrations` 筛选项标签「申请 / 公示年度」在窄列内微折行至第二行；
- 手机 `390 px` 下 `/enterprises/united-imaging` 5 列 UDI 表走容器内部 `overflow-x-auto` 横向滚动，整页 `documentElement.scrollWidth <= 390` 通过。

## 六、验收标准（AC-022 至 AC-026）最终核对

| 验收编号 | 覆盖需求 | 关键提交 | 最终结论 |
| :---: | :--- | :--- | :---: |
| `AC-022` | `FR-012`、`FR-014` | `c7f82a3` | 通过（72/72 `@mdes/shared` 用例、`61,927 B` 数据集、7 份实测 PDF、31/31 SHA-256 核验） |
| `AC-023` | `FR-012`、`FR-014`、`NFR-004` | `212683f`、`b519aa1` | 通过（104/104 `@mdes/api` 用例、`0011` 独立表、7/7 `EXPLAIN QUERY PLAN` 零全表扫描、单次 `db.batch()` 聚合） |
| `AC-024` | `FR-013` | `c7f82a3`、`b519aa1`、`1c55067`、`f07b38e` | 通过（5 条真实磁共振 UDI-DI、`uMR 880` 修正为 `国械注准20213060700`、全仓零正向占位 DI、冻结统计哈希不变） |
| `AC-025` | `FR-014`、`FR-015` | `212683f`、`b519aa1`、`1c55067` | 通过（`sync-reg-to-d1.mjs --dry-run` 退出码 `0`、双次重放幂等、`POST /api/registrations/import` 预检与单事务写入） |
| `AC-026` | `FR-012`、`FR-013`、`FR-015`、`NFR-004` | `1c55067`、`f07b38e` | 通过（6 页联动、写实磁共振配图、`mdes-demo.html` 3.78 MB 离线可用、206/206 E2E、20/20 截图与 WCAG 2.1 AA 零违规） |
