# MDES 阶段 5（顶栏导航、常驻搜索、知识产权与 SWG26、型号技术路线与页脚）改版工作记录

> **特性分支**：`feat/mvp-phase5-banner-search`（基于 `main @ f1b03bd` 切出，全程按批提交，未直接提交 `main`）  
> **实施日期**：2026-12-10  
> **关联文档**：  
> - [MDES_一期MVP精细化调整记录.md](./MDES_一期MVP精细化调整记录.md)（第一、六、七章同步更新）  
> - [ADR-008-v3-navigation-and-trade-workspace.md](./decisions/ADR-008-v3-navigation-and-trade-workspace.md)（阶段 5 修订补记已同步落盘）  
> - SiteMap 评审方案：`261202-MDES-SiteMap/docs/MDES_栏目与检索修订方案.md` 与 `MDES_顶部导航统一方案.html`

---

## 一、任务边界与执行原则

1. **已锁定的业务与信息架构决策**：
   - 顶栏一级栏目按 **9 槽**排列：`总览`、`报告与统计`、`注册准入`、`产品与采购`、`企业与机构`、`政策监管`、`知识产权`、`进出口贸易`、`SWG26 工作组`；顶部菜单最多两级，纯中文呈现资料或页面名称，不出现指标编号、建设阶段或工程黑话。
   - `知识产权` 下并列 **论文**（`/papers`，指标 36）、**专利**（`/patents`，指标 35）、**标准**（`/standards`，指标 37）。
   - `技术路线` 归位至具体型号档案（`/products/:slug`）的「规格参数」之后，彻底修复 `uMR 880`（3.0 T）与 `uMR Jupiter`（5.0 T）共用 `ultra-high-field-5t-mri` 专题链接的错配；跨型号比较归入「型号对比」（`/products?compare=...`）；历史 `/technologies` 路由平滑重定向，底层 `apps/web/src/pages/technologies/` 源码完整保留不硬删。
   - `SWG26 工作组` 设一级直达入口（`/swg26`），页面正式标题使用 **「全国医疗装备产业与应用标准化工作组」**，职责、管理归属、秘书处及在研计划严格以全国标准信息公共服务平台为准。
   - 全站所有公共页面常驻搜索框，提示语统一为 **「输入名称、主题或编号」**；点选建议直达资料，直接按回车查看全部结果；窄屏收起业务导航进入右侧抽屉，保留常驻搜索框。
2. **红线与数据纪律**：
   - 严守 ITEI 样式硬红线（零硬编码色值、零 Tailwind 默认色板、零 `dark:` 前缀、零任意值括号类、零 `rounded-md+` / `shadow-sm+`、仅 `@tabler/icons-react` 图标）与文案洁净度门禁（`copy-cleanliness.test.ts`）。
   - 严守 **零虚构红线**：论文、专利与 SWG26 已发布标准未经逐项官方核验绝不编造占位数据。
   - 原始 `apps/api/.wrangler/state/` 保持只读未改动；本地实机抽检与 E2E 均在独立副本 `.wrangler/state-v3-local` 与 `.wrangler/e2e` 上隔离运行。

---

## 二、前期调研与外部事实核验结论

在动手编码前，通过独立研究子代理同步完成两项前置核验：

1. **SWG26 工作组权威核验（全国标准信息公共服务平台及工信部/国家标准委公开公告）**：
   - 编号：`SAC/SWG26`；2022 年 8 月获国家标准委批准筹建，2022 年 11 月 14 日召开成立大会暨一届一次全体委员会议。
   - 业务指导单位：国家标准化管理委员会；日常管理单位：工业和信息化部、国家药品监督管理局；秘书处承担单位：机械工业仪器仪表综合技术经济研究所（ITEI）；第一届委员 101 名。
   - 官方登记与委员名录链接：`https://std.samr.gov.cn/search/orgDetailView?data_id=E5EEF3B35EB07228E05397BE0A0A2CA9`。
   - **关键防虚构发现**：在研国家标准计划 **`20243439-T-469`《医疗装备信息集成 基础模型》** 已明确核验归口 `SAC/SWG26`；而历史方案中提及的 `GB/T 46857.1-2025` 在全国标准信息公共服务平台未能直接核验其正式归口，因此本轮实施严格按零虚构原则**仅收录已核验在研计划 `20243439-T-469`**，「已发布标准」区块诚实呈现空态并附官方登记核查链接，不贸然填入未核实标准号。
2. **现代 Web 导航与中文输入法最佳实践核验**：
   - **WCAG 2.2 SC 2.4.11（Focus Not Obscured）**：若采用吸顶导航栏且滚动时隐藏第 1 行品牌/搜索栏，当键盘焦点通过 `/` 或 `Shift+Tab` 回到第 1 行时必须即时恢复第 1 行可见，避免焦点元素被视口上缘遮挡。
   - **WAI-ARIA APG Disclosure & Combobox**：站点导航下拉及主题菜单不得误用 `role="menu"` / `menuitemradio`；常驻搜索框采用 `role="combobox"` + `aria-controls` + `aria-activedescendant` + `role="listbox"` + `aria-live="polite"`。
   - **中文 IME 跨浏览器防坑（含 Safari WebKit Bug 165004）**：Safari 在确认拼音候选词时按回车可能先触发 `compositionend` 再触发 `keydown(Enter)` 且携带 `keyCode === 229`，必须采用 `isComposingRef` + `nativeEvent.isComposing` + `e.keyCode === 229` 三合一守卫。

---

## 三、相对原计划的主动优化与自主架构拍板

遵循「当前计划未必是最优解，发现更优工程/体验方案即自主拍板并留痕」的原则，本轮在落盘过程中对初版草图与计划做了 8 项关键升级：

| 序号 | 原计划 / 现状隐患 | 本轮主动优化方案 | 解决的核心问题 |
| --- | --- | --- | --- |
| 1 | 方案草图将品牌行、常驻搜索行与 9 槽导航拆成 3 行（约 136 px），且整块吸顶占屏过大 | 收敛为 **桌面 2 行紧凑页眉（实测 95 px）**：第 1 行 `48 px` 品牌 + 右侧常驻搜索框 + 主题设置，第 2 行 `40 px` 九槽单行导航 + `6 px` ITEI 双线；通过 `<header class="lg:sticky lg:-top-12">` **仅第 2 行（46 px）吸顶**，并在键盘聚焦第 1 行时自动切换 `lg:top-0` | 首屏正文多释放 ~41 px，滚动态仅占 46 px，同时满足 WCAG 2.2 SC 2.4.11 焦点不被遮挡 |
| 2 | 桌面与窄屏若分别在 `hidden lg:block` 与 `lg:hidden` 中挂载两份搜索组件，会产生双 `role="search"`、双 Hook 请求与 `/` 焦点冲突 | 采用 **单一 DOM 节点 Flexbox `order` 自动折行**（`order-4 basis-full lg:order-3 lg:w-80 xl:w-96`） | 全页（含 `/search`）恒定仅挂载 1 份 `<form role="search">`，零重复请求与无障碍地标冲突 |
| 3 | 初版仅用 `isComposingRef` + `nativeEvent.isComposing` 守卫输入法，存在 Safari `keyCode === 229` 及 React 19 `BeforeInputEventPlugin` 组合态残留风险 | 升级为 **三合一 IME 守卫 + `isComposing === false` 组合态自愈逻辑**，并同步补齐 `ScopedSearchBar`（后台）与 `HeaderSearchDialog`、`papers`、`patents` 全部搜索输入 | 彻底杜绝中文拼音态误提交、闪空或组合态卡死导致建议不刷新 |
| 4 | 公开页脚仍残留 `/admin`（数据管理）入口，且右侧文字紧贴斜切装饰；原 `max-w-7xl` 与 1200 px 轴线偏差 | 对齐 `max-w-content`（1200 px），右侧改设 `统计成果库 · 指标与统计口径 · SWG26 工作组`（移除公开 `/admin`，保留窄屏抽屉底部 `/admin`），通过 `px-4 lg:pr-20 xl:px-8` 精确避让右侧斜切装饰 | 公开政务门户与内部治理后台边界清晰，1024–1440 px 全宽度右文字零遮挡 |
| 5 | 公开 `/search` 混入内部后台「实时入库观测记录（`/admin/observations`）」并展示 `releaseId` UUID、`字典 202601`、4 位小数及已失效的 `tab=categories` 链接 | 彻底从公开建议与 `/search` 剥离内部观测记录（仅留 `/admin/observations` 核查）；重写 `buildLiveTradeSearchItems` 为两位小数不加千分位、中文自然期间并修复 `tab=hs`；`/search` 页内去除重复 `ScopedSearchBar`，仅展示有命中域的 L1 `h-8` 筛选标签并补齐服务异常提示 | 消除内部数仓黑话外泄、消除死链与双搜索框冗余 |
| 6 | 若线上/本地既有 D1 缓存库仍留存旧种子 `v2_catalog_records`（`uMR 880` 曾带旧 `tech_route_slug: "ultra-high-field-5t-mri"`），仅改新种子无法即时消除旧库错配 | 在 `ProductDetailPage` 采用 `extractTechnologyRoute(detail) ?? extractTechnologyRoute(seedRecord?.detail)` 结构化专属路线读取，彻底废弃旧 `tech_route_slug` 渲染分支 | 无论冷启动新库还是既有本地副本 `state-v3-local`，`uMR 880` 均精准展示 3.0 T 技术路线，绝不串链 5.0 T |
| 7 | `ThemeMenu` 仍使用 Radix `DropdownMenu`（`role="menu"` / `menuitemradio`），与原生 Disclosure 规范不一致 | 重写为纯原生 WAI-ARIA Disclosure（`aria-expanded` / `aria-controls` / `aria-pressed`），支持 Escape 精准恢复焦点与外部点击关闭 | 整站页眉实现 0 `role="menu"` 误用，键盘交互完全一致 |
| 8 | 实机多视口截图目视复查发现 `/swg26` 在研计划表末列「全国标准信息公共服务平台」在 1280 px 单字折行，以及 `/papers`、`/patents`、`/swg26` 空态存在双重嵌套边框 | 将 `/swg26` 末列拓宽至 `w-60` 并加 `whitespace-nowrap`；去除空态外层多余套框，使表格空态与已发布标准空态保持单层极简线条 | 消除视觉微瑕，全页版式与第一至四阶段零卡片公报风完全一致 |

> **另记一项测试基础设施修复**：`tests/reg-portal-and-demo.test.tsx` 在阶段 5 前存在既有 Vitest 未捕获异常（`ReferenceError: window is not defined`，系 TanStack Query 在 `root.unmount()` 后异步回调触发于 `vi.unstubAllGlobals()` 之后）。在 Batch 1 中通过在卸载前执行 `await qc.cancelQueries(); qc.clear();` 彻底根除，实现全仓零 Unhandled Errors。

---

## 四、分批提交台账（分支 `feat/mvp-phase5-banner-search`）

| 批次 | Commit SHA | 核心改造内容 | 门禁验证结果 |
| --- | --- | --- | --- |
| **Batch 1** | `2c65a08` | 9 槽两级紧凑顶栏（仅第 2 行吸顶 + WCAG 焦点显露）、纯中文原生 Disclosure 下拉与 `ThemeMenu`、1200 px 对齐 `AppFooter`（去公开 `/admin` 增 `SWG26 工作组`）、窄屏抽屉（17 公开项 + 底部 `/admin`）、`<title>` 统一为「ITEI 医疗器械产业数据平台」 | `tsc --noEmit` 0 错；`@mdes/web` 24/24 文件 176/176 单测全绿（含 `style-rules` 13/13）；`vite build` 通过 |
| **Batch 2** | `32503c4` | 单 DOM 常驻 `HeaderSearchBar`（WAI-ARIA Combobox + `/` 快捷键 + 三合一 IME 与自愈守卫）、8 域业务分组与历史参数兼容、隐藏公开搜索中的内部实时观测记录、`/search` 去重复搜索框与单搜索框极简改版、贸易检索项去 UUID/字典黑话/死链、补齐 SWG26 与型号技术路线直达 | `tsc --noEmit` 0 错；`@mdes/web` 24/24 文件 176/176 单测全绿（含 `style-rules` 13/13）；`vite build` 通过 |
| **Batch 3** | `e9ffa51` | 新建 `/papers`（指标 36）、`/patents`（指标 35）、`/swg26`（正式标题「全国医疗装备产业与应用标准化工作组」+ 核验在研计划 `20243439-T-469` + 诚实空态）；重构产品详情页「技术路线」紧随「规格参数」并修复 `uMR 880` 错配；更新 `v2-seed` / `buildCatalogRecordHref` / `system-v3`（35–37）与 `/technologies` 零闪烁兼容重定向 | 全仓三工作区测试全绿（`@mdes/shared` 86/86 含 `copy-cleanliness` 8/8、`@mdes/api` 123/123、`@mdes/web` 25/25 文件 181/181 含 `style-rules` 13/13）；`npm run build` + `build:demo`（25.54 MB）全通过 |
| **Batch 4** | 本次收口提交 | 对齐 7 份 Playwright E2E 脚本至阶段 5 新契约；修正窄屏 `<nav>` 隐藏类与 3 处实机目视微瑕；落盘本工作记录、`MDES_一期MVP精细化调整记录.md`（总览表 + 第六章 + 第七章终验汇总）与 `ADR-008` 阶段 5 修订补记 | 全仓三工作区测试 390/390 全绿；三端生产构建 + 离线演示包通过；Playwright 阶段 5 专项 E2E + 32 组 axe WCAG 2.1 AA 无障碍审计 54/54 全绿；10 组多视口实机截图目视验收通过 |

---

## 五、SiteMap 评审交付物同步情况

同步更新了 `C:\Users\61973\Desktop\Project\261202-MDES-SiteMap\docs\` 下的两份评审材料，确保方案、静态评审图与业务代码三方口径 100% 一致：

- `MDES_栏目与检索修订方案.md`：按业务仓库实际路由逐项标明「现状」与「建议」，补充 `报告与统计 → 统计成果库`、SWG26 官方核验边界及型号技术路线归位说明。
- `MDES_顶部导航统一方案.html`：依次呈现现状栏目树、新版 9 槽栏目树及 4 个核心样例（知识产权菜单、型号档案中的技术路线、全站搜索结果、SWG26 工作组首页），经无头 Chromium 在 **1280 / 1024 / 390 px** 实测全部 0 横向溢出。

---

## 六、终验实测证据汇总

1. **自动化单元测试（三工作区全绿，0 Unhandled Errors）**：
   - `@mdes/shared`：8 文件 86 项测试全通过（含 `copy-cleanliness.test.ts` 8/8，历史 SHA-256 锁定快照零破坏）。
   - `@mdes/api`：全量后端测试全通过。
   - `@mdes/web`：25 文件 181 项测试全通过（含 `style-rules.test.ts` 13/13 零样式违规、`phase5-ip-swg26-techroute.test.tsx` 5/5、`nav-and-shell-v3.test.tsx` 10/10、`header-search-and-brief.test.tsx` 10/10）。
2. **构建产物验证**：
   - `npm run build`（`@mdes/shared` + `@mdes/web` + `@mdes/api`）：`tsc --noEmit` 0 错误，生产静态包构建成功。
   - `npm run build:demo -w @mdes/web`：单文件离线演示包 `dist-demo/mdes-demo.html`（25.54 MB）构建成功。
3. **Playwright E2E 与 axe WCAG 2.1 AA 无障碍验证（独立沙箱端口 `:8788 / :5179`）**：
   - `01-readme-acceptance` + `02-shell`（6 视口 1440/1280/1200/1024/768/390 × 浅深主题零溢出零截断零碰撞、仅第 2 行吸顶、常驻搜索、原生 Disclosure 主题菜单、1200 px 页脚、390 px 抽屉）+ `06-review-regressions`（搜索与隐藏内部观测回归）+ `04-a11y`（`/`, `/search`, `/papers`, `/patents`, `/swg26`, `/products/umr-jupiter`, `/products/umr-jupiter?section=technology`, `/standards` × 桌面/手机 × 浅/深共 32 组 WCAG 2.1 A/AA 审计）：**54 项全部通过，0 无障碍违规**。
   - 注：全量旧 E2E 脚本中存在与前序阶段（阶段 2/3/4）文案演进相关的历史断言（如 `05-refactor-alignment` 旧首页文案、`06` #6 旧按钮名 `导出图卡(SVG)`、`08` 旧 `注册证书` 页签、`09` 既有 390 px `/regulation/registrations` 与 `/system/02` 表格横宽 481 px），均非阶段 5 引入，已如实记录留待后续跨阶段 E2E 专项清理。
4. **本地隔离库（`state-v3-local`）实机多视口目视抽检（10 组截图）**：
   - 覆盖 1440 / 1280 / 1024 / 390 px 视口及 `/`、`知识产权` 下拉、`/search?q=磁共振`、`/swg26`、`/products/umr-880?section=technology`、`/papers`、`/patents` 与底部页脚；
   - 全 10 组实测 `scrollWidth === innerWidth`（0 px 横向溢出）、桌面页眉实高 `95 px`、移动端 390 px 页眉实高 `102 px`、全页恒为 `1` 个 `form[role="search"]`，滚动吸顶与目视微瑕均已验证清零。

---

## 六、一期 MVP 引导视觉分层、在建门控与两篇旗舰报告重写（2026-12-10 补充批次）

### 6.1 顶栏主次视觉分层与首页「一期已开放」直达引导
- **九槽顺序不改、主次清晰区分**（`apps/web/src/app/nav.ts`、`components/itei/app-header.tsx`、`nav-disclosure.tsx`）：
  - 4 个一期已开放槽（`总览`、`报告与统计`、`注册准入`、`进出口贸易`）以深蓝粗体与细微天蓝指示点突出；
  - 5 个在建槽（`产品与采购`、`企业与机构`、`政策监管`、`知识产权`、`SWG26 工作组`）统一降为 `text-ink-muted` 柔灰，并在 `>=1280px` 按钮/链接内部一体展示 `在建` 弱提示（点击/悬停/焦点环一体，且不设冲突 `aria-label`，通过 WCAG 2.1 SC 2.5.3 `label-content-name-mismatch` 与对比度 AA 校验）；移动端右侧抽屉同步区分 `已开放` / `正在建设`。
  - 「报告与统计」下拉直接露出 6 项高频入口：`产业链专题报告`、`大规模设备更新报告`、`研究报告目录`、`统计成果库`、`企业名录（275 家）`、`指标与统计口径`。
- **首页「一期已开放」横向导览条**（`apps/web/src/components/layout/mvp-quick-strip.tsx`、`pages/overview/index.tsx`）：紧贴页眉下方一键直达全部 6 项核心已完成内容；公共页脚右栏同步收口为 `统计成果库 · 研究报告 · 指标与统计口径`。

### 6.2 五大在建板块统一「正在建设」遮罩（保留 100% 底层代码与数据）
- **无删改门控架构**（`apps/web/src/components/layout/under-construction-gate.tsx`、`app/router.tsx`）：
  - 针对 `产品与采购`（`/products*`、`/markets*`）、`企业与机构`（`/enterprises*`、`/institutions`）、`政策监管`（`/policies`、`/sources`）、`知识产权`（`/papers`、`/patents`、`/standards`）与 `SWG26 工作组`（`/swg26`）共计 13 条路由统一包裹 `UnderConstructionGate`，按需延迟加载底层页面 chunk；`/system` 与 `/policies/guidelines` 保持开放。
  - 配图采用 Imagen 生成的极简轴测（Isometric）矢量示意图（`apps/web/src/assets/visuals/under-construction.jpg`，无内置文字，与 ITEI 蓝白色板一致），页面下方提供 6 项一期已开放内容快捷入口。
  - 所有既有页面组件、API 与种子数据 100% 完整保留，URL 附加 `?preview=1` 可随时直通查看底层完整页面。

### 6.3 两篇旗舰研究报告重写与智库双栏去 AI Slop 阅读版式
- **最新真实数据与官方政策核验**（`packages/shared/src/statistics.ts`、`packages/shared/src/v2-seed.ts`、`apps/api/src/v2-store.ts`、`apps/web/src/demo/demo-api.ts`）：
  - 重写《中国医疗器械产业链运行监测与高端医学影像专题报告（2026年版）》（`mdes-2026q3-high-end-imaging-report`，4 章 6 嵌图：2022–2026.10 海关进出口总览、磁共振整机 vs 零件反转至 75.88%、11 大品类进口 CR3、联影 2021–2025 研发占比、275 家企业名录、5.0T uMR Jupiter vs 3.0T uMR 880 规格对照）。
  - 重写《医疗卫生装备大规模设备更新与重点攻关任务专题报告（2026年版）》（`mdes-topic-equipment-renewal-policy`，4 章 4 嵌图：贯通 2024–2026 六份核验官方文号——国发〔2024〕7 号、发改社会〔2024〕737 号〔2024 年 5 月〕、发改环资〔2024〕1104 号、发改环资〔2025〕13 号、发改环资〔2025〕1745 号〔2025 年底〕及国卫财务函〔2026〕131 号，配套工信厅联科函〔2023〕218 号、41 项三通道注册实采、32 款官方实拍图鉴、2022–2025 出口增速与 2026 年 10 月最新月报）。
  - 两篇报告内部引文仅指向已开放页面与核验官方 URL，零链入在建页；其余 2 篇旧报告保留底层兼容路由并从 `/reports` 主目录与首页精选隐藏；升级 `ensureV2SeededOnce` 在既有 D1 上幂等刷新更新后的 `catalog_record`，绝不改动 `statistic_version` 历史哈希。
- **去 AI Slop 阅读版式与多形态内嵌渲染**（`apps/web/src/pages/reports/index.tsx`、`pages/report-detail/index.tsx`、`content/issue.ts`）：
  - `/reports` 去除假封面缩略图与冗余下拉筛选，聚焦双旗舰刊物目录。
  - `/reports/:slug` 升级为智库年报双栏版式（左 3 列吸顶目录与出版溯源说明 + 右 9 列舒适行宽多段正文、HashRouter 安全的 `[N]` 角标按钮与文末 `#report-references` 编号溯源表）；图卡按 `output_form` 智能分派 `SpecificationRenderer`、`MatrixTableRenderer`、`BriefingRenderer` 与交互式 `StatisticFigure`，消除双横线与原始哈希噪音。

### 6.4 验证门禁汇总
- **全工作区 TDD 单测**：`npm test` 全绿（`@mdes/shared` 86/86 含 `copy-cleanliness.test.ts` 8/8；`@mdes/api` 全绿含 D1 刷新回归；`@mdes/web` 191/191 含新增 `mvp-banner-and-construction-gate.test.tsx` 6/6、`flagship-reports-editorial.test.tsx` 4/4 与 `style-rules.test.ts` 13/13）。
- **生产与离线演示构建**：`npm run build` 与 `npm run build:demo -w @mdes/web`（`dist-demo/mdes-demo.html`, 26.28 MB）全绿。
- **Playwright E2E + axe WCAG 2.1 AA**：`01-readme-acceptance.spec.ts`、`02-shell.spec.ts` 全绿；`04-a11y.spec.ts` 覆盖桌面/手机 × 浅色/深色核心路由 **36/36 通过、0 axe 违规**。
- **实机多视口目视审验**：针对本地 `http://127.0.0.1:5174/`（后端 `http://127.0.0.1:8787/`）完成 15 组实机截屏（1440 / 1280 / 1024 / 390 px），全部 `0 px` 溢出、零控制台报错、零坏图。
