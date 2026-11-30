# MDES 极简发布界面重构工作记录

- 启动与收口日期：`2026-11-29`
- 基线分支与起点提交：`main` @ `41c327e`（干净工作区）
- 实施分支：`refactor/minimalist-publication-ui`（已提交 PR #6）
- 架构决策记录：[ADR-006 极简发布界面、按需搜索弹层与单栏统计简报](./decisions/ADR-006-minimalist-publication-ui.md)
- 权威规格与计划：[PRD_V2_STATISTICS.md](./PRD_V2_STATISTICS.md)、[MDES_极简发布界面重构方案与实施计划.md](./MDES_极简发布界面重构方案与实施计划.md)

## 一、重构目标与保留底座

本轮重构在 `main` @ `41c327e` 上实施“内容直达、减法优先”的前台瘦身，让部委与行业研究读者直接完成核验和查询。改造覆盖公共外框、按需搜索弹层、双模式统计组件、单栏统计简报和两屏首页，同时统一查询页头、精简配图并清洗底层中文文案。

以下能力完整保留，不作退化：

- ITEI 设计系统 Token 与 `apps/web/tests/style-rules.test.ts` 样式门禁。
- Cloudflare D1 `0010` 双平面存储、`rows_read = 1` 列式不可变统计快照与离线单文件 `mdes-demo.html` 同构层。
- ECharts 6 三阶段实例复用、离屏白底 SVG/PNG、`write-excel-file` 和 `pptxgenjs` 按需导出栈。
- 5 年实采海关贸易数据与本地 D1 状态（未触碰 `data/customs-raw/` 与 `apps/api/.wrangler/state/`）。
- `/admin/*` 数据治理后台、`AdminShell` 检索栏、全站底行 `AppFooter`（`role="contentinfo"`）、旧书签重定向和全部 5 项核心业务验收流。

## 二、改造前后实测指标对比（2026-11-29）

### 核心指标与包体积对比

| 指标项 | 改造前基线（`main` @ `41c327e`） | 改造后实测（Batch 5 收口） | 净变化与核验结论 |
| --- | --- | --- | --- |
| Token 校验（`npm run tokens:check -w @mdes/web`） | 通过（`token 产物与 tokens.json 一致`） | 通过（`token 产物与 tokens.json 一致`） | 零漂移 |
| 单元与集成测试（`npm test`） | 27 套件 / 188 用例（`@mdes/shared` 5/49、`@mdes/api` 11/74、`@mdes/web` 11/65） | 32 套件 / 213 用例（`@mdes/shared` 6/55、`@mdes/api` 11/74、`@mdes/web` 15/84） | 净增 `+5` 套件 / `+25` 用例，全绿 |
| 入口 JS 体积（`apps/web/dist/assets/`） | `index-BTO0fI2T.js`：`657.93 kB`（`657,930 B`），gzip `206.91 kB` | `index-c7H5Nvqj.js`：`656.82 kB`（`656,815 B`），gzip `206.34 kB` | 净减 `1.11 kB`（gzip `-0.57 kB`） |
| 入口 CSS 体积（`apps/web/dist/assets/`） | `index-D0W_H51H.css`：`60.54 kB`（`60,535 B`），gzip `11.27 kB` | `index-fkwGd8R8.css`：`56.71 kB`（`56,712 B`），gzip `10.82 kB` | 净减 `3.83 kB`（gzip `-0.45 kB`） |
| 统计图卡分包（`statista-figure`） | `56.32 kB`（gzip `16.77 kB`） | `35.03 kB`（gzip `9.91 kB`） | gzip 缩减 `40.9%` |
| 按需懒加载独立分包（不进首屏） | `echarts` `679.56 kB`（gzip `233.28 kB`）、`pptxgen` `373.14 kB`（gzip `126.77 kB`）、`export-xlsx` `76.30 kB`（gzip `22.05 kB`） | `header-search-dialog` `9.47 kB`（gzip `3.38 kB`）、`export-svg-png` `7.56 kB`（gzip `3.31 kB`）、`export-xlsx` `76.28 kB`（gzip `22.04 kB`）、`export-pptx` `4.77 kB`（gzip `2.26 kB`）、`pptxgen.es` `373.14 kB`（gzip `126.77 kB`）、`echarts` `679.56 kB`（gzip `233.28 kB`） | `dist/index.html` 仅引用入口 JS 和 CSS，搜索弹层与导出库均按需加载 |
| 离线单文件包（`npm run build:demo -w @mdes/web`） | 未单列采集 | `dist-demo/mdes-demo.html`：`2.89 MB`（`3,030,401 B`；CSS `56.71 kB` / gzip `10.82 kB`，JS `2,972.84 kB` / gzip `924.85 kB`） | 构建通过，离线可用 |
| 视觉素材目录（`apps/web/src/assets/visuals/`） | 8 个文件，总计 `128,794 B` | 3 个文件，总计 `31,720 B` | 净减 `97,074 B`（`-75.4%`） |
| Playwright E2E 端到端测试 | 基线列表：8 规格 / 177 用例 | 全量实跑：8 规格 / 179 用例全部通过（`14.4 min`，0 失败，0 跳过） | 净增 `+2` 用例，含 140 项 WCAG 2.1 AA 零违规 |

### 视觉配图与冗余组件清理清单

全站删除 4 个冗余组件：`hero-carousel.tsx`、`indicator-search.tsx`、`publication-footer.tsx` 和 `page-visual-banner.tsx`，并清理 `apps/web/src/content/issue.ts` 中的零引用死代码。`apps/web/src/assets/visuals/` 前后明细如下：

| 文件名 | 改造前字节数 | 改造后字节数 | 最终处置 |
| --- | ---: | ---: | --- |
| `banner-trade.webp` | `40,526` | `0` | Batch 3 随 `/trade` 去横幅删除 |
| `banner-enterprises.webp` | `35,460` | `0` | Batch 2 删除（零引用） |
| `hero-medtech-focus.webp` | `15,544` | `0` | Batch 2 删除（零引用） |
| `banner-products.webp` | `12,930` | `0` | Batch 2 删除（零引用） |
| `hero-bluebook-q3.webp` | `10,618` | `0` | Batch 2 删除（零引用） |
| `banner-reports.webp` | `8,530` | `0` | Batch 3 随报告封面去重删除 |
| `pub-cover-domestic.webp` | `2,672` | `2,672` | 保留（研究报告封面缩略图） |
| `pub-cover-quarterly.webp` | `2,514` | `2,514` | 保留（研究报告封面缩略图） |
| `scene-mri-clinical.webp` | `0` | `26,534` | Batch 3 新增（无文字磁共振临床场景图，小于 35 KB 上限） |
| **合计** | **`128,794`** | **`31,720`** | **净减 `97,074 B`（`-75.4%`）** |

## 三、分批提交台账

| 批次 | 提交范围与核心交付 | 验证状态 | Commit SHA |
| --- | --- | --- | --- |
| Batch 1 | `docs(v2,shared): 收敛极简发布规范、新增 ADR-006 并清洗底层文案`：合并收敛 [PRD_V2_STATISTICS.md](./PRD_V2_STATISTICS.md)，在历史前置设计稿《MDES全站页面改造设计记录》顶部补充合并说明，新增 [ADR-006](./decisions/ADR-006-minimalist-publication-ui.md) 与本工作记录；新增 `packages/shared/tests/copy-cleanliness.test.ts` 并清洗 `v2-seed.ts`、`statistics.ts`、`trade-report.ts`、`issue.ts` 和 `system-v3.ts` | 已通过并提交 | `6e09f02` |
| Batch 2 | `feat(web): 瘦身公共外框、改为按需搜索弹层并重构单栏统计简报`：删除 3 个死组件和 4 张未用图片；新增懒加载 `HeaderSearchDialog` 与统一 `PageHead`；重构 `AppShell`、`AppHeader`、`StatisticFigure`（`embedded`/`bare`）和单栏 `/statistics/:id` | 已通过并提交 | `4e8933d` |
| Batch 3 | `feat(web): 精简首页、实体详情页、研究报告与进出口贸易页`：置入 `scene-mri-clinical.webp`；重构两屏 `/` 首页、精简 `/products/:slug`、4 区块 `/enterprises/:slug`、配场景图的 `/technologies`、精简 `/reports` 与 `/reports/:slug`、去横幅的 `/trade`；同步删除 `page-visual-banner.tsx`、`banner-trade.webp` 和 `banner-reports.webp` | 已通过并提交 | `978df98` |
| Batch 4 | `feat(web): 统一市场页与全部资料查询页极简骨架并清理冗余标签`：用 `PageHead` 与单行筛选统一 `/markets`、`/products`、`/enterprises`、`/statistics`、5 个资料查询页、`/search`、`/system`、`/system/:seq` 和 `/__design` | 已通过并提交 | `b5c580f` |
| Batch 5 | `test(e2e,docs): 完成极简重构全量端到端与无障碍验收并收口工作记录`：同步更新 5 份 E2E 规格（`02`、`05`、`06`、`07`、`08`），清理 `reports/data.ts` 5 处残留词，修复 `enterprises/index.tsx` 与 `products/index.tsx` 复选框筛选状态滞后问题，修复 32 图验收发现的 4 项界面与 `390 px` 溢出缺陷，完成 5 步串行门禁并收口本工作记录 | 已通过并提交 | `2b90680` |

## 四、最终 5 步串行门禁实测结果

在 `mdes-platform/` 串行执行以下 5 项验收命令，全部零报错通过，且 `git status -s` 无未跟踪临时文件：

1. `npm run tokens:check -w @mdes/web`：通过（`token 产物与 tokens.json 一致`）。
2. `npm test`：通过，32 套件 / 213 用例全绿（`@mdes/shared` 6 套件 55 用例、`@mdes/api` 11 套件 74 用例、`@mdes/web` 15 套件 84 用例，含 `style-rules.test.ts` 13/13）。
3. `npm run build`：通过（shared、web、api 全量编译通过，`dist/index.html` 仅引用入口 JS 和 CSS）。
4. `npm run build:demo -w @mdes/web`：通过，产出 `dist-demo/mdes-demo.html`（`2.89 MB`，`3,030,401 B`）。
5. `npm run e2e`：通过，8 规格 / 179 用例全绿（耗时 `14.4 min`，0 失败，0 跳过）。各规格结果如下：

| E2E 规格文件 | 通过数 | 核心覆盖内容 |
| --- | :---: | --- |
| `01-readme-acceptance.spec.ts` | 6/6 | 首页、指标目录和基础业务验收 |
| `02-shell.spec.ts` | 10/10 | 单行 `AppFooter`、无 `PublicationFooter` 与常驻搜索条、页眉搜索弹层与 `/` 快捷键，以及 `/products/umr-jupiter`、`/markets`、`/trade`、`/reports` 的 `390 px` 零横向溢出 |
| `03-resilience.spec.ts` | 4/4 | 异常降级与错误反馈 |
| `04-a11y.spec.ts` | 140/140 | 35 路由 × `1440×900` 和 `390×844` × 浅色和深色主题，零 WCAG 2.1 AA 违规 |
| `05-refactor-alignment.spec.ts` | 4/4 | `/system` 轴线和列宽、页眉搜索弹层与 `/search` 搜索栏、两屏首页及 4 条旧锚点重定向 |
| `06-review-regressions.spec.ts` | 7/7 | `/products` 页眉搜索触发、`/trade` SVG 导出文本和去噪断言 |
| `07-trade-backend.spec.ts` | 3/3 | 真实海关入库、UUID 溯源、导出、无障碍及发布后 `390 px` `/trade?period=2024-01` 零溢出 |
| `08-v2-portal-acceptance.spec.ts` | 5/5 | 5 项核心业务验收流、4 组旧书签重定向、`UDI-DI` 折叠展开、报告锁版、标准纠偏及 `.xlsx`/`.pptx` 下载校验 |

## 五、差量审计与 32 张实机截图核验

### 差量与规范审计结论

对 `main...HEAD` 全量改动和 Batch 5 修复完成只读审查，四项硬红线全部通过：

- 文案与写作规范：公共页面、`packages/shared` 与搜索索引零禁用词、零英文缩写泄漏、零 `STAT-` 编号泄漏，审计中发现的 `apps/web/src/pages/reports/data.ts` 5 处残留词已清零。
- 后台与外框边界：`/admin/*` 与 `AdminShell` 零修改；`AppFooter` 完整保留；非检索前台已移除 `PublicationFooter` 与常驻 `ScopedSearchBar`。
- 样式与资源清理：`style-rules.test.ts` 13/13 通过；4 个死组件与 6 张冗余图片已删除，`scene-mri-clinical.webp` 体积 `26,534 B`，符合 35 KB 上限。
- 业务缺陷修复：修复 E2E 暴露的 `enterprises/index.tsx` 与 `products/index.tsx` 复选框回调闭包滞后问题，重置筛选后勾选对比状态不再回滚。

### 32 张实机截图核验与缺陷修复

在实时本地 API 与 `dist-e2e` 预览环境下，对核心 8 页的 `1440×900` 和 `390×844` 浅深主题共 32 张截图完成逐张目视核查。首轮捕获的 4 项界面问题已全部修复并通过二轮 32 图复验：

1. `390 px` `/trade` 横向溢出（原 `scrollWidth = 425`）：将 `page-head.tsx` 操作区 `shrink-0` 改为 `min-w-0 max-w-full`，并在 `trade/index.tsx` 与 `live-trade-view.tsx` 单位节点补齐 `whitespace-nowrap`。
2. `390 px` `/products/umr-jupiter` 横向溢出（原 `scrollWidth = 406`）：将 `product-detail/index.tsx` 出处外链改为 `min-w-0 max-w-full`、图标加 `shrink-0`、外层容器补 `min-w-0`，并在 `markets/index.tsx` 同步防护。
3. `/reports` 封面缩略图期次文字裁切：将 `report-cover-thumb.tsx` 宽度由 `w-28` 扩至 `w-32`，并调整标签内边距与字号。
4. 首页 `fig-overview-class3-trend` 口径断点文字碰撞：将 `lib/charts/templates.ts` 断点标注改为水平置顶短标“口径断点”，不再压盖数值标签。

二轮 32 图核验结果（32/32 全部通过，零控制台和页面报错，零横向溢出）：

| 核验路由 | `1440×900` 浅色 | `1440×900` 深色 | `390×844` 浅色 | `390×844` 深色 |
| --- | --- | --- | --- | --- |
| `/` | `sw = 1440` · 1 图正常 · 通过 | `sw = 1440` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 |
| `/statistics/STAT-ENT-UIH-RD-RATIO` | `sw = 1440` · 1 图正常 · 通过 | `sw = 1440` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 |
| `/products/umr-jupiter` | `sw = 1440` · 1 图正常 · 通过 | `sw = 1440` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 |
| `/enterprises/united-imaging` | `sw = 1440` · 1 图正常 · 通过 | `sw = 1440` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 |
| `/markets` | `sw = 1440` · 1 图正常 · 通过 | `sw = 1440` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 |
| `/technologies` | `sw = 1440` · 2 图正常 · 通过 | `sw = 1440` · 2 图正常 · 通过 | `sw = 390` · 2 图正常 · 通过 | `sw = 390` · 2 图正常 · 通过 |
| `/trade` | `sw = 1440` · 1 图正常 · 通过 | `sw = 1440` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 | `sw = 390` · 1 图正常 · 通过 |
| `/reports` | `sw = 1440` · 3 图正常 · 通过 | `sw = 1440` · 3 图正常 · 通过 | `sw = 390` · 3 图正常 · 通过 | `sw = 390` · 3 图正常 · 通过 |


## 六、PR #6 审查修复补记

PR #6 提交审查后，共修复 2 项 P1 问题和 5 项 P2 问题，并重跑全部 5 步串行门禁。

### 审查问题修复清单

| 编号 | 问题与根因 | 修复内容与核验结果 |
| --- | --- | --- |
| P1-1 | 已发布统计快照原地修改文案却沿用旧版本号与哈希，导致新旧 D1 库同一版本展示不一致 | 在 `packages/shared/src/v2-seed.ts` 完整保留 `main` @ `41c327e` 全部 12 条历史快照（含 5 条文案修订统计原版）；修订版以新版本号与 FIPS 180-4 SHA-256 摘要发布（`STAT-TRD-MRI-HS8` `2026.10.2`、`STAT-REG-PROVINCE-STOCK` `2026.09.2`、`STAT-MKT-MRI-PROCUREMENT` `2026.10.2`、`STAT-TRD-PARTNER-CR3` `2026.10.2`、`STAT-GROWTH-MEDTECH-YOY` `2026.09.2`）；`apps/api/src/v2-store.ts` 支持旧库增量补种且不覆写历史行，离线 `demo-api.ts` 保持一致 |
| P1-2 | 动态海关统计 `STAT-TRD-OVERALL-ANNUAL` 修订文案后沿用旧版本号与旧强 `ETag`，存在陈旧 `304` 风险 | 在 `packages/shared/src/statistics.ts`、`apps/api/src/routes/statistics.ts` 和 `apps/web/src/demo/demo-api.ts` 引入修订号（`r1` / `r2`）；历史 `?v=<period>.<rel8>` 保持原正文与原强 `ETag`（`"trd-annual-<releaseId>"`），最新修订 `<period>.<rel8>.r2` 使用内容派生强 `ETag`（`"sha256-<24hex>"`），携带旧 `ETag` 请求最新版返回 `200` |
| P2-1 | `/statistics/STAT-REG-CLASS3-TREND` 切换至“年度同比”后，`stat-headline` 仍显示 `2,386 件` | 在 `apps/web/src/pages/statistic-detail/index.tsx` 新增 `resolveStatisticHeadline`，默认视图保留 `2,386 件`，切换至 `yoy_growth` 或 `share_pct` 时按当前视图投影实时计算 `%` 读数（同比显示 `+12.87%`），空区间显式标注发布基准 |
| P2-2 | 首页旧书签 `/#fig-enterprises-provinces` 与 `/#fig-enterprises-density` 未触发跳转 | 在 `apps/web/src/app/router.tsx` 扩展 `resolveLegacyHashRedirect`，两条首页旧锚点分别重定向至 `/statistics/STAT-REG-PROVINCE-STOCK` 和 `/statistics/STAT-REG-DENSITY-PER100`，并保留查询参数 |
| P2-3 | `/enterprises/united-imaging#mod-segments` 未切换至“主营业务结构”图卡，旧 `#mod-*` 锚点缺失 | 在 `apps/web/src/pages/enterprise-detail/index.tsx` 补齐 `41c327e` 全部 8 个唯一 `#mod-*` 锚点（带 `scroll-mt-20`），监听 `location.hash`，命中 `#mod-segments` 或 `#fig-ent-uih-segments` 时自动激活“主营业务结构”标签并滚动定位 |
| P2-4 | 通过页眉按钮或 `/` 打开搜索弹层后按 `Escape` 关闭，键盘焦点丢失 | 在 `apps/web/src/app/app-shell.tsx`、`app-header.tsx` 和 `header-search-dialog.tsx` 打开前同步记录原焦点，取消关闭时经 `onCloseAutoFocus` 恢复至触发按钮或正文原元素，提交检索跳转时不回抢焦点 |
| P2-5 | 本记录引用的规格与计划文档位于仓库外部，在 PR #6 页面产生 404 | 将 [PRD_V2_STATISTICS.md](./PRD_V2_STATISTICS.md) 和 [MDES_极简发布界面重构方案与实施计划.md](./MDES_极简发布界面重构方案与实施计划.md) 合入 `mdes-platform/docs/`，更新本记录与 [ADR-006](./decisions/ADR-006-minimalist-publication-ui.md) 的相对链接；仓库内 4 份文档全部相对链接解析有效，无断链 |

### 修复后 5 步串行门禁复验结果

在 `mdes-platform/` 重新串行执行 5 项验收命令，全部通过：

1. `npm run tokens:check -w @mdes/web`：通过（`token 产物与 tokens.json 一致`）。
2. `npm test`：通过，32 套件 / 219 用例（0 失败，0 跳过；`@mdes/shared` 6 套件 57 用例、`@mdes/api` 11 套件 75 用例、`@mdes/web` 15 套件 87 用例，含 `style-rules.test.ts` 13/13）。
3. `npm run build`：通过（shared、web、api 全量编译通过，`tsc --noEmit` 0 错误；入口 JS `index-CrWcR_fh.js` `657.98 kB` / gzip `206.83 kB`，入口 CSS `index-DZx9Tna1.css` `56.77 kB` / gzip `10.85 kB`；懒加载分包 `statista-figure` `35.03 kB` / gzip `9.91 kB`、`header-search-dialog` `9.89 kB` / gzip `3.54 kB`、`echarts` `679.56 kB` / gzip `233.28 kB`）。
4. `npm run build:demo -w @mdes/web`：通过，产出 `dist-demo/mdes-demo.html`（`2.90 MB`，`3,039,915 B`；CSS `56.77 kB` / gzip `10.85 kB`，JS `2,982.29 kB` / gzip `928.65 kB`）。
5. `npm run e2e`：通过，8 规格 / 179 用例（耗时 `14.7 min`，0 失败，0 跳过；`01` 6/6、`02` 10/10、`03` 4/4、`04-a11y` 140/140 零 WCAG 2.1 AA 违规、`05` 4/4、`06` 7/7、`07` 3/3、`08` 5/5）。
