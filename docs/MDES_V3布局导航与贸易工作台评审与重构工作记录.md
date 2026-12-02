# MDES V3.0 布局导航与贸易工作台评审与重构工作记录

- 评审与落盘日期：`2026-12-02`
- 基线仓库与起点：`261113-MDES-UI/mdes-platform` · `origin/feat/reg-admission` @ `008432c`（已含 PR #6 极简 UI、PR #7 海关实采 D1 同步及 ADR-007 注册与准入解析、FTS5 `reg_hits` 与 5 条磁共振真实 UDI）
- 归档分支：`docs/v3-nav-and-trade-layout`（本轮只交付架构决策、重构方案、工作记录与离线评审图，不改动业务代码）
- 配套交付：
  - [ADR-008 按 V3.0 指标体系重构全站导航、统一检索与贸易研究工作台](./decisions/ADR-008-v3-navigation-and-trade-workspace.md)（承接 [ADR-007](./decisions/ADR-007-registration-parsing-and-udi.md)）
  - [MDES_V3布局导航与贸易工作台重构方案与实施计划.md](./MDES_V3布局导航与贸易工作台重构方案与实施计划.md)
  - 离线交互对照图（位于 `261202-MDES-SiteMap/docs/`）：`MDES_V3顶栏导航三方案对比图.html`、`MDES_V3布局与导航终版评审图.html`

## 一、输入基线与双仓库源码核验

本轮经两轮源码核查与独立审查，对照 `261202-MDES-SiteMap/docs/` 下的原评审稿（`MDES_布局与导航方案.md`、`MDES_布局与导航评审图.html`）、实机截图（`2026-12-02_172345.png`）、《医疗器械产业数据系统指标体系 V3.0 简报及三级指标解释.docx》及 `origin/feat/reg-admission`（`008432c`）真实源码，确认以下事实：

| 核验项 | 源码实测现状 | 对本轮决策的直接约束 |
| --- | --- | --- |
| 最终基线分支选择 | `origin/feat/reg-admission`（`008432c`）已建立在 `main`（`6905660`）之上，新增 `ADR-007`、D1 `0011` 独立表、FTS5 `reg_search_fts`、5 条磁共振真实 UDI-DI、`?tab=/stage=` 参数及 2 套新测试，且零触碰 `nav.ts` / `app-header.tsx` / `pages/trade/*` | 最终基线由初版 `main`（`6905660`）切换为 `008432c`，`ADR-008` 正式承接 `ADR-007` |
| 远端贸易草稿分支状态 | `origin/feature/trade-research-workspace`（`8b5a16c`）未实跑构建与测试，且源码出现禁用词 `HS8` | 仅参考其合理交互顺序，实施时按规范重写并守住 `copy-cleanliness.test.ts` |
| 公开导航与搜索现状 | `nav.ts` 与 `app-shell.tsx` 仅露出“产业总览 / 进出口贸易”两项；`isCurrent()` 只看 `pathname` 不看 query；`header-search-dialog.tsx` 搜前范围下拉仅 2 项、无输入防抖、忽略 `subpageHref`；`008432c` 的 `mapRegSearchHitToSuggestion()` 将所有 `reg_hits` 统一塞入 `"/products"` | 需增加 query 感知 `resolveActiveNavKey(pathname, search)`、去掉搜前范围下拉并加 `150 ms` 防抖、将 `reg_hits` 拆归“注册准入”与“产品”两域 |
| 贸易快照与注册页交互现状 | 贸易 `TradeOverviewPublished` 已有 `hsItems[].topImportPartners / topExportPartners` 与 `cr1/cr3/cr5/hhi`，缺历年同期窗口序列；`008432c` 的 `registrations/index.tsx`（1,116 行）采用行内展开与防 N+1 单条详情请求 | 贸易税号与注册页统一采用行内展开交互；贸易快照增补可选 `sameWindowTrend` 并向后兼容旧快照 |
| 既有外框技术债 | `useDocumentTitle` 重复拼接两段平台名；`AdminShell` 忽略子路由 `handle.title` 且主容器宽 `max-w-7xl` 与 `AppHeader` 的 `max-w-content` 错位 | 纳入同一实施计划一并清理 |

## 二、国内外同类数据门户最佳实践对标

本轮派发两个专项调研任务，分别检索国际与国内权威统计、海关贸易、药监医械与产业数据平台，提炼出 5 条跨市场一致的设计准则：

1. **顶栏容量与响应式断点**：国际对标（Statista 5 槽、OWID 4 槽、OECD / World Bank / Eurostat 5–6 槽、USWDS 与 NN/g 建议单行控制在 4–6 组并设 `$desktop = 1024 px`）与国内对标（众成数科 MDCLOUD 5 大业务场景、Ant Design / Arco Design / TDesign 规范）共同指出，`768–1023 px` 无法在单行内同时容纳标志、10 字中文标题、多组导航和右侧工具按钮，桌面主导航断点必须设在 `lg`（`1024 px`）。
2. **导航组件语义与窄屏承载**：W3C WAI-ARIA APG 明确要求站点链接菜单使用点击触发的 Disclosure 模式（`<button aria-expanded>` + 原生 `<a>`），禁用应用命令菜单的 `role="menu"` 与纯悬停触发。USWDS、OWID、OECD、Statista 等 Web 数据门户在 `<1024 px` 均采用顶栏菜单抽屉，不在浏览器常驻底部 TabBar，避免平板拉伸变形并多留 `56 px` 垂直内容区。
3. **搜索体系**：NN/g（*Scoped Search: Dangerous*）与药智医械“一键检索”、MDCLOUD、OEC 的实证一致：搜前范围下拉框易引发误锁零结果；正确做法是搜前统一全站检索、对明确编码（税号、14 位 UDI-DI、器审受理号、注册证号、标准号、型号）置顶直达卡片、回车进入结果页后再由多领域计数 Tab 分流。
4. **贸易与统计可视化**：英国国家统计局（ONS）、Eurostat 与 FT Visual Vocabulary 明确规定超过 5 个类别禁止使用饼图或环形图，11 大类必须改用按占比降序的横向条形图；非完整年度累计（如 `2026-YTD-10`）不得直接并入完整年折线制造假性暴跌，应提供历年相同月份窗口对比（`sameWindowTrend`）或将当年累计脱离曲线单列。
5. **中文数据表与精度规范**：参考国家统计局“国家数据”、海关总署、东方财富数据中心及 AntD/TDesign 表格规范，表格数值列右对齐并强制 `tabular-nums`，单位上收表头，筛选或排序变更强制页码归 `1`，分页提供多档每页条数切换，空值统一用 `—` 与 `0` 区分。

## 三、对原方案 C 与初版草稿的质疑修正对照

经过第一轮第一性原理评审（质疑原方案 C）与第二轮针对 `008432c` 的独立对抗审查，累计完成 9 项关键修正：

| 修正阶段 | 原方案 / 初版缺陷 | 最终修正定案 |
| --- | --- | --- |
| 一轮评审 | 方案 C 按自定义 6+1 任务组拆出“市场与技术”，把指导原则与产业政策拆散 | 按《指标体系 V3.0》六大一级指标 1:1 重构为单行 `56 px` 8 槽（`总览` + 六域 + `报告与口径▾`），桌面断点 `lg`（`1024 px`），改用零依赖 WAI-ARIA Disclosure |
| 一轮评审 | 方案 C 设 4 项底部 TabBar（总览、贸易、报告、全部） | `<1024 px` 移除常驻底部 TabBar，统一由顶栏“菜单”按钮展开 V3.0 六域抽屉，释放 `56 px` 手机首屏并解决 `768–1023 px` 平板适配 |
| 一轮评审 | 方案 C 在搜索弹层左侧保留搜前范围下拉并展开 8 项 | 去掉弹层搜前范围下拉，改为统一全站检索 + `150 ms` 防抖 + 标识符直达实体 + `/search` 搜后领域计数 Tab |
| 一轮评审 | 贸易页未落盘 `sameWindowTrend` 快照缺字段问题；单税号伙伴构成推迟到远期详情页；KPI 精度未兼顾小样本 | 增补可选 `sameWindowTrend`（完整年 / 历年同期 / 期内月度三切换，旧快照自动降级）；复用快照已有 `topPartners/CR3/HHI` 实现单税号行内展开；顶部 KPI `≥10 亿` 2 位、`<10 亿` 4 位；ECharts 增加视口懒加载且搜索不卸载 |
| 二轮审查 | 初版以 `main`（`6905660`）为基线并将 `feat/reg-admission` 排除在外 | 正式切换基线至 `008432c`，`ADR-008` 直接承接 `ADR-007` 的 `0011` 表、FTS5 与 5 条真实磁共振 UDI |
| 二轮审查 | 统一检索漏掉 14 位 `UDI-DI` 与受理号直达，且 `008432c` 将全部 `reg_hits` 塞进 `"/products"` | `identifier-matcher.ts` 补齐 14 位 UDI-DI（如 `06971576830336`）与受理号（如 `CQZ2400150`）；`mapRegSearchHitToSuggestion()` 按 `innovation/priority → 注册准入`、`udi → 产品` 拆域，同时保留 `search-hit-reg-hit-*` 与前 8 排序 |
| 二轮审查 | `isCurrent()` 只看 `pathname`，访问“审查指导原则”会误高亮“注册准入” | 明确 `resolveActiveNavKey(pathname, search)` 对 `?tab=guideline` / `?subkind=guideline` 唯一高亮“政策监管” |
| 二轮审查 | 注册链接沿用旧参数 `?subkind=guideline` 与 `?channel=innov` | 统一收口为 `008432c` 规范主参数 `?tab=guideline`、`?tab=cert&q=...`、`?tab=innovation&stage=approved` |
| 二轮审查 | 未拍板 `008432c` 注册页行内展开 vs 侧边抽屉，且测试清单漏掉 `008432c` 两套新测试 | 明确注册页保持 `008432c` 行内展开，与贸易税号行内展开保持全站一致；测试矩阵补齐 `reg-portal-and-demo.test.tsx` 与 `09-registration-parsing-udi.spec.ts`（共 10 份） |

## 四、两轮交互评审全部 9 项拍板决策台账

| 决策编号 | 决策主题 | 最终拍板结果 |
| --- | --- | --- |
| 决策 1 | 本轮交付性质 | 仅交付修订后的架构决策、重构方案、工作记录与离线评审图，本轮不修改业务代码 |
| 决策 2 | 顶栏排布（对比三方案离线 HTML 后） | 单行 `56 px` 8 槽：显式 `总览` + V3.0 六大一级指标完整直排 + `报告与口径▾`（`lg: 1024 px` 断点 + WAI-ARIA Disclosure） |
| 决策 3 | `<1024 px` 窄屏与移动端承载 | 全窄屏移除常驻底部 TabBar，改用顶栏“菜单”按钮展开 V3.0 六域分组抽屉 |
| 决策 4 | 全站搜索范围与直达机制 | 搜前统一全站检索（去掉搜前下拉）+ `150 ms` 防抖 + 标识符直达实体 + `/search` 搜后多 Tab 计数分流 |
| 决策 5 | 贸易趋势口径与 KPI 精度 | 后端+前端协同增补 `sameWindowTrend`（三切换且兼容旧快照）；顶部 KPI `≥10 亿` 2 位、`<10 亿` 4 位；明细表统一 4 位并支持行内展开单税号伙伴 |
| 决策 6 | 归档路径与 Git 分批提交策略 | 在 `261113-MDES-UI/mdes-platform` 新开分支 `docs/v3-nav-and-trade-layout` 分 3 批原子提交；同步更新 `261202-MDES-SiteMap/docs/` 终版离线评审图与工作记录副本 |
| 决策 R1 | 基线切换（二轮审查） | 将本套方案与分支基线正式切换至 `origin/feat/reg-admission`（`008432c`），`ADR-008` 直接承接 `ADR-007` |
| 决策 R2 | 注册页详情交互（二轮审查） | 与进出口贸易明细表保持一致，全站统一维持**行内展开**，直接保留 `008432c` 已验收的注册页代码与防 N+1 机制 |
| 决策 R3 | 首页创新轮播落点与分支重建（二轮审查） | 首页轮播“创新器械专题”改链 `/regulation/registrations?tab=innovation&stage=approved`（标明精选已获批样本）；将 `docs/v3-nav-and-trade-layout` 重建在 `008432c` 之上重新分 3 批提交 |

## 五、本轮分批提交台账与产出清单

### Git 分批提交台账（分支 `docs/v3-nav-and-trade-layout`，起点 `origin/feat/reg-admission` @ `008432c`）

| 批次 | 提交内容与文件 | Commit SHA |
| --- | --- | --- |
| Batch 1 | `docs(adr): 新增 ADR-008 承接 ADR-007 并定型 V3.0 导航、统一检索与贸易工作台架构`（`docs/decisions/ADR-008-v3-navigation-and-trade-workspace.md`） | `2799aab` |
| Batch 2 | `docs(plan): 重写基于 008432c 的 V3.0 导航、统一检索与贸易工作台实施方案`（`docs/MDES_V3布局导航与贸易工作台重构方案与实施计划.md`） | `29d7463` |
| Batch 3 | `docs(worklog): 落盘基于 008432c 的 V3.0 布局导航与贸易工作台评审与重构工作记录`（`docs/MDES_V3布局导航与贸易工作台评审与重构工作记录.md`） | 本提交 |

### 外部规划目录同步产物（`261202-MDES-SiteMap/docs/`）

- `MDES_V3顶栏导航三方案对比图.html`：评审过程用于直观对比三套 V3.0 顶栏方案与首屏余量的离线交互页。
- `MDES_V3布局与导航终版评审图.html`：按两轮共 9 项定案同步更新的终版离线交互原型，覆盖 8 槽单行顶栏（含 `?tab=guideline` 互斥高亮）、`<1024 px` 顶栏菜单抽屉、无下拉统一搜索（含 `90181310` / `06971576830336` / `CQZ2400150` / `国械注准20223061141` / `GB 9706.233-2020` 直达演示）、贸易工作台首屏查询与单税号伙伴展开、11 大类降序横条及三模式趋势图。
- `MDES_V3布局导航与贸易工作台评审与重构工作记录.md`：本工作记录的同步副本。

## 六、下阶段代码落地验收清单

基于 `origin/feat/reg-admission`（`008432c`）启动工程分支 `feat/v3-nav-and-trade-workspace` 并完成 [重构方案与实施计划](./MDES_V3布局导航与贸易工作台重构方案与实施计划.md) 中的 Impl Batch 1–4 后，按以下条件验收收口：

1. **导航与无障碍**：桌面 `1440 px` 与 `1024 px` 下 8 槽单行无换行、无标题截断；5 处 Disclosure 面板键盘 `Tab` 遍历顺畅、`Escape` 焦回触发按钮；`/regulation/registrations?tab=guideline` 与 `?subkind=guideline` 唯一高亮“政策监管”；`768 px` 与 `390 px` 无底部 TabBar、顶栏菜单抽屉直达 14 公开目的地且零横向溢出。
2. **搜索、`reg_hits` 拆域与跨页口径**：搜索弹层无搜前范围下拉；输入 `90181310`、`06971576830336`、`CQZ2400150`、`国械注准20223061141`、`GB 9706.233-2020`、`uMR Jupiter` 均直达目标实体或触发纠偏；`/search` 中创新/优先 `reg_hits` 归“注册准入”、UDI 归“产品”且全部结果前 8 保留 `uMR Jupiter / uMR 880`；首页 56 件创新读数进锁版统计页，创新轮播进 `?tab=innovation&stage=approved`。
3. **贸易研究工作台与行内展开一致性**：`1920×1080` 首屏露出搜索框及至少 3 行税号、`1440×900` 首屏可用搜索框；单税号行内展开显示前三位伙伴与集中度（与注册页行内展开一致）；11 大类以占比降序横条呈现；趋势图完整年与历年同期切换无假性断崖；筛选期间图表不卸载、加载态不闪现静态基准、筛选明细 CSV 导出全部命中行。
4. **工程门禁全绿**：串行通过 `npm run tokens:check -w @mdes/web`、`npm test`、`npm run build`、`npm run build:demo -w @mdes/web`、`npm run e2e`（含 `style-rules.test.ts`、`copy-cleanliness.test.ts`、`reg-portal-and-demo.test.tsx`、`04-a11y.spec.ts` 与 `09-registration-parsing-udi.spec.ts` 全绿）。
