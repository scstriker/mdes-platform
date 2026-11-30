# MDES 全站极简发布界面重构方案与实施计划

- 日期：`2026-11-29`
- 适用仓库：`mdes-platform`（基线分支 `main` @ `41c327e`）
- 实施分支：`refactor/minimalist-publication-ui`
- 关联文档：[PRD_V2_STATISTICS.md](./PRD_V2_STATISTICS.md)、[ADR-006](./decisions/ADR-006-minimalist-publication-ui.md)、[MDES_极简发布界面重构工作记录.md](./MDES_极简发布界面重构工作记录.md)（并吸收合并历史前置设计稿《MDES全站页面改造设计记录》）

## 一、目标与最高准绳

当前 `mdes-platform` 主分支已完成列式不可变统计快照、D1 双平面存储和按需出版导出栈，但前台页面同时叠放了统计工作台控件、多层页头说明、装饰编号、凑数徽章和工程用语，首屏信息密度过高，非检索路由也挂载了多余的全局搜索状态。

本次重构以《MDES全站页面改造设计记录》的“内容直达、减法优先”作为前台界面唯一准绳，保留底层列式统计契约、统计严谨性与多格式导出能力，前台只呈现读者完成当前任务必需的最少信息。重构同时满足四项要求：

- 不牺牲性能，通过按需加载和删减冗余组件进一步压低首屏开销。
- 面向国家部委与行业研究受众，保持庄重、严谨、可核验的出版物气质。
- 界面和文档一律使用平实短句中文，符合中文技术写作规范。
- 保留全部 5 项核心业务验收流、旧书签跳转、5 年海关贸易实采能力与 WCAG 2.1 AA 无障碍达标。

## 二、全站界面减法规范

### 2.1 公共外框

- **移除底部三栏声明块**：从 `AppShell` 中删除 `PublicationFooter`（原渲染于全部非首页路由），全站只保留最底下一行细页脚 `AppFooter`。
- **搜索收进页眉并按需加载**：移除挂在页眉下方的全站常驻搜索条 `ScopedSearchBar`。在 `AppHeader` 右侧主题按钮旁放置一个紧凑的“搜索”图标按钮（保留 `/` 全局快捷键），点击或按键时再动态加载 `HeaderSearchDialog`。仅在 `/search` 搜索结果页直接展平完整搜索栏。
- **后台检索不变**：`AdminShell` 保持现有 `<ScopedSearchBar mode="admin" />`，不改动 `/admin/*`。

### 2.2 编号、徽章、标题与文案

- **编号**：只保留研究报告正文章节号、V3 指标目录序号（`01–38`）以及正文引用时的图号。首页、产品型号、企业档案、技术路线、统计使用限制等页面的分节编号（如 `一/二/三`、`01–08`、`红线 1`）全部删除。
- **徽章（Tag）**：只用于必须一眼区分的关键警示或状态（如标准纠偏、历史版本提示、70% 高集中度预警），单行或单条记录控制在 0 个～1 个。分类、版本、期次等常规元信息改为纯灰字加中圆点分隔（例如 `2026 年第 3 期 · 2026-11-15`）。
- **内部编号退后**：`STAT-xxx`、版本号、`content_hash` 退出首页、列表页和嵌入图卡，仅保留在单项统计详情页底部的“口径与来源”区域，以及引文和导出文件中。
- **标题与说明**：删掉各页眉标、自我介绍导语、灰色分流横条、表格上方重复小标题，以及复述控件用途的句子（如“点击型号可查看参数”“点击图中任意数据点可单独隐藏标签”）。
- **平实中文替换英文缩写与工程词**：

| 原写法 | 改为 |
| --- | --- |
| `Copy for AI` / `Copy for AI（含口径红线）` | `复制供 AI 使用` |
| `4-Sheet Excel` / `导出 4-Sheet 标准统计底稿 (.xlsx)` | `Excel 多表底稿（.xlsx）` |
| `高清 PNG (2x)` | `高清图片（PNG）` |
| `R&D 18.99%` | `研发占比 18.99%` |
| `磁共振成像 (mri)` / `手术机器人 (surgical-robot)` | `磁共振成像` / `手术机器人` |
| `Top 8` / `Top 10` | `前 8` / `前 10` |
| `HS8` / `USD` / `releaseId` / `status: empty` | `8 位海关税号` / `美元` / `发布版本` / 删去英文状态词 |
| 一等公民、穿透、闭环、链路、跃迁、兑现期、全景、金标准、核验样本、原前端静态示例误写为 | 换为具体事实动词与平实中文表述 |

### 2.3 配图原则

按读者任务选图，不放装饰性横幅：

- 产业总览用统计图支撑本期判断。
- 市场、注册、标准和机构等查询页把首屏留给筛选和结果，不放题图横幅。
- 具体型号采用厂商或医院公开、可核实的实物照片。以 `uMR Jupiter` 为例，缺少可核实照片时，首屏直接展示场强、系统组成和审评依据，不使用占位图或虚构设备图。
- 磁共振技术专题使用一张与 ITEI 浅蓝灰风格协调的无文字写实场景图（`scene-mri-clinical.webp`，控制在 35 KB 以内），说明设备使用环境。
- 研究报告封面使用与选题相关的写实缩略图（保留 `pub-cover-quarterly.webp` 与 `pub-cover-domestic.webp`），报告名称和期次由页面文字呈现。

## 三、页面级重构设计

```mermaid
flowchart TD
    subgraph Shell["公共外框"]
        H["AppHeader 白底双线\n7 项主导航 · 资料查询 · 搜索图标 · 主题"]
        M["HeaderSearchDialog\n点击或按 / 时动态加载"]
        F["AppFooter 单行细页脚"]
        H --> M
    end

    subgraph Pages["四类前台页面"]
        OV["首页 /\n极简两屏智库封面"]
        SD["单项统计 /statistics/:id\n单栏居中简报"]
        ED["实体详情页\n型号 / 企业 / 技术 / 报告"]
        QP["9 个查询页 + /trade\n统一 PageHead + 筛选 + 结果"]
    end

    subgraph Base["保留的高性能底座"]
        D1["D1 双平面存储 + 列式不可变快照\nrows_read = 1"]
        EX["离屏白底 SVG/PNG + 按需加载\nwrite-excel-file 22 KB / pptxgenjs"]
        AD["/admin/* 数据后台\n保持现状不动"]
    end

    Shell --> Pages
    Pages --> Base
```

### 3.1 首页（产业总览 `/`）

收拢为**极简两屏智库封面**：

1. **首屏**：左侧保留期次日期（纯文字）、主标题 `医疗器械产业运行监测报告`、一句核心判断、3 条平实短结论（每条一行附出处链接）以及“查看依据”“阅读本期报告”两个按钮。右侧放精简版嵌入式统计图（`fig-overview-class3-trend`）。
2. **二屏**：无编号区块“本期重点专题与报告”，用 6 行紧凑纯文字目录直达市场、技术、产品、企业、进出口贸易、省域统计及最新一期报告，右侧附“全部统计成果”链接。
3. **移出首页的区块**：删除原首页的贸易介绍横框、6 行“最新发布统计”列表、底部两张省域大图和红边分母说明框。原省域对比图保留在独立统计页 `/statistics/STAT-REG-PROVINCE-STOCK` 与 `/statistics/STAT-REG-DENSITY-PER100`，并在路由层维护旧锚点重定向（`/#fig-overview-provinces`、`/enterprises#fig-enterprises-provinces` 等均直达对应统计页）。

### 3.2 统计图卡与独立统计页（超轻双层）

将 `StatisticFigure` 拆为 `embedded` 和 `bare` 两种呈现模式，消除重复渲染：

- **嵌入图卡（`variant="embedded"`，用于首页、企业、报告）**：
  - 页头：结论标题（可点击进入详情页）、一行统计范围与单位、图表/数据表切换。去掉眉标、核心数徽章、版本徽章、图表设置按钮、全屏按钮和 AI 复制按钮。
  - 画布：保留 ECharts 6 三阶段实例复用和 6 类统计模板；数据表中的“数据性质”改用平实文字，取消每行彩色徽章。
  - 页脚：单行数据来源，右侧仅留“下载”下拉菜单（出版图卡 SVG、纯图 SVG、高清图片 PNG、数据 CSV、Excel 多表底稿、可编辑幻灯片 PPT、JSON 快照）和“详情”链接。
- **独立统计页（`/statistics/:id`）**：
  - 取消右侧 4 列工具栏，改为**单栏居中简报布局**（`max-w-4xl`）。
  - 阅读次序：精简面包屑 → 页头写一次标题、范围单位、核心读数（`data-testid="stat-headline"`）和一句话结论 → 画布正上方单行紧凑工具栏（图表/数据表、期间区间、图表设置、下载下拉、引用与分享下拉〔含 GB/T 7714、APA 7、公文简注、复制当前视角链接、复制供 AI 使用〕）→ `<StatisticFigure variant="bare" />` 无重复标题画布 → 折叠区“口径、限制与来源”（含定义、公式、分母、口径变更、无编号使用限制、原文页码、版本切换及统计编号）→ 底部 3 行～4 行紧凑“相关统计”。
  - 删除原 3 列摘要卡、内容哈希（`content_hash`）和重复标题。

### 3.3 实体详情页

- **产品型号页（`/products/:slug`）**：按《MDES全站页面改造设计记录》第 4 节 `uMR Jupiter` 线框排版。去掉 `01–06` 编号和导语，保留语义 `aria-labelledby` 锚点与顶部“与 uMR 880 比较”按钮；缺实物照时首屏直列场强、审评报告第 4 页链接与系统组成；`UDI-DI` 包装层级默认折叠；采购记录与实际应用保持严格分列。
- **企业档案页（`/enterprises/:slug`）**：删除顶部 `01–08` 锚点条、8 段编号瀑布流和大块黄色警示框，合并为 **4 个无编号区块**：
  1. 基本信息与核心财务（4 格通栏财务数字 + 精简两列主体信息）；
  2. 代表产品线与创新准入（紧凑列表直达型号、注册证、技术路线与专用标准）；
  3. 经营与研发（单张嵌入统计图，用标签切换“研发投入占比”与“主营业务结构”，不同时纵排两张大图）；
  4. 财报原文与口径说明（年报第 87 页直链、关联报告链接，并用一句平实小字说明年报境外营收与海关报关出口口径不同）。
- **技术路线页（`/technologies`）**：删掉 `01–03` 编号、红边大块以及与对比表重复的两个大型号卡片，保留“工作原理摘要（配磁共振临床场景图）→ 技术路线对比表 → 默认折叠的审评与标准原文依据”。
- **研究报告列表与正文（`/reports`、`/reports/:slug`）**：
  - 列表页改用极简页头，删掉灰色横条和原始 `STAT-xxx@<version>` 编码，保留小型写实封面缩略图（删去未用的 `supply` 变体）及 `/reports?tab=standards` 旧书签双入口。
  - 正文页保留章节号；删掉每张锁定图卡下方的大块灰色横条，将锁定版本写进图卡底注，仅在存在新版修订时显示一行“对照最新版”轻链接；保留锁版失败时的防回退错误提示，保证出版物数据不漂移。

### 3.4 市场页、8 个查询列表页与进出口贸易页

抽取统一的 35 行页头原语 `apps/web/src/components/layout/page-head.tsx`（一行 `<h1>` + 可选右侧 1 条平实链接；面包屑仅用于深层详情页），统一改造以下页面：

- **市场页（`/markets`）**：使用 `<PageHead title="品类市场" />`，删掉眉标、导语和“快捷筛选”演示按钮，首屏直接展示紧凑筛选栏、`公开采购记录` 表和已核实临床启用记录。移除内嵌统计大图和复述数字的提示框与摘要列表，改为底部一行清晰链接直达 `/statistics/STAT-MKT-MRI-PROCUREMENT`、`/trade?q=90181310`（成套装置）与 `/trade?q=90181390`（零件）。
- **产品（`/products`）、企业（`/enterprises`）、统计成果库（`/statistics`）**：统一为“简洁页名 → 单行筛选 → 表格/列表”。删掉“与 uMR 880 并排比较样板”“加载 5 家影像龙头对标样本”等演示按钮，保留真实勾选对比与 `?compare=` 能力；统计成果库列表删掉每行 5 枚～7 枚徽章与工程编码，仅留标题、单行来源与右侧数值微图。
- **5 个资料查询页（`/regulation/registrations`、`/institutions`、`/policies`、`/standards`、`/sources`）**：统一使用 `<PageHead>`，删掉 `V3 指标 xx` 眉标和长导语；删掉标准页的“误写纠偏测试：GB 9706.233-2020”按钮（手动输入或 URL 访问仍自动纠偏），仅在占位符或极轻文字里保留 2 个～3 个真实常用词提示。
- **指标目录与详情（`/system`、`/system/:seq`）**：去掉“方法论与数据字典”眉标、4 处重复总数文案、陈旧 `headlineMetric` 徽章块、详情页 `01–05` 章节编号与 `01–03` 问题编号；修复“不定期度更新”字段拼接缺陷。
- **全站检索页（`/search`）**：页顶直接挂载 `<ScopedSearchBar mode="public" />`；去掉各结果分组标题旁的凑数标签（`动态数据库`、`标准统计对象`、`权威实体与名录`），删除展开区底部与行头重复的直达链接。
- **进出口贸易页（`/trade`）**：保留全部 5 年实采数据、图表、A4 报告和双口径 CSV 导出能力；4 处全部移除 `PageVisualBanner` 与 `banner-trade.webp`，将 `<h1>`、`btn-export-trade-report`、`btn-export-trade-summary-csv` 及口径链接移入干净页头；清除 4 张图的 `图 1–4` 眉标、4 枚重复徽章、复述控件的图注、Tab 重复计数以及英文缩写泄漏（保持 `{snap.releaseId}` UUID 供 E2E 校验）。
- **数据后台（`/admin/*`）**：保持不动。

## 四、待清理的冗余文件与底层文案清单

### 4.1 可删除的死组件与冗余图片（共 10 个文件，减少约 129 KB）

- 布局组件：`hero-carousel.tsx`、`indicator-search.tsx`、`publication-footer.tsx`、`page-visual-banner.tsx`
- 静态图片：`banner-enterprises.webp`（35.5 KB）、`banner-products.webp`（12.9 KB）、`banner-trade.webp`（40.5 KB）、`banner-reports.webp`（8.5 KB）、`hero-bluebook-q3.webp`（10.6 KB）、`hero-medtech-focus.webp`（15.5 KB）
- 死代码清理：`apps/web/src/content/issue.ts` 中约 350 行零引用字段与废弃类型。

### 4.2 底层数据与公共模块清洗

- `packages/shared/src/v2-seed.ts`：修正 `std-yy-9706-233-2021` 纠偏提示的开发期泄漏文案；清理“金标准”“核验样本”“独立列示”“手术机器人关联检索”“闭环”“Top 8”“release 20bd2985”“/markets 招采明细表”。
- `packages/shared/src/statistics.ts` 和 `packages/shared/src/trade-report.ts`：将可比性枚举和 A4 报告页脚标签改为中文。
- `apps/web/src/content/system-v3.ts`：将 L1 汇总数字修正为与当前种子一致，清理“二期规划接入”“申办链路”“R&D/营收”“解析为条款级 JSON”。

## 五、分批实施与提交计划

在 `mdes-platform` 新建分支 `refactor/minimalist-publication-ui`，按 5 个独立可验证批次推进，并行派发子代理分担页面改造与文案清洗：

| 批次 | 实施范围 | 核心交付物与验证点 |
| --- | --- | --- |
| **Batch 1** | 文档合并与数据源清洗 | 合并收敛 [PRD_V2_STATISTICS.md](./PRD_V2_STATISTICS.md)；新增 [ADR-006](./decisions/ADR-006-minimalist-publication-ui.md) 与工作记录 [MDES_极简发布界面重构工作记录.md](./MDES_极简发布界面重构工作记录.md)；完成 `v2-seed.ts`、`statistics.ts`、`trade-report.ts`、`issue.ts`、`system-v3.ts` 文案清洗 |
| **Batch 2** | 公共外框、按需搜索与统计双层组件 | 删除 4 个冗余组件与 6 张未用图片；实现 `HeaderSearchDialog`（懒加载）与 `PageHead`；重构 `AppShell`、`AppHeader`、`StatisticFigure`（`embedded`/`bare`）与单栏 `/statistics/:id` |
| **Batch 3** | 研究与详情页瘦身 + 场景图 | 完成两屏 `/` 首页、精简 `/products/:slug`、4 区块 `/enterprises/:slug`、配场景图的 `/technologies`、精简 `/reports` 与 `/reports/:slug` 及去横幅去噪的 `/trade` |
| **Batch 4** | 查询列表页与检索/指标页统一 | 完成 `/markets`、`/products`、`/enterprises`、`/statistics`、5 大资料查询页、`/search`、`/system`、`/system/:seq` 与 `/__design` 统一样式与去噪 |
| **Batch 5** | 测试同步、全量门禁与截图验收 | 同步更新 4 个受影响测试文件；跑通全部单测、构建、离线包、E2E 与 WCAG 2.1 AA；完成 1440/390 浅深主题截图自查并收口工作记录 |

## 六、测试影响、工程硬规则与验收标准

### 6.1 必须严格遵守的工程约束

- **样式硬规则（`apps/web/tests/style-rules.test.ts`）**：零 `dark:` 前缀、零硬编码色值、零 Tailwind 默认色盘、零渐变、零 `rounded-md` 及以上（包括 `rounded-full`）、零 `shadow-sm..2xl`、零任意值语法（如 `max-w-[780px]`，单栏简报使用标准 `max-w-4xl`）。
- **包体积与性能**：`HeaderSearchDialog`、`write-excel-file`、`pptxgenjs` 与 `ECharts` 全部保持按需懒加载，不进入首屏入口包；保留 `AppFooter`（`contentinfo`）与 `AdminShell` 检索栏。
- **语义锚点保留**：在去除装饰编号与重构页头时，保持 `model-specs-heading`、`model-deals-heading`、`model-activations-heading`、`sec-sources`、`trade-release-meta`、`btn-export-trade-report`、`btn-export-trade-summary-csv` 及旧书签重定向完整可用。

### 6.2 需同步更新的 4 个测试文件

1. `apps/web/tests/chart-lifecycle-export.test.tsx`：Test 6 改为断言嵌入图卡具备精简契约（标题链接、图/表切换、单行来源、下载下拉、零 `data-slot="card"`），并反向断言已剥离的多余控件不再渲染。
2. `apps/web/e2e/05-refactor-alignment.spec.ts`：适配页眉搜索弹层与 `/system` 轴线检查；首页断言更新为两屏封面 + 省域统计链接与旧锚点重定向。
3. `apps/web/e2e/06-review-regressions.spec.ts`：`/products` 先通过页眉搜索图标或 `/` 打开弹层再检索；同步 `/trade` SVG 导出文本校验（保留核心数据、参考线与来源）。
4. `apps/web/e2e/08-v2-portal-acceptance.spec.ts`：完整保留 5 项核心业务验收流，同步更新 UI 入口（页眉搜索打开、`UDI-DI` 默认折叠再展开、关键词筛选机构、`stat-headline` 读数定位、勾选企业对比、单行工具条触发 `.xlsx`/`.pptx` 下载校验）。

### 6.3 自动化与视觉验收命令

```powershell
# 在 mdes-platform 仓库根目录执行
npm run tokens:check -w @mdes/web
npm test
npm run build
npm run build:demo -w @mdes/web
npm run e2e
```

全部自动化门禁通过后，使用 Playwright 截取 `/`、`/statistics/STAT-ENT-UIH-RD-RATIO`、`/products/umr-jupiter`、`/enterprises/united-imaging`、`/markets`、`/technologies`、`/trade`、`/reports` 在 `1440×900` 桌面端与 `390×844` 手机端（浅色 / 深色各一遍）的实机截图，逐页复核首屏信噪比、文案洁净度与 `390 px` 零横向溢出，最后收口落盘工作记录并输出交付总结。
