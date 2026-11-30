# ADR-006　极简发布界面、按需搜索弹层与单栏统计简报

**状态**　已采纳（Accepted），2026-11-29。修订 [ADR-005](ADR-005-v2-statistics-and-entity-portal.md) 的前台页面外框与统计呈现形式；保留 [ADR-002 界面技术栈](ADR-002-ui-stack.md)、[ADR-003 Cloudflare D1 选型](ADR-003-cloudflare-d1.md)、[ADR-004 海关贸易快照发布](ADR-004-trade-publication.md)，以及 ADR-005 的列式不可变统计快照、D1 双平面存储和按需出版导出栈。

## 背景

V2 重构已完成列式统计快照、D1 双平面存储、实体拆页和按需导出栈，但前台公开页面叠放了过多辅助元素。非首页路由统一挂接三栏 `PublicationFooter`，非检索页面常驻挂载 `ScopedSearchBar`，多页叠加眉标、导语、视觉横幅、装饰编号和演示按钮。单项统计页 `/statistics/:id` 右侧保留 4 列侧栏，与画布内的标题、核心读数卡片重复；首页首屏下方堆叠贸易介绍横框、6 行最新统计和两张省域大图，分散了本期判断的阅读焦点。

## 决定

1. **公共外框减法与按需搜索弹层**：
   - 从 `AppShell` 移除 `PublicationFooter`（原渲染于全部非首页路由）和全局常驻 `ScopedSearchBar`，全站底部只保留单行细页脚 `AppFooter`（`role="contentinfo"`）。
   - 在 `AppHeader` 右侧主题按钮旁增加紧凑的“搜索”图标按钮，保留 `/` 全局快捷键。用户点击按钮或按下 `/` 时再动态加载 `HeaderSearchDialog`，不计入首屏入口包。仅 `/search` 页顶直接展平完整搜索栏。
   - `AdminShell` 的管理检索栏和 `/admin/*` 后台页面保持不变。
2. **双模式 `StatisticFigure` 与单栏居中统计简报**：
   - 将 `StatisticFigure` 拆分为 `variant="embedded"` 和 `variant="bare"` 两种模式。`embedded` 用于首页、企业档案和研究报告正文，页头只保留结论标题链接、范围单位行和图/表切换，页脚只保留单行来源、“下载”下拉菜单和“详情”链接；剥离眉标、数值徽章、版本徽章、图表设置、全屏和复制供 AI 按钮。
   - `/statistics/:id` 取消右侧 4 列工具栏，改为单栏居中布局（`max-w-4xl`）。页面依次排布面包屑、单次页头（标题、范围单位、`stat-headline` 读数和一句结论）和画布上方单行工具栏，下方接 `<StatisticFigure variant="bare" />`、折叠口径来源区和 3 行～4 行相关统计。删除原 3 列摘要卡、`content_hash` 展示和重复标题。
3. **两屏极简首页与省域统计迁移**：
   - 首页 `/` 收拢为两屏智库封面。首屏左侧为纯文字期次日期、主标题、一句核心判断、3 条附出处短结论和“查看依据”“阅读本期报告”按钮，右侧放嵌入式统计图；二屏用无编号的 6 行纯文字目录直达重点专题、省域统计和最新报告。
   - 移出原首页贸易介绍横框、6 行最新统计列表、底部两张省域大图和红边分母说明框。省域图留在 `/statistics/STAT-REG-PROVINCE-STOCK` 和 `/statistics/STAT-REG-DENSITY-PER100`，并在路由层维护 `/#fig-overview-provinces`、`#fig-enterprises-provinces` 和 `#fig-enterprises-density` 等旧锚点跳转。
4. **统一 `PageHead` 原语与全站页面去噪**：
   - 新增轻量页头组件 `apps/web/src/components/layout/page-head.tsx`（单行 `<h1>` 加可选右侧平实链接），统一 `/markets`、`/products`、`/enterprises`、`/statistics`、5 个资料查询页、`/system` 和 `/trade` 的页头结构。
   - 仅保留研究报告正文章节号、V3 指标目录序号（`01–38`）和正文引用图号，删除其余分节编号、演示样板按钮和复述控件用途的提示句。标签徽章仅用于关键警示或状态（标准纠偏、历史版本提示、70% 高集中度预警），单条记录控制在 0 个～1 个。
   - 企业档案 `/enterprises/:slug` 合并为 4 个无编号区块并改为单图标签切换；产品型号 `/products/:slug` 默认折叠 `UDI-DI` 包装层级；`/markets` 移除内嵌大图，底部提供直达统计页与海关税号查询的链接；`/trade` 移除 `PageVisualBanner`，保留 5 年实采数据、导出按钮和 `{releaseId}` UUID。
5. **中文文案与按任务配图原则**：
   - 前台文案、底层种子和导出文本统一使用平实中文，替换 `Copy for AI`、`4-Sheet Excel`、`R&D`、`Top 8`、`HS8`、`USD` 和开发期内部提示等表达，并修正更新频率字段拼接错误。
   - 删除 `hero-carousel.tsx`、`indicator-search.tsx`、`publication-footer.tsx`、`page-visual-banner.tsx` 四个冗余组件及 6 张未用横幅和轮播图片。查询页不放题图横幅；型号页缺可核实实物照时首屏直列参数和审评依据；`/technologies` 配一张无文字写实磁共振临床场景图（`scene-mri-clinical.webp`，控制在 35 KB 以内）；`/reports` 保留小型写实封面缩略图。
6. **保留的核心工程底座**：
   - 严格沿用 ADR-002 的 ITEI 设计系统 Token 与 `style-rules.test.ts` 零违规门禁（零 `dark:` 前缀、零硬编码色值、零圆角和阴影违规、零任意值语法）。
   - 保留 ADR-003 的 Cloudflare D1 架构，以及 ADR-004 与 ADR-005 的 `0010` 双平面存储和 `rows_read = 1` 列式不可变快照。
   - 保留 ECharts 6 三阶段实例复用、离屏白底 SVG/PNG、`write-excel-file` 与 `pptxgenjs` 按需导出栈，以及 5 项核心业务验收流和离线单文件 `mdes-demo.html` 同构能力。

## 影响

视觉素材目录体积由 128,794 B 降至 31,720 B（减少 75.4%），非检索页面不再挂载搜索状态，搜索弹层与重型导出库均维持按需分包。所有公开路由继续通过 `1440×900` 桌面端和 `390×844` 手机端浅深主题 WCAG 2.1 AA 无障碍检查，历史书签、报告锁版和海关贸易核验契约保持兼容。完整产品规格见 [PRD_V2_STATISTICS.md](../PRD_V2_STATISTICS.md)，实施计划见 [MDES_极简发布界面重构方案与实施计划.md](../MDES_极简发布界面重构方案与实施计划.md)，分批实施与实测数据见 [MDES 极简发布界面重构工作记录](../MDES_极简发布界面重构工作记录.md)。
