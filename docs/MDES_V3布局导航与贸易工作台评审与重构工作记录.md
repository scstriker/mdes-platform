# MDES V3.0 布局导航与贸易工作台评审与重构工作记录

- 评审与修订日期：`2026-12-02`（初版与二轮定稿）；`2026-12-03`（第三轮独立复审修订并合并方案定稿）
- 基线仓库与提交链：`261113-MDES-UI/mdes-platform` · 分支 `docs/v3-nav-and-trade-layout` · 起点 `origin/feat/reg-admission` @ `008432c`，其上三个历史文档提交依次为 `2799aab`（Batch 1 ADR-008）、`29d7463`（Batch 2 实施计划）、`b77fcb4`（Batch 3 工作记录）
- 第三轮修订交付边界：按用户指令，本轮仅完成实施方案合并与文档修订（工作区未提交改动待用户审阅，不重写上述三个历史提交、不执行 commit/push）；业务源码、生产测试、既有 ADR、指标 Word 原件、D1 实采库以及离线原型 `MDES_V3布局与导航终版评审图.html` 均严格保持只读核对
- 配套交付文档：
  - [ADR-008 按 V3.0 指标体系重构全站导航、统一检索与贸易研究工作台](./decisions/ADR-008-v3-navigation-and-trade-workspace.md)（承接 [ADR-007](./decisions/ADR-007-registration-parsing-and-udi.md)）
  - [MDES_V3布局导航与贸易工作台重构方案与实施计划.md](./MDES_V3布局导航与贸易工作台重构方案与实施计划.md)
  - 外部规划目录同步副本：`261202-MDES-SiteMap/docs/MDES_V3布局导航与贸易工作台评审与重构工作记录.md`（与本文件逐字节一致）

## 一、输入基线与双仓库源码核验

本轮经三轮源码核查与独立对抗复审，对照 `261202-MDES-SiteMap/docs/` 下的原评审稿（`MDES_布局与导航方案.md`、`MDES_布局与导航评审图.html`）、实机截图（`2026-12-02_172345.png`）、权威指标 Word 原件（`医疗器械产业数据系统指标体系_V3.0_简报及三级指标解释.docx`）及 `origin/feat/reg-admission`（`008432c`）真实源码，确认以下事实：

| 核验项 | 源码实测现状（含精确路径与行号） | 对最终方案的直接约束 |
| --- | --- | --- |
| 基线分支与提交链 | `008432c` 基于 `main`（`6905660`），含 `ADR-007`、`0011` 表、FTS5 `reg_search_fts`、5 条磁共振真实 UDI-DI 及 2 套新测试，且未修改 `nav.ts`、`app-header.tsx`、`pages/trade/*`；当前 `docs/v3-nav-and-trade-layout` HEAD 为 `b77fcb4` | `ADR-008` 直接承接 `ADR-007`；三轮修订仅原地更新 3 份文档并同步外部工作记录副本 |
| V3.0 指标一期真值 | 逐行抽取 `医疗器械产业数据系统指标体系_V3.0_简报及三级指标解释.docx` 全部 33 项：`√` 仅 9 项（`01,02,03,05,12,13,24,28,38`），`部分` 1 项（`23`），`—` 23 项（含 `06` 产品技术档案、`14–16` 上市企业年报） | 修正二轮方案表 2.1 对 `06`、`14–16`、`23` 的一期误标，严格区分“指标一期范围”与“当前页面已有展示功能” |
| 生产顶栏容量与样式 | `app-header.tsx:53-136`、`logo.tsx:11-13`、`button.tsx:10-36`、`itei-utilities.css:35-40` 原间距（`px-8`、`gap-4`、`lg:gap-5`）下 8 槽导航宽 `685 px`，`1024 px` 仅留 `95/98 px` 截断 `200 px` 标题；`390 px` 新增 40 px 菜单按钮后 3 按钮宽 `128 px` 截断 `20 px` 标题 | 改用纯 Tailwind 三档间距与两档标题字号（`px-3 md:px-4 xl:px-8`、`gap-2 xl:gap-4`、`title-nav md:title-header`、`lg:gap-1.5 xl:gap-4`、`gap-0.5 xl:gap-1`、`gap-0 md:gap-1`），经 Chromium 36 组探针实测零截断零溢出 |
| 注册页签解析与旧链接 | `pages/registrations/index.tsx:271-286` 优先级为 `tab > subkind > channel > id 前缀 > q 回退`，且遗漏 `v2-seed.ts:1314,1339` 的 `reg-gd-*` 及 `innov:*`；`router.tsx:88-90,107-112`、`issue.ts:255,305`、`system-v3.ts:739`、`policies/index.tsx:78`、`technologies/index.tsx:365`、`search-index.ts:128,551` 仍含旧参数；`app-shell.tsx:83`、`admin-shell.tsx:25`、`report-detail/index.tsx:227` 含裸 `<a href="#...">` 在 HashRouter 下会 404 | 抽取共享 `resolveRegistrationTab(search)` 供注册页与 `nav.ts` 共用；全站修复 HashRouter 裸 `#` 锚点并收口链接；保留 `copy-cleanliness.test.ts:277-409` SHA-256 锁定的 `V2_SEED_STATISTICS` 不动并以运行时兼容承载 |
| 贸易快照双表与 `sameWindowTrend` | 共享类型位于 `packages/shared/src/types.ts`（非 `trade.ts`）；`apps/api/src/trade.ts:537-563` `syncUntouchedSnapshotsStmt` 含两个 `json_set` 分支刷新旧期间 `trade_current_snapshot.payload_json` 而保留旧 `release_id`，`getTradeOverview`（L3445-3521）锁版查不可变 `trade_period_snapshot`、当前查 `trade_current_snapshot`（`rows_read=1`）；`buildSnapshotsForTargetPeriods`（L2134）已拉全量 `productSumsByMonth`；单月 `snap.trend`（L3178-3224）表示当年 1 月至所选月 | 在 `types.ts` 新增 `sameWindowTrend` 与 `trendReleaseId` / `trendAnchorPeriod`，确立双版本不可变重放契约与 R1→R2→R3 验收例；同步更新两个 `json_set` 分支；区分 `sync-trade-release-to-d1.mjs` 的 `85 KB` 内联 SQL 预算与 Worker 绑定参数执行 |
| 搜索竞态、归域与离线 API | `queries.ts:110` 设 `keepPreviousData` 且无防抖导致串数；`UnifiedSearchHit`（`statistics.ts:1106-1117`）缺 `subkind`；`reg-store.ts:751` 受理号精确查区分大小写；`special_reviews.json` 实含 `CQZ/CSZ/JSZ/JQZ/CQTS` 前缀；`pages/search/index.tsx:477,497` 仅按组截前 8 且“查看全部”阈值错写 `>6`；`demo-api.ts:1743-1799` 裸 `/overview` 返回 `empty`、显式期间无版本返回 `404`、仅锁版样例返回 `published` | 增加 `150 ms` 防抖与 `!isPlaceholderData && data.query === debouncedQ` 护栏；补 `UnifiedSearchHit.subkind` 实现 V3.0 六域统一映射；定义全页前 8 DOM ID 断言；严格标识符校验拒 `20261202` 与宽泛 `"联影"`；定稿离线演示默认旅程保护现有锁版单测 |
| 全仓测试真实规模 | 实盘点 `mdes-platform` 共 **46 份**测试文件（web 单测 16、e2e 9、api 14、shared 7），旧稿“全量 10 份”遗漏多份会直接破裂或须守护的文件（如 `06` L111 搜索卸载图表、`07` L253–272 图卡 CSV/SVG、`core-query-pages-minimal` L261–262、`trade-portal`、`trade-g4`、`trade-pr4`、`trade-sync-d1`） | 替换“全量 10 份”错误表述，按“须修改断言 / 保持原契约回归 / 新增缺失验收”列出全部 46 份真实文件并按 `CLAUDE.md` L28 重排 4 批同步更新 |

## 二、国内外同类数据门户最佳实践对标（第一轮调研留档）

第一轮对标国际权威数据平台（Statista、OWID、OECD、World Bank、Eurostat、ONS、USWDS、W3C WAI-ARIA APG、NN/g）与国内数据门户（国家统计局“国家数据”、海关总署、众成数科 MDCLOUD、药智医械、AntD/TDesign）提炼的 5 条准则延续为本方案底座：

1. 桌面多字中文单行顶栏断点设在 `lg`（`1024 px`），`<1024 px` 采用顶栏菜单抽屉替代常驻底部 TabBar。
2. 站点链接下拉使用原生 WAI-ARIA Disclosure（`<button aria-expanded aria-controls>` + 原生 `<a>`），禁用 `role="menu"`。
3. 搜索遵循 NN/g *Scoped Search: Dangerous*：去搜前范围下拉，统一检索 + 严格编码直达建议卡 + 结果页搜后多 Tab 计数分流。
4. 11 大类占比禁用饼图/环形图，改用降序横向条形图；非完整年度不得接入完整自然年折线制造假性断崖。
5. 中文数据表数值右对齐 `tabular-nums`、单位上收表头、全量过滤排序后再分页且变更归第 1 页、空值以 `—` 与 `0` 区分。

## 三、三轮评审质疑修正与全部拍板决策台账

### 3.1 第一、二轮核心拍板（已归档于 `2799aab`、`29d7463`、`b77fcb4`）

| 决策编号 | 决策主题 | 拍板结果 |
| --- | --- | --- |
| 决策 1–6（第一轮） | 顶栏 8 槽、去底栏 TabBar、统一搜索、贸易重排与精度分层 | 确立单行 `56 px` 8 槽 V3.0 顶栏（`lg: 1024 px` + Disclosure）、`<1024 px` 菜单抽屉、去搜前下拉 + `150 ms` 防抖、贸易查询前置与单税号行内展开、`≥10 亿` 2 位 / `<10 亿` 4 位单阈值精度、11 大类横条与三模式趋势 |
| 决策 R1–R3（第二轮） | 切基线至 `008432c`、全站统一行内展开、规范注册参数 | 基线由 `6905660` 切换为 `008432c` 承接 `ADR-007`；注册页保持行内展开与防 N+1（与贸易页一致）；首页 56 件读数进锁版统计页、轮播进 `?tab=innovation&stage=approved`；重建 `docs/v3-nav-and-trade-layout` 并完成 3 批文档提交 |

### 3.2 第三轮独立复审六项 P0 阻断与七项工程边界关闭台账

第三轮独立复审裁定为“按 P0/P1 修订后施工”。本轮在逐行核实源码、Word 原件、只读离线原型与无头 Chromium 实测后，将全部 6 项 P0 与 7 项工程边界正式合并关闭进修订后的 `ADR-008` 与《重构方案与实施计划》：

| 复审项 | 核实证据（精确路径与行号） | 最终关闭方案（已写入文档位置） |
| --- | --- | --- |
| **P0 #1：原型跨期间混数与单快照不变量** | 只读核验 `MDES_V3布局与导航终版评审图.html` L587–597（`2024-01` 全国进口 `0.2038` 亿）与 L600–609（静态 `HS_DATA` 未按期间索引，`38221900` 进口 `14.8240` 亿达全国总额 72.7 倍，共 7 行超过全国总额）、L611–624（静态 `CAT_SHARES`）、L626–659（静态 `TREND_MODES`）、L770–779（跨期混拼渲染） | 离线原型按用户指令保持只读（见第四节）；在 `ADR-008` 第 4 节与《实施计划》第 4.1 节确立生产单快照硬不变量、缺项诚实展示规则及 `max(hs) <= totals` / 原始美元复算自动化验收门禁 |
| **P0 #2：`sameWindowTrend` 统计口径与双版本重放契约** | `packages/shared/src/types.ts` L210–222 / L332–386；`packages/shared/src/trade.ts` L4 / L123–135 / L1188–1281；`packages/shared/src/trade-report.ts` L148–207 / L301–551；`apps/api/src/trade.ts` L500–709（`syncUntouchedSnapshotsStmt` 两 `json_set` 分支与暂存发布）、L2083–2241（`productSumsByMonth`）、L2677–2764（`buildAnnualTrend`）、L3178–3224（单月 `snap.trend`）、L3438–3552（`getTradeOverview`）；`scripts/sync-trade-release-to-d1.mjs` L27–32 / L439–483；`trade-sync-d1.test.ts` L215–269 / L904–989 | 修正共享类型文件路径为 `packages/shared/src/types.ts`；在 `ADR-008` 第 4 节与《实施计划》第 4.4 节定稿 `releaseId + trendReleaseId/trendAnchorPeriod` 双标识不可变重放契约、R1→R2→R3 连续发布验收表、完整年/同期完整/缺月/分母为零/单点/旧快照降级全口径、双 `json_set` 分支与旧窗口清理、普通/暂存/重试/`rows_read=1` 边界，并严格区分 85 KB 同步脚本内联 SQL 预算与 Worker 绑定参数执行 |
| **P0 #3：生产 ITEI 样式 1024 px & 390 px 顶栏验收** | `app-header.tsx:53-136`、`logo.tsx:11-13`、`button.tsx:10-36`、`itei-utilities.css:35-40`、`itei-theme.css:124-129`；无头 Chromium 生产样式内存探针复现基线失败（`1024 px` `nav=685px`, `title=95/98px`；`390 px` 三图标 `title=158/200px`），并验证纯 Tailwind 方案 36/36 全绿；核实原型 L461 / L1000–1014 `#measure-badge` 虚假通过缺陷 | 在 `ADR-008` 第 1 节与《实施计划》第 2.2 节固化精确 Tailwind 类名（零任意值）与 36 组探针实测数据表，明确生产 Vite/Playwright 阶段须用真实 DOM 测量复验（见第五节） |
| **P0 #4：注册路由、共享高亮与旧链接/HashRouter 锚点** | `registrations/index.tsx:271-286`（`tab > subkind > channel > id > q`、`reg-gd-*`/`innov:*` 缺口与 L442/L1128 细节）；`router.tsx:40-221`；`issue.ts:255,305,331,341`；`system-v3.ts:739`；`search-index.ts:128,441,463,485,551,680,706,731`；`products/reports/policies/technologies/product-detail/enterprise-detail/markets/statistic-detail/design/data-tab/report-detail` 与 `v2-seed.ts` 全仓扫描 | 在 `ADR-008` 第 1 节与《实施计划》第 2.3–2.5 节定稿共享 `resolveRegistrationTab` + `resolveActiveNavKey` 算法、全量验收路径、HashRouter 锚点安全规范与逐行旧链接清单（明确保护 `V2_SEED_STATISTICS` SHA-256 字节锁） |
| **P0 #5：搜索六域映射、全页前 8、严格标识符与防串数** | `search-scopes.ts`、`search-index.ts:91-134,210-273,906-960`、`pages/search/index.tsx:18-45,431-502`、`header-search-dialog.tsx:100-240`、`scoped-search-bar.tsx:93-473`、`queries.ts:105-113`（`keepPreviousData`）、`reg-store.ts:751`、`special_reviews.json`（`CQZ/CSZ/JSZ/JQZ/CQTS`）、`mri_udi.json`（5 条前导零 UDI）、`registration.ts:266-357`（`normalizeRegNo`） | 在 `ADR-008` 第 3 节与《实施计划》第 3.1–3.3 节定稿 `kind + subkind -> V3.0 域` 全映射、`UnifiedSearchHit.subkind`、全页前 8 DOM ID 断言、召回 vs 全库计数口径、正反例齐全的 `identifier-matcher.ts`、150 ms 防抖内回车实时提交与 `keepPreviousData` 串数阻断 |
| **P0 #6：重排 4 批实施与全仓 46 份真实测试矩阵** | 实盘点 `apps/web/tests/`（16）、`apps/web/e2e/`（9，含 `06` L105–113、`07` L195–326、`08` L16–309、`09` L348–487）、`apps/api/tests/`（14）、`packages/shared/tests/`（7）；`CLAUDE.md` L28 | 彻底替换“全量 10 份”错误表述；在《实施计划》第五、六节输出全仓 46 份真实测试影响矩阵（分“须修改断言 / 保持原契约回归 / 新增缺失验收”），将失效断言移入引起变化的同一批次并把贸易新锚点链接归入 Batch 3 消除悬空锚点 |
| **第三部分 7 项工程边界** | Word V3.0 33 项原表；`table.tsx:29` 斑马纹与 `data-table.tsx:184-315` 双 DOM ID；`04-a11y.spec.ts:52` `aria-busy`；`statista-figure.tsx:126-131` CSV 缺溯源；`trade/index.tsx:93-170` 加载闪现与 404 子态；`demo-api.ts:1743-1799` 离线现状；`trade.ts:3178-3224` 单月 `snap.trend` | 全部合并落盘至 `ADR-008` 与《实施计划》第二、三、四节（含 `56.64155/48.21845/104.86/8.4231` 与 `64.64 - 40.22 = 24.42` 精确算例、六态与离线默认旅程、税号行内展开无逐伙伴美元边界、无 `aria-busy` 视口懒加载与离屏 4-SVG A4 导出） |

## 四、离线原型只读核验记录（未改写文件说明）

按用户最终指令（“本次只完成实施方案合并。提交给我审阅的产物为修订后的 ADR-008、实施计划和工作记录。业务源码、测试和原型仅供只读核对”），`261202-MDES-SiteMap/docs/MDES_V3布局与导航终版评审图.html`（共 1,235 行）在本轮**严格保持只读未改动**。以下为逐行核验确认的全部缺陷，均已转化为生产方案硬约束与后续工程验收门槛：

1. **跨期间混数（L587–659、L770–779、L857、L946–972）**：`PERIOD_DATA["2024-01"]` 进口额为 `0.2038` 亿美元，但 `HS_DATA`、`CAT_SHARES` 与 `TREND_MODES` 未按期间索引，切到 `2024-01` 时仍渲染 `2026-10` 税号（`38221900` 进口 `14.8240` 亿美元，7/8 行超过全国总额）、`2026-10` 类别（IVD `21.7938` 亿美元）与 `2026` 趋势文案 → 生产约束见《实施计划》第 4.1 节。
2. **测量徽章虚假通过（L461、L1000–1014）**：`#measure-badge` 写死 `class="badge ok"`；`<1024 px` 分支（L1003–1006）不测 `scrollWidth` 直接写“零溢出”；`≥1024 px` 分支（L1011–1013）即便 `clipped === true` 仍无条件写“实测通过” → 生产验收改由 Playwright 真实 DOM 测量把关。
3. **点击 Disclosure 后焦点跌落 `BODY`（L781、L1124–1191、L1077–1079）**：`renderFrame()` 以 `frame.innerHTML = ...` 整块重建 DOM，点击 `[data-nav-toggle]` 等按钮后原节点卸载导致焦点跌落 `document.body`，关闭搜索弹层也未归还焦点 → 生产约束见《实施计划》第 2.4 节（稳定触发器 DOM + 焦点归位）。
4. **搜索正则三项可复现缺陷与死控件（L1024–1056、L673/L916、L864）**：`cleanHs` 匹配任意 8 位数字导致 `20261202` 误判为税号（L1032）；`/^CQZ\d{7,}$/i`（L1029）漏判真实受理号 `CSZ2600358` / `JSZ2600047` / `JQZ2600273`；`/联影/`（L1040）无锚定子串把宽泛词“联影”误判为精确企业直达；分页 `<select>` 未切片、除税号外页签无交互 → 生产约束见《实施计划》第 3.3 节与第 4.2 节。

## 五、本轮实际运行的验证与必须留待生产代码阶段验证的项目

### 5.1 本轮实际执行的检查与结果

| 检查项 | 执行方式与对象 | 实际结果 |
| --- | --- | --- |
| 仓库状态与提交链核验 | `git status -sb`、`git log -n 5 --oneline`（`mdes-platform`） | 起始 HEAD 为 `b77fcb4`，基线 `008432c`，三个历史文档提交 `2799aab` / `29d7463` / `b77fcb4` 完整保留 |
| V3.0 Word 原件指标表抽取 | Python `zipfile + xml.etree` 解析 `医疗器械产业数据系统指标体系_V3.0_简报及三级指标解释.docx` 全部 33 行 | 核实一期 `√` 9 项、`部分` 1 项（`23`）、`—` 23 项（含 `06`、`14–16`） |
| 生产 ITEI 样式顶栏无头 Chromium 内存探针 | Playwright 无头 Chromium 运行临时探针脚本（`scratch/probe-header-1024.mjs`，**生产样式内存探针，非离线 HTML 原型**），加载真实 `tokens.css` 与 `itei-logo.png`，测 `1440/1280/1200/1024/768/390 px` × 浅深主题 × 微软雅黑/黑体/宋体 | 基线复现失败（`1024 px` `nav=685px, title=95/98px`；`390 px` `title=158/200px`）；目标纯 Tailwind 类方案 **36/36 通过（`FAILS=0`）** |
| 全仓源码、数据与 46 份测试只读核验 | 逐文件核查 `types.ts`、`trade.ts`、`trade-report.ts`、`sync-trade-release-to-d1.mjs`、`demo-api.ts`、`router.tsx`、`registrations/index.tsx`、`search-index.ts`、`special_reviews.json`、`mri_udi.json` 及全部 46 份测试文件 | 形成精确行号证据并全部关闭进 `ADR-008` 与《实施计划》 |
| 交付文档一致性、副本比对与只读保护检查 | 核对 3 份文档口径一致、逐字节校验两份工作记录副本、校验 `git status`/`git diff --stat` 与原型文件时间戳未变 | 仅 3 份文档修改且两份工作记录逐字节一致；业务源码、测试、历史提交与原型 HTML 零改动 |

### 5.2 仍须在生产代码实施阶段（Impl Batch 1–4）验证的项目

以下项目因本轮不改动业务代码与原型，**尚未在真实生产应用中实测通过**，须在后续编码执行阶段逐项跑通验证：

1. **生产顶栏与外框真实渲染（Batch 1 / Batch 4）**：在真实 Vite 构建与 Playwright 浏览器下复验 `1440 / 1280 / 1200 / 1024 / 768 / 390 px` 浅深双主题零标题截断、零换行、零碰撞、零横向溢出；实测 Disclosure 触发器 DOM 稳定与 `Tab`/`Shift+Tab`/`Escape`/外部点击/同路径换 query 焦点流；实测 `<1024 px` 菜单抽屉直达 14 公开入口及 `/admin`、`/system`、`/statistics`；实测 `AdminShell` `handle.title`/`max-w-content`、`/observations` 重定向、`/__design` 与 HashRouter `#main`/章节/贸易锚点不 404。
2. **统一搜索、六域与防竞态实测（Batch 2）**：在真实 API 与前端单测/E2E 中验证 `UnifiedSearchHit.subkind`、`UPPER(acceptance_or_batch_no)`、`identifier-matcher.ts` 全套正反例（`20261202` 拒绝、`CSZ2600358`/`JSZ2600047`/`JQZ2600273` 命中、前导零 UDI、`normalizeRegNo`、宽泛 `"联影"` 不误跳）、`150 ms` 防抖内回车实时提交、`keepPreviousData` 防串数以及全页前 8 个 `[id^="search-hit-"]` 元素 ID 断言。
3. **贸易工作台、双版本重放与视口懒加载实测（Batch 3）**：在真实 D1/SQLite 适配与前端单测/E2E 中验证 `sameWindowTrend` 全部边界条件、R1→R2→R3 连续发布双标识不可变重放、两个 `json_set` 分支与普通/暂存/失败回滚路径、`rows_read === 1`、`trade-sync-d1.test.ts` `<= 85 KB`、跨阈值 KPI 算例、贸易六态与 404 三子态、税号行内展开（桌面斑马纹与 `colSpan`、390 px 卡内展开、唯一面板 ID、预分页全量 CSV）、图卡 CSV/SVG/PNG 溯源、未入视口占位不阻塞 `aria-busy` 与零重复 `echarts.init`、未滚动即离屏导出 4-SVG A4、以及单月 `snap.trend` 文案。
4. **全仓五步总门禁与离线构建（Batch 4）**：串行通过 `npm run tokens:check -w @mdes/web`、`npm test`（全部 46 份中的单测）、`npm run build`、`npm run build:demo -w @mdes/web`（含离线 `mdes-demo.html` HashRouter 与贸易默认旅程复测）、`npm run e2e`（含 `04-a11y.spec.ts` 140 项与 `09-registration-parsing-udi.spec.ts` 全绿），并产出 `1440 / 1024 / 768 / 390` 浅深截图自查。

## 六、历史提交台账（`docs/v3-nav-and-trade-layout`，已保留不重写）

| 批次 | 提交内容与文件 | Commit SHA |
| --- | --- | --- |
| Batch 1 | `docs(adr): 新增 ADR-008 承接 ADR-007 并定型 V3.0 导航、统一检索与贸易工作台架构`（`docs/decisions/ADR-008-v3-navigation-and-trade-workspace.md`） | `2799aab` |
| Batch 2 | `docs(plan): 重写基于 008432c 的 V3.0 导航、统一检索与贸易工作台实施方案`（`docs/MDES_V3布局导航与贸易工作台重构方案与实施计划.md`） | `29d7463` |
| Batch 3 | `docs(worklog): 落盘基于 008432c 的 V3.0 布局导航与贸易工作台评审与重构工作记录`（`docs/MDES_V3布局导航与贸易工作台评审与重构工作记录.md`） | `b77fcb4` |
| 第三轮复审合并修订 | 原地修订上述 3 份文档并同步 `261202-MDES-SiteMap/docs/` 工作记录副本 | 工作区未提交（待审阅） |
