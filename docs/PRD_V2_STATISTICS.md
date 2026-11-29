# MDES 统计成果与极简发布界面产品规格（V2）

| 属性 | 内容 |
| --- | --- |
| 文档编号 | `MDES-PRD-V2-STATISTICS` |
| 文档状态 | 现行单一权威规格（2026-11-29 合并收敛） |
| 适用仓库 | `mdes-platform`（基线分支 `main` @ `41c327e`，实施分支 `refactor/minimalist-publication-ui`） |
| 合并来源 | [MDES_极简发布界面重构方案与实施计划.md](./MDES_极简发布界面重构方案与实施计划.md)（并吸收合并历史前置设计稿《MDES全站页面改造设计记录》） |
| 关联决策 | [ADR-002](./decisions/ADR-002-ui-stack.md)、[ADR-003](./decisions/ADR-003-cloudflare-d1.md)、[ADR-004](./decisions/ADR-004-trade-publication.md)、[ADR-005](./decisions/ADR-005-v2-statistics-and-entity-portal.md)、[ADR-006](./decisions/ADR-006-minimalist-publication-ui.md) |
| 实施记录 | [MDES_极简发布界面重构工作记录.md](./MDES_极简发布界面重构工作记录.md) |

## 1. 目标与边界

本文是医疗器械产业数据系统（MDES）的产品规格，统一定义统计成果和极简发布界面。系统面向国家部委、智库和行业研究人员，采用“前台看、后台管”的双壳结构。

后端已具备列式统计快照、D1 双平面存储、5 年实采海关数据和按需导出栈。前台以“内容直达、减法优先”为准绳，只呈现读者完成当前任务所需的最少信息。文案使用平实中文短句，去除装饰元素和工程黑话。

### 1.1 四类核心对象

后台继续围绕《指标体系 V3.0》（6 大一级指标簇、33 项三级指标，序号沿用 `01–38`）和 V12 工程指标（7 簇 99 项）维护原始数据。前台按研究对象组织内容，分为四个独立单位：

| 产品单位 | 核心职责 | 落地方式 |
| --- | --- | --- |
| 指标（Indicator） | 定义采集口径、计量单位和更新频率 | 保持 V3 和 V12 稳定编码，在 `/system` 与 `/system/:seq` 浏览并反查衍生统计 |
| 单项统计（Statistic） | 独立编址、版本不可变、可交互和多格式导出的原子统计成果 | 统一使用列式数据契约，支持嵌入图卡、独立页 `/statistics/:id` 和成果库 `/statistics` |
| 研究实体（Entity） | 型号、注册证、企业、机构、政策、标准、来源、采购和技术路线 | 按对象类型独立建页和编址，通过 `entity_relation` 建立双向来源关联 |
| 研究报告（Report） | 按期出版的季报和专题报告，包含章节判断和图表引用 | 在 `/reports/:slug` 呈现，出版时锁定各章引用的统计版本，后续修订不改变已发表数字 |

### 1.2 非目标与工程护栏

- 前端沿用 React 19、Vite、TypeScript、Tailwind v4、shadcn/ui（ITEI 换皮）、React Router 7、TanStack Query、TanStack Table v9 和 ECharts 6。后端沿用 Hono on Workers 和 Cloudflare D1。不引入第二套图表库或重型组件框架。
- 不改动 `/admin/*` 数据治理后台和 `AdminShell` 的管理检索栏，保留页脚 `AppFooter`（`role="contentinfo"`）。
- 在获取带合法审图号的中国省级 GeoJSON 之前，不上线中国地图底图，区域分布默认用横向条形图。
- 公开阅读免登录，数据后台访问控制继续由网关侧处理。
- 本轮不开发无向量库支撑的聊天抽屉、动态排名播放和外部 `iframe` 嵌入。
- 原始资料未覆盖的统计项不展示虚构数字，在对应图或表旁标明覆盖范围和缺口。

## 2. 导航架构、路由与旧书签重定向

### 2.1 公共外框与导航结构

桌面端主导航包含 7 项研究入口：产业总览（`/`）、市场（`/markets`）、技术（`/technologies`）、产品（`/products`）、企业（`/enterprises`）、进出口贸易（`/trade`）和研究报告（`/reports`）。页眉“资料查询”下拉菜单收纳 7 项入口：统计成果库（`/statistics`）、注册与准入（`/regulation/registrations`）、机构名录（`/institutions`）、产业政策（`/policies`）、技术标准（`/standards`）、官方来源（`/sources`）和指标与口径（`/system`）。

页眉右侧保留“数据后台”、紧凑“搜索”图标按钮和主题切换按钮。全站移除 `PublicationFooter` 三栏声明块和非检索页常驻 `ScopedSearchBar`。用户点击搜索图标或按 `/` 快捷键时，按需动态加载 `HeaderSearchDialog`。仅 `/search` 页顶直接展平完整搜索栏。全站底部只保留单行细页脚 `AppFooter`。

移动端底栏固定 5 项：总览、市场、产品、贸易和全部。“全部”打开包含全部 14 项研究和资料入口的无障碍抽屉。

### 2.2 前台路由总表

| 路由 | 页面名称 | 核心用途 |
| --- | --- | --- |
| `/` | 产业总览 | 极简两屏智库封面，展示本期判断、核心统计图和重点专题目录 |
| `/markets` | 品类市场 | 按品类、地区和期间查公开采购记录与已核实临床启用记录 |
| `/technologies` | 技术路线 | 展示工作原理、技术路线对比表和默认折叠的审评与标准依据 |
| `/products` | 产品型号目录 | 检索型号，支持勾选同品类两个型号发起并排比较 |
| `/products/:slug` | 产品型号档案 | 展示核心参数、组成、关联证书、采购记录和实际应用 |
| `/enterprises` | 企业名录 | 按板块、资质、地区和关键词筛选，支持勾选 2 家～5 家横向对比 |
| `/enterprises/:slug` | 企业档案 | 4 个无编号区块呈现基本信息、产品线、研发经营和财报原文 |
| `/trade` | 进出口贸易 | 5 年海关实采规模、结构集中度、明细表、A4 报告和双口径 CSV 导出 |
| `/reports` | 研究报告目录 | 按期浏览 MDES 季报和专题报告，兼容旧标准与年报双入口 |
| `/reports/:slug` | 研究报告正文 | 按章节呈现判断、锁定版本的统计图和原文引用 |
| `/statistics` | 统计成果库 | 检索和筛选全部已发布单项统计，附数值微图 |
| `/statistics/:id` | 单项统计详情页 | 单栏居中简报，支持交互配置、版本回溯、多格式下载和引文复制 |
| `/regulation/registrations` | 注册与准入 | 查注册证、备案、审评事件和审查指导原则 |
| `/institutions` | 机构名录 | 按检验检测、临床试验、研发与临床研究，以及地区和专业查询 |
| `/policies` | 产业政策 | 按主题、地区、发布机关和文号查政策文件与实施批次 |
| `/standards` | 技术标准 | 按标准编号和领域查现行版次，支持旧误写编号自动纠偏 |
| `/sources` | 官方来源 | 查药监年报、医保公报和海关平台等正式出版物 |
| `/system`、`/system/:seq` | 指标与口径 | 保留 V3 目录序号 `01–38`，展示定义、单位、频率和衍生统计 |
| `/search` | 全站检索 | 跨统计成果、目录实体和实时入库观测记录分组检索 |
| `/admin/*` | 数据治理后台 | 保持现有导入、批次和观测值核查功能不变 |

### 2.3 旧链接与锚点重定向矩阵

旧书签和旧搜索索引通过 React Router 7 `loader` 与锚点监听同步落位，保留仍有业务意义的关键词、地区、期间和筛选条件。

| 旧链接或行为 | 目标地址与处理规则 |
| --- | --- |
| `/products?channel=reg`、`innov`、`priority` | 带原 `q` 跳转 `/regulation/registrations` 对应通道；`channel=udi` 留在 `/products` 规格与标识视图；`all` 或无参数进产品目录 |
| `/products?q=第三类首次注册`、`#fig-products-trend`、`#fig-products-tracks` | 分别跳转首次注册趋势或有效证存量统计页；`?channel=innov#fig-products-tracks` 按存量图口径打开；`#product-explorer-heading` 按对象进入型号或准入结果 |
| `/enterprises?group=ashare&province=上海` | 原地址保留企业筛选，兼容 `champion`、`ashare`、`hk` 和关键词 |
| `/enterprises#institutions-directory` 与旧机构条目 | 跳转 `/institutions` 或直接打开对应机构记录 |
| `/#fig-overview-provinces`、`#fig-enterprises-provinces` | 跳转 `/statistics/STAT-REG-PROVINCE-STOCK`（保留统计期） |
| `#fig-enterprises-density` | 跳转 `/statistics/STAT-REG-DENSITY-PER100`（保留统计期） |
| `/topics/products/:slug`、`/topics/enterprises/:slug` | 分别重定向至对应品类市场或 `/enterprises/:slug` |
| `/reports?tab=briefings`、`policies`、`guidelines` | 分别跳转 `/reports`、`/policies` 和 `/regulation/registrations`（保留 `q`） |
| `/reports?tab=standards` | 已知标准编号进入核验版次，已知年报进入官方来源详情；无明确对象时在原页给出“官方年报”和“技术标准”双入口 |
| `/search?q=<q>&scope=<scope>&item=<item>` | 已知旧 ID（前缀 `rep-brf`、`rep-pol`、`rep-gd`、`rep-std`、`rep-ann`，如 `rep-ann-28`）直达目标条目；其余按旧范围覆盖对象分组返回 |
| `/trade` 与旧贸易深链 | 原样打开，保留 `tab`、`q`、`period`、`flow` 和锚点，同时兼容带点与无点 8 位税号（如 `9018.1310` 与 `90181310`） |

## 3. 极简发布界面、文案与配图规范

### 3.1 界面减法规则

前台页面按用途保留文字和控件，删除不承担信息或操作职责的元素：

- 编号：只保留研究报告正文章节号、V3 指标目录序号（`01–38`）和正文引用图号。删除首页、型号、企业、技术路线和统计使用限制页的分节编号（如 `一/二/三`、`01–08`、`红线 1`）。
- 标签徽章：只用于必须一眼区分的关键警示或状态，例如标准纠偏、历史版本提示和 70% 高集中度预警。单行或单条记录控制在 0 个～1 个，分类、版本和期次改用浅灰文字加中圆点分隔（例如 `2026 年第 3 期 · 2026-11-15`）。
- 内部标识退后：`STAT-xxx`、版本号和 `content_hash` 退出首页、列表页和嵌入图卡，仅保留在单项统计详情页底部的“口径、限制与来源”区，以及引文和导出文件中。
- 页头与提示：所有查询列表页复用统一的轻量页头组件 `PageHead`（单行 `<h1>` 加可选右侧 1 条平实链接）。删除各页眉标、自我介绍导语、灰色分流横条、表格上方重复小标题、演示按钮和复述控件用途的提示句。

### 3.2 中文文案替换标准

前台界面、种子数据和导出文档一律使用平实中文，清除口号式行业黑话、开发期内部说明和多余英文缩写：

| 原写法 | 统一改为 |
| --- | --- |
| `Copy for AI` / `Copy for AI（含口径红线）` | `复制供 AI 使用` |
| `4-Sheet Excel` / `导出 4-Sheet 标准统计底稿 (.xlsx)` | `Excel 多表底稿（.xlsx）` |
| `高清 PNG (2x)` | `高清图片（PNG）` |
| `R&D 18.99%` / `R&D/营收` | `研发占比 18.99%` / `研发投入占比` |
| `磁共振成像 (mri)` / `手术机器人 (surgical-robot)` | `磁共振成像` / `手术机器人` |
| `Top 8` / `Top 10` | `前 8` / `前 10` |
| `HS8` / `USD` / `releaseId` | `8 位海关税号` / `美元` / `发布版本` |
| `原前端静态示例误写为` 等开发期说明 | 平实权威纠偏表述，保留旧词 `GB 9706.233-2020` 匹配能力 |
| `不定期度更新` 等字段拼接错误 | 修正更新频率展示逻辑，避免重复“度”字 |

### 3.3 配图与视觉素材原则

按读者任务决定是否配图，不放置纯装饰性横幅：

- 产业总览用统计图支撑本期判断，不放自动轮播图。
- 市场、注册、标准、机构和贸易等查询页把首屏留给筛选、图表和结果，删除 `PageVisualBanner` 和横幅背景图。
- 具体型号只采用厂商或医院公开、可核实的实物照片。缺少可核实照片时（如 `uMR Jupiter`），首屏直接展示场强、系统组成和审评依据，不使用占位图或虚构设备图。
- 磁共振技术专题配一张与 ITEI 浅蓝灰风格协调的无文字写实场景图（`scene-mri-clinical.webp`，文件控制在 35 KB 以内），说明设备使用环境。
- 研究报告封面使用与选题相关的写实缩略图（保留 `pub-cover-quarterly.webp` 和 `pub-cover-domestic.webp`），报告名称和期次由页面文字呈现。

## 4. 页面级布局与交互规格

### 4.1 产业总览（`/`）

首页收拢为两屏封面，桌面端和移动端使用同一份数据与链接：

1. 首屏：左侧显示纯文字期次日期、主标题“医疗器械产业运行监测报告”、一句核心判断、3 条附出处链接的短结论，以及“查看依据”和“阅读本期报告”两个按钮。右侧放置精简版嵌入式统计图（`fig-overview-class3-trend`）。
2. 二屏：无编号区块“本期重点专题与报告”，用 6 行纯文字目录直达市场、技术、产品、企业、进出口贸易、省域统计和最新一期报告，右侧附“全部统计成果”链接。
3. 移出首页的区块：删除原贸易介绍横框、6 行最新发布统计列表、底部两张省域大图和红边分母说明框。省域对比图保留在 `/statistics/STAT-REG-PROVINCE-STOCK` 和 `/statistics/STAT-REG-DENSITY-PER100`。

### 4.2 双层统计组件与单项统计页（`/statistics/:id`）

`StatisticFigure` 拆为 `embedded` 和 `bare` 两种呈现模式，消除页面与组件之间的重复标题和冗余控件：

- 嵌入图卡（`variant="embedded"`，用于首页、企业档案和研究报告）：
  - 页头：结论标题（点击进入详情页）、一行统计范围与单位、图表/数据表切换。去掉眉标、核心数徽章、版本徽章、图表设置按钮、全屏按钮和 AI 复制按钮。
  - 画布：保留 ECharts 6 三阶段实例复用和 6 类统计模板；数据表中的“数据性质”改用平实文字，取消逐行彩色徽章。
  - 页脚：单行数据来源，右侧只留“下载”下拉菜单（出版图卡 SVG、纯图 SVG、高清图片 PNG、数据 CSV、Excel 多表底稿、可编辑幻灯片 PPT、JSON 快照）和“详情”链接。
- 独立统计页（`/statistics/:id`）：
  - 取消右侧 4 列工具栏，改为单栏居中简报布局（`max-w-4xl`）。
  - 页面上半部依次为精简面包屑、单次页头（标题、范围单位、`data-testid="stat-headline"` 核心读数和一句结论）和画布上方单行工具栏。工具栏包含图表/数据表切换、期间区间、图表设置、下载下拉，以及引用与分享下拉（GB/T 7714、APA 7、公文简注、复制当前视角链接和复制供 AI 使用）。
  - 页面下半部依次为无重复标题画布 `<StatisticFigure variant="bare" />`、折叠区“口径、限制与来源”和底部 3 行～4 行相关统计。折叠区收纳定义、公式、分母、口径变更、无编号使用限制、原文页码、版本切换和统计编号。
  - 删除原 3 列摘要卡、`content_hash` 展示和重复标题。访问历史 `?v=` 参数时，顶部显示历史归档版本提示，并提供切换至最新版的链接。

### 4.3 实体详情页与研究报告

- 产品型号页（`/products/:slug`）：去掉 `01–06` 编号和导语，保留语义锚点（`model-specs-heading`、`model-deals-heading`、`model-activations-heading`、`sec-sources`）和顶部“与 uMR 880 比较”按钮。首屏直列场强、审评报告第 4 页链接和系统组成；`UDI-DI` 包装层级默认折叠；公开采购记录与实际应用严格分列。
- 企业档案页（`/enterprises/:slug`）：删除顶部锚点条、8 段编号和大块黄色警示框，合并为 4 个无编号区块。前两块是基本信息与核心财务（4 格通栏数字和两列主体信息），以及代表产品线与创新准入。第三块是经营与研发，用单张嵌入图和标签切换“研发投入占比”与“主营业务结构”。第四块是财报原文与口径说明，含年报第 87 页直链，并用一行小字注明境外营收与海关报关出口口径不同。
- 技术路线页（`/technologies`）：删除 `01–03` 编号、红边说明块和与对比表重复的大型号卡片，保留工作原理摘要（配磁共振临床场景图）、技术路线对比表和默认折叠的审评与标准原文依据。
- 研究报告列表与正文（`/reports`、`/reports/:slug`）：列表页改用极简页头，删除灰色横条和原始 `STAT-xxx@<version>` 编码，保留小型写实封面缩略图和 `/reports?tab=standards` 双入口。正文保留章节号，删除每张锁定图卡下方的灰色横条，将锁定版本写进图卡底注，仅在存在新版修订时显示“对照最新版”轻链接。锁版统计读取失败或版本不匹配时显示错误提示，不回退到未锁版种子。

### 4.4 查询列表页、检索页、指标页与进出口贸易页

- 品类市场（`/markets`）：使用 `<PageHead title="品类市场" />`，删掉眉标、导语和演示筛选按钮，首屏直接展示紧凑筛选栏、“公开采购记录”表和已核实临床启用记录。移除内嵌统计大图和复述数字的提示框，底部用一行清晰链接直达 `/statistics/STAT-MKT-MRI-PROCUREMENT`、`/trade?q=90181310`（成套装置）和 `/trade?q=90181390`（零件）。
- 产品（`/products`）、企业（`/enterprises`）和统计成果库（`/statistics`）：统一为“简洁页名 → 单行筛选 → 表格或列表”。删掉演示样板按钮，保留真实勾选对比和 `?compare=` 能力。统计成果库列表删掉每行多余徽章和内部编码，只留标题、单行来源和右侧数值微图。
- 5 个资料查询页（`/regulation/registrations`、`/institutions`、`/policies`、`/standards`、`/sources`）：统一使用 `<PageHead>`，删掉 `V3 指标 xx` 眉标和长导语。删掉标准页的演示纠偏按钮，保留手动输入或 URL 传入 `GB 9706.233-2020` 时的自动纠偏横幅。
- 指标目录与详情（`/system`、`/system/:seq`）：保留 V3 序号 `01–38` 和反向关联的已发布统计列表。删掉眉标、4 处重复总数文案、陈旧指标徽章和详情页装饰编号，修正频率拼接错误。
- 全站检索（`/search`）：页顶直接挂载 `<ScopedSearchBar mode="public" />`，删掉分组标题旁的凑数标签和展开区重复直达链接。保留 `#group-live-observations`（“实时入库观测记录”）等结构锚点。
- 进出口贸易（`/trade`）：保留全部 5 年实采数据、图表、A4 报告和双口径 CSV 导出能力。4 处全部移除 `PageVisualBanner` 和横幅图，将 `<h1>`、`btn-export-trade-report`、`btn-export-trade-summary-csv` 和口径链接移入干净页头。清除图序眉标、重复徽章、复述控件的图注、标签页重复计数和英文缩写泄漏，保留 `trade-release-meta` 中的 `{releaseId}` UUID 供核验。

## 5. 列式统计数据契约与严谨性规则

### 5.1 列式 `Statistic` 数据契约

前端图表、数据表、多格式导出、URL 状态同步和“复制供 AI 使用”共享 `packages/shared/src/statistics.ts` 定义的列式 `Statistic` 对象，不直接存储或耦合 ECharts Option JSON。相比行对象数组，列式数组将快照体积缩减 60%～75%。

```ts
export type ObsStatus = "A" | "E" | "F" | "P"; // 实际 / 估算 / 预测 / 非完整期

export type ChartTypeId =
  | "line" | "bar" | "horizontal_bar"
  | "stacked_bar" | "stacked_bar_100" | "grouped_bar"
  | "area" | "pie" | "scatter";

export type TemplateType =
  | "time_series" | "growth_rate" | "entity_ranking"
  | "grouped_comparison" | "structure_change"
  | "share_composition" | "multi_entity_benchmark";

export type MethodologyBreak = {
  effective_period: string;
  short_label: string;
  explanation: string;
  comparability: "non_comparable" | "adjusted" | "expanded_scope";
  reference_href?: string;
};

export type StatisticSeries = {
  key: string;
  label: string;
  unit: string;
  geo?: string;
  dims?: Record<string, string>;
  drill_href?: string;
  values: (number | null)[];
  status?: ObsStatus[];
  forecast_as_of?: (string | null)[];
};

export type StatisticDataset = {
  periods: string[];
  period_label?: string;
  item_drill_hrefs?: (string | null)[];
  denominators?: { label: string; unit: string; values: (number | null)[] };
  series: StatisticSeries[];
};

export type Statistic = {
  statistic_id: string;
  slug: string;
  version: string;
  content_hash: string;
  published_at: string;
  indicator_refs: { v3_seqs: string[]; v12_codes?: string[] };
  entity_refs: {
    enterprises?: string[];
    product_categories?: string[];
    product_models?: string[];
    hs_codes?: string[];
    regions?: string[];
    standards?: string[];
  };
  topic_tags: string[];
  title: string;
  subtitle: string;
  insight: string;
  summary_kpi: { headline_value: string; unit: string; period: string; delta_label?: string; sparkline?: number[] };
  template_type: TemplateType;
  dimensions: { key: string; label: string; values: string[]; filterable: boolean }[];
  dataset: StatisticDataset;
  visualization: {
    default_chart_type: ChartTypeId;
    allowed_chart_types: ChartTypeId[];
    zero_baseline: boolean;
    default_sort?: "none" | "desc" | "asc";
    default_show_labels: boolean;
    metric_modes?: { key: "absolute" | "yoy_growth" | "share_pct"; label: string; title_override: string; subtitle_override: string; unit: string }[];
    reference_lines?: { value: number; label: string; tone?: "info" | "warning" }[];
  };
  methodology: {
    definition: string;
    formula?: string;
    denominator_note?: string;
    base_period_note?: string;
    methodology_breaks: MethodologyBreak[];
    prohibited_inferences: string[];
  };
  sources: { organization: string; document_title: string; page_or_section?: string; source_published_at?: string; document_id?: string; source_url?: string }[];
  coverage: { time_span: string; geographic_scope: string; sample_scope: string; limitations?: string };
  related_statistic_ids: string[];
};
```

客户端统一调用 `projectStatisticView(stat, state)` 计算视图投影，确保图表、数据表、URL 参数（`nuqs`）和全部导出文件的数值完全一致。目录实体（10 类 `CatalogKind`）使用共享 `CatalogRecord` 契约，支持 `legacy_aliases` 旧词纠偏和结构化出处定位。

### 5.2 四项统计严谨性规则

1. **观测状态分层与历史预测冻结**：逐点用 SDMX 状态码区分实际值（`A`）、估算值（`E`）、预测值（`F`）和非完整期（`P`）。缺失值填 `null`，不用 `0` 替代。历史预测必须保留 `forecast_as_of` 时点，未用实际核算值发布新版本前不转为实际值。图中实绩用实线或实心柱，预测和非完整期用虚线与浅色区间带标明。
2. **增长率与口径联动切换**：增长率图加粗绘制 `y = 0` 基准线并写明基期。严禁使用红绿色区分正负增长，改用深蓝（`--chart-1`）与浅灰蓝（`--chart-2` / `--chart-4`）配正负号表达。切换“绝对规模”“年度同比”和“占比”时，联动刷新标题、副标题、单位和口径提示。
3. **图形白名单与序列上限**：只允许在 `allowed_chart_types` 白名单内切换图形，禁止跨语义转换。柱状图和条形图强制从零基线开始。多序列折线图最多画 5 条（按最新期取前 5），使用 5 种不同点形区分，超出序列保留在数据表并标明“未画出”。
4. **口径变更断点与使用限制**：在 `methodology_breaks` 指定期间绘制垂直虚线和说明标签；`comparability === "non_comparable"` 时不跨越断点计算同比。每项统计的 `prohibited_inferences` 在详情页、Excel 底稿和“复制供 AI 使用”中同步输出，防止将海关报关额误作国内终端销售额或企业境外营收。

## 6. D1 双平面存储与接口契约

### 6.1 双平面表结构（`0010_v2_statistics_entities.sql`）

在保留现有 `0001` 至 `0009` 迁移的基础上，通过 `apps/api/migrations/0010_v2_statistics_entities.sql` 建立双平面存储，并向后兼容扩展 `observation` 表（增加 `value_type`、`forecast_as_of` 和 `revision_id` 三列）：

- 平面一（元数据、实体目录与全文检索）：
  - `statistic_def`：保存统计列表摘要与内联 `< 1 KB` 的 `summary_kpi_json`，目录浏览不读取完整数据包。
  - `catalog_record`：统一索引型号、注册、企业、机构、政策、标准、来源、采购、技术路线和报告 10 类对象，含 `legacy_aliases_json` 支持别名和旧编号纠偏。
  - `entity_relation`：保存证书覆盖型号、制造商、适用标准和采购等关系边。
  - `search_fts`：SQLite `FTS5` 倒排表，支撑跨实体与别名优先召回。
- 平面二（列式不可变快照）：
  - `statistic_version`：以 `(statistic_id, version)` 为主键保存 `payload_json` 与 `content_hash`，单次读取恒定 `rows_read = 1`。
- 海关贸易快照复用：
  - 复用 `trade_release` 与 `trade_period_snapshot` 表，共享函数 `adaptTradeSnapshotToStatistics` 将已发布海关快照直接适配为标准 `Statistic`，不重复落表。

### 6.2 接口与离线同构

所有 REST 接口遵循统一错误体 `{ error: { code, message, params } }`，并在 `apps/web/src/demo/demo-api.ts` 提供同构内存实现，保证单文件离线包 `mdes-demo.html` 行为一致：

- `GET /api/statistics`：按关键词、主题、V3 序号、实体、预测标记和口径变更标记筛选已发布统计摘要。
- `GET /api/statistics/:id`：支持 `?v=<version>` 回查历史冻结版本。带 `?raw=1` 时直接以 `new Response(payload_json)` 原样流式返回；默认详情通道通过 SQLite `json_extract` 仅提取轻量 `related_statistic_ids` 拼装外层信封，不在 Worker 中解析完整列式 `dataset`，并输出强 `ETag`。
- `GET /api/statistics/:id/versions`：返回某项统计的全部已发布版本及时间。
- `GET /api/catalog` 与 `GET /api/catalog/:kind/:slug`：查询目录实体、关联关系边和纠偏提示。
- `GET /api/trade/overview`：支持 `?period=` 和 `?releaseId=` 按唯一索引回查历史海关快照（`rows_read = 1`）。
- `GET /api/search`：跨统计成果、目录实体和实时观测记录分组检索。

## 7. 图表生命周期、出版导出栈与标准引用

### 7.1 ECharts 6 三阶段生命周期与模板

`apps/web/src/lib/charts/chart.tsx` 保持 `echarts/core`、SVG 渲染器和 `LazyChart` 懒加载，生命周期拆为三个阶段：

1. 初始化：仅在容器挂载或主题变更时调用 `echarts.init`，挂载 `ResizeObserver`（带 `requestAnimationFrame` 和非零尺寸守卫）。
2. 增量更新：筛选、排序和图形切换在既有实例上调用 `setOption(nextOption, { replaceMerge: ["series", "xAxis", "yAxis"], lazyUpdate: true })`，保持过渡动画和缩放状态，不销毁重建实例。
3. 卸载清理：断开 `ResizeObserver`、解绑事件并调用 `dispose()`。

过渡时长控制在 120 ms～200 ms，检测到 `prefers-reduced-motion: reduce` 时关闭动画。`templates.ts` 收敛为 6 类核心构建器：`time_series`、`growth_rate`、`entity_ranking`、`grouped_comparison`、`structure_change` 和 `share_composition`，另提供多对象对标表支持产品与企业比较。

### 7.2 离屏导出与按需分包栈

图像与文档导出严格遵循“所配即所得”，同步反映当前筛选、排序、图形和单点标签显隐，且重量级导出库不进入首屏入口包：

| 导出格式 | 实现机制 | 内容与出版要求 |
| --- | --- | --- |
| 出版图卡 SVG / 纯图 SVG | 浏览器内存态离屏 ECharts SVG 实例，读取 `tokens.flat.json` 浅色常量 | 不受深色主题和数据表模式卸载影响，白底出版样式含标题、单位、来源和版本号 |
| 高清图片（PNG） | 离屏 SVG 经 Canvas 按 `2x` 分辨率光栅化 | 白底清晰输出，适用于公文和报告插图 |
| 数据 CSV（`.csv`） | 带 UTF-8 BOM 输出当前视图或完整数据 | 包含数值、单位、数据性质和预测时点列 |
| Excel 多表底稿（`.xlsx`） | 动态 `import()` 加载 `write-excel-file`（MIT，异步包约 22 KB gzip） | 生成 `Data`、`Metadata`、`Sources` 和 `Methodology` 四个工作表，含冻结首行与使用限制 |
| 可编辑幻灯片（`.pptx`） | 动态 `import()` 加载 `pptxgenjs`（MIT，独立异步包） | 套用 16:9 ITEI 母版，生成原生可编辑 OOXML 图表和内嵌数据表 |
| JSON 快照（`.json`） | 直接导出当前版本 `Statistic` 对象 | 供程序与脚本复现使用 |

### 7.3 标准引文与“复制供 AI 使用”

单项统计详情页工具栏提供一键复制三种标准引文（GB/T 7714-2015、APA 7 和公文简注），均携带版本号和 `?v=` 永久核验地址。

“复制供 AI 使用”生成结构化 Markdown，包含 9 项要素：标题与副标题、当前范围与筛选、规范数据表、关联指标编码、统计口径与公式、口径变更记录、权威来源与原文页码、发布版本与永久地址，以及使用限制条款。

## 8. 磁共振核验样板与验收标准

### 8.1 磁共振已核验事实清单

| 核验事实 | 页面落点与核对出处 |
| --- | --- |
| 联影 `uMR Jupiter` 采用 5 T 超导磁体，器审受理号 `CQZ2200057`；对比型号 `uMR 880` 为 3 T | 技术页与 `/products/umr-jupiter`，定位器审中心技术审评报告第 4 页 |
| `国械注准20223061141` 对应上海联影磁共振成像系统，一证覆盖 `uMR Jupiter` 和 `uMR 880` | `/regulation/registrations` 与 `/products/umr-jupiter` 双向可达，受理号单列 |
| 西安交通大学第二附属医院 2024 年 12 月 13 日公告，项目 `WXZB(2024)-016` 成交 1 套，4,980 万元 | 型号页采购记录与 `/markets` 共享，附采购人成交公告链接 |
| 深圳市龙华区中心医院 2024 年 8 月 10 日正式启用 `uMR Jupiter`（8 月 15 日公告） | 型号页实际应用区，与西安采购记录分列 |
| 联影医疗 2025 年研发投入占营业收入比例为 18.99%，2024 年为 21.95%（同比下降 2.96 个百分点） | `/enterprises/united-imaging` 与 `/statistics/STAT-ENT-UIH-RD-RATIO`，定位 2025 年年报正文第 87 页 |
| 磁共振安全专用标准为强制性行业标准 `YY 9706.233-2021`（2023 年 5 月 1 日实施，代替 `YY 0319-2008`） | `/standards` 搜 `GB 9706.233-2020` 自动纠偏并指向全国标准信息公共服务平台 |
| 8 位海关税号 `90181310`（成套装置）与 `90181390`（零件）2024 年对账进口额分别为 263,110,996 美元和 312,475,459 美元 | `/markets` 底部直达 `/trade?q=90181310` 和 `/trade?q=90181390` |

### 8.2 五项核心业务验收流

| 编号 | 验收任务 | 操作路径 | 可观察的通过结果 |
| --- | --- | --- | --- |
| 1 | 按型号查采购与对比 | 通过页眉搜索图标或 `/` 打开弹层搜 `uMR Jupiter` → 型号页 → 点击“与 uMR 880 比较”；再在 `/markets` 筛选陕西和 2024 年 | 两处命中同一项目 `WXZB(2024)-016`（1 套、4,980 万元），深圳启用记录另列在实际应用区，双型号参数并排对照 5 T 与 3 T |
| 2 | 按证号查型号与 UDI 展开 | 在 `/regulation/registrations` 搜 `国械注准20223061141` → 进入 `uMR Jupiter` → 展开默认折叠的 `UDI-DI` 包装层级并打开审评报告第 4 页 | 证书计 1 条且单列受理号 `CQZ2200057`，`/products?cert=国械注准20223061141` 计 2 个型号，包装标识展开可见 2 条记录 |
| 3 | 按专业找检测机构 | 资料查询 → `/institutions` → 检验检测 → 筛选湖北和医用超声设备 | 命中武汉“湖北省医疗器械质量监督检验研究院”，展示监督检验职责和湖北省药监局公开链接 |
| 4 | 报告锁版与标准纠偏 | 从研究报告打开锁定统计 `STAT-ENT-UIH-RD-RATIO?v=2026.06.1`，发布隔离新版本后重开原报告；另在 `/standards` 查 `GB 9706.233-2020` | 新版独立更新，原报告和锁版链接仍锁定 18.99% 并提示历史版本；标准旧词自动纠偏到 `YY 9706.233-2021` |
| 5 | 贸易查询导出、旧书签与多格式下载 | 从 `/trade` 切图/表并导出 SVG、CSV 和 A4 报告；抽查旧书签；在单栏 `/statistics/:id` 切图复制状态链接并下载 `.xlsx` 与 `.pptx` | `/trade` 与跨页深链视图一致且保留 `{releaseId}` UUID；旧书签精准落位；复制链接复现视图，`.xlsx` 含 4 表、`.pptx` 含原生图表 |

### 8.3 工程质量与无障碍验收门禁

每次合并前按序执行以下自动化检查，并在 `1440×900` 桌面端和 `390×844` 手机端的浅色、深色主题下人工核验核心页面截图：

```powershell
# 在 mdes-platform 仓库根目录执行
npm run tokens:check -w @mdes/web
npm test
npm run build
npm run build:demo -w @mdes/web
npm run e2e
```

所有变更须同时满足五项硬性指标：

1. 样式合规：`apps/web/tests/style-rules.test.ts` 零违规（零 `dark:` 前缀、零硬编码色值、零 Tailwind 默认色盘、零渐变、零 `rounded-md` 及以上含 `rounded-full`、零 `shadow-sm` 至 `shadow-2xl`、零任意值语法）。
2. 首屏包体：`HeaderSearchDialog`、`ECharts`、`write-excel-file` 和 `pptxgenjs` 均为独立异步分包，不进入首屏入口 JS。
3. 查询性能：Miniflare D1 验证 `statistic_version` 和 `trade_period_snapshot` 历史快照读取恒定 `rows_read = 1`。
4. 无障碍与窄屏适配：全部公开路由在桌面和手机的浅深主题下通过 `@axe-core/playwright` WCAG 2.1 AA 零违规检查，手机 `390 px` 视口横向无溢出（`scrollWidth <= 390`）。
5. 文案洁净度：共享种子、导出模板与页面文案不含口号黑话、开发期内部说明和多余英文缩写，且核心核验事实完整保留。
