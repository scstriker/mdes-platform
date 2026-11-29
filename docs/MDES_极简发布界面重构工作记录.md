# MDES 极简发布界面重构工作记录

- 启动日期：`2026-11-29`
- 基线分支与起点提交：`main` @ `41c327e`（干净工作区）
- 实施分支：`refactor/minimalist-publication-ui`（按 5 个独立可验证批次推进，仅本地提交）
- 架构决策记录：[ADR-006 极简发布界面、按需搜索弹层与单栏统计简报](decisions/ADR-006-minimalist-publication-ui.md)
- 权威规格与计划：[PRD_V2_STATISTICS.md](../../docs/PRD_V2_STATISTICS.md) · [MDES_极简发布界面重构方案与实施计划.md](../../docs/MDES_极简发布界面重构方案与实施计划.md)

## 一、重构目标与保留底座

本轮重构在 `main` @ `41c327e` 上实施“内容直达、减法优先”的前台瘦身，让部委与行业研究读者直接完成核验和查询。改造覆盖外框与按需搜索、双模式统计组件、单栏统计页和两屏首页，同时统一查询页头、精简配图并清洗底层中文文案。

以下能力完整保留，不作退化：

- ITEI 设计系统 Token 与 `apps/web/tests/style-rules.test.ts` 样式门禁。
- Cloudflare D1 `0010` 双平面存储、`rows_read = 1` 列式不可变统计快照与离线单文件 `mdes-demo.html` 同构层。
- ECharts 6 三阶段实例复用、离屏白底 SVG/PNG、`write-excel-file` 和 `pptxgenjs` 按需导出栈。
- 5 年实采海关贸易数据与本地 D1 状态（严禁触碰 `data/customs-raw/` 与 `apps/api/.wrangler/state/`）。
- `/admin/*` 数据治理后台、`AdminShell` 检索栏、全站底行 `AppFooter`（`role="contentinfo"`）、旧书签重定向和全部 5 项核心业务验收流。

## 二、改造前环境基线（2026-11-29 实测）

### 核心基线指标

在 `mdes-platform/` 从 `main` @ `41c327e` 切出 `refactor/minimalist-publication-ui` 后，改动任何代码前采集到以下基线数据，供 Batch 5 对比核验：

| 指标项 | 改造前基线（`main` @ `41c327e`） | 改造后实测（待 Batch 5 回填） |
| --- | --- | --- |
| Token 校验（`npm run tokens:check -w @mdes/web`） | 通过（`token 产物与 tokens.json 一致`） | 待回填 |
| 单元与集成测试（`npm test`） | 27 个测试文件 / 188 个用例全部通过（`@mdes/shared` 5 文件 49 用例、`@mdes/api` 11 文件 74 用例、`@mdes/web` 11 文件 65 用例） | 待回填 |
| 入口 JS 体积（`apps/web/dist/assets/index-BTO0fI2T.js`） | `657.93 kB`（`657,930 B`），gzip `206.91 kB` | 待回填 |
| 入口 CSS 体积（`apps/web/dist/assets/index-D0W_H51H.css`） | `60.54 kB`（`60,535 B`），gzip `11.27 kB` | 待回填 |
| 大型按需分包参考 | `echarts` `679.56 kB`（gzip `233.28 kB`）、`pptxgen` `373.14 kB`（gzip `126.77 kB`）、`export-xlsx` `76.30 kB`（gzip `22.05 kB`）、`statista-figure` `56.32 kB`（gzip `16.77 kB`） | 待回填 |
| 视觉素材目录（`apps/web/src/assets/visuals/`） | 8 个文件，总计 `128,794` 字节 | 待回填 |
| Playwright E2E 用例列表（`playwright test --list`） | 8 个规格文件 / 177 个用例（`01-readme-acceptance.spec.ts` 至 `08-v2-portal-acceptance.spec.ts`） | 待回填 |

### 视觉配图基线清单（`apps/web/src/assets/visuals/`）

| 文件名 | 改造前字节数 | 计划处置 |
| --- | ---: | --- |
| `banner-trade.webp` | `40,526` | Batch 3 随 `/trade` 去横幅删除 |
| `banner-enterprises.webp` | `35,460` | Batch 2 删除（零引用） |
| `hero-medtech-focus.webp` | `15,544` | Batch 2 删除（零引用） |
| `banner-products.webp` | `12,930` | Batch 2 删除（零引用） |
| `hero-bluebook-q3.webp` | `10,618` | Batch 2 删除（零引用） |
| `banner-reports.webp` | `8,530` | Batch 3 随报告封面去重删除 |
| `pub-cover-domestic.webp` | `2,672` | 保留（研究报告封面缩略图） |
| `pub-cover-quarterly.webp` | `2,514` | 保留（研究报告封面缩略图） |

说明：Batch 3 将新增 1 张无文字写实磁共振临床场景图 `scene-mri-clinical.webp`（控制在 35 KB 以内），专用于 `/technologies` 技术路线页。

## 三、分批实施台账

| 批次 | 实施范围与核心交付 | 验证状态 | Commit SHA |
| --- | --- | --- | --- |
| Batch 1 | 收敛 `docs/PRD_V2_STATISTICS.md`、在 `docs/MDES全站页面改造设计记录.md` 顶部补充合并说明、新增 `ADR-006` 与本工作记录（仓库与根目录同步）；新增 `packages/shared/tests/copy-cleanliness.test.ts` 并清洗 `v2-seed.ts`、`statistics.ts`、`trade-report.ts`、`issue.ts`、`system-v3.ts` | 执行中（待 Batch 1 集成验证） | 待提交 |
| Batch 2 | 删除 `hero-carousel.tsx`、`indicator-search.tsx`、`publication-footer.tsx` 与 4 张零引用图片；新增按需懒加载 `HeaderSearchDialog` 与统一 `PageHead`；重构 `AppShell`、`AppHeader`、`StatisticFigure`（`embedded`/`bare`）和单栏 `/statistics/:id` | 待执行 | 待回填 |
| Batch 3 | 置入 `scene-mri-clinical.webp`；重构两屏 `/` 首页、精简 `/products/:slug`、4 区块 `/enterprises/:slug`、配场景图的 `/technologies`、精简 `/reports` 与 `/reports/:slug`、去横幅的 `/trade`（同步删除 `page-visual-banner.tsx`、`banner-trade.webp` 和 `banner-reports.webp`） | 待执行 | 待回填 |
| Batch 4 | 用 `PageHead` 与单行筛选统一 `/markets`、`/products`、`/enterprises`、`/statistics`、5 个资料查询页、`/search`、`/system`、`/system/:seq` 和 `/__design` | 待执行 | 待回填 |
| Batch 5 | 同步 4 个受影响测试文件，串行跑通 `tokens:check`、`npm test`、`npm run build`、`npm run build:demo`、`npm run e2e`，完成 8 页 `1440×900` 与 `390×844` 浅深主题截图核查并回填本记录 | 待执行 | 待回填 |

## 四、Batch 1 文档与底层文案清单

### 文档收敛交付（5 个文件）

1. `docs/PRD_V2_STATISTICS.md`：合并历史设计与极简减法规则，作为当前唯一权威产品规格。
2. `docs/MDES全站页面改造设计记录.md`：顶部补充合并去向说明，原文作为历史设计记录保留。
3. `mdes-platform/docs/decisions/ADR-006-minimalist-publication-ui.md`：记录前台外框、按需搜索、双模式统计组件、两屏首页、统一页头和文案配图决策。
4. `mdes-platform/docs/MDES_极简发布界面重构工作记录.md`：仓库内实施台账与基线数据。
5. `docs/MDES_极简发布界面重构工作记录.md`：根目录镜像副本，便于跨目录查阅。

### 底层数据与文案清洗范围

- `packages/shared/tests/copy-cleanliness.test.ts`：先红后绿校验公开输出不含开发期内部提示、行业黑话和多余英文缩写，且保留全部核验数值与出处。
- `packages/shared/src/v2-seed.ts`、`statistics.ts`、`trade-report.ts`：清理纠偏说明泄漏、翻译可比性与导出页脚标签，保持数据结构键值和 `{releaseId}` UUID 不变。
- `apps/web/src/content/system-v3.ts`、`issue.ts`：统一 L1 汇总数字，修复更新频率字段拼接错误，清理零引用死代码并清洗用户可见文案。

## 五、全量验收与视觉截图核查（待 Batch 5 回填）

- 自动化门禁结果（`tokens:check`、`npm test`、`npm run build`、`npm run build:demo -w @mdes/web`、`npm run e2e`）：待回填。
- 核心 8 页 `1440×900` 与 `390×844` 浅深主题 32 张截图核查结论：待回填。
- 改造前后包体积与静态素材净变化汇总：待回填。
