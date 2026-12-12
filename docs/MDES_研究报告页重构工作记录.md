# MDES 研究报告目录页重构工作记录

> **分支**：`refactor/reports-page-redesign`（基于 `main` / `b78fc0c`）  
> **日期**：`2026-12-12`  
> **范围**：`/reports` 研究报告目录页视觉架构、封面视觉素材、多维筛选体系、章节目录精简化，以及 `/reports/:slug` 详情页章节深链自动定位修复。

---

## 一、第一性原理问题诊断

基于重设计前 `/reports` 线上实景截图与源码审计，旧版报告页的核心缺陷不是局部样式微调能解决的，而是信息层级错配导致的系统性视觉与交互失衡：

1. **单块过载与留白失衡**：首屏 7:5 卡片将「元信息行 + 200 字高密度数字墙 + 5 章长标题 + 5 × 2 行数字摘录 + 主按钮」全部压缩在同一个边框块内。右侧 5 栏章节摘要撑高容器超过 600px，反而在左侧摘要与按钮之间撕裂出大片刺眼空白区。
2. **缺少真实视觉锚点**：首屏纯文字无图；下方「全部报告」列表仅以 128×64 的色块贴纸加叠字充当封面，缺乏国家智库旗舰出版物的视觉份量。
3. **冗余页内跳转与噪声元信息**：页头 `<PageHead>` 右侧额外挂载「统计成果库」跳转，与顶栏一级导航重复；首屏顶部 `2025 年度注册报告 · 2026-12-11 · 覆盖 2021–2025 年（核心截面 2025 全年）` 小字与主标题、正文高度复述，增加阅读噪声。
4. **章节导航过于啰嗦且跳转失效**：右侧「本期章节」完整展示 30 字学术长标题并附加 2 行截断数字段，失去快速目录定位价值；此外源码审计发现 `ReportDetailPage` 未监听 `location.hash` 或查询参数，导致从目录点击章节锚点后无法自动滚至对应章节（在离线 `HashRouter` 模式下更完全失效）。
5. **缺失目录检索与筛选**：面对未来多年度、多专题报告扩充，页面仅有静态列表，无法按专题、年度或关键词直达目标报告。

---

## 二、重构方案与关键决策

### 1. 版式解耦：画册式 5:7 首屏 + 独立精简章节条
- **页头去冗余**：`<PageHead title="研究报告" />`，彻底移除页头右侧「统计成果库」冗余跳转。
- **首屏焦点发布（5:7 视觉与叙事分栏）**：
  - **左侧 5 列**：满幅无叠字写实封面图（Imagen 生成的现代高场强磁共振洁净研发实验室实景），彻底消除左侧空白空洞，零额外文字叠加。
  - **右侧 7 列**：仅保留「最新一期」标识 + 标题 `2025医疗器械注册报告`（彻底移除 `2025 年度注册报告 · 2026-12-11 · 覆盖…` 冗余小字）；将 200 字数字墙拆解为「2 行精炼定性导语 + 3 项核心指标横条（`41268 项` 全国首次准入 / `94.02%` 国产首次占比 / `76 个` 创新器械获批）」与主按钮「阅读完整报告 →」。
- **独立「本期章节」导航带**：移出右侧窄栏，独立承接于焦点发布区底部的浅灰细线横带，桌面端 5 列横向排布；**彻底删除 2 行啰嗦 `judgment` 摘要**，仅保留「章节号 + 8–10 字精简议题词」（完整学术标题保留在原生 `title` 提示中），点击直达 `/reports/:slug?ch=N#ch-N`。

### 2. Imagen 写实封面素材与性能控制
通过并行的图像生成 Subagent 产出两幅无文字、无 Logo、冷白与深海军蓝调性统一的 4:3 写实摄影封面，并使用 Pillow 转换为轻量 WebP 存入 `apps/web/src/assets/visuals/`（静态 ES import，兼容标准构建与离线 `demo` 单文件内联）：

| 报告 | 资源路径 | 输出分辨率 | 文件体积 | 视觉主题 |
| :--- | :--- | :---: | :---: | :--- |
| 《2025医疗器械注册报告》 | `apps/web/src/assets/visuals/report-cover-2025-registration.webp` | `960 × 720` | `34.7 KB` | 高场强磁共振成像设备与洁净研发实验室实景 |
| 《2025医疗器械进出口分析报告》 | `apps/web/src/assets/visuals/report-cover-2025-trade.webp` | `960 × 720` | `76.1 KB` | 晨光深水集装箱港区与现代航空货运枢纽实景 |

同步升级 `ReportCoverThumb` 底图引用，并在「全部报告」区改为 **双列响应式写实封面卡片（`md:grid-cols-2`）**，卡片仅呈现「专题标签 + 年份 + 标题 + 2 行精炼简介 + 章节数 + 阅读入口」。

### 3. 「全部报告」三维筛选体系（第一性原理设计）
结合报告目录真实数据结构（`CatalogRecord`）与用户寻文习惯，采用与 `/statistics` 完全一致的浅灰单行筛选带，纯客户端 `useMemo` 毫秒级过滤并双向同步 URL 参数（`?topic=...&year=...&q=...`），零额外接口开销：
1. **专题领域（分段按钮组 + 实时计数）**：动态从报告集合派生（当前为「全部专题 2」「注册准入 1」「进出口贸易 1」，后续入库「政策监管」「产业链专题」自动扩展）。
2. **报告年度（轻量下拉选择器）**：自动提取 `period` 4 位年份并降序排列，兼顾单年度克制与多年度演进。
3. **关键词检索（IME 中文合成防抖保护）**：覆盖报告标题、专题、标签、核心结论及全部章节标题（例如搜索「脑机接口」「贸易顺差」「磁共振」均可精准命中）。
4. **命中反馈与空态**：实时显示 `命中 M / 共 N 期`，筛选激活时出现「重置」按钮，零命中时展示 ITEI `EmptyState` 与一键清除筛选。

### 4. 自主发现并修复的工程缺陷：详情页章节深链定位
- **问题**：目录页章节链接指向 `#ch-N`，但 `ReportDetailPage` 在异步加载 `record` 后未处理锚点滚动，且 `HashRouter` 离线模式无法原生解析双 `#`。
- **修复**：在 `apps/web/src/pages/report-detail/index.tsx` 新增 `useEffect`，当 `record` 就绪时解析 `?ch=N` 与 `#ch-N`（及 `#report-references` / `#ref-N`），通过 `requestAnimationFrame` 调用 `scrollToElement` 精准滚动定位。

---

## 三、变更清单与验证结果

### 1. 代码与资产变更
- 新增：`apps/web/src/assets/visuals/report-cover-2025-registration.webp`
- 新增：`apps/web/src/assets/visuals/report-cover-2025-trade.webp`
- 新增：`apps/web/src/pages/reports/report-catalog-meta.ts`（封面映射、精炼导语、核心指标、精简章节名、专题/年度解析与搜索索引构造）
- 修改：`apps/web/src/pages/reports/index.tsx`（重构目录页版式与三维筛选）
- 修改：`apps/web/src/components/layout/report-cover-thumb.tsx`（切换至新版写实 WebP 底图）
- 修改：`apps/web/src/pages/report-detail/index.tsx`（补齐 `?ch=N` / `#ch-N` 章节自动滚动定位）
- 修改：`apps/web/tests/flagship-reports-editorial.test.tsx`（更新目录页契约，新增专题筛选、关键词命中与空态断言）
- 新增：`docs/MDES_研究报告页重构工作记录.md`（本文档）

### 2. 自动化测试与构建验证
- **样式硬规则（`tests/style-rules.test.ts`）**：`13/13` 全部通过（严守 ITEI 语义 Token、直角体系、零渐变、零任意值、Tabler 图标规范）。
- **全量单元测试（`apps/web` `npm test`）**：`27` 个测试文件、`191` 条用例 **100% 通过**。
- **类型检查与生产构建（`npm run build`）**：`tsc --noEmit && vite build` 零错误通过。
- **Chrome DevTools 实景核验**：在 `http://127.0.0.1:5173/reports` 完成整页截图与 DOM 无障碍快照核验，实测「进出口贸易」专题筛选 URL 同步、计数变更（`命中 1 / 共 2 期`）及「重置」恢复正常。

---

## 四、分批 Git 提交记录（`refactor/reports-page-redesign`）

| 批次 | Commit | 说明 |
| :---: | :--- | :--- |
| **Batch 1** | `db09832` | `assets(reports): 新增 Imagen 生成的 2025 双旗舰报告写实封面图并优化为 WebP` |
| **Batch 2** | `a86ea0c` | `feat(reports): 重构研究报告目录页版式、精简章节索引、移除冗余跳转并新增多维筛选` |
| **Batch 3** | `4cc7726` | `fix(report-detail): 修复从报告目录跳转章节锚点（?ch=N / #ch-N）的自动滚动定位` |
| **Batch 4** | `1db1b18` | `test(reports): 更新报告目录与筛选单测契约并落盘重构工作记录` |

---

## 五、二轮复盘：去「AI SaaS 卡片味」与多路权威调研结论（V2 重构前）

在首轮提交视觉检视后，用户基于《医疗器械产业数据平台（2026 年 12 月）》系统总结及 `/statistics` 统计成果库标杆实景，明确否决首轮的卡片化方案，指出三大核心病灶（首屏右侧 KPI 块「SaaS 味」、5 格白底章节盒「SaaS 味」、双列博客风报告卡片「让人作呕的排版」），并要求：**彻底去卡片化**、派出多路 Subagent 调研国内外权威机构 Best Practices、在「全部报告」区新增多种展示方式（至少包含图文展示与 `/statistics` 同款三线表样式），更新文档后再通过 `/grill-me` 逐项对齐方案。

### 1. 结合系统定位与内部设计范式的病灶根因审计（Subagent 1）

对照《医疗器械产业数据平台（修订稿 V2）》与内部规范 [`docs/MDES_智库部委工作台设计范式.md`](./MDES_智库部委工作台设计范式.md)、[`ADR-006`](./decisions/ADR-006-minimalist-publication-ui.md) 及 `/statistics` 源码，首轮重构偏离平台气质的根因如下：

1. **脱离全站「通栏色带交替」骨架**：首轮将整页锁在单一 `max-w-content` 居中留白容器内，导致筛选带悬浮断腰，丧失 `/statistics`、`/trade`、`/regulation/registrations` 的「白底单行刊头（`bg-surface`）→ 浅灰通栏工具带（`bg-surface-sunken`）→ 白底通栏内容区（`bg-surface`）」公报节奏。
2. **踩中《设计范式》明令禁止的「反 AI Slop」红线**：
   - 首屏右侧 3 列 `<dl>`「小字 label + 大号蓝字」直接属于被禁的断言式 SaaS KPI 瓦片；
   - 首屏与卡片中反复挂载圆点胶囊 `<Tag>`（「最新一期」「注册准入」），违背 ADR-006「单条记录 0–1 个，非关键警示不挂 Tag」原则；
   - 首屏大框内再嵌套 5 张带边框白底章节小卡片，形成典型的「卡片套卡片」；
   - 「全部报告」双列大图卡片 + 截断摘要 + 底部分割线脚栏，本质是互联网博客/SaaS 模板，信息密度与严肃智库研究库严重错配。
3. **局部交互与文案未对齐站内规范**：
   - 出现禁止的搜索腔文案 `命中 X / 共 Y 期`（全站统一为 **`共 X 期`**）；
   - 首屏使用 40px 厚重实心大按钮 `Button variant="primary"`，而主阅读页应克制采用 L1 `h-8` 或纯文字链接 `TextLink`；
   - 视图切换器应 100% 复用平台已有连体 Segmented 控件原语（见 `enterprise-pool-renderer.tsx` 与 `statista-figure.tsx`：`inline-flex overflow-hidden rounded-sm border border-border-strong bg-surface`，按钮间 `border-l`，激活态 `bg-brand-navy text-on-brand`），杜绝另起炉灶。
4. **`/statistics` 三线表精确复用基准**：
   - `<table>`：`w-full border-collapse border-t-2 border-t-brand-navy border-b border-border-strong body-sm`（顶 `2px` 深蓝粗线、底 `1px` `border-strong`、零外框、零竖线、零斑马纹）；
   - `<thead><tr>`：`border-b border-border bg-surface-sunken caption font-bold text-brand-navy`；
   - `<tbody>`：`divide-y divide-border`，行悬停 `transition-colors duration-150 hover:bg-info-bg`；
   - 数字列统一无千分位 + `tabular-nums` + 右对齐（表头与数据同对齐）。

### 2. 国内外顶级智库与国际组织出版物门户 Best Practices（Subagent 2）

横向调研 **IMF Publications（WEO / eLibrary）、OECD Publications、World Bank OKR、BIS（国际清算银行）、WHO Publications、Brookings、RAND、PIIE、Pew Research、Financial Times（Origami）、The Economist、Nature（Springer Nature Elements）、中国信通院（CAICT）、国家统计局、国家药监局（NMPA）** 后，提炼出 5 条高度一致的「印刷出版物编目（Broadsheet & Monograph）」法则：

1. **去卡片化的五维秩序**：彻底取消灰底堆白卡片与四周边框盒；以 **两级印刷横线**（`2px` 深蓝黑一级宏观断代线 + `1px` 淡灰二级编目行线）+ **严格左对齐垂直基线** + **组内紧凑、组间宏阔（48–64px）的留白阶梯** + **大跨度字号字重落差** + **全页彩色面积 ≤ 5% 的墨纸色相** 建立权威感。
2. **旗舰报告首屏无卡片排印**：直接铺在白底画布上，顶部一条 `2px` 机构深蓝线封顶，左上角纯文字眉标（零胶囊底色）；左栏放置无圆角、无浮夸阴影的出版物视觉锚点（国际组织与 CAICT 普遍偏好 **3:4 / A4 竖版书封**，新闻专题则用 **4:3 横版编辑摄影**），右栏依次排布大标题、横线分隔的编目元数据、无边框公报导读句及克制行动链接。
3. **「本期章节」出版级目录**：严禁做成 5 个白底方盒。国际标杆（OECD / BIS / Economist Special Report）统一采用 **无底色印刷横线目录**——**双栏紧凑目录（左 3 右 2）**或单栏横线索引，每行以等宽章节号（`第一章` / `01`）+ 精简标题 + 底部 `1px` 细线收束，Hover 仅文字变深蓝与微下划线，无上浮无框线。
4. **核心定量数据去 Dashboard 化**：不放 3–4 格 SaaS KPI 瓦片。优先采用 **公报叙事句内嵌加粗数字**（完全契合国家统计局公报与 MDES `/trade`、`/regulation/registrations`），或极克制的 **上下 `1px` 细线无底色编目指标带**，彻底消除监控看板感。
5. **反 AI SaaS 味一票否决清单**：拒绝圆角阴影卡片盒、拒绝胶囊 Pill 徽章、拒绝带背景的 KPI 块、拒绝框式章节九宫格、拒绝渐变/毛玻璃、拒绝装饰性线框小图标泛滥、拒绝 `hover:-translate-y` 跳动与社交计数（阅读量/点赞）。

### 3. 「全部报告」多视图归档与信息架构方案（Subagent 3）

结合 **NN/g 多视图交互指南、Hick's Law、GOV.UK Finder、Swiss Editorial Ledger、Edward Tufte `booktabs` 与 WCAG 1.4.13**，形成面向当前 2 期 → 未来 30 期演进的多视图档案架构：

1. **视图模式数量与去卡片化图文范式**：
   - 推荐 **2 种完全正交的视图模式**（通过原生连体 Segmented Switch `图文编目 | 三线表` 一键切换，URL 同步 `?view=table` 并持久化本地偏好，切换视图不重置筛选、用 `replaceState` 避免污染返回栈）：
     - **视图一 · 学术三线表（对齐 `/statistics` 统计成果库）**：0 外框、0 竖线、0 斑马纹，列结构建议为 `报告名称 | 专题领域 | 统计年度 | 核心截面数据 | 章节 / 发布日期`，兼顾高密度扫码比对与站内肌肉记忆。
     - **视图二 · 去卡片化图文编目流（Editorial Index，替代原 SaaS 双列卡片）**：借鉴 FT / NYT / USWDS Collection，采用 **12 栏满宽横排条目流 + 上下 `1px` 细线分隔**（无外框、无底色、无页脚分割线）：左栏直角无框写实封面（约 220–260px）、中栏纯文字眉标 + 主标题 + 精炼提要 + 章节数、右栏核心截面数据（`tabular-nums`）与纯文字 `阅读报告 →`。在当前仅 2 期报告时饱满稳重，彻底杜绝多列网格的“空店效应”和“博客卡片感”。（若用户明确需要保留精简无框双列图集作为备选，可在 `/grill-me` 中确认取舍。）
2. **三线表渐进披露对比（行内展开目录 vs 悬停预览浮窗）**：
   - **行内展开目录（Inline Expandable Row）**：点击行首 `▸` 在行下方展开无框缩进抽屉，展示小幅封面缩略图 + 精炼摘要 + 可直接点击跳转锚点的完整章节清单；原生支持键盘与触屏，符合 WCAG 1.4.13，且沉稳如年鉴折页；
   - **悬停预览浮窗（复用 `/statistics` `HoverCard` 机制）**：鼠标停在标题 120ms 浮出预览封面与章节目录，与 `/statistics` 肌肉记忆一致，但触屏不友好且略增浮层感。两者优劣交由 `/grill-me` 拍板。
3. **默认视图与跨期演进（N=2 → N=6 → N=30）**：
   - 当全库 N=2–8 期时，三线表总高不足 180px，默认推荐展示 **去卡片化图文编目流**（或视顶部是否保留旗舰推荐区而定：若顶部已有旗舰展示，下方全库也可直接默认 **三线表** 形成「上精读、下检索」的强烈层次反差）；
   - 当未来扩充至 N ≥ 12–30 期，学术三线表成为高频比对主力，且双视图无需重构即可平滑承载。

### 4. `/grill-me` 与本地 HTML 预览最终拍板结果（已落地）

通过本地单文件三方案交互预览（仓库外 [`docs/reports-redesign-preview.html`](../../docs/reports-redesign-preview.html)）实机对比后，用户最终锁定 **方案二（国际组织专著风 + `/statistics` 同款三线表）** 并明确以下 6 项定稿细则，已 100% 落地至生产代码：

1. **整页通栏交替骨架**：对齐 `/statistics`、`/trade`、` /regulation/registrations`，采用「白底单行刊头（`研究报告 | 依托平台核验数据与专题调研编制的医疗器械产业深度研究报告`，无底线）→ 白底通栏旗舰展台 → 浅灰通栏筛选与视图切换带 → 白底通栏全部报告」。
2. **旗舰专著书封精简与单行题名**：`ReportMonographCover` 上半部保留 Imagen 写实摄影，下半部深蓝压印区**删除** `ITEI 年度旗舰报告 · 2025` 冗余眉标，书名（`2025医疗器械注册报告` / `2025医疗器械进出口分析报告`）与机构落款（`机械工业仪器仪表综合技术经济研究所`）均严格单行展示、不拆行不截断；**`阅读完整报告 →` 移至左侧书封正下方**。
3. **首屏右栏去眉标 + 目录缩减视觉面积**：**删除** `最新一期 · 注册准入` 小字，主标题顶边与书封齐平；下方承接精炼导语 + 单行横排细线指标条（零 KPI 卡片）；「本期章节」改为**紧凑双栏印刷目录**（5 章收拢为 3 紧凑行，彻底消灭宽屏留白拉伸，与左侧书封整体等高齐平）。
4. **全面回归部委与智库平实中文**：删除「核心截面数据」「章节体量」「无框图集」及搜索腔「命中」，三线表表头 100% 对齐 `/statistics`（**`报告名称 | 所属领域 | 主要数据 | 章节 | 发布日期`**），计数统一为 **`共 N 期`**，视图切换器使用原生连体 Segmented 控件 **`表格` | `封面`**（URL 同步 `?view=cover`）。
5. **`/statistics` 同款三线表 + 悬停预览浮窗**：默认渲染无外框、无竖线、无斑马纹的学术三线表；新增 [`report-hover-preview-card.tsx`](../apps/web/src/pages/reports/report-hover-preview-card.tsx) 复刻 `/statistics` 悬停预览状态机（120ms 防误触开启 / 350ms 移出宽限 / 移入驻留 / `Esc` 与滚动关闭），悬停标题即可速览封面、导读与 5 章直达入口。
6. **「封面」视图极简专著书架（≤ 2 档字体）**：彻底根治旧图文视图“塞得太满、字体混乱不统一”问题，复用同源 `ReportMonographCover`，封面下方仅保留 **2 行极简编目文字**（`body font-semibold` 标题 + `caption text-ink-muted` `所属领域 · 发布日期`），零摘要墙、零数据脚栏、零胶囊标签。

---

## 六、V2 变更清单、验证与分批提交

### 1. 代码变更
- 新增：`apps/web/src/pages/reports/report-hover-preview-card.tsx`（三线表悬停预览浮窗）
- 修改：`apps/web/src/pages/reports/report-catalog-meta.ts`（补充 `primaryMetric`、`resolveReportPublishedDate` 与 `REPORT_INSTITUTE_IMPRINT`）
- 修改：`apps/web/src/pages/reports/index.tsx`（全面重构为去卡片化专著首屏 + 紧凑双栏目录 + `表格` / `封面` 双视图与筛选工具带）
- 修改：`apps/web/tests/flagship-reports-editorial.test.tsx`（更新去卡片化首屏、三线表、`?view=cover` 封面视图、专题与关键词筛选及零生造词契约断言）
- 修改：`docs/MDES_研究报告页重构工作记录.md`（更新二轮调研、决策定稿与验收记录）

### 2. 自动化与实景核验
- **样式硬规则（`tests/style-rules.test.ts`）**：`13/13` 全部通过（零硬编码色值、零任意值、零 `dark:`、零圆角/阴影/渐变违规）。
- **全量单元测试（`apps/web` `npm test`）**：`27` 个测试文件、`191` 条用例 **100% 通过**。
- **类型检查与生产构建（`npm run build`）**：`tsc --noEmit && vite build` 零错误通过。
- **Chrome DevTools 1440×900 实景核验**：逐一验证 `/reports`（默认三线表视图）与 `/reports?view=cover`（极简专著书架视图），确认两本专著书封单行标题与机构落款均零换行零截断、左右栏等高齐平、零卡片与 SaaS 痕迹。

### 3. V2 分批 Git 提交记录（`refactor/reports-page-redesign`）

| 批次 | Commit | 说明 |
| :---: | :--- | :--- |
| **Batch 5** | `73975ba` | `refactor(reports): 去卡片化重构研究报告页为专著首屏、紧凑双栏目录与三线表/封面双视图` |
| **Batch 6** | `a16797d` | `test(reports): 更新去卡片化目录与双视图单测契约并落盘二轮重构工作记录` |

---

## 七、三轮 `/grill-me` 逐题定稿与 MDPI 期刊封面终稿落地（V3 终版）

在 V2 基础上，严格按 `/grill-me` 决策树逐题拍板全部剩余细节，并参照用户指定的 **MDPI *Remote Sensing* 竖版期刊封面与 4 列封面墙**完成最终打磨：

### 1. `/grill-me` 逐题定稿清单（Q1–Q7 全锁定）

| 题号 | 决策维度 | 最终拍板 |
| :---: | :--- | :--- |
| **Q1** | 总骨架与首屏去留 | 保留顶部去卡片化旗舰展台，整页采用 `/statistics` 通栏交替骨架 |
| **Q2** | 首屏数据表达 | **去掉独立单行指标条**，将 **41268 项**、**94.02%**、**76 个**、**25 个** 直接融入政务公报导读句并加粗呈现（对齐 `/trade` 与 `/regulation/registrations`） |
| **Q3** | 首屏目录视觉面积 | **紧凑双栏印刷目录**（左 3 章、右 2 章，3 行收束，与左侧竖版封面齐平） |
| **Q4** | 下方视图模式与默认视图 | **3 视图切换**：`表格`（默认）｜ `图文`（`?view=editorial`）｜ `封面`（`?view=cover`） |
| **Q5** | 三线表交互层 | **极简纯三线表**（删除悬停预览浮窗 `report-hover-preview-card.tsx`，不做行内展开），点击标题直达全文；5 列保持 `报告名称 \| 所属领域 \| 主要数据 \| 章节 \| 发布日期` |
| **Q6** | `图文` 视图密度 | **极简两栏无框横排流**：左 `4:3` 无字写实图 + 右严格 3 行统一排印（标题 / 导语 / `所属领域 · 共 5 章 · 发布日期`），零右侧数字栏、零重复链接 |
| **Q7** | 封面视觉与色系 | 派专属 `MDPI Journal Cover Designer` 子代理生成 **全系列统一 ITEI 深海军蓝（`#003056`）** 的 `3:4` 竖版期刊封面（上 50% 实色刊头与单行中文题名 + 下 50% 满幅科技/产业主题视觉图 + 左下 `ITEI` 压印）；`封面` 视图严格复刻 MDPI 4 列竖版封面墙，封面下方仅留极简领域框（`2025 年度 · 所属领域`）+ 左日期/右 `共 5 章` |

### 2. 专属子代理生成 MDPI 竖版封面资产

| 报告 | 资产路径 | 分辨率 | WebP 体积 | 版式构成 |
| :--- | :--- | :---: | :---: | :--- |
| 《2025医疗器械注册报告》 | `apps/web/src/assets/visuals/report-journal-2025-registration.webp` | `720 × 960` | `48.8 KB` | `#003056` 顶部刊头 + 高场强超导磁共振科研扫描平面视觉 |
| 《2025医疗器械进出口分析报告》 | `apps/web/src/assets/visuals/report-journal-2025-trade.webp` | `720 × 960` | `89.1 KB` | `#003056` 顶部刊头 + 深水集装箱港区与全球贸易航线网络视觉 |

### 3. 终版代码变更与全量验证
- 新增：`apps/web/src/assets/visuals/report-journal-2025-registration.webp`、`report-journal-2025-trade.webp`
- 删除：`apps/web/src/pages/reports/report-hover-preview-card.tsx`（按 Q5 决议移除悬停预览浮窗）
- 修改：`apps/web/src/pages/reports/report-catalog-meta.ts`（接入 `journalCoverSrc` 与结构化公报导读句 `bulletinLead`）
- 修改：`apps/web/src/pages/reports/index.tsx`（首屏换装 MDPI 竖版封面与公报导读句、清理独立指标条与悬停浮窗、升级为 `表格 | 图文 | 封面` 三视图）
- 修改：`apps/web/tests/flagship-reports-editorial.test.tsx`（覆盖三视图、零 `<dl>` 独立指标条、零悬停浮窗及 MDPI 封面墙断言）
- **验证结果**：`style-rules.test.ts` `13/13` 通过；全量单元测试 `27` 文件 `191/191` 通过；`tsc --noEmit && vite build` 零错误通过；Chrome DevTools `1440×900` 逐一实景截图核验 `表格`、`图文`（`?view=editorial`）、`封面`（`?view=cover`）三视图无缺图、无截断、零 SaaS 卡片痕迹。

### 4. V3 分批 Git 提交记录（`refactor/reports-page-redesign`）

| 批次 | Commit | 说明 |
| :---: | :--- | :--- |
| **Batch 7** | `2bdc567` | `assets(reports): 新增专属子代理生成的 MDPI 期刊版式竖版双封面 WebP` |
| **Batch 8** | `62fc2bb` | `refactor(reports): 按 /grill-me 终稿定案升级公报导读首屏、纯三线表与表格/图文/封面三视图` |
| **Batch 9** | `0dce49b` | `test(reports): 更新三视图与公报导读单测契约并落盘终稿工作记录` |

---

## 八、PR #11 独立审查 4 项 P2 缺陷评估与修复

独立审查（base `b78fc0c` → head `0dce49b`）提出 4 项 P2 缺陷，经源码核查均属有效问题且改动极小、零架构侵扰，全部修复并补充回归单测：

1. **目录精简章节名未入检索引擎**（`report-catalog-meta.ts`）：在 `buildReportSearchHaystack` 中同步拼入 `resolveShortChapterTitle(record, ch)`，搜索「创新优先通道突破」等目录短标题现可准确命中。
2. **章节深链进入后浏览器返回丢失阅读位置**（`report-detail/index.tsx`）：引入 `useNavigationType()` 与 `handledAnchorLocations`（按 `${location.key}:${targetId}` 记录已完成首次定位的历史条目），并在 `requestAnimationFrame` 前后双重守卫 `navigationType === "POP" && window.scrollY > 0`，保留 `ScrollRestoration` 恢复的用户阅读位置。
3. **无匹配年度链接静默展示其他年度报告**（`reports/index.tsx`）：保留 URL 中明确指定的 `year` 并并入下拉选项列表，打开 `/reports?year=2024` 诚实展示 `2024 年度`、`共 0 期` 及空态重置入口。
4. **通用无字封面报告在 `封面` 视图缺少可见题名**（`report-catalog-meta.ts` & `reports/index.tsx`）：在 `ReportEditorialPresentation` 新增 `hasEmbeddedCoverTitle` 标识（2 份 MDPI 期刊封面为 `true`，通用回落底图为 `false`），仅对通用无字封面在封面下方补显可见题名 `rep.title`，既保证新增报告可辨识，又不破坏预设 MDPI 封面墙的零重复排布。

| 批次 | Commit | 说明 |
| :---: | :--- | :--- |
| **Batch 10** | *(本次提交)* | `fix(reports): 修复 PR #11 审查的 4 项 P2 缺陷并补充回归测试` |
