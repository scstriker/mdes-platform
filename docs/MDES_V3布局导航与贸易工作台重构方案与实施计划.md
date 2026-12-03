# MDES V3.0 全站布局导航与贸易研究工作台重构方案与实施计划

- 修订日期：`2026-12-03`（经第三轮独立复审修订并合并定稿，可直接作为后续工程开发唯一施工手册）
- 适用仓库：`mdes-platform`（基线 `origin/feat/reg-admission` @ `008432c`，已含 PR #6 极简 UI、PR #7 海关实采 D1 同步及 ADR-007 注册解析域、FTS5 `reg_hits` 与 5 条磁共振真实 UDI）
- 文档分支：`docs/v3-nav-and-trade-layout`（代码实施时基于 `008432c` 新建工程分支 `feat/v3-nav-and-trade-workspace`）
- 架构决策：[ADR-008 按 V3.0 指标体系重构全站导航、统一检索与贸易研究工作台](./decisions/ADR-008-v3-navigation-and-trade-workspace.md)（承接 [ADR-007](./decisions/ADR-007-registration-parsing-and-udi.md)）
- 关联依据：[CLAUDE.md](../CLAUDE.md)、[ITEI 设计系统 AGENTS.md](../apps/web/design/itei/itei-design-system/AGENTS.md)、[ADR-004](./decisions/ADR-004-trade-publication.md)、[ADR-006](./decisions/ADR-006-minimalist-publication-ui.md)、[MDES_V3布局导航与贸易工作台评审与重构工作记录.md](./MDES_V3布局导航与贸易工作台评审与重构工作记录.md)
- 权威指标原件：`261202-MDES-SiteMap/docs/医疗器械产业数据系统指标体系_V3.0_简报及三级指标解释.docx`（6 个一级指标、14 个二级指标、33 个三级指标）

## 一、重构目标与硬性工程门禁

本方案在 `008432c` 既有底座之上，将当前仅露出两个入口的前台外框、存在搜前下拉且归域与竞态有缺陷的检索体系、以及存在首屏倒置与跨年曲线断崖的贸易页，重构为与《指标体系 V3.0》同构、单快照一致、导出可重放且性能不退化的出版与研究工作台。

施工全程执行六项硬门禁：

1. **样式与 Token 门禁**：通过 `npm run tokens:check -w @mdes/web` 与 `apps/web/tests/style-rules.test.ts`（零硬编码色值、零 `dark:` 前缀、零 Tailwind 任意值 `foo-[bar]`、零 `rounded-md` 及以上圆角、零默认投影、仅用 Tabler Icons、不生成 `public/404.html`）。
2. **零新增第三方 UI 依赖**：导航 Disclosure 面板、视口懒加载与单税号行内展开均基于原生 React/DOM 与现有 ITEI/shadcn 原语实现。
3. **性能与索引门禁**：搜索弹层保持按需懒加载并加 `150 ms` 防抖与缓存复用；`/trade` 读接口保持 `rows_read === 1`（`trade-g4-query-plan.test.ts`）；ECharts 仅在接近视口时初始化且搜索不卸载；保护 `reg-api.test.ts` 7 项 `EXPLAIN QUERY PLAN` 零全表扫描门禁与注册页防 N+1 机制。
4. **文案与字节锁门禁**：严格通过 `packages/shared/tests/copy-cleanliness.test.ts`（禁止在共享文案与报告生成器出现 `HS8`、`USD`、`R&D`、`Top 8`、`Top 10`、`闭环`、`穿透`、`链路`、`跃迁`、`全景`、`一等公民` 等词；**不得改动** `V2_SEED_STATISTICS` 中被 SHA-256 字节锁定的 11 份统计与 5 个历史版本定义，L277–409）。
5. **无障碍与多视口门禁**：所有公开路由通过 `1440×900`、`1024×768`、`390×844` 浅深双主题 WCAG 2.1 AA（`04-a11y.spec.ts` 140 项核查与 `09-registration-parsing-udi.spec.ts` AC-026）及零横向溢出验收。
6. **分批原子提交门禁（`CLAUDE.md` 第 28 行）**：每个实施批次同步更新引起断言变化的测试，独立通过 `npm test`、`npm run build` 及本批受影响 E2E 后提交；绝不触碰 `apps/api/.wrangler/state/` 实采库、`data/customs-raw/` 与 `0011` 迁移表。

---

## 二、全站信息架构、生产容量规范与路由高亮

### 2.1 桌面顶栏 8 槽与 V3.0 一期范围真值对照

严格对照《医疗器械产业数据系统指标体系 V3.0 简报及三级指标解释.docx》原表（共 33 项三级指标）：
- **一期纳入（`√`，共 9 项）**：`01, 02, 03, 05, 12, 13, 24, 28, 38`。
- **一期部分纳入（`部分`，1 项）**：`23`（国家及地方医疗器械政策条款）。
- **非一期（`—`，共 23 项）**：`04, 06`（产品技术档案）、`07–11, 14–16`（上市企业经营/研发/境外年报）、`19–22, 25–27, 29, 30, 32, 35–37`。

下表严格区分“指标一期范围（Word 原表）”与“当前页面已有展示功能”，前端下拉面板的一行范围提示不得将非一期指标（如 `06`、`14–16`）误标为一期，也不得将 `23` 的“部分”标成完整一期：

| 顶栏顺序 | 槽位标签 | 交互 | 对应 V3.0 域 | 目标目的地与规范路由 | 指标一期范围（Word 原表） | 面板内范围提示（含当前页面已有展示功能） |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `总览` | 直达 | 门户首页 | 产业总览 `/` | 跨领域总览 | — |
| 2 | `注册准入` | 直达 | 一、审评注册与上市准入（01–04） | 注册与准入 `/regulation/registrations` | `01, 02, 03` √；`04` — | —（已落盘创新/优先解析与证书检索） |
| 3 | `产品` | Disclosure（2 项） | 二、产品（05–08） | 产品型号与 UDI `/products`<br>招采与临床装机 `/markets` | `05` √；`06, 07, 08` — | 05 真实磁共振 UDI-DI（一期），当前页附型号技术档案与双型号对比展示<br>07 政府招采成交、08 配置许可（非一期扩展，当前页提供示范记录） |
| 4 | `企业机构` | Disclosure（2 项） | 三、企业与机构（09–22） | 企业研究档案 `/enterprises`<br>研发与服务机构 `/institutions` | `12, 13` √；`09–11, 14–16, 19–22` — | 12 单项冠军、13 上市企业名录（一期），当前页附代表企业年报样例与多企对标<br>19–22 创新平台、临床医学中心与检验机构（非一期扩展） |
| 5 | `政策监管` | Disclosure（3 项） | 四、政策与监管（23–32） | 产业政策条款 `/policies`<br>注册审查指导原则 `/regulation/registrations?tab=guideline`<br>官方年报与来源 `/sources` | `24, 28` √；`23` 部分；`25–27, 29, 30, 32` — | 23 国家及地方产业政策条款（一期部分）<br>24 国家药监局现行注册审查指导原则（一期）<br>28 官方注册年报、运行报告及原件溯源（一期） |
| 6 | `知产标准` | Disclosure（2 项） | 五、知识产权与标准（35–37） | 国家与行业标准 `/standards`<br>技术路线与前沿文献 `/technologies` | `35, 36, 37` — | 37 医疗器械国家标准与行业标准（非一期扩展，含废止别名纠偏）<br>35–36 专利、临床文献与核心技术路线（非一期扩展） |
| 7 | `进出口贸易` | 直达 | 六、进出口贸易（38） | 进出口贸易 `/trade` | `38` √ | —（一期核心，中国海关实采月度对账发布） |
| 8 | `报告与口径` | Disclosure（3 项） | 跨领域产出与口径底座 | 研究报告 `/reports`<br>统计成果库 `/statistics`<br>V3.0 指标与口径 `/system` | 平台基础能力 | 季度专题报告与版本锁定引用图卡<br>跨领域已发布单栏统计简报<br>33 项三级指标释义、实时聚合图表与一期边界 |

### 2.2 生产 ITEI 样式 1024 px 与 390 px 顶栏容量规范

对照生产样式 `apps/web/src/components/itei/app-header.tsx`（L53–136）、`logo.tsx`（L11–13）、`components/ui/button.tsx`（L10–36）与 `itei-utilities.css`（L35–40），原生产容器（`px-8`、`gap-4`、`lg:gap-5`）下 8 槽导航宽 `685 px`，导致 `1024 px` 仅余 `95 / 98 px` 截断 10 字平台名（需 `200 px`）；同时窄屏右侧增加第 3 个 `40×40 px` 菜单按钮后，工具区宽 `128 px`，在 `390 px` 同样会截断 `20 px` 平台名。

生产实施采用纯 Tailwind 标准类（零任意值，通过 `style-rules.test.ts`），完整保留 8 槽、5 个下拉箭头、10 字平台名、`15 px` `button` 导航字号及 `40×40 px`（`size-10`）触控尺寸：

| 元素 | 生产文件与位置 | 目标 Tailwind 类 | 精确计算尺寸 |
| --- | --- | --- | --- |
| `<header>` 内层容器 | `app-header.tsx:54` | `mx-auto flex h-14 w-full max-w-content items-center gap-2 px-3 md:px-4 xl:gap-4 xl:px-8` | `<768`：`px=12, gap=8`；`768–1279`：`px=16, gap=8`；`≥1280`：`px=32, gap=16` |
| 平台标题 | `app-header.tsx:58` | `min-w-0 flex-1 truncate title-nav text-brand-navy md:title-header` | `<768`：`16 px / 22 px / 600`（需 `~163 px`）；`≥768`：`20 px / 28 px / 700`（需 `~200–204 px`） |
| 桌面主导航 `<nav>` | `app-header.tsx:60` | `hidden h-full shrink-0 items-center lg:flex lg:gap-1.5 xl:gap-4` | `1024–1279`：槽间距 `6 px`；`≥1280`：槽间距 `16 px`；`lg` 以下隐藏 |
| Disclosure 触发器 | `nav-disclosure.tsx` | `inline-flex items-center gap-0.5 xl:gap-1 border-b-2 py-1 button whitespace-nowrap` | 箭头间距 `2 px`（`1024–1279`）/ `4 px`（`≥1280`），字号恒为 `15 px` |
| 右侧工具区 | `app-header.tsx:118` | `flex shrink-0 items-center gap-0 md:gap-1` | `<768`：3 按钮共 `120 px`；`768–1023`：3 按钮共 `128 px`；`≥1024`：2 按钮共 `84 px` |

**生产样式无头 Chromium 内存探针实测结果**（加载真实 `tokens.css` 与 `itei-logo.png`，覆盖 `1440 / 1280 / 1200 / 1024 / 768 / 390 px` × 浅深双主题 × 微软雅黑 / 黑体 / 宋体共 36 组，**36/36 通过，零失败**）：

| 视口 | 字体 | 浅色导航宽 / 标题实得宽（需宽） | 深色导航宽 / 标题实得宽（需宽） | 标题截断 / 换行 / 碰撞 / 溢出 |
| --- | --- | --- | --- | --- |
| `1024 px` | 微软雅黑 / 黑体 | `577 px` / `259 px`（`200 px`） | `577 px` / `262 px`（`200 px`） | 均无（余量 `+59~62 px`） |
| `1024 px` | 宋体（最宽回退） | `607 px` / `229 px`（`204 px`） | `607 px` / `227 px`（`204 px`） | 均无（余量 `+23~25 px`） |
| `1200 px` | 微软雅黑 | `577 px` / `435 px`（`200 px`） | `577 px` / `438 px`（`200 px`） | 均无 |
| `1280 / 1440 px` | 微软雅黑 | `657 px` / `299 px`（`200 px`） | `657 px` / `302 px`（`200 px`） | 均无 |
| `768 px` | 微软雅黑 | 抽屉态（工具区 `128 px`）/ `544 px` | 抽屉态（工具区 `128 px`）/ `547 px` | 均无 |
| `390 px` | 微软雅黑 / 宋体 | 抽屉态（工具区 `120 px`）/ `185 px`（`163–166 px`） | 抽屉态（工具区 `120 px`）/ `180 px`（`163–166 px`） | 均无（余量 `+14~22 px`） |

> 注：以上为生产样式内存探针验证结果；生产环境接入 Vite 与真实页面渲染后，须在 Impl Batch 1 与 Batch 4 用 Playwright 复验上述全部 6 档视口 × 浅深主题，并直接检查 `scrollWidth <= clientWidth`、`getBoundingClientRect()` 无重叠与导航单行高度。

### 2.3 共享注册页签解析、query 感知高亮与重定向规则

为消除 `nav.ts` 与 `apps/web/src/pages/registrations/index.tsx`（L271–286）的判定分叉，新增共享纯函数模块 **`apps/web/src/lib/registrations/tab-resolver.ts`**，由 `registrations/index.tsx` 与 `nav.ts` 共同调用：

```ts
export type RegTabKey = "innovation" | "priority" | "cert" | "guideline";

function normalizeRegTabToken(raw: string | null | undefined): RegTabKey | null {
  const v = raw?.trim().toLowerCase() ?? "";
  if (v === "priority") return "priority";
  if (v === "innovation" || v === "innov") return "innovation";
  if (v === "cert" || v === "reg") return "cert";
  if (v === "guideline") return "guideline";
  return null;
}

export function resolveRegistrationTab(
  search: string | URLSearchParams,
  opts?: { hasInnovationSeedMatch?: (regNo: string) => boolean; isValidRegNo?: (q: string) => boolean },
): RegTabKey {
  const sp = typeof search === "string" ? new URLSearchParams(search) : search;
  // 1. 显式参数优先级严格为 tab > subkind > channel
  const explicit =
    normalizeRegTabToken(sp.get("tab")) ??
    normalizeRegTabToken(sp.get("subkind")) ??
    normalizeRegTabToken(sp.get("channel"));
  if (explicit) return explicit;

  // 2. id 前缀推断（补齐 v2-seed 的 reg-gd-*、reg-priority-*、cert-* 与 innov:*）
  const id = sp.get("id")?.trim() ?? "";
  if (id.startsWith("priority:") || id.startsWith("reg-priority-")) return "priority";
  if (id.startsWith("reg-cert-") || id.startsWith("cert-")) return "cert";
  if (id.startsWith("gd-") || id.startsWith("reg-gd-")) return "guideline";
  if (id.startsWith("innov:")) return "innovation";

  // 3. 注册证号回退（仅区分 innovation vs cert，不影响顶栏归属）
  const q = sp.get("q")?.trim() ?? "";
  if (q && opts?.isValidRegNo?.(q) && !opts.hasInnovationSeedMatch?.(q)) {
    return "cert";
  }
  return "innovation";
}
```

**顶栏高亮函数 `resolveActiveNavKey(pathname: string, search: string): TopNavKey | null`（`apps/web/src/app/nav.ts`）**：
- `pathname === "/"` → `"overview"`
- `pathname === "/regulation/registrations"` → `resolveRegistrationTab(search) === "guideline" ? "policy" : "registration"`
- `pathname` 匹配 `/products*` 或 `/markets*` → `"product"`
- `pathname` 匹配 `/enterprises*` 或 `/institutions*` → `"enterprise"`
- `pathname` 匹配 `/policies*` 或 `/sources*` → `"policy"`
- `pathname` 匹配 `/standards*` 或 `/technologies*` → `"ip-standard"`
- `pathname` 匹配 `/trade*` → `"trade"`
- `pathname` 匹配 `/reports*`、`/statistics*`、`/system*` → `"report-system"`
- `/search`、`/__design`、`/admin*` 及未匹配通配 404 → **`null`**（绝不高亮任何业务槽位）

**必须通过的路由与高亮验收用例**：
- `/regulation/registrations?tab=guideline` 与 `?subkind=guideline` → 页签 `guideline`，唯一高亮 `政策监管`
- `/regulation/registrations?tab=cert&subkind=guideline` → `tab` 优先，页签 `cert`，唯一高亮 `注册准入`
- `/regulation/registrations?id=gd-01` 与 `?id=reg-gd-mri-2024` → 页签 `guideline`，唯一高亮 `政策监管`
- `/regulation/registrations?q=国械注准20223061141&tab=cert` 与 `?tab=cert&q=国械注准20223061141` → 语义完全一致，页签 `cert`，高亮 `注册准入`
- `/reports?tab=guidelines&q=磁共振` → `reportsLegacyRedirectLoader`（`router.tsx:107-112`）与 `reports/index.tsx:42-52` 重定向至 `/regulation/registrations?tab=guideline&q=磁共振`（保留有效筛选词），唯一高亮 `政策监管`
- `/products?channel=innov&q=联影` → `productsLegacyRedirectLoader`（`router.tsx:88-90`）与 `products/index.tsx:114-118` 重定向至 `/regulation/registrations?tab=innovation&q=联影`（`innov→innovation`、`reg→cert`、`priority→priority`，保留有效筛选词），唯一高亮 `注册准入`
- `/search`、`/__design`、`/not-a-real-route` → 顶栏业务高亮计数为 `0`
- 同步修复 `registrations/index.tsx` 三个既有细节：`resetFilters()`（L442–452）一并清空 `channelParam`/`subkindParam`；`RegistrationRecordRow`（L1105–1128）补齐 `highlighted={focusedId === rec.id || focusedId === rec.slug}` 样式；切走 `cert` 时避免遗留 `channelParam === "reg"` 误过滤创新证书（L218, L371）。

### 2.4 Disclosure 面板、窄屏抽屉、后台外框与 HashRouter 锚点规范

1. **原生 WAI-ARIA Disclosure（新增 `apps/web/src/components/itei/nav-disclosure.tsx`）**：
   - 触发器为稳定挂载的原生 `<button type="button" aria-expanded={open} aria-controls={panelId}>`（**绝不因开合重挂 DOM 节点或更改 `key`**，防止焦点跌回 `document.body`）；面板为语义化 `<ul><li><Link>`，不使用 `role="menu"` / `role="menuitem"`。
   - 键盘与指针交互：点击展开/收起且同一时刻至多展开一个面板；面板打开后 `Tab` / `Shift+Tab` 顺序遍历，焦点移出容器时自动收起；按 `Escape` 立即收起并将焦点归还触发按钮；点击面板外收起；监听 `location.pathname + location.search`（覆盖同路径换 query，例如从 `/regulation/registrations` 切到 `?tab=guideline`）自动关闭已开面板。
   - 右侧两槽（`知产标准`、`报告与口径`）面板右对齐（`right-0`），直角边框与上深蓝饰线（`border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal`）。
2. **窄屏（`<1024 px`）顶栏菜单抽屉与页脚承接**：
   - 从 `AppShell`（`app-shell.tsx:81, 125`）移除公开门户 `<TabBar />` 与外层 `pb-tabbar` 内边距（`TabBar` 保留在 `components/itei/tab-bar.tsx` 供非门户 App 复用）。
   - `AppFooter`（`app-footer.tsx:19`）切换为 `hidden lg:flex`（与 `1024 px` 桌面断点统一）。
   - 在 `AppHeader` 右侧动作区新增 `lg:hidden` 菜单按钮（`IconMenu2`，`size-10`，`aria-label="打开全站导航菜单"`，`aria-expanded`），复用 `components/ui/sheet.tsx` 展开抽屉；抽屉完整包含“产业总览 + V3.0 六大一级指标 + 报告与口径 + 平台入口（明确承接原页脚的 `/statistics`、`/system`、`/admin`）”，精确标出当前 `aria-current="page"` 项，关闭时焦点归还菜单按钮。
3. **后台侧栏、`/observations` 重定向与 `/__design`**：
   - `AdminShell`（`admin-shell.tsx:18, 47`）：保留独立左侧治理栏（`ADMIN_NAV`）；改用 `useMatches()` 读取子路由 `handle.title` 传给 `useDocumentTitle`（如 `导入记录 · 数据后台`）；主容器由 `max-w-7xl` 统一对齐 `AppHeader` 的 `max-w-content`（`1200 px`）；`AppShell`（`app-shell.tsx:24`）改为直接传 `title?.title`，消除 `useDocumentTitle`（`lib/theme.ts:67`）重复追加两段平台名。
   - `/observations` 维持 `PreserveQueryRedirect` 至 `/admin/observations`（`router.tsx:178`）。
   - `/__design`（`pages/design/gallery.tsx`）：新增 `NavDisclosure` 与新版 8 槽 `AppHeader` 验收样例，并将 L123–125、L587、L590 的旧路由 `/indicators`、`/observations`、`/import` 与 `pages/indicator/data-tab.tsx:275` 的 `/observations?batch_id=` 同步更新为 `/admin/*`。
4. **HashRouter 页内锚点安全契约（`router.tsx:218-221` 离线演示版 `createHashRouter`）**：
   - 禁止在公开页或后台页使用裸 `<a href="#...">`（在 `HashRouter` 下会覆写整段 `location.hash` 触发 404）：
     - `app-shell.tsx:83` 与 `admin-shell.tsx:25` 的“跳到主要内容”链接改为 `onClick={(e) => { e.preventDefault(); const el = document.getElementById("main"); el?.focus(); el?.scrollIntoView(); }}`。
     - `pages/report-detail/index.tsx:227` 的章节目录 `<a href="#ch-...">` 改为 `<button type="button">` 调用 `scrollIntoView`。
     - `/trade` 页内四个锚点（`数据查询`、`统计图表`、`态势研判`、`来源与口径`）全部用 `<button type="button">` 触发平滑滚动（点击“来源与口径”时同步打开底部 `<details>`）。
   - 跨页深链（如 `<Link to="/trade?tab=hs&q=90181310#trade-query">`）在 `BrowserRouter` 与 `HashRouter` 下均会正确设置 `useLocation().hash`。`/trade` 通过 `useEffect([location.hash, snap?.period])` 显式滚动至 `#trade-query`、历史别名 `#trade-directory-heading`（映射到查询区）、`#trade-figures`、`#trade-analysis`、`#trade-source`（自动展开 `<details>`）及 `#fig-trade-concentration`。

### 2.5 全仓旧参数、旧链接与旧贸易锚点排查清理清单

下表基于全仓逐行核查结果制定，严格保留历史参数向后兼容，并按实施批次拆分落地，避免 Batch 2 产生悬空锚点：

| 源码文件与行号 | 现状问题 | 目标改法与兼容策略 | 落地批次 |
| --- | --- | --- | --- |
| `apps/web/src/app/router.tsx:88-90, 107-112` | `productsLegacyRedirectLoader` 原样透传 `channel=`；`reportsLegacyRedirectLoader` 输出 `subkind=guideline` | 分别规范化为 `tab=innovation\|cert\|priority` 与 `tab=guideline`（保留 `q` 等其余有效参数）；注册页继续兼容直接访问旧参数 | Batch 1 |
| `apps/web/src/pages/products/index.tsx:114-118`<br>`apps/web/src/pages/reports/index.tsx:42-52` | 组件级兜底重定向仍输出旧 `channel=` 与 `subkind=guideline` | 同上规范化为 `tab=`，保留有效筛选 | Batch 1 |
| `apps/web/src/pages/design/gallery.tsx:123-125, 587, 590`<br>`apps/web/src/pages/indicator/data-tab.tsx:275` | 指向旧路径 `/indicators`、`/observations`、`/import` | 改为 `/admin/indicators`、`/admin/observations`、`/admin/import`（保留旧路由重定向兼容） | Batch 1 |
| `apps/web/src/content/issue.ts:255, 305` | 首页创新读数与轮播均指向 `?channel=innov` | `stat-innov`（56 件）改链 `/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1`；轮播 `slide-medtech` 改链 `/regulation/registrations?tab=innovation&stage=approved`（标明“精选已获批案例”） | Batch 2 |
| `apps/web/src/content/system-v3.ts:739`<br>`apps/web/src/pages/policies/index.tsx:78`<br>`apps/web/src/pages/technologies/index.tsx:365` | 指向旧参数 `?subkind=guideline` | 统一升级为 `/regulation/registrations?tab=guideline`（保留既有 `&q=`） | Batch 2 |
| `apps/web/src/lib/search/search-index.ts:128, 131, 551`<br>`packages/shared/src/statistics.ts:1128` | `search-index.ts` 指导原则输出 `subkind=guideline`、优先审批输出 `tab=cert`；`buildCatalogRecordHref` 注册记录缺 `tab=` | `search-index.ts` 与 `buildCatalogRecordHref` 按 `subkind` 输出规范 `tab=guideline \| priority \| innovation \| cert`（保留 `q=`） | Batch 2 |
| `apps/web/src/lib/search/search-index.ts:441,463,485,680,706,731`<br>`apps/web/src/pages/search/index.tsx:42` | 贸易链接使用 `#trade-directory-heading`（实时项已带 `period=` 与 `tab=`） | Batch 2 暂保持 `#trade-directory-heading`；Batch 3 `/trade` 挂载 `id="trade-query"` 并兼容 `#trade-directory-heading` 后，统一升级为 `#trade-query`，**严格保留既有 `period`、`tab` 与 `q`** | Batch 3 |
| `apps/web/src/pages/product-detail/index.tsx:594`<br>`apps/web/src/pages/enterprise-detail/index.tsx:574`<br>`apps/web/src/pages/markets/index.tsx:406, 412`<br>`apps/web/src/pages/statistic-detail/index.tsx:984` | 使用 `/trade?q=<hs8>`（缺 `tab=hs` 与锚点） | Batch 3 统一升级为 `/trade?tab=hs&q=<hs8>#trade-query` | Batch 3 |
| `apps/web/src/content/issue.ts:331, 341` | 指向 `/trade#fig-trade-concentration` | 保留链接有效；Batch 3 由 `/trade` 的 `useLocation().hash` 滚动监听保证 HashRouter 下准确滚动至集中度图 | Batch 3 |
| `packages/shared/src/v2-seed.ts:110,118,203,211,219,811`（统计种子）与 `:990,1084,1164,1165,1814,2009`（目录/报告种子） | `V2_SEED_STATISTICS` 含历史 `drill_href`（`?channel=reg/innov`、`?subkind=guideline`、`/trade?q=`） | **`V2_SEED_STATISTICS` 受 `copy-cleanliness.test.ts:277-409` SHA-256 字节锁定，严禁改写**；由运行时 `resolveRegistrationTab` 与 `/trade` 默认 `hs` 保证旧链 100% 正常落点；目录/报告非锁定引用按需兼容 | 运行时兼容 |

---

## 三、统一全站搜索、V3.0 六域映射、全页前 8 与标识符直达

### 3.1 完整 `kind + subkind -> V3.0 域` 统一映射表

同时改造 `apps/web/src/lib/search/search-scopes.ts`、`search-index.ts`、`pages/search/index.tsx`、`packages/shared/src/statistics.ts`（L1106–1117 `UnifiedSearchHit` 新增可选 `subkind?: string | null`）、`apps/api/src/v2-store.ts`（L1090 透传 `subkind`）与 `apps/web/src/demo/demo-api.ts`（L1668–1714 同步透传 `subkind`），实现本地目录、`v2_hits`、`reg_hits`、`/search` 白名单、计数 Tab 与深链六处完全一致：

| V3.0 域 / 结果页 Tab | `PublicSearchScope` | `PublicScopeParam` | 本地目录 `kind + subkind` | 服务端 `v2_hits` | 服务端 `reg_hits` | 规范深链（`subpageHref`） |
| --- | --- | --- | --- | --- | --- | --- |
| 全部结果 | `"/search"` | `"all"` | 汇总全部域 | 汇总全部域 | 汇总全部域 | — |
| 注册准入（域一） | `"/regulation/registrations"` | `"registrations"` | `registration`（`subkind ∈ {innov, reg, priority}`） | `group="registration"` 且 `subkind !== "guideline"` | `kind="innovation"` / `"priority"` | 审评：`/regulation/registrations?tab=<innovation\|priority>&id=<id>`；证书：`/regulation/registrations?tab=cert&q=<code_or_q>` |
| 产品与招采（域二） | `"/products"` | `"products"` | `model` + `market_deal`（招采归产品） | `group ∈ {"model", "market_deal"}` | `kind="udi"` | 型号：`/products/<slug>`；招采：`/markets?q=<q>`；UDI：命中型号去 `/products/<model_slug>`，否则 `/products?channel=udi&q=<udi_di>` |
| 企业与机构（域三） | `"/enterprises"` | `"enterprises"` | `enterprise` + `institution` | `group ∈ {"enterprise", "institution"}` | — | 企业：`/enterprises/<slug>`；机构：`/institutions?q=<q>` |
| 政策与监管（域四） | `"/policies"` | `"policies"` | `policy` + **`registration(subkind="guideline")`** + `source` + 静态 `GUIDELINE_ROWS` | `group ∈ {"policy", "source"}` 或 `group="registration" && subkind="guideline"` | — | 政策：`/policies?q=<q>`；指导原则：`/regulation/registrations?tab=guideline&q=<q>`；来源：`/sources?id=<id>` |
| 知产与标准（域五） | `"/standards"` | `"standards"` | `standard` + **`technology`**（技术路线与标准归知产标准） | `group ∈ {"standard", "technology"}` | — | 标准：`/standards?q=<q>`；技术路线：`/technologies/<slug>` |
| 进出口贸易（域六） | `"/trade"` | `"trade"` | 实况贸易快照（空库回退基准） | — | — | `/trade?period=<p>&tab=<hs\|categories\|partners>&q=<q>#trade-query`（Batch 2 暂留 `#trade-directory-heading`，Batch 3 切 `#trade-query`） |
| 统计成果库 | `"/statistics"` | `"statistics"` | `statistics` 种子与实时适配统计 | `group="statistics"` | — | `/statistics/<id>` |
| 研究报告 | `"/reports"` | `"reports"` | `report`（仅研究报告） | `group="report"` | — | `/reports/<slug>` 或 `/reports?q=<q>` |
| 指标与口径 | `"/system"` | `"system"` | V3.0 33 项三级指标 | — | — | `/system/<seq>` |
| 实时观测 | — | `"observations"` | — | — | `observations.items` | `/admin/observations?q=<q>` |

**历史 `?scope=` 兼容与服务端命中保护**：
- `parseScopeParam` 兼容旧 `?scope=markets`（平滑映射至 `"products"`，保留查询词），旧 `?scope=products`、`"statistics"`、`"reports"`、`"enterprises"`、`"trade"`、`"system"`、`"observations"` 全部保持有效。
- 修复 `search-index.ts:918` 缺陷：服务端已召回的 `v2_hits`（例如标准废止别名命中）合并时不再被客户端 `matchesQuery(item.keywords, tokens)` 误滤，改由服务端检索结果直接入池并按 `id` 去重。
- 修复 `apps/api/src/reg-store.ts:751` 精确 SQL 大小写敏感缺陷：将 `r.acceptance_or_batch_no = ?2` 改为 `UPPER(r.acceptance_or_batch_no) = UPPER(?2)`，保证小写 `cqz2400150` / `csz2600358` 命中精确排序。

### 3.2 全页前 8 跨组排序契约与计数口径

现状缺陷：`apps/web/src/pages/search/index.tsx`（L431–502）在 `scope === "all"` 下仅按组各截前 8 条（且 L477“查看全部”阈值错写为 `> 6`），而既有单测仅检查整页 HTML 文本。为真正履行“全部结果前 8 条置顶权威型号”的架构承诺，定义以下可测契约：

1. **确定性跨组呈现顺序与全页前 8 规则**：
   - 在 `scope === "all"` 视图下，组顺序固定为：`产品与招采`（含权威型号与 UDI，组内 `canonicalModel` 排最前）→ `注册准入`（含创新/优先 `reg_hits`）→ `进出口贸易` → `企业与机构` → `政策与监管` → `知产与标准` → `统计成果库` → `研究报告` → `指标与口径` → `实时观测`（当 `?item=` 显式聚焦某条时，仅将该条及其分组提至第 1 位）。
   - 同时保证在 `queryAllPublicGrouped` 与 `/search` DOM 渲染中，按页面 DOM 顺序选取前 8 个 `[id^="search-hit-"]` 元素（`Array.from(document.querySelectorAll('[id^="search-hit-"]')).slice(0, 8).map(el => el.id)`）：搜索 `"磁共振"`（即便 `reg_hits` 返回 8 条以上）时，**全页前 8 个结果 ID 中必然包含 `search-hit-mdl-umr-jupiter` 与 `search-hit-mdl-umr-880`**（位居索引 `0` 与 `1`），且创新/优先 `reg_hits` 保留 `id="search-hit-reg-hit-..."`、真实直达路由与单条防 N+1 详情拉取契约。
   - 修正 `pages/search/index.tsx:477` 的“查看全部”显示阈值，由 `> 6` 统一为 `> 8`（与 L497 `ordered.slice(0, 8)` 一致）。
2. **结果计数口径显式定义**：
   - **各业务领域 Tab 与总览中的档案/统计计数**：表示**已召回并合并去重的命中条数**（本地目录全量匹配 + 服务端 `v2_hits` 与 `reg_hits` 各按相关度召回上限 `limit = 30`）。当服务端任一池命中数达到 `30` 上限时，该 Tab 显示 `30+` 并在分组注脚明示“已按相关度召回前 30 条，进入专题页可检索全库”。
   - **`实时观测` Tab 计数**：直接取 `liveSearch.data.observations.total`（SQL `COUNT(*)`），代表**全库匹配总数**；列表默认预览前 8 条（切入该 Tab 后展示已召回明细）。页头汇总显式分述“已召回 N 条档案与统计，另匹配 M 条实时观测”，绝不混淆已召回条数与全库总数。

### 3.3 严格标识符匹配、回车提交流与防竞态规范

新增纯函数模块 **`apps/web/src/lib/search/identifier-matcher.ts`** 与共享检索 Hook **`apps/web/src/lib/search/use-public-search.ts`**（供 `HeaderSearchDialog` 与 `ScopedSearchBar` 共用，删除两处 `<select aria-label="检索范围">`，将 `ScopedSearchBar` 硬编码 `id="system-indicator-search"` 改为 `useId()` 并在 `/search` 保留 `role="search"` 语义）：

| 编码类型 | 严格校验规则 | 必须通过的正例 | 必须拒绝的反例 | 建议项直达落点（优先真实命中 `href`） |
| --- | --- | --- | --- | --- |
| 8 位海关税号 | 仅允许 `/^\d{4}\.?\d{4}$/` 归一化为 8 位数字，**且必须命中 164 码医疗器械税号字典白名单**（来自 `@mdes/shared` 或当前快照） | `90181310`、`9022.3000`、`38221900` | **`20261202`**、**`2026.12.02`**、`12345678` | `/trade?tab=hs&q=<hs8>#trade-query`（有当前期间时附 `period=`；Batch 2 暂留 `#trade-directory-heading`） |
| 14 位 UDI-DI | `/^\d{14}$/`，全程字符串**保留前导零**，禁止 `Number()` | `06971576830336`（→ `umr-jupiter`）、`06971576830268`（→ `umr-880`）、`06938964322125`、`04056869039176` | 13 位或 15 位数字 | 优先 `reg_hits(kind="udi")` 真实 `href`；无型号关联则 `/products?channel=udi&q=<udi14>` |
| 器审受理号 | `/^(?:[CJ][QS]Z\|CQTS)\d{7}$/i`（大小写不敏感） | `CQZ2200057`、`CQZ2400150`、**`CSZ2600358`**、**`JSZ2600047`**、**`JQZ2600273`**、`CQTS2400209` | `ABC1234567`、`CQZ123` | 优先 `reg_hits` 精确命中 `href`（`/regulation/registrations?tab=<innovation\|priority>&id=<id>`）；回退 `/regulation/registrations?q=<UPPER>` |
| 医疗器械注册证号 | **直接复用 `normalizeRegNo(q)`**（`packages/shared/src/registration.ts:282-357`，覆盖 `国械注准/进/许` + 31 省简称、全角/空格/括号与年份校验） | `国械注准20223061141`、`国械注进20193060345`、`国械注许20203060001`、带空格/全角变体 | 非法年份或非 11 位数字串 | 优先命中记录 `subpageHref`；回退 `/regulation/registrations?tab=cert&q=<canonical>` |
| 标准编号及废止别名 | 复用 `detectCatalogAliasCorrection(q, V2_SEED_CATALOG_RECORDS)` | `GB 9706.233-2020`（纠偏至 `YY 9706.233-2021`）、`GB 9706.1-2020` | — | `/standards?q=<canonical>` |
| 精确实体直达 | **仅当归一化输入精确等于权威实体的 `title`、`slug` 或 `code`** 时置顶直达建议项，并使用真实匹配项 `subpageHref` | `uMR Jupiter`、`联影医疗`、`688271` | 宽泛词 **`联影`**、**`联影 2025 年报`**、**`磁共振`**（绝不误判为精确企业直达） | 对应实体真实 `item.subpageHref` |

**输入防抖、回车提交、缓存复用与 `keepPreviousData` 竞态防护**：
- **150 ms 防抖与缓存复用**：`use-public-search.ts` 对服务端请求 `useGlobalSearch(debouncedQ, limit, enabled)` 施加 `150 ms` 防抖，本地目录匹配即时响应；复用既有 TanStack Query 缓存键 `queryKeys.search(trimmed, limit)` 与 `queryKeys.tradeOverview(period, dictVersion, releaseId)`（已确认 `queries.ts:27-28, 115-147` 严格不含 `q`）。
- **`keepPreviousData` 串数防护（修复 `queries.ts:110` 缺陷）**：合并 `liveSearch.data` 的 `v2_hits`、`reg_hits`、`observations` 前，强制校验 `!liveSearch.isPlaceholderData && liveSearch.data?.query.trim() === debouncedQ.trim()`（或为 `useGlobalSearch` 增加 `keepPrevious = false` 默认项用于实时下拉），彻底杜绝请求飞行期间将上一关键词（如 `"磁共振"`）的命中混入下一关键词（如 `"CQZ2400150"`）的下拉列表。
- **回车与选择分离**：
  - 用户未用方向键高亮具体建议项直接按 `Enter`（含输入后 `150 ms` 防抖窗口内立即按 `Enter`）时，**必须读取输入框实时值**直接跳转 `/search?q=<liveInput>`，绝不因宽泛词或未完成防抖而跳错页（守护 `08-v2-portal-acceptance.spec.ts:21-22` 与 `09-registration-parsing-udi.spec.ts:348-355`）。
  - 仅当用户显式点击某条建议项/直达卡，或按方向键选中具体建议项后再按 `Enter` 时，才直接跳转 `item.subpageHref ?? item.href`。
  - `/search?q=...` 页面加载后**绝不自动重定向**离开（守护 `07-trade-backend.spec.ts:290-296` 与 `09-registration-parsing-udi.spec.ts:358-380`）。

---

## 四、`/trade` 贸易研究工作台重构与统计/版本契约

### 4.1 单快照一致性硬不变量

针对离线原型只读核验暴露的跨期间混数问题（详见工作记录），生产 `/trade` 强制遵守以下不变量：
- 页面每次仅绑定一份快照 `(dictVersion, period, releaseId?)`。当期五项 KPI、五个明细页签（税号/品类/伙伴/贸易方式/注册地）、单税号行内展开、11 大类占比、前 10 排名、集中度图及导出元信息全部从该 `snap` 对象派生，严禁跨期借数或混拼静态常量。
- 任意已发布期间均须满足数学核验：`max(hs.importUsd) <= snap.totals.importUsd`、`max(hs.exportUsd) <= snap.totals.exportUsd`、`snap.totals.totalUsd === snap.totals.importUsd + snap.totals.exportUsd`、`snap.totals.balanceUsd === snap.totals.exportUsd - snap.totals.importUsd`（由 `usd_scaled` 原始美元复算）。
- 当样本存在结构性缺项（例如离线锁版样例 `hsItems: []`）时，表格与图卡展示诚实的空态说明，绝不借用静态基准表填充。

### 4.2 页面顺序、跨阈值精度与税号查询表规范

1. **统一阅读顺序**：
   - 页头（`PageHead`：统一 `导出 ▾` Disclosure 菜单含“A4 分析报告 / 双表汇总 CSV / 当前筛选明细 CSV” + `统计口径` `/system/38?period=<period>`）
   - 紧凑期间与流向条（`trade-release-meta`：统计期间、发布来源与税号覆盖率、已发布期间选择器、进口/出口流向切换；锁版访问 `?releaseId=` 时显式标明“历史锁定版本”）
   - 五项核心读数（进出口总额、出口额、进口额、贸易顺逆差、分流向集中度 CR3）
   - 一句核心观察 + 四个 `<button type="button">` 页内锚点（`数据查询`、`统计图表`、`态势研判`、`来源与口径`）
   - 通栏查询台（`id="trade-query"`，同步兼容 `#trade-directory-heading`，位于图表之前，默认激活 `hs` `8 位海关税号`）
   - 四维统计图表（`id="trade-figures"`，位于查询台之后）
   - 完整态势研判（`id="trade-analysis"`，含“集中度不等同于进口依赖率或国产替代率；收发货人注册地不等同于生产地”提示）
   - 默认折叠溯源区（`id="trade-source"`，原生 `<details>` 承载 `releaseId`、`trendReleaseId`/`trendAnchorPeriod`（不同时）、`dictVersion`、月份完整度、四分组原始美元逐码对账）
2. **跨阈值金额精度规范（先由原始美元独立计算，再按阈值显示）**：
   - 跨阈值标准算例：出口 `5,664,155,000` 美元（`56.64155` 亿 → 显示 `56.64` 亿）、进口 `4,821,845,000` 美元（`48.21845` 亿 → 显示 `48.22` 亿）、合计 `10,486,000,000` 美元（`104.86` 亿 → 显示 `104.86` 亿）、顺差 `+842,310,000` 美元（`+8.4231` 亿 → 显示 `+8.4231` 亿，绝对值 `< 10` 亿保留 4 位）；同阈值核对例：`64.64 - 40.22 = 24.42`。
   - 各界面与导出精度分工：

| 输出载体 | 金额精度规则 | 原始美元与尾差说明 |
| --- | --- | --- |
| 顶部五项 KPI（`formatKpiUsdYi`） | 绝对值换算为亿美元后 `≥ 10` 留 **2 位**、`< 10` 留 **4 位** | 由原始美元各自独立计算后再格式化，不从显示值反推差额；副行仅显示同比（无基期 `—`） |
| 首屏一句核心观察 | 与顶部 KPI 采用同一单阈值规则 | 涉及总额与差额时以原额计算结果为准 |
| 五类查询明细表 | 统一保留 **4 位小数**（亿美元），右对齐 `tabular-nums`，空值 `—` | 税号展开面板附原始整数美元 |
| 历史态势研判（`narrativeSummary`） | 沿用 `packages/shared/src/trade-report.ts` 既有 `formatYi` 口径 | 研判注脚标明“按原始美元独立汇总，四舍五入可能存在末位尾差” |
| 全部正式导出（A4 / 双表 CSV / 图卡 CSV / 筛选明细 CSV） | 保留 **4 位小数亿美元** + **完整原始整数美元列** | 不因顶部 KPI 2 位显示而截断导出精度 |

3. **税号查询表与行内展开实现细则（`DataTable` 扩展）**：
   - 行键沿用 `getRowId={(r) => r.hs8}`；严格按 **全量过滤 → 全量排序 → 客户端分页切片（默认 `12`，提供 `12 / 20 / 50`）** 管线执行；`q`、`tab`、`flow` 或排序变更时强制页码归 `0`（第 1 页）。
   - 桌面表格（`hidden md:block`）与移动端卡片（`md:hidden`，`390 px`）共用同一份分页状态与分页器；**桌面端**展开详情渲染 `<TableRow data-detail-row="true"><TableCell colSpan={totalColumns}>`，同步修正 `apps/web/src/components/ui/table.tsx:29` 斑马纹规则排除 `[data-detail-row]`（或按数据行索引着色），防止展开后下方行斑马纹奇偶错位；**`390 px` 移动端**展开详情直接嵌在同一张 `<li>` 卡片内部底部，保证零横向溢出。
   - **唯一面板 ID（防止 axe 重复 ID 违规）**：因 `DataTable` 同时挂载桌面与移动两套 DOM，展开按钮的 `aria-controls` 与详情容器 `id` 必须使用 `useId()` 区分视口域（`${tableId}-desktop-detail-${row.id}` 与 `${tableId}-mobile-detail-${row.id}`）。
   - **数据边界诚实声明**：既有快照 `TradeHsItemStat`（`packages/shared/src/types.ts:278-298`）仅提供 `topImportPartners / topExportPartners`（国家/地区名称数组）、该税号总原额（`importUsd/exportUsd/balanceUsd`）、双计量数量及分流向集中度（`cr1/cr3/cr5/hhi`），**不包含逐伙伴美元额**，前端严禁从伙伴名数组反推或虚构分伙伴金额。
   - **当前筛选明细 CSV（`exportFilteredTradeCsv`）**：导出当前页签**分页前的全部命中与排序结果**（UTF-8 BOM + RFC 4180），首部注释行写明统计期间、页签、筛选词、流向、单位、字典版本与 `releaseId`。

### 4.3 四维图表、视口懒加载、`aria-busy` 兼容与导出溯源

1. **搜索不卸载 + `LazyChart` 视口懒加载**：
   - 删除 `live-trade-view.tsx` 中 `{!normalizedQ && ...}` 的图表卸载条件；扩展 `apps/web/src/lib/charts/lazy-chart.tsx` 新增 `deferUntilVisible?: boolean`（`IntersectionObserver`，`rootMargin: "200px"`，无 `IntersectionObserver` 或 SSR 立即渲染）。
   - **先挂载外框、仅延后 ECharts 实例**：`#trade-figures` 锚点、各 `StatistaFigure` 标题、副标题、切换控件、数据表切换和等高容器在首屏即挂载，仅延后 `echarts.init()`；未入视口的等高占位容器**严禁设置 `aria-busy="true"`**（使用 `aria-hidden="true"` 静态占位），避免阻塞 `04-a11y.spec.ts:52` 与 `07-trade-backend.spec.ts:309` 的 `expect(page.locator("main [aria-busy=true]")).toHaveCount(0)`。
   - **离屏 4-SVG A4 导出保持不依赖滚动**：`renderTradeReportChartsFromSnapshot`（`trade-report-export.ts:38-77`）已采用 headless ECharts SSR SVG 直接基于 `snap` 离屏渲染，未滚到图表区时点击“导出 A4 分析报告”仍输出全部 4 张 SVG（同步将第 2 张由 `buildCategoryDonutOption` 替换为 `buildCategoryShareBarOption` 降序横条图）。
   - **视口懒加载可测验收标准**：① 首屏未滚动至 `#trade-figures` 时，`#trade-local-filter` 与税号表即可直接输入筛选，且 `#trade-figures` 内 ECharts 已初始化实例数为 `0`；② 滚动进入视口后各图仅初始化一次；③ 在 `#trade-local-filter` 输入与清空期间，图表容器保持挂载且 ECharts 实例计数不递增（无重复初始化）。
2. **单月所选 `snap.trend` 语义校正**：
   - 经核对 `apps/api/src/trade.ts:3178-3224`，选中单月 `YYYY-MM` 时，`snap.trend` 返回**当年 1 月至所选月 `M` 之间全部已发布月份**（而非仅单月或近 12 个月）。
   - 图 1 切换至“期内月度”时，标题与副标题必须如实标注：选 `YYYY-MM` 且 `M > 1` 时显示 `YYYY 年 1–M 月逐月走势`（缺中间月份时在副注列出缺月）；选 `YYYY-01` 或 `snap.trend.length === 1` 时显示 `YYYY 年 1 月单月读数`。
3. **图卡页脚与三格式导出溯源字段**：
   - `StatistaFigure` 新增 `displaySource?: string`（界面精简展示）并把底部三个平铺按钮收敛为统一“下载 ▾”Disclosure 菜单（SVG / PNG / CSV）；SVG 与 PNG 通过 `export-svg-png.ts` / `figure-svg.ts` 保留 `eyebrow`、`title`、`subtitle`、`source`（含 `dictVersion`、`releaseId`，跨年图版本不同时附 `trendReleaseId` 与 `trendAnchorPeriod`）及 `note`。
   - **补齐图卡 CSV 溯源字段**（修复 `statista-figure.tsx:126-131` 现仅导出裸表缺版本元数据的问题）：在 `handleExportCsv` 首部 prepend `#` 元信息注释行（`# 图表标题=...`、`# 统计期间=...`、`# 字典版本=...`、`# 发布版本=...`，跨年图不同版本时追加 `# 跨年趋势版本=...`、`# 趋势锚点期间=...`），随后输出 RFC 4180 表头与数据行（保持 `07-trade-backend.spec.ts:258-264` 数值断言兼容）。

### 4.4 `sameWindowTrend` 统计口径、双版本重放契约与后端发布实现

1. **共享类型（位于 `packages/shared/src/types.ts`，修正旧稿写错文件名）**：
   ```ts
   export type TradeSameWindowTrendPoint = TradeAnnualTrendPoint & {
     /** 该年实际覆盖的窗口内两位月份（升序，如 ["01",...,"10"]） */
     coveredWindowMonths: string[];
     /** 该年在目标窗口内缺失的两位月份（完整覆盖时为 []） */
     missingMonths: string[];
   };

   export type TradeSameWindowTrend = {
     months: string[];
     windowLabel: string;
     anchorYear: number;
     points: TradeSameWindowTrendPoint[];
   };
   ```
   - `TradeOverviewPublished`（`packages/shared/src/types.ts:355-386`）新增可选字段：
     - `sameWindowTrend?: TradeSameWindowTrend | null;`
     - `trendReleaseId?: string;`
     - `trendAnchorPeriod?: string;`
   - `TradeOverviewEmpty`（`types.ts:332-353`）新增 `sameWindowTrend?: null;`。
   - `normalizeTradeOverviewSnapshot`（`packages/shared/src/trade-report.ts:301-386`）向后兼容补缺：`sameWindowTrend: raw.sameWindowTrend ?? null`、`trendReleaseId: raw.trendReleaseId ?? raw.releaseId`、`trendAnchorPeriod: raw.trendAnchorPeriod ?? raw.period`。

2. **统计口径与全部边界行为**：
   - **自然年完整**：某年 `yr` 的 `yr-01..yr-12` 全部位于 `publishedMonthSet`（`coveredMonths === 12`、`isPartial === false`）；“完整自然年”折线仅连接 `isPartial === false` 点，非完整当年累计脱离折线在图表上方独立信息条单列。
   - **同期窗口构建（`buildSameWindowTrend`）**：复用 `buildSnapshotsForTargetPeriods`（`apps/api/src/trade.ts:2134`）已查询的 `productSumsByMonth` 与 `dictCache`，**零新增 D1 查询**。
     - 取最新年份 `latestYear = max(years)` 及其已发布月份 `W_full`。
     - **最新年份已满 12 个月（`W_full.length === 12`）**：返回 `sameWindowTrend = null`（无需历年同期对齐，且通过 `syncUntouchedSnapshotsStmt` 清理历史快照上残余的旧窗口）。
     - **最新年份不满 12 个月（`1 <= W_full.length < 12`）**：提取目标窗口两位月份集合 `W`（连续自 1 月起时 `windowLabel` 为 `1–M月` 或 `1月`；存在中间缺月如 `["01","03"]` 时标为 `1月、3月（同月窗口）`）。
     - 遍历全部已发布年份 `yr`：收集 `coveredWindowMonths` 与 `missingMonths`。若 `coveredWindowMonths.length === 0` 则跳过该年（不造 `0`）。
     - **绝对额与同比**：绝对额沿用当年 `yrApplicableSet`（`applicable === 1`）与 `BigInt(sum_scaled_str)` 定点求和后转 `scaledToUsdNumber`；同期窗口完整判定为 `missingMonths.length === 0`（`isPartial = missingMonths.length > 0`）；同比沿用两年可比税号交集 `compSet = yrApplicableSet ∩ prevApplicableSet`，**仅当 `yr` 与 `yr - 1` 均完整覆盖窗口 `W` 且 `compSet.size > 0`** 时调用 `computeYoyPct(compCurrScaled, priorScaled)`（分母为 `0` 或缺基期返回 `null`，前端显示 `—`）。
     - **中间缺月**：某历史年缺 `W` 中任一月份时标记 `isPartial: true`、`missingMonths: ["02"]`、同比置 `null`，图表以空心/断连标记并在悬停与图注显式注明“缺 YYYY-MM”，不伪造完整窗口值。
     - **仅有一个可比点 / 旧快照缺字段**：若 `points.length < 2`（后端亦可直接置 `null`）或旧快照无 `sameWindowTrend`，前端自动隐藏“历年同期”按钮，仅开放“完整自然年 / 期内月度”，零报错兼容。

3. **双版本可重放契约与 R1 → R2 → R3 连续发布验收例**：
   - **核心设计**：保持 `trade_period_snapshot` 不可变历史存储与 `trade_current_snapshot`（`rows_read = 1`）现状；`releaseId` 恒标识当期主体版本，`trendReleaseId` + `trendAnchorPeriod`（取当次发布必定写入 `trade_period_snapshot` 的代表期间：若 `latestMonth` 在 `snapshotsToWrite` 中取 `latestMonth`，否则取 `snapshotsToWrite.at(-1)!.period`）标识跨年趋势所属不可变版本。

   | 入口 / 导出物 | 当期主体版本 | 跨年趋势版本 | 文件/界面必含重放标识 | 不可变重放方式 |
   | --- | --- | --- | --- | --- |
   | `/trade?period=P`（当前态） | `snap.releaseId` | `snap.trendReleaseId` | 折叠溯源区列 `releaseId`，不同时另列 `trendReleaseId` + `trendAnchorPeriod` | — |
   | `/trade?period=P&releaseId=R1`（锁版态） | `R1` | `R1` | 顶部标“历史锁定版本”，溯源区仅 `R1` | 单次锁版查询 |
   | A4 分析报告 HTML | `snap.releaseId` | 与屏幕一致（`snap.trendReleaseId`） | 头部 `.meta` 与页脚写入 `releaseId`，不同时补写 `trendReleaseId` 与 `trendAnchorPeriod` | 主体凭 `(P, releaseId)`；跨年曲线凭 `(trendAnchorPeriod, trendReleaseId)` |
   | 图 1 趋势图卡 SVG / PNG / CSV | `snap.releaseId` | 跨年模式用 `snap.trendReleaseId`；期内月度用 `snap.releaseId` | 脚注/`<desc>`/CSV `#` 首部写入 `releaseId`，跨年不同版本时追加 `trendReleaseId(anchor)` | 凭标注版本标识拉取 `trade_period_snapshot` 逐点复现 |
   | 图 2/3/4 图卡与筛选明细 CSV | `snap.releaseId` | 不涉跨年 | `period`、`dictVersion`、`releaseId` | 凭 `(P, releaseId)` 复现 |
   | 双表汇总 CSV | `snap.releaseId` | `snap.trendReleaseId`（表 1 跨年段，含同期汇总段） | 首行写入 `发布版本=<releaseId>`，不同时追加 `跨年趋势版本=<trendReleaseId>`、`趋势锚点期间=<trendAnchorPeriod>` | 双标识分别命中不可变快照逐数复现 |

   - **连续发布验收例（R1 → R2 → R3 查询同一历史期间 `2025`）**：
     - **R1** 发布 `2024-01..2025-12`（`latestMonth = 2025-12`，两年均完整）：`2025` 写入两表，`releaseId = R1`、`trendReleaseId = R1`、`trendAnchorPeriod = "2025-12"`、`annualTrend = [2024, 2025]`、`sameWindowTrend = null`。
     - **R2** 发布 `2026-01..2026-10`（`latestMonth = 2026-10`，`2025` 未受当期变更影响）：`syncUntouchedSnapshotsStmt` 刷新 `trade_current_snapshot(2025)` 保留 `release_id = R1`，更新 `$.annualTrend = [2024, 2025, 2026-YTD-10]`、`$.sameWindowTrend = 1–10月(2024/2025/2026)`、`$.trendReleaseId = R2`、`$.trendAnchorPeriod = "2026-10"`、`$.narrativeSummary.multiYearParagraph`；`trade_period_snapshot(2025, R1)` 保持不变。
       - 查询 `GET /api/trade/overview?period=2025`（当前态）：返回 `releaseId = R1`、`trendReleaseId = R2`、`trendAnchorPeriod = "2026-10"`，屏幕显示 2025 主体 + R2 跨年/1–10 月同期曲线；导出 A4/图 1/双表 CSV 均带 R1 + R2(2026-10) 双标识，可双点完整重放。
       - 查询 `GET /api/trade/overview?period=2025&releaseId=R1`（锁版态）：返回 `releaseId = R1`、`trendReleaseId = R1`、`annualTrend = [2024, 2025]`、`sameWindowTrend = null`（隐藏同期按钮）；导出仅带 R1，单点完整重放。
     - **R3** 补齐 `2026-11..2026-12`（2026 满 12 月）：`syncUntouchedSnapshotsStmt` 将 `trade_current_snapshot(2025)` 的 `$.sameWindowTrend` 显式写为 JSON `null`、`$.trendReleaseId = R3`、`$.trendAnchorPeriod = "2026-12"`，彻底清除 R2 的旧 `1–10月` 窗口。

4. **后端发布路径、重试与 D1 容量边界核实**：
   - **`syncUntouchedSnapshotsStmt` 两个 `json_set` 分支同步更新（`apps/api/src/trade.ts:537-563`）**：`WHEN json_type(payload_json, '$.narrativeSummary') = 'object'` 分支（L545–551）与 `ELSE` 分支（L552–558）均须同步写入 `'$.sameWindowTrend', json(?6)`（`null` 时传字符串 `"null"` 写入 JSON `null`）、`'$.trendReleaseId', ?1`、`'$.trendAnchorPeriod', ?7`。
   - **普通与暂存发布路径及重试**：普通路径（`<= 30` 快照且 `<= 10,000` 派生观测，L565–610）与暂存路径（`trade_publish_staged_snapshot`，L612–708）在单次原子 `db.batch()` 内共享同一 `syncUntouchedSnapshotsStmt`（L600 / L680）；暂存中途失败（`failAfterStageBatch`）由 `cleanupPublishStaging` 回滚清理零半发布态；并发发布受 `withDictPublishLock` 与 `MAX_PUBLISH_CAS_RETRIES = 8` 保护。
   - **`rows_read = 1` 与 85 KB 边界区分**：读取路径保持单条索引点查 `trade_current_snapshot`（`rows_read === 1`）。`scripts/sync-trade-release-to-d1.mjs`（L27–32）因输出内联 SQL 文件供 `wrangler d1 execute --file` 执行而设定 `DEFAULT_MAX_STATEMENT_BYTES = 85_000`（D1 `100 KB` 单条 SQL 文本上限余量），大 `payload_json` 已由 `_trade_sync_blob_stage` 按 `<= 55 KB` 切片装配；需如实说明 `syncUntouchedSnapshotsStmt` 原地刷新旧期间会关闭 `canZeroCopy`（`buildStagedCurrentSnapshotGroups` L439–483），略增覆盖暂存字节数（`trade-sync-d1.test.ts` Slice 9 L904–989 已守护）；Worker 运行时 `apps/api/src/trade.ts` 走 D1 绑定参数，SQL 文本约 `650 B`，不适用 `85 KB` 脚本预算，但仍受 D1 行与参数上限约束。

### 4.5 贸易页六种状态与离线演示默认旅程

修改 `apps/web/src/pages/trade/index.tsx`（L93–170），支持 URL `?releaseId=` 与 `?dictVersion=` 透传给 `useTradeOverview`，严格划分六种状态：

| 状态 | 触发条件 | 渲染行为 |
| --- | --- | --- |
| 1. 加载中 | `tradeOverview.isLoading` | 渲染 `<TradeLoadingSkeleton />`（含 `aria-busy="true"`，加载结束立即清除）；**严禁闪现静态基准数字** |
| 2. 已发布 | `tradeOverview.data?.status === "published"` | 渲染 `<LiveTradeView snap={data} isLockedRelease={Boolean(requestedReleaseId)} />` |
| 3. 明确空库 | `tradeOverview.data?.status === "empty"` | 渲染 `data-testid="trade-empty-status"` 横幅（明示“静态基准参考，不可正式引用”）与 3 个基准页签 |
| 4. 指定期间 404 | `requestedPeriod && err instanceof ApiError && err.status === 404` | 渲染 `data-testid="trade-unpublished-period"`；其可用期间区严格区分 `useTradePeriods` 三子态：**加载中**显示期间加载骨架、**请求失败**显示错误提示与重试按钮、**确认空数组**才显示“当前库中尚无任何已发布期间”；点击可用期间保留 `q`、`tab`、`flow` |
| 5. 请求失败 | 其余 `tradeOverview.isError` | 渲染 `<QueryError error={err} onRetry={() => tradeOverview.refetch()} />` |
| 6. 离线演示（`MODE === "demo"`） | `apps/web/src/demo/demo-api.ts:1743-1799` | **定稿默认旅程（保护既有锁版单测 `demo-api-and-report-lock.test.tsx`）**：裸访问 `/trade` 时 `demo-api.ts` 返回 `status: "empty"`，页面进入状态 3（顶部显示离线演示提示条 + 明确不可正式引用的 3 页签基准参考视图）；访问显式未发布 `?period=2024` 返回 `404` 进入状态 4；通过报告/统计锁版引文访问 `?period=<p>&releaseId=<r>` 命中 4 份锁版演示样本返回 `status: "published"` 进入状态 2（空明细表诚实提示“锁版演示样本不含逐码明细”，绝不混入静态基准） |

---

## 五、全仓 46 份测试影响矩阵（替换旧稿“全量 10 份”错误表述）

经逐文件盘点，`mdes-platform` 实有测试文件 **46 份**（`apps/web/tests/` 16 份、`apps/web/e2e/` 9 份、`apps/api/tests/` 14 份、`packages/shared/tests/` 7 份）。按 `CLAUDE.md` 第 28 行将断言更新移入引起变更的同一批次：

### 5.1 须修改断言（按引入变更的批次同批同步修改）

| 测试文件（相对 `mdes-platform/`） | 引入批次 | 受影响行号与旧断言 | 同步修改目标 |
| --- | --- | --- | --- |
| `apps/web/tests/header-search-and-brief.test.tsx` | Batch 1（导航）<br>Batch 2（搜索） | L1085–1167（2 项页眉与底部 `TabBar`）；L585、L740–764、L1169–1249（2 项 `检索范围` `<select>` 与旧 `注册与产品` 徽章） | Batch 1 改验 8 槽 V3.0 顶栏、Disclosure、`resolveActiveNavKey` 与无 `TabBar`；Batch 2 改验去 `<select>` 后全站统一检索与六域标签 |
| `apps/web/e2e/02-shell.spec.ts` | Batch 1 | L10–22（2 项桌面导航）、L52（搜索 `<select>`，Batch 2 同步去下拉断言）、L84–123（390 px 底部 `TabBar`） | 改验 8 槽顶栏、Disclosure 键盘、1024/390 容量、`<1024 px` 菜单抽屉与无 `TabBar`；Batch 2 更新 L52 去 `<select>` |
| `apps/web/e2e/08-v2-portal-acceptance.spec.ts` | Batch 1（L274–276）<br>Batch 2（L16）<br>Batch 3（L294–309） | L274–276（2 项顶栏）；L16（2 项搜索下拉）；L294, L300（图卡平铺导出按钮）；L306–309（`/markets` → `/trade?q=90181310`） | 分批同步对应断言；保留 L21–22 Enter 进 `/search?q=uMR+Jupiter` 契约不动 |
| `apps/web/tests/scoped-search.test.ts` | Batch 2 | L40–48（`PUBLIC_SCOPES.length === 8`、`VISIBLE_PUBLIC_SCOPES` 2 项）、L152–327（注册证/创新/优先归 `/products`、标准归 `/reports`） | 改验 V3.0 六域完整映射、`reg_hits` 拆域、指导原则归 `/policies`、技术与标准归 `/standards` |
| `apps/web/tests/research-pages-minimal.test.tsx` | Batch 2 | L236（`OverviewPage` 断言 `href="/regulation/registrations?channel=innov"`） | 改验 `stat-innov` → `/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1`、轮播 → `/regulation/registrations?tab=innovation&stage=approved` |
| `apps/web/tests/ref-query-pages-minimal.test.tsx` | Batch 2 | L191–246（`GlobalSearchPage` 断言 `id="system-indicator-search"`） | 保留 `role="search"` 定位，改以 `getByRole("searchbox")` 或可访问标签匹配，消除硬编码 ID 耦合 |
| `apps/web/tests/reg-portal-and-demo.test.tsx` | Batch 2 | L361–395、L661–683（`reg_hits` 在 `/search` 渲染与 `"磁共振"` 排序） | 适配拆域后的分组归属，并将 `"磁共振"` 排序断言升级为严格检验全页前 8 个 `[id^="search-hit-"]` ID |
| `apps/web/e2e/05-refactor-alignment.spec.ts` | Batch 2 | L59–72、L195–211（搜索 `<select>` 与旧徽章）；L141–144（轮播旧 `?channel=innov`） | 改验无下拉统一检索 + `/search` 领域 Tab 分流与轮播规范新链接 |
| `apps/web/e2e/06-review-regressions.spec.ts` | Batch 2（L76–80）<br>Batch 3（L105–113） | L76–80（点击 `/注册与产品/` Tab）；L111（断言筛选时 `[data-slot="figure-canvas"]` 数为 `0`） | Batch 2 更新 Tab 标签；Batch 3 改验筛选期间图表保持挂载且不破坏查询表可见性 |
| `apps/web/tests/trade-g9-visualizations-report.test.tsx` | Batch 3 | L184–214（`buildCategoryDonutOption` 返回 `pie`、`#fig-trade-category-donut`、直接平铺的导出按钮 `testid`） | 改验横向条形图、统一导出菜单交互、KPI 跨阈值精度、`sameWindowTrend` 三切换与旧快照降级 |
| `apps/web/tests/trade-portal.test.ts` | Batch 3 | L138–149（`subpageHref` 含 `/trade?period=2024&tab=hs&q=90181100`） | 同步验收升级后的 `#trade-query` 锚点并严格保留 `period=2024&tab=hs&q=90181100` |
| `apps/web/tests/core-query-pages-minimal.test.tsx` | Batch 3 | L261–262（`MarketsPage` 断言 `href="/trade?q=90181310"` 与 `90181390`） | 同步更新为 `/trade?tab=hs&q=90181310#trade-query` 与 `90181390#trade-query` |
| `apps/web/e2e/07-trade-backend.spec.ts` | Batch 3 | L207–272（`trade-release-meta` 直显 UUID、`#fig-trade-category-donut`、默认品类 Tab、L226/238/247 导出按钮、L234–243 搜索卸载图表、L256/267 图卡平铺 CSV/SVG 按钮）、L290–297（`/search` → `/trade` 税号跳链） | 更新为展开 `<details>` 验 `releaseId`；验 11 大类横条、默认 `hs` 页签、统一导出与下载菜单、搜索时图表保持挂载、图卡 CSV 首部版本溯源与 SVG 断言（延伸至 L272）及 `/search` 跳 `/trade` 全链 |

### 5.2 保持原契约回归（全仓硬守护，不得削弱断言）

- **`apps/web/tests/`（8 份全锁 + 上表已列文件的非冲突段）**：`style-rules.test.ts`、`tokens.test.ts`、`demo-api-and-report-lock.test.tsx`、`chart-lifecycle-export.test.tsx`、`catalog-filter.test.ts`、`api-errors.test.ts`、`figure-svg.test.ts`、`slice.test.ts`。
- **`apps/web/e2e/`（4 份）**：`01-readme-acceptance.spec.ts`、`03-resilience.spec.ts`、`04-a11y.spec.ts`（140 项 WCAG 2.1 AA + `main [aria-busy=true]` 为 0）、`09-registration-parsing-udi.spec.ts`（守护 Enter 进 `/search`、`search-hit-reg-hit-*` ID、防 N+1 与 AC-026 无障碍）。
- **`apps/api/tests/`（全部 14 份）**：`reg-api.test.ts`（含 L480–581 7 项索引门禁）、`trade-g4-query-plan.test.ts`（L55–86 `rows_read === 1`）、`trade-pr4-review-regressions.test.ts`（L121–221 暂存回滚、L362–481 旧快照兼容）、`trade-sync-d1.test.ts`（L215–269 `<= 85 KB` 预算、L904–989 原地改写当前快照同步）、`trade-g1-single-code.test.ts`、`trade-g2-revision-publish.test.ts`、`trade-g3-metrics.test.ts`、`trade-g5-full-164-reconciliation.test.ts`、`trade-g7-multiyear-bulk.test.ts`、`trade-g8-analytics-summary.test.ts`、`trade-pr3-review-regressions.test.ts`、`v2-statistics-catalog.test.ts`、`api.integration.test.ts`、`reg-sync.test.ts`。
- **`packages/shared/tests/`（全部 7 份）**：`copy-cleanliness.test.ts`（禁用词 + L277–409 SHA-256 字节锁）、`registration.test.ts`、`search.test.ts`、`trade.test.ts`、`statistics.test.ts`、`csv.test.ts`、`customs-suite-v4.test.ts`。

### 5.3 新增缺失验收（随各批同步补齐）

- **Batch 1 新增**：生产 Playwright 6 视口（`1440/1280/1200/1024/768/390`）× 浅深主题顶栏容量零截断/零换行/零碰撞/零溢出测试；`resolveRegistrationTab` 与 `resolveActiveNavKey` 全组合单测（含 `?tab=cert&subkind=guideline`、`?id=gd-...`/`?id=reg-gd-...`、参数顺序无关、重定向落点、`/search`/`/__design`/404 返回 `null`）；Disclosure 触发器 DOM 稳定与 `Tab`/`Shift+Tab`/`Escape`/外部点击/同路径换 query 键盘测试；`<1024 px` 抽屉直达 `/admin`、`/system`、`/statistics`；HashRouter `#main` 跳链不 404 测试；`AdminShell` `handle.title` 与 `max-w-content` 验证。
- **Batch 2 新增**：`identifier-matcher.test.ts` 正反例全集（含拒绝 `20261202` / `2026.12.02` / 宽泛 `"联影"`，匹配 `CSZ2600358` / `JSZ2600047` / `JQZ2600273` / 前导零 14 位 UDI / `normalizeRegNo` 含 `国械注准/进/许`）；`150 ms` 内立即按 Enter 提交实时输入测试；`keepPreviousData` 串数阻断测试；全页前 8 个 `[id^="search-hit-"]` 元素 ID 断言；`UnifiedSearchHit.subkind` 与服务端 `UPPER(acceptance_or_batch_no)` 精确匹配单测。
- **Batch 3 新增**：`sameWindowTrend` 后端单测（自然年完整、同期窗口完整、中间缺月、分母为零、单点、最新年满 12 月清理旧窗口、R1→R2→R3 连续发布双标识重放、`json_set` 两分支、普通与暂存路径、`rows_read === 1`、`trade-sync-d1.test.ts` 同步含 `sameWindowTrend` 快照）；前端单测与 E2E（单快照金额一致性 `max(hs) <= total`、跨阈值 KPI 算例 `56.64155/48.21845/104.86/8.4231`、贸易 6 状态含 404 三子态与离线演示默认旅程、税号 `hs8` 行键 + 桌面 `colSpan`/斑马纹/390 px 卡内展开 + 唯一面板 ID + 分页前全量 CSV、视口懒加载无 `aria-busy` 阻塞且零重复 `echarts.init`、未滚动即离屏导出 4-SVG A4、单月 `snap.trend` 文案与图卡 CSV/SVG/PNG 溯源字段）。

---

## 六、重排后的四批原子实施路线与五步总门禁

基于 `origin/feat/reg-admission`（`008432c`）新建工程分支 `feat/v3-nav-and-trade-workspace`，按以下 4 批顺序执行。每批完成后均独立跑通编译、单测与本批受影响 E2E 再提交：

| 实施批次 | 代码改动范围 | 同步修改/新增的测试与本批验收门槛 |
| --- | --- | --- |
| **Impl Batch 1：外框、响应式容量、共享高亮与 Disclosure/抽屉** | `lib/registrations/tab-resolver.ts`（新增）、`app/nav.ts`、`components/itei/nav-disclosure.tsx`（新增）、`components/itei/app-header.tsx`、`components/itei/app-footer.tsx`、`app/app-shell.tsx`、`app/admin-shell.tsx`、`app/router.tsx`（loader 规范化）、`lib/theme.ts`、`pages/registrations/index.tsx`（接入共享解析与高亮细节）、`pages/{products,reports}/index.tsx`（兜底重定向）、`pages/report-detail/index.tsx`（章节按钮）、`pages/design/gallery.tsx`、`pages/indicator/data-tab.tsx` | 同批更新 `header-search-and-brief.test.tsx`（导航段）、`02-shell.spec.ts`、`08-v2-portal-acceptance.spec.ts`（L274–276）并补 6 视口/高亮/Disclosure/HashRouter 用例；过 `tokens:check`、`style-rules.test.ts`、`npm test`、`npm run build` 及 `02-shell` / `04-a11y` |
| **Impl Batch 2：统一搜索、V3.0 六域、标识符与非贸易跨页链接** | `packages/shared/src/statistics.ts`（`UnifiedSearchHit.subkind` + `buildCatalogRecordHref`）、`apps/api/src/v2-store.ts`、`apps/api/src/reg-store.ts`（大小写无关受理号精确查）、`apps/web/src/demo/demo-api.ts`（同步 `subkind`）、`lib/api/queries.ts`、`lib/search/{search-scopes,search-index,identifier-matcher,use-public-search}.ts`、`components/layout/{header-search-dialog,scoped-search-bar}.tsx`、`pages/search/index.tsx`、`content/{issue,system-v3}.ts`、`pages/{policies,technologies,products,enterprises}/index.tsx`（对比入口前置） | 同批更新 `header-search-and-brief.test.tsx`（搜索段）、`scoped-search.test.ts`、`reg-portal-and-demo.test.tsx`、`research-pages-minimal.test.tsx`、`ref-query-pages-minimal.test.tsx`、`02-shell`（L52）、`05`、`06`（L76–80）、`08`（L16），守护 `09` 与 `reg-api.test.ts`；补 `identifier-matcher` / 防串数 / 全页前 8 ID 用例；过 `npm test`、`npm run build` 及 `05` / `06` / `08` / `09`（贸易新锚点 `#trade-query` 链接留待 Batch 3 统一升级，本批零悬空锚点） |
| **Impl Batch 3：贸易工作台、`sameWindowTrend`、双版本重放与贸易新链接** | `packages/shared/src/{types,trade-report}.ts`、`apps/api/src/trade.ts`（`buildSameWindowTrend`、`trendReleaseId/trendAnchorPeriod`、`syncUntouchedSnapshotsStmt` 两分支）、`apps/web/src/demo/demo-api.ts`、`components/ui/table.tsx`（斑马纹排除详情行）、`components/itei/data-table.tsx`（客户端分页、行内展开与唯一 ID）、`components/layout/statista-figure.tsx`（下载菜单与 CSV 溯源首部）、`lib/charts/lazy-chart.tsx`（无 `aria-busy` 视口懒加载）、`lib/trade-format.ts`、`pages/trade/{index,live-trade-view,trade-chart-options,trade-report-export}.tsx`；并统一升级 `search-index.ts`、`pages/{search,product-detail,enterprise-detail,markets,statistic-detail}/index.tsx` 的贸易链接至 `#trade-query` | 同批更新 `trade-g9-visualizations-report.test.tsx`、`trade-portal.test.ts`、`core-query-pages-minimal.test.tsx`、`06`（L105–113）、`07`（L195–326）、`08`（L294–309），并新增 `sameWindowTrend`/R1→R2→R3 重放/六态/单快照/视口懒加载用例；守护 `trade-g4`（`rows_read === 1`）、`trade-pr4`、`trade-sync-d1`、`copy-cleanliness`、`demo-api-and-report-lock`；过 `npm test`、`npm run build` 及 `06` / `07` / `08` |
| **Impl Batch 4：全量交叉回归、多视口截图、离线演示构建与收口** | 仅做回归缺陷修复与文档验收记录补全，不引入新需求 | 串行通过 5 步总门禁：`npm run tokens:check -w @mdes/web` → `npm test`（全仓 46 份中全部单测）→ `npm run build` → `npm run build:demo -w @mdes/web`（核验 `mdes-demo.html` 离线 HashRouter、锚点与贸易默认旅程）→ `npm run e2e`（全部 9 份 E2E，含 `04-a11y` 140 项与 `09`）；输出 `1440 / 1024 / 768 / 390` 浅深主题截图人工自查（截图不入库） |
