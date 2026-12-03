# MDES V3.0 布局导航与贸易工作台工程实施工作记录

- 实施与验收日期：`2026-12-03`
- 适用仓库与分支：`261113-MDES-UI/mdes-platform` · 工程分支 `feat/v3-nav-and-trade-workspace`（基于文档归档提交 `4440163`，承接基线 `origin/feat/reg-admission` @ `008432c`）
- 配套交付文档：
  - [ADR-008 按 V3.0 指标体系重构全站导航、统一检索与贸易研究工作台](./decisions/ADR-008-v3-navigation-and-trade-workspace.md)
  - [MDES_V3布局导航与贸易工作台重构方案与实施计划.md](./MDES_V3布局导航与贸易工作台重构方案与实施计划.md)
  - [MDES_V3布局导航与贸易工作台评审与重构工作记录.md](./MDES_V3布局导航与贸易工作台评审与重构工作记录.md)

## 一、基线归档、分支链与原子提交台账

本轮工程实施从 `origin/feat/reg-admission`（`008432c`）起步，先在 `docs/v3-nav-and-trade-layout` 完成方案定稿归档（`4440163`），随后基于 `4440163` 切出 `feat/v3-nav-and-trade-workspace`，严格按四批原子提交推进。每批交付均同步更新受影响测试、跑通编译与门禁后再提交。

| 阶段 / 批次 | 分支与提交 SHA | 提交时间（+08:00） | 变更规模与关键新增文件 | 本批实跑门禁记录 |
| --- | --- | --- | --- | --- |
| 基线起点 | `origin/feat/reg-admission` · `008432c` | `2026-12-02 00:30:43` | 含 `ADR-007`、`0011` 迁移表、FTS5 `reg_search_fts`、5 条磁共振真实 UDI-DI | 既有全仓基线（原 46 份测试文件） |
| 文档历史提交 1 至 3 | `docs/v3-nav-and-trade-layout` · `2799aab` → `29d7463` → `b77fcb4` | `2026-12-02 21:44–21:54` | 初版 `ADR-008`、实施计划、评审工作记录 | 仅文档提交，未改源码 |
| 第三轮复审文档归档 | `docs/v3-nav-and-trade-layout` · `4440163` | `2026-12-03 01:38:28` | 3 个文档文件（+526 / -278） | 关闭 6 项 P0 与 7 项工程边界，确立工程实施基线 |
| Impl Batch 1 | `feat/v3-nav-and-trade-workspace` · `72be923` | `2026-12-03 02:50:57` | 23 个文件（+3,174 / -306）；新增 `tab-resolver.ts`、`nav-disclosure.tsx` 与 2 份单测（`nav-and-shell-v3.test.tsx`、`v3-redirects-and-anchors.test.tsx`） | `tokens:check` 通过；`npm test` 39/39 文件 · 296/296 用例通过；`npm run build` 通过（7,409 模块，无 `dist/404.html`）；受影响 E2E 183/183 通过（`02-shell` 11/11、`04-a11y` 140/140、`08` 5/5、`09` 27/27） |
| Impl Batch 2 | `feat/v3-nav-and-trade-workspace` · `39835db` | `2026-12-03 03:35:00` | 33 个文件（+3,271 / -858）；新增 `packages/shared/src/trade-dict.ts`、`identifier-matcher.ts`、`use-public-search.ts` 与 1 份单测（`identifier-matcher.test.ts`） | `tokens:check` 通过；`npm test` 40/40 文件 · 310/310 用例通过；`npm run build` 通过（7,412 模块，无 `dist/404.html`）；受影响 E2E 54/54 通过（`02-shell`、`05`、`06`、`08`、`09`） |
| Impl Batch 3 | `feat/v3-nav-and-trade-workspace` · `7dddb9f` | `2026-12-03 07:31:26` | 33 个文件（+5,966 / -846）；新增 1 份单测（`trade-primitives-v3.test.tsx`） | 含 390 px 视觉缺陷修复后终版复验：`tokens:check` 通过；`npm test` 41/41 文件 · 328/328 用例通过；`npm run build` 通过（无 `dist/404.html`）；受影响 E2E `06` + `07` + `08` 15/15 通过、`04-a11y` 140/140 通过 |
| Impl Batch 4 | `feat/v3-nav-and-trade-workspace` · 待终验提交（工作区已就绪） | `2026-12-03` | 5 个回归修复文件（+56 / -53：`data-table.tsx`、`pages/trade/index.tsx`、`live-trade-view.tsx`、`trade-g9-visualizations-report.test.tsx`、`trade-primitives-v3.test.tsx`）+ 新增本工程实施工作记录 | 五步总门禁全绿：`tokens:check` 通过；`npm test` 41/41 文件 · 329/329 用例（0 未捕获错误）；`npm run build` 通过（无 `dist/404.html`）；`build:demo` 产出 `mdes-demo.html`（`4,033,551 B` / `3.85 MB`，`file://` 与 HTTP 离线全通）；`npm run e2e` 9/9 文件 · 207/207 用例全绿；4 视口 × 浅深 × 5 页面共 40/40 组截图核查通过（见第五节） |

截至 Batch 3 提交 `7dddb9f`，相对文档归档起点 `4440163` 的代码与测试累计变更规模为 74 个文件（+12,401 / -2,000）；相对基线 `008432c` 含三份规划文档归档共 77 个文件（+12,997 / -2,000）。Batch 4 在此基础上于工作区完成 2 项实测回归修复（5 个文件，+56 / -53）及本实施工作记录归档，待统一执行最终原子提交。

## 二、工程落地中的方案优化与自主拍板决策

实施方案定稿后，我们在编码前与验收中对照 SQLite 执行计划、共享包导出、浏览器 DOM 行为和 390 px 实机截图，排查出原计划中 9 处非最优设计或遗漏点。以下逐项记录问题根因、拍板方案与验证结果，全部调整均严格遵守 `ADR-008` 的架构边界。

### 2.1 后端索引、共享词表与检索归域优化

**（1）将 `UPPER(acceptance_or_batch_no)` 改为 `IN (?, ?)` 双索引合并，并同步修复 `routes/registrations.ts:240`**

- 发现的问题：原实施计划建议将 `apps/api/src/reg-store.ts:751` 的受理号精确匹配改为 `UPPER(acceptance_or_batch_no) = UPPER(?2)`。但 `apps/api/migrations/0011_reg_special_and_udi.sql:59-63` 中的 `reg_special_acceptance_idx` 使用默认 `BINARY` 排序且不含表达式索引，而只读门禁不允许修改 `0011`。在 `node:sqlite` 中实测 `EXPLAIN QUERY PLAN` 表明，`UPPER(...)` 与 `COLLATE NOCASE` 均会退化为 `SCAN reg_special_review` 全表扫描，直接击穿 `reg-api.test.ts` 的零全表扫描门禁。排查中还发现 `apps/api/src/routes/registrations.ts:240`（`/api/registrations/special-reviews?q=...` 的 CTE 查询）存在同类大小写敏感缺陷 `acceptance_or_batch_no = ?`。
- 拍板方案：将 `reg-store.ts` 与 `routes/registrations.ts` 两处统一改写为 `WHERE reg_no = ? OR acceptance_or_batch_no IN (?, ?)`，绑定 `[exactRegNo, raw, raw.toUpperCase()]`。
- 实测验证：`EXPLAIN QUERY PLAN` 两处均输出 `MULTI-INDEX OR`，分别命中 `reg_special_reg_no_idx` 与 `reg_special_acceptance_idx`，零全表扫描；已在 `apps/api/tests/reg-api.test.ts:595-603` 与 `L636-666` 补充双索引计划与小写 `cqz2400150` 精确命中断言。

**（2）在 `@mdes/shared` 新增 `trade-dict.ts` 导出 164 项医疗器械税号白名单**

- 发现的问题：164 项 8 位海关医疗器械税号此前仅存在于数据库迁移文件 `apps/api/migrations/0004_seed_trade_dict_202601.sql`，`packages/shared/src/` 与 `apps/web/src/` 中均没有全量集合（例如 `38221900` 在前端源码中零出现），空库、离线演示态或实况快照加载前无法独立完成税号白名单校验。
- 拍板方案：在 Batch 2 新增 `packages/shared/src/trade-dict.ts` 并通过 `packages/shared/src/index.ts` 导出 `TRADE_DICT_202601_HS8`（164 项只读数组）与 `TRADE_DICT_202601_HS8_SET`（只读集合），条目与 `0004` 迁移文件逐项一致。
- 实测验证：`apps/web/src/lib/search/identifier-matcher.ts` 在无快照态下也能准确放行 `90181310`、`9022.3000`、`38221900`，并拦截 `20261202`、`2026.12.02`、`12345678`，已在 `identifier-matcher.test.ts`（10/10）全量覆盖。

**（3）`v2-store.ts` 的 FTS5 路径补选 `c.subkind, c.slug` 并动态重算规范 `tab=` 链接**

- 发现的问题：`apps/api/src/v2-store.ts` 的 `exactCatalogStmt`（L1011）与 `ftsStmt`（L1040）原先均未查询 `subkind`，且 `ftsStmt` 直接返回存储在 `search_fts` 表中的旧 `f.href`。由于已初始化的库不会重跑 `seedV2PortalData`，旧库中 `search_fts.href` 仍保留过时的 `?subkind=guideline` 或缺失 `tab=` 的地址。
- 拍板方案：`exactCatalogStmt` 补选 `subkind`，`ftsStmt` 补选 `c.subkind, c.slug, c.code AS catalog_code`；在结果解析阶段对所有非 `statistics` 记录统一调用 `buildCatalogRecordHref({ kind, slug, code, title, subkind })` 动态重算规范 `tab=` 链接，绕开存量 `search_fts.href` 陈旧值。同步更新 `apps/web/src/demo/demo-api.ts` 的 `searchDemoV2Hits` 透传 `subkind`。
- 实测验证：`apps/api/tests/v2-statistics-catalog.test.ts` 新增 FTS5 动态重算与 `subkind` 透传用例，13/13 全部通过。

**（4）调整 `/search` 分组顺序与 ID 命名，并保留后台搜索 5 项范围下拉**

- 发现的问题：其一，`apps/web/src/pages/search/index.tsx:433-458` 原先将 `#group-live-observations` 渲染在 `orderedGroups` 之前；搜索“磁共振”若命中多条观测记录，会把 `search-hit-mdl-umr-jupiter` 与 `search-hit-mdl-umr-880` 挤出全页前 8 个 DOM 结果节点。其二，同文件分组 ID 原写为 `group-${group.scope.slice(1)}`，对 `/regulation/registrations` 会生成带非法斜杠的 `group-regulation/registrations`。其三，直接全局删除 `ScopedSearchBar` 的范围 `<select>` 会破坏后台 5 项检索范围契约（由 `header-search-and-brief.test.tsx:1237-1249` 与 `06-review-regressions.spec.ts:130-142` 守护）。
- 拍板方案：将 `#group-live-observations` 移至 `orderedGroups` 之后（仅当 `?item=live-obs-...` 聚焦时提至第 1 位）；分组 ID 改为 `group-${group.param}`；`ScopedSearchBar` 仅在 `mode="public"` 隐藏范围 `<select>`，完整保留 `mode="admin"` 的 5 项后台范围下拉；“查看全部”阈值由 `> 6` 修正为 `> 8`。
- 实测验证：搜索“磁共振”时，全页前 8 个 `[id^="search-hit-"]` 节点中 `search-hit-mdl-umr-jupiter` 与 `search-hit-mdl-umr-880` 稳定位于索引 0 与 1；前后台搜索单测与 E2E 全部通过。

### 2.2 表格斑马纹、CSV BOM 与 390 px 实机响应式修复

**（5）`TableBody` 新增 `manualStripe` 与 `DataTable` 显式 `data-row-parity` 解决展开行斑马纹反转**

- 发现的问题：在 `<tbody>` 中间插入 `<tr data-detail-row="true">` 后，即便给 `:nth-child(even)` 追加 `:not([data-detail-row])`，浏览器仍会将详情行计入子元素总数，导致展开点下方所有数据行斑马纹以及粘滞首列背景奇偶反转。
- 拍板方案：为 `apps/web/src/components/ui/table.tsx` 的 `TableBody` 新增 `manualStripe?: boolean`（为 `true` 时关闭 CSS `:nth-child(even)`），同时在 `apps/web/src/components/itei/data-table.tsx` 为数据行显式输出 `data-row-parity="odd" | "even"`，配合 `data-[row-parity=even]:bg-surface-sunken` 与粘滞首列 `group-data-[row-parity=even]/row:bg-surface-sunken`。
- 实测验证：展开任意税号行前后，数据行奇偶标记恒为 `["odd", "even", "odd", "even"]`，已在 `trade-primitives-v3.test.tsx` 与 1440 px 浅深双主题实机截图中核验通过。

**（6）`StatistaFigure` 导出 CSV 拼接 `#` 溯源首部时剥离 `toCsv()` 内层 BOM**

- 发现的问题：共享函数 `toCsv()` 默认在返回字符串头部附加 UTF-8 BOM（`\uFEFF`）。若在其结果前直接拼接 `#` 溯源注释行，BOM 会落入文件中间行而非第 0 字节，导致 Excel 打开后出现乱码字符。
- 拍板方案：在 `apps/web/src/components/layout/statista-figure.tsx` 新增 `buildStatistaFigureCsv`，先用 `.replace(/^\uFEFF+/, "")` 剥离 `toCsv()` 内层 BOM，再在整份文件第 0 字节写入唯一 `\uFEFF`、`#` 溯源注释行与 RFC 4180 正文（`trade-report-export.ts` 的筛选明细 CSV 沿用同一规则）。
- 实测验证：`trade-primitives-v3.test.tsx` 断言导出的 CSV 仅在第 0 字节包含 1 个 `\uFEFF`，正文内零残留 BOM。

**（7）390 px 实机截图核查发现并修复 `/trade` 核心观察挤压与导出菜单左侧裁切**

- 发现的问题：Batch 3 首轮 `/trade?period=2024-01` 的 390 px 浅深实机截图暴露两处窄屏缺陷。第一，`apps/web/src/pages/trade/live-trade-view.tsx:1338` 外层 `flex-wrap` 中 `<p data-testid="trade-core-insight">` 缺少断行基准宽度，与右侧 4 枚页内定位按钮同行时不折行，在 390 px 视口中被挤压成约 35 px 宽的竖条。第二，`live-trade-view.tsx:1176` 的导出下拉菜单（`data-slot="trade-export-menu"`，宽 `min-w-56` 即 224 px）无条件使用 `right-0`，但 390 px 下 `PageHead` 将操作区折到左侧起排（“导出”按钮右缘仅约 98 px），展开后菜单向左溢出视口约 126 px 被裁切。
- 拍板方案：将核心观察与定位栏外层容器改为 `flex flex-col gap-3 border-b border-border pb-3 lg:flex-row lg:items-center lg:justify-between`（窄屏上下堆叠，桌面端同行排列）；将导出菜单定位改为 `left-0 ... md:left-auto md:right-0`（窄屏左起向右展开，桌面端保持右靠齐），并在 `trade-g9-visualizations-report.test.tsx` 补加回归断言。
- 实测验证：修复后重编复验，390 px 浅深双主题实机截图确认核心观察可读、导出菜单完整落在视口内、零横向溢出。

### 2.3 测试稳定性加固与测试影响矩阵补漏

**（8）`reg-portal-and-demo.test.tsx:535` 补加 `15_000` ms 超时消除并发 `npm test` 抖动**

- 发现的问题：Batch 1 连续两次并发运行全仓 `npm test` 时，`apps/web/tests/reg-portal-and-demo.test.tsx:397` 用例（串行执行 15 次离线 `demoFetch`，单跑实耗 `4,159 ms`）因并发调度抖动触发 Vitest 默认 `5,000 ms` 超时（实测 `5,027 ms` / `5,010 ms`）。
- 拍板方案：参照同目录 `chart-lifecycle-export.test.tsx:425`（`15_000`）与 `trade-g9-visualizations-report.test.tsx:243`（`20_000`），仅在 `apps/web/tests/reg-portal-and-demo.test.tsx:535` 补加 `, 15_000` 超时参数，不改写任何断言。
- 实测验证：Batch 1 至 Batch 4 全量并发 `npm test` 均稳定通过，零超时抖动。

**（9）补全原 46 份测试矩阵中实操发现的 6 处遗漏受影响行号及窄屏导航断言修正**

在按批同步更新测试的过程中，发现原实施计划表 5.1 遗漏了 6 处受影响测试行号，均已在引入变更的同一批次同步更新并锁定：

| 测试文件与原行号 | 所在批次 | 遗漏旧断言 | 同步更新方式 |
| --- | --- | --- | --- |
| `apps/web/tests/core-query-pages-minimal.test.tsx:354` | Batch 1 | 断言重定向路径为 `/regulation/registrations?channel=priority&q=...` | 随重定向规范化更新为 `?tab=priority&q=...` |
| `apps/web/e2e/08-v2-portal-acceptance.spec.ts:313` | Batch 1 | 断言 `/products?channel=priority` 落地 URL 含 `channel=priority` | 同步更新为 `tab=priority` |
| `apps/web/tests/header-search-and-brief.test.tsx:562` | Batch 2 | 断言 `/search` 含硬编码 `id="system-indicator-search"` | 随 `ScopedSearchBar` 改用 `useId()`，改为校验 `<label for>` 与 `id` 绑定及 `type="search"` |
| `apps/web/e2e/05-refactor-alignment.spec.ts:73` | Batch 2 | 使用 `#system-indicator-search` 定位搜索框 | 改为 `getByRole("searchbox", { name: "检索关键词" })` |
| `apps/web/e2e/06-review-regressions.spec.ts:32, 60, 130` | Batch 2 | 3 处使用 `#system-indicator-search` 定位搜索框 | 统一改为 `getByRole("searchbox", { name: "检索关键词" })` |
| `apps/web/e2e/06-review-regressions.spec.ts:155-180` | Batch 3 | 未滚动至 `#fig-trade-concentration` 且直接点击平铺的“导出图卡(SVG)”按钮 | 补加 `scrollIntoViewIfNeeded()` 并先点击图卡“下载”按钮展开菜单 |

另外，Batch 1 初验还在 `apps/web/e2e/02-shell.spec.ts:253` 核查到：390 px 下页眉 `<nav aria-label="主导航">` 为 `hidden lg:flex`，Playwright `getByRole("navigation")` 默认忽略隐藏节点；随即改为同时验证无障碍树无可见主导航（计数为 `0`）且 DOM 仅保留 1 处隐藏 `<nav>`。同轮还顺手加固了 `app-header.tsx` 面板切换状态更新防覆盖与 `SheetHeader` 右侧关闭按钮避让位（`pr-12`）。

## 三、全仓测试文件变更与新增覆盖全矩阵

经逐文件扫描 `mdes-platform` 工作区，全仓共有 **50 份**测试文件（原有 **46 份** + 本次新增 **4 份**）。注：另有 2 份 API 测试辅助模块（`apps/api/tests/helpers/harness.ts`、`harness-worker.ts`）与 1 份独立 Python 采集脚本测试（`scripts/harness/tests/test_serial_collector.py`），不计入下列工作区测试矩阵。

| 工作区目录 | 原有文件数 | 新增文件数 | 现存文件总数 | Batch 4 终验实跑通过计数 |
| --- | --- | --- | --- | --- |
| `packages/shared/tests/` | 7 | 0 | 7 | 7/7 文件 · 75/75 用例 |
| `apps/api/tests/` | 14 | 0 | 14 | 14/14 文件 · 108/108 用例 |
| `apps/web/tests/` | 16 | 4 | 20 | 20/20 文件 · 146/146 用例 |
| `apps/web/e2e/` | 9 | 0 | 9 | 9/9 文件 · 207/207 用例 |
| **合计** | **46** | **4** | **50** | **50/50 文件 · 536/536 用例全绿（329 单测 + 207 E2E，0 未捕获错误）** |

上述 50 份文件按变更性质分为三类：原有文件按批同步更新或追加覆盖（18 份）、原有文件零改动保持原契约回归（28 份）、新增专项单测（4 份）。

### 3.1 按批同步更新或追加覆盖的原有测试文件（18 份）

下表列出全部 18 份有改动的原有测试文件，其中前 13 份为实施计划表 5.1 对应的断言同步与扩展文件，后 5 份为在保持原契约零削弱前提下随 Batch 2、Batch 3 追加新用例的后端与共享层测试文件。

| 序号 | 测试文件（相对 `mdes-platform/`） | 涉及批次 | 变更性质与核心验证内容 | Batch 4 终验实跑状态 / 计数 |
| --- | --- | --- | --- | --- |
| 1 | `apps/web/tests/header-search-and-brief.test.tsx` | Batch 1、2、3 | 同步更新 8 槽顶栏、无底栏、公开去下拉保留后台 5 项下拉、`useId()` 搜索框、六域标签与 `#trade-query` 锚点 | 通过（全绿） |
| 2 | `apps/web/e2e/02-shell.spec.ts` | Batch 1、2 | 同步更新 8 槽顶栏、Disclosure 键盘、6 视口浅深容量、390 px 菜单抽屉与去搜索下拉 | 通过（11/11） |
| 3 | `apps/web/e2e/08-v2-portal-acceptance.spec.ts` | Batch 1、2、3 | 分批更新顶栏 8 槽、L313 `tab=priority`、去搜前下拉、图卡下载菜单与 `/markets` → `/trade` 链接，保留 Enter 进 `/search` 契约 | 通过（5/5） |
| 4 | `apps/web/tests/scoped-search.test.ts` | Batch 2、3 | 更新为 V3.0 六域完整映射、`reg_hits` 拆域、指导原则归 `/policies`、技术路线归 `/standards` 与 `#trade-query` 锚点 | 通过（全绿） |
| 5 | `apps/web/tests/research-pages-minimal.test.tsx` | Batch 2 | 更新首页创新读数链至 `STAT-REG-CLASS3-TREND?v=2026.09.1`、轮播链至 `?tab=innovation&stage=approved` | 通过（全绿） |
| 6 | `apps/web/tests/ref-query-pages-minimal.test.tsx` | Batch 2 | 消除 `/search` 硬编码 `id="system-indicator-search"` 耦合，改用可访问搜索框与 `role="search"` 断言 | 通过（全绿） |
| 7 | `apps/web/tests/reg-portal-and-demo.test.tsx` | Batch 1、2 | Batch 1 仅补 L535 `15_000` ms 超时（不改断言）；Batch 2 适配拆域并升级“磁共振”全页前 8 `[id^="search-hit-"]` 断言 | 通过（8/8） |
| 8 | `apps/web/e2e/05-refactor-alignment.spec.ts` | Batch 2 | 更新无搜前下拉、`/search` 领域 Tab 分流、`getByRole("searchbox")` 与轮播规范链接 | 通过（4/4） |
| 9 | `apps/web/e2e/06-review-regressions.spec.ts` | Batch 2、3 | Batch 2 更新 3 处 `searchbox` 定位与“产品与招采” Tab；Batch 3 改验筛选期间图表保持挂载、滚动入视口后展开图卡下载菜单导出 SVG | 通过（7/7） |
| 10 | `apps/web/tests/trade-g9-visualizations-report.test.tsx` | Batch 3、4 | Batch 3 更新 11 大类横条、统一导出菜单、跨阈值 KPI、三模式趋势、六态含 404 三子态、分页前全量 CSV、离屏 4-SVG 与 390 px 回归；Batch 4 修复子项 `4d` `QueryClient` 清理竞态（零未捕获错误） | 通过（8/8） |
| 11 | `apps/web/tests/trade-portal.test.ts` | Batch 3 | 同步验升级后的 `#trade-query` 锚点并严格保留 `period=2024&tab=hs&q=90181100` | 通过（全绿） |
| 12 | `apps/web/tests/core-query-pages-minimal.test.tsx` | Batch 1、3 | Batch 1 同步 L354 `tab=priority`；Batch 3 同步 L261–262 升级为 `/trade?tab=hs&q=90181310#trade-query` 等 | 通过（全绿） |
| 13 | `apps/web/e2e/07-trade-backend.spec.ts` | Batch 3 | 更新 `<details>` 展开验 `releaseId`、11 大类横条、默认 `hs` 页签、统一导出与下载菜单、搜索不卸载图表、图卡 CSV 溯源首部与 390 px 展开 | 通过（3/3） |
| 14 | `apps/api/tests/reg-api.test.ts` | Batch 2 | 保留原 7 项索引门禁零削弱，更新受理号 `IN (?, ?)` `MULTI-INDEX OR` 计划校验并新增小写 `cqz2400150` 精确命中断言 | 通过（5/5） |
| 15 | `apps/api/tests/v2-statistics-catalog.test.ts` | Batch 2 | 原有用例零改动，追加 `UnifiedSearchHit.subkind` 与 FTS5 动态重算规范 `tab=` 链接用例 | 通过（13/13） |
| 16 | `apps/api/tests/trade-pr4-review-regressions.test.ts` | Batch 3 | 原有暂存回滚与旧快照兼容用例零削弱，追加 `sameWindowTrend` 全边界、R1→R2→R3 双版本重放与双 `json_set` 分支用例 | 通过（16/16） |
| 17 | `apps/api/tests/trade-sync-d1.test.ts` | Batch 3 | 原有 `<= 85 KB` 与 Slice 1 至 16 零削弱，追加 Slice 17 验证含 `sameWindowTrend` 大快照同步严格 `<= 85 KB` | 通过（17/17） |
| 18 | `packages/shared/tests/trade.test.ts` | Batch 3 | 原有用例零削弱，追加 `normalizeTradeOverviewSnapshot` 兼容补缺与 A4/双表 CSV 双版本中文溯源用例 | 通过（全绿） |

### 3.2 保持原契约回归零削弱的原有测试文件（零改动，28 份）

以下 28 份原有测试文件在 Batch 1 至 Batch 4 全程逐字节未改动，全量作为回归护栏并在 Batch 4 终验中全部通过：

- **`apps/web/tests/`（8 份）**：
  - `apps/web/tests/api-errors.test.ts`（API 错误契约）
  - `apps/web/tests/catalog-filter.test.ts`（目录多条件过滤与排序）
  - `apps/web/tests/chart-lifecycle-export.test.tsx`（ECharts 生命周期与图卡导出）
  - `apps/web/tests/demo-api-and-report-lock.test.tsx`（离线演示锁版贸易样例与报告引用锁版，2/2）
  - `apps/web/tests/figure-svg.test.ts`（SVG 图卡标题与溯源合成）
  - `apps/web/tests/slice.test.ts`（数据切片边界）
  - `apps/web/tests/style-rules.test.ts`（ITEI 样式 13 项硬规则与无 `public/404.html`，13/13）
  - `apps/web/tests/tokens.test.ts`（设计 Token 完整性校验，1/1）
- **`apps/web/e2e/`（4 份）**：
  - `apps/web/e2e/01-readme-acceptance.spec.ts`（门户核心验收，6/6）
  - `apps/web/e2e/03-resilience.spec.ts`（异常降级与容错，4/4）
  - `apps/web/e2e/04-a11y.spec.ts`（35 路由 × 桌面/手机 × 浅/深 140 项 WCAG 2.1 AA 及零 `aria-busy` 阻塞，140/140）
  - `apps/web/e2e/09-registration-parsing-udi.spec.ts`（注册页行内展开、防 N+1、5 条磁共振 UDI-DI、Enter 进 `/search` 与 AC-026 无障碍，27/27）
- **`apps/api/tests/`（10 份）**：
  - `apps/api/tests/api.integration.test.ts`（Worker 核心接口集成）
  - `apps/api/tests/reg-sync.test.ts`（注册数据同步）
  - `apps/api/tests/trade-g1-single-code.test.ts`（单税号对账）
  - `apps/api/tests/trade-g2-revision-publish.test.ts`（贸易版本修订发布）
  - `apps/api/tests/trade-g3-metrics.test.ts`（集中度 CR/HHI 与指标计算）
  - `apps/api/tests/trade-g4-query-plan.test.ts`（`/api/trade/overview` `rows_read === 1` 查询计划门禁）
  - `apps/api/tests/trade-g5-full-164-reconciliation.test.ts`（164 税号全量四分组对账）
  - `apps/api/tests/trade-g7-multiyear-bulk.test.ts`（多年份批量发布）
  - `apps/api/tests/trade-g8-analytics-summary.test.ts`（分析摘要与同比计算）
  - `apps/api/tests/trade-pr3-review-regressions.test.ts`（PR #3 历史回归）
- **`packages/shared/tests/`（6 份）**：
  - `packages/shared/tests/copy-cleanliness.test.ts`（禁词洁净度与 `V2_SEED_STATISTICS` SHA-256 字节锁，7/7）
  - `packages/shared/tests/csv.test.ts`（RFC 4180 CSV 序列化）
  - `packages/shared/tests/customs-suite-v4.test.ts`（海关四表解析套件）
  - `packages/shared/tests/registration.test.ts`（`normalizeRegNo` 等注册号解析）
  - `packages/shared/tests/search.test.ts`（共享搜索分词与匹配）
  - `packages/shared/tests/statistics.test.ts`（统计对象契约）

### 3.3 新增专项单测文件（4 份）

本轮随 Batch 1 至 Batch 4 新增 4 份专项单测文件，合计新增 **39 项**测试用例，Batch 4 终验全部通过：

| 序号 | 新增测试文件（相对 `mdes-platform/`） | 引入与更新批次 | 代码行数 | 用例数 | 核心覆盖范围 |
| --- | --- | --- | --- | --- | --- |
| 1 | `apps/web/tests/nav-and-shell-v3.test.tsx` | Batch 1 | 992 | 10/10 | 8 槽顶栏标签与一期范围真值、`resolveRegistrationTab` 与 `resolveActiveNavKey` 全边界、`NavDisclosure` 稳定 DOM 与键盘焦点流、`<1024 px` 菜单抽屉直达 14 公开入口与 `/statistics`/`/system`/`/admin`、`AdminShell` 标题与 `max-w-content` |
| 2 | `apps/web/tests/v3-redirects-and-anchors.test.tsx` | Batch 1 | 713 | 9/9 | `/products?channel=*` 与 `/reports?tab=guidelines` 重定向规范化并保留筛选词、`/observations` 重定向、HashRouter `#main` 与报告章节按钮无 404、`/__design` 与 `data-tab.tsx` 后台路径更新 |
| 3 | `apps/web/tests/identifier-matcher.test.ts` | Batch 2（Batch 3 升级 `#trade-query`） | 614 | 10/10 | 164 码税号白名单正反例（放行 `90181310`/`9022.3000`/`38221900`，拒 `20261202`/`2026.12.02`/`12345678`）、14 位前导零 UDI-DI、5 类器审受理号大小写无关、`normalizeRegNo` 证号、标准别名纠偏、精确实体直达拒绝宽泛词“联影”“联影 2025 年报”“磁共振” |
| 4 | `apps/web/tests/trade-primitives-v3.test.tsx` | Batch 3（Batch 4 追加 `min-w-0` 回归断言） | 1,088 | 10/10 | `formatKpiUsdYi` 跨阈值与边界算例、`TableBody` `manualStripe` + `DataTable` `data-row-parity` 展开斑马纹与 `colSpan`/390 px 卡内展开、`useId()` 零重复 ID、客户端分页重置、`DataTable` `min-w-0` + `overflow-x-auto` 边界、`LazyChart` 无 `aria-busy` 视口懒加载与零重复初始化、`StatistaFigure` 下载 Disclosure 与唯一第 0 字节 UTF-8 BOM + `#` 溯源 CSV |

## 四、只读保护与硬门禁核查台账

对照 `ADR-008` 与《重构方案与实施计划》第一节六项硬门禁，Batch 4 终验对 `008432c` 至终版工作区（含全部 4 批改动）的只读保护与门禁核查结果如下：

| 核查项 | 保护 / 门禁要求 | 源码与实跑证据 | 核查结论 |
| --- | --- | --- | --- |
| `apps/api/.wrangler/state/` | 严禁触碰本地 D1 实采库 | `git diff --name-only 008432c` 匹配为空 | 通过 |
| `data/customs-raw/` | 严禁触碰海关 5 年原始归档 | `git diff --name-only 008432c` 匹配为空 | 通过 |
| `0011` 迁移表 | `apps/api/migrations/0011_reg_special_and_udi.sql` 保持只读 | `git diff --name-only 008432c` 匹配为空 | 通过 |
| `ADR-001` 至 `ADR-007` | 全部 7 份既有架构决策记录保持只读 | `git diff --name-only 008432c` 匹配为空 | 通过 |
| `V2_SEED_STATISTICS` SHA-256 字节锁 | 不得改动 `packages/shared/src/v2-seed.ts`；11 份当前统计与 5 份历史版本 SHA-256 逐字节一致 | `v2-seed.ts` 零改动；`packages/shared/tests/copy-cleanliness.test.ts:277-409` 全绿 | 通过 |
| 注册页行内展开、防 N+1 与 5 条磁共振 UDI | 保持 ADR-007 注册域核心契约不退化 | Batch 4 全量 `apps/web/e2e/09-registration-parsing-udi.spec.ts` **27/27 通过**（含 AC-026 无障碍与零溢出） | 通过 |
| `reg-api` 7 项索引门禁 | 全部核心查询与 FTS5 命中索引，零全表扫描 | `apps/api/tests/reg-api.test.ts:563-667` 7 项 `EXPLAIN QUERY PLAN`（含 2 处 `IN (?, ?)` `MULTI-INDEX OR`）全绿，Batch 4 **5/5 通过** | 通过 |
| `trade-g4` `rows_read === 1` | `/api/trade/overview` 读快照恒为单行索引点查 | `apps/api/tests/trade-g4-query-plan.test.ts:55-86` 扩充历史年份事实后仍保持 `rows_read === 1`，Batch 4 通过 | 通过 |
| `trade-sync-d1` `<= 85 KB` | 同步脚本每条内联 SQL 严格 `<= 85,000` 字节 | `apps/api/tests/trade-sync-d1.test.ts` 含 Slice 1（L215–269）、Slice 9（L904–989）与 Slice 17（L1641–1907），Batch 4 **17/17 通过** | 通过 |
| `style-rules` 与 `tokens:check` | 零硬编码色值、零 `dark:`、零任意值、零 `rounded-md` 以上圆角、零默认投影、仅用 Tabler Icons | Batch 4 `npm run tokens:check -w @mdes/web` 与 `apps/web/tests/style-rules.test.ts`（**13/13**）全绿 | 通过 |
| `copy-cleanliness` | 共享文案与报告导出零禁词、零英文缩写泄漏、保留全部 15 项核验事实 | Batch 4 `packages/shared/tests/copy-cleanliness.test.ts`（**7/7**）全绿 | 通过 |
| 无 `dist/404.html`（SPA 回退） | `apps/web/public/404.html` 与构建产物 `apps/web/dist/404.html` 均不得存在 | `style-rules.test.ts:71-73` 与 Batch 4 `npm run build` 均实测确认 `DIST_404_EXISTS=False` | 通过 |
| 零新增第三方 UI 依赖与仓库洁净度 | 不改动 `package.json` 依赖清单；仓库内无临时脚本或截图残留 | `git diff --name-only 008432c` 不含 `package.json`；截图与验证脚本均存放于独立 scratch 目录 | 通过 |

## 五、Batch 4 五步总门禁、离线演示版与多视口截图自查结论

### 5.1 Batch 4 回归拦截与修复记录

Batch 4 全量串行门禁与 40 组实机截图自查拦截并修复了两处真实回归问题，随后重新完整串行跑通全部五步总门禁与 40 组截图复验：

1. **测试清理竞态修复（`apps/web/tests/trade-g9-visualizations-report.test.tsx`，+13 / -0）**：
   - 首轮运行全仓 `npm test` 时，328 项断言全部通过，但 `@mdes/web` 在用例 `4d` 结束后触发 1 条未捕获异常 `ReferenceError: window is not defined`（`@tanstack/query-core/src/notifyManager.ts:51` 的 `setTimeout(..., 0)` 回调在 `afterEach` 执行 `vi.unstubAllGlobals()` 删除 `window` 后运行）。
   - 修复方式：在 `4d` 的 `finally` 中按序执行 `await qcClick.cancelQueries()`、`await act(async () => { root.unmount(); })`、`qcClick.clear()`，并在 `window` 存续期间等待 `25 ms` 宏任务排空 `notifyManager` 队列；同时为同用例其余 7 个 `QueryClient` 补齐 `.clear()`。连续 3 次单跑该文件 8/8 通过且全仓 `npm test` 零未捕获错误。
2. **`/trade` `768 px` 横向溢出与 `1024 px` 表头重叠修复（`data-table.tsx`、`pages/trade/index.tsx`、`live-trade-view.tsx`、`trade-primitives-v3.test.tsx`）**：
   - 首轮 40 组多视口截图核查发现 `/trade?period=2024-01` 在 `768×1024` 浅深双主题下出现整页横向溢出（`scrollWidth: 784 > clientWidth: 768`），且 `8 位海关税号` 表第 2 列商品名被挤压成单字竖条；在 `1024×768` 下第 2 列与第 3 列表头发生文字重叠。根因为 `DataTable` 外层 CSS Grid 容器与桌面包裹层缺少 `min-w-0`（导致内部 `<Table>` 的 `overflow-x-auto` 失效并反向撑宽整页），且 `hs`/`categories`/`partners` 启用 `fixedLayout` 时定宽列总和达 `752 px` 至 `928 px`，超出 `768 px` 容器净宽 `704 px`。
   - 修复方式：`DataTable` 外层网格改为 `grid min-w-0 gap-3`、桌面容器改为 `hidden min-w-0 md:block`、移动容器补 `min-w-0 md:hidden`；贸易页移除明细表 `fixedLayout`（与贸易方式/注册地表统一），为全部 `role="tabpanel"` 容器补 `min-w-0`，为 `hsColumns` 主列单元加 `min-w-0 md:min-w-48`；在 `trade-primitives-v3.test.tsx` 追加 `min-w-0` 与 `overflow-x-auto` 回归断言（用例数增至 10/10）。
   - 复测实证：Chromium 实测 `/trade?period=2024-01`（5 页签）与空库回退（3 页签）× 4 视口共 32/32 组全通，其中 `1440×900`（`docSW=1440/1440`，主列 `446 px`）、`1024×768`（`docSW=1024/1024`，容器 `960/960`，主列 `308 px`，零表头重叠）、`768×1024`（`docSW=768/768`，表内独立横向滚动 `903/704`，主列 `263 px`）、`390×844`（`docSW=390/390`）。

### 5.2 串行五步总门禁终版实跑结果

两项回归修复完成后，按既定顺序严格串行执行全部五步总门禁，全部一次通过：

| 步骤 | 执行命令 | 实跑结果与精确计数 | 关键核验点 |
| --- | --- | --- | --- |
| 1 | `npm run tokens:check -w @mdes/web` | 通过 | Token 产物与 `tokens.json` 一致 |
| 2 | `npm test` | **41/41 文件 · 329/329 用例通过 · 0 未捕获错误** | `@mdes/shared` 7/7·75（含 `copy-cleanliness` 7/7 与 SHA-256 字节锁）；`@mdes/api` 14/14·108（含 `trade-g4` `rows_read === 1`、`trade-pr4` 16/16、`trade-sync-d1` 17/17 `<= 85 KB`、`reg-api` 5/5 含 7 项索引门禁）；`@mdes/web` 20/20·146（含 `style-rules` 13/13、`tokens` 1/1、`nav-and-shell-v3` 10/10、`v3-redirects-and-anchors` 9/9、`identifier-matcher` 10/10、`trade-primitives-v3` 10/10、`trade-g9-visualizations-report` 8/8、`reg-portal-and-demo` 8/8、`demo-api-and-report-lock` 2/2） |
| 3 | `npm run build` | 通过 | `@mdes/shared`、`@mdes/web` 生产包与 `@mdes/api` `tsc --noEmit` 均 0 错误；确认 `DIST_404_EXISTS=False`（无 `apps/web/dist/404.html`） |
| 4 | `npm run build:demo -w @mdes/web` | 通过 | 产出单文件离线演示包 `apps/web/dist-demo/mdes-demo.html`（`4,033,551 B` / `3.85 MB`），`file://` 与 HTTP 双模式实测全通 |
| 5 | `npm run e2e` | **9/9 文件 · 207/207 用例通过（耗时 18.1 min，0 失败）** | `01-readme-acceptance` 6/6、`02-shell` 11/11、`03-resilience` 4/4、`04-a11y` 140/140（WCAG 2.1 A/AA 零违规、零 `aria-busy` 阻塞、零重复 ID）、`05-refactor-alignment` 4/4、`06-review-regressions` 7/7、`07-trade-backend` 3/3、`08-v2-portal-acceptance` 5/5、`09-registration-parsing-udi` 27/27（含 AC-026 无障碍与零溢出） |

全仓 50 份测试文件（41 份单测 + 9 份 E2E）合计 **536/536 项用例全部通过**。

### 5.3 离线演示版（`mdes-demo.html`）实测结果

在 Playwright 下分别以 `file://` 本地文件协议与本地静态 HTTP 服务双模式加载 `apps/web/dist-demo/mdes-demo.html`（`4,033,551 B` / `3.85 MB`），全程 `pageErrors` 为空数组，全部既定场景通过：

- **顶栏与路由**：桌面 8 槽顶栏与原生 Disclosure 面板交互正常，按 `Escape` 收起后焦点准确归位触发按钮“产品”；HashRouter 跨页跳转正常。
- **页内与跨页锚点零 404**：`#main` 跳过导航按钮、报告详情页 3 个章节定位按钮、跨页深链 `/trade?tab=hs&q=90181310#trade-query`、历史别名 `#trade-directory-heading`、`#fig-trade-concentration` 以及 `#trade-source`（自动展开底部 `<details>`）均准确滚动，触发 404 次数为 `0`。
- **贸易页三态默认旅程**：
  - 裸访问 `/trade`：落入明确空库静态基准参考视图，顶部展示离线演示提示条并标明“不可正式引用”。
  - 访问显式未发布期间 `/trade?period=2024`：落入指定期间 404 视图（`trade-unpublished-period`）。
  - 访问锁版引文 `/trade?period=2026-10&releaseId=20bd2985-105c-4927-982a-cbd68a71562b#trade-source`：落入已发布锁版样本视图，顶部标明“历史锁定版本”，空税号明细表诚实提示不混入静态基准数据，零静态基准数字泄漏。

### 5.4 多视口浅深双主题实机截图核查结论

对 5 个关键页面（`/`、`/regulation/registrations`、`/search?q=磁共振`、`/trade?period=2024-01` 含税号展开与 4 张图卡、`/admin/import`）在 4 档视口（`1440×900`、`1024×768`、`768×1024`、`390×844`）与浅色、深色双主题下执行 Playwright 自动化几何测量与人工目视抽查（截图仅存放于独立临时 scratch 目录，未写入仓库）：

- **几何与结构门禁（40/40 组全通，0 失败）**：全部 40 组均满足 `scrollWidth <= clientWidth` 零整页横向溢出；桌面 `1440 px` 与 `1024 px` 顶栏 8 槽零标题截断、零换行、零元素碰撞；桌面 Disclosure 面板、`<1024 px` 菜单抽屉以及 `/trade` 导出菜单均完整落在视口内无裁切；公开页面零底部 `TabBar`；DOM 中零重复 `id`。
- **人工目视复核结论**：已逐张目视核查覆盖全部 4 档视口与浅深双主题的 8 张代表性截图（`1024` 总览浅色、`390` 总览深色、`768` 注册准入深色、`1440` 统一检索深色、`1440` 贸易浅色税号展开、`1024` 贸易深色零表头重叠、`768` 贸易浅色零溢出与表内滚动、`390` 后台外框浅色），确认排版层次、对比度、斑马纹、展开详情区与图表渲染均无视觉回归。
