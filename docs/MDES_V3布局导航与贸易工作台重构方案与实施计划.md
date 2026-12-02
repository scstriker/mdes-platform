# MDES V3.0 全站布局导航与贸易研究工作台重构方案与实施计划

- 日期：`2026-12-02`
- 适用仓库：`mdes-platform`（基线 `origin/feat/reg-admission` @ `008432c`，已含 PR #6 极简 UI、PR #7 海关实采 D1 同步及 ADR-007 注册与准入解析、FTS5 `reg_hits` 与 5 条磁共振真实 UDI）
- 文档分支：`docs/v3-nav-and-trade-layout`（后续代码实施建议从 `008432c` 新开 `feat/v3-nav-and-trade-workspace`）
- 架构决策：[ADR-008 按 V3.0 指标体系重构全站导航、统一检索与贸易研究工作台](./decisions/ADR-008-v3-navigation-and-trade-workspace.md)（承接 [ADR-007](./decisions/ADR-007-registration-parsing-and-udi.md)）
- 关联文档：[ADR-006](./decisions/ADR-006-minimalist-publication-ui.md)、[PRD_V2_STATISTICS.md](./PRD_V2_STATISTICS.md)、[MDES_V3布局导航与贸易工作台评审与重构工作记录.md](./MDES_V3布局导航与贸易工作台评审与重构工作记录.md)
- 权威域模型：《医疗器械产业数据系统指标体系 V3.0》（6 个一级指标、14 个二级指标、33 个三级指标）

## 一、重构目标与硬性边界

本方案在 `008432c` 既有底座之上，将当前仅露出两个导航入口的前台外框、搜前双项下拉且 `reg_hits` 归域错位的检索体系，以及图表压住税号查询的贸易页，重构为与《指标体系 V3.0》同构、首屏直达数据且不牺牲性能的出版与研究工作台。

实施过程坚守五项硬约束：

- **样式与 Token 门禁**：严格通过 `npm run tokens:check -w @mdes/web` 与 `apps/web/tests/style-rules.test.ts`（零硬编码色值、零 `dark:` 前缀、零任意值语法、零 `rounded-md` 及以上圆角、零默认投影、仅用 Tabler Icons）。
- **零新增重型依赖**：导航 Disclosure 面板、视口懒加载和单税号行内展开均基于原生 React/DOM 与现有 ITEI/shadcn 原语实现，不引入新 UI 库。
- **性能只升不降**：搜索弹层保持按需懒加载并加 `150 ms` 防抖；`/trade` 四张 ECharts 图表增加视口懒加载，搜索期间不销毁图表实例；保护 `008432c` 已验收的注册页防 N+1 机制与 `EXPLAIN QUERY PLAN` 零全表扫描门禁。
- **文案与无障碍**：前台文案符合 `copy-cleanliness.test.ts`（无 `HS8`、`USD`、黑话和英文状态泄漏）；所有公开路由通过 `1440×900`、`1024×768`、`390×844` 浅深双主题 WCAG 2.1 AA 检查，移动端零横向溢出。
- **承接 ADR-007 资产零退化**：不触碰 `apps/api/.wrangler/state/` 实采库、`data/customs-raw/` 与 `0011` 迁移表；完整保留 `008432c` 在 `products`、`product-detail`、`enterprise-detail`、`system-detail`、`registrations` 与 `demo-api.ts` 落地的真实磁共振 UDI、写实配图、阶段分列与行内展开交互。

## 二、全站信息架构与响应式导航规范

```mermaid
flowchart TD
    subgraph Header["AppHeader 56 px 白底双线页眉"]
        L["ITEI 标志 + 医疗器械产业数据平台 → /"]
        D["桌面主导航 ≥1024 px（8 槽 · Disclosure 面板）\n总览 | 注册准入 | 产品▾ | 企业机构▾ | 政策监管▾ | 知产标准▾ | 进出口贸易 | 报告与口径▾"]
        R["右侧工具：全站搜索 / | 主题 | 菜单（<1024 px 显示）"]
    end

    subgraph Narrow["<1024 px 平板与手机端（移除底部 TabBar）"]
        DR["顶栏菜单 Sheet 抽屉\n按 V3.0 六域 + 报告与口径全量展开 14 目的地 + 数据管理"]
    end

    subgraph Search["按需统一检索（含 ADR-007 FTS5 reg_hits）"]
        M["HeaderSearchDialog（无搜前范围下拉 · 150 ms 防抖）\n编码直达：税号 / UDI-DI / 受理号 / 注册证号 / 标准号 / 实体"]
        SP["/search 独立结果页\n顶部 V3.0 领域计数 Tab（reg_hits 拆归注册准入与产品）"]
    end

    R --> M
    R --> DR
    M --> SP
```

### 2.1 桌面顶栏 8 槽映射（`lg: 1024 px` 及以上）

顶栏保持 `56 px` 单行高度与 ITEI 双线底边（`3 px brand-navy` + `1 px` 白缝 + `2 px brand-sky`）。左侧标志与平台名可点击返回 `/`，主导航按《指标体系 V3.0》排列 8 个槽位（共 30 汉字，`1024 px` 容器下实测宽约 `580 px`，低于 `650 px` 可用宽）：

| 顶栏顺序 | 槽位标签 | 交互方式 | 对应 V3.0 域 | 目标目的地与规范路由（基于 `008432c`） | 面板内一行范围提示与交付标注 |
| --- | --- | --- | --- | --- | --- |
| 1 | `总览` | 直达 | 门户首页 | 产业总览 `/` | — |
| 2 | `注册准入` | 直达 | 一、审评注册与上市准入（01–04） | 注册与准入 `/regulation/registrations` | —（一期核心，含创新/优先解析） |
| 3 | `产品` | Disclosure 展开（2 项） | 二、产品（05–08） | 产品型号与 UDI `/products`<br>招采与临床装机 `/markets` | 05 真实磁共振 UDI-DI、06 技术档案与双型号对比（一期）<br>07 政府招采成交明细、08 配置许可与启用（扩展） |
| 4 | `企业机构` | Disclosure 展开（2 项） | 三、企业与机构（09–22） | 企业研究档案 `/enterprises`<br>研发与服务机构 `/institutions` | 12 单项冠军、13–16 上市企业年报与多企对标（一期）<br>19–22 创新平台、临床医学中心与检验机构（扩展） |
| 5 | `政策监管` | Disclosure 展开（3 项） | 四、政策与监管（23–32） | 产业政策条款 `/policies`<br>注册审查指导原则 `/regulation/registrations?tab=guideline`<br>官方年报与来源 `/sources` | 23 国家及地方医疗器械政策条款（一期）<br>24 国家药监局现行注册审查指导原则（一期）<br>28 药监注册年报、运行报告及原件溯源（一期） |
| 6 | `知产标准` | Disclosure 展开（2 项） | 五、知识产权与标准（35–37） | 国家与行业标准 `/standards`<br>技术路线与前沿文献 `/technologies` | 37 医疗器械国家标准与行业标准（扩展）<br>35–36 专利、临床文献与核心技术路线（扩展） |
| 7 | `进出口贸易` | 直达 | 六、进出口贸易（38） | 进出口贸易 `/trade` | —（一期核心） |
| 8 | `报告与口径` | Disclosure 展开（3 项） | 跨领域产出与口径底座 | 研究报告 `/reports`<br>统计成果库 `/statistics`<br>V3.0 指标与口径 `/system` | 季度专题报告与版本锁定引用图卡（一期）<br>跨领域已发布单栏统计简报（一期）<br>33 项三级指标释义、实时聚合图表与口径边界（一期） |

**query 感知高亮与互斥规则**：

- 在 `apps/web/src/app/nav.ts` 新增纯函数 `resolveActiveNavKey(pathname: string, search: string): TopNavKey | null`，替换现有仅看 `pathname` 的 `isCurrent()` 高亮逻辑：
  - 当 `pathname === "/regulation/registrations"` 时，解析 `new URLSearchParams(search)`：若 `tab === "guideline"` 或旧参数 `subkind === "guideline"`，返回 `"policy"`（唯一高亮 `政策监管`）；其余所有参数组合（含 `tab=innovation / priority / cert` 与旧参数 `channel=innov / priority / reg`）返回 `"registration"`（唯一高亮 `注册准入`）。
  - `/products*` 与 `/markets*` 返回 `"product"`；`/enterprises*` 与 `/institutions*` 返回 `"enterprise"`；`/policies*` 与 `/sources*` 返回 `"policy"`；`/standards*` 与 `/technologies*` 返回 `"ip-standard"`；`/trade*` 返回 `"trade"`；`/reports*`、`/statistics*`、`/system*` 返回 `"report-system"`；`/` 返回 `"overview"`；`/search` 与 404 返回 `null`。
- 页脚 `AppFooter` 保持桌面可见（`hidden lg:flex`），保留“统计成果库 · 统计口径 · 数据管理”。

### 2.2 WAI-ARIA Disclosure 展开面板实现规范

新建轻量组件 `apps/web/src/components/itei/nav-disclosure.tsx` 替换页眉导航对 Radix `DropdownMenu` 的使用：

- 语义结构：`<nav aria-label="主导航">` 内包含直达 `<Link>` 与分组容器；触发器为原生 `<button type="button" aria-expanded={open} aria-controls={panelId}>`，面板为语义化 `<ul><li><Link>`，不使用 `role="menu"` / `role="menuitem"`。
- 交互行为：点击展开/收起；同一时刻至多展开一个面板；点击页面其他区域、路由切换或按 `Escape` 时关闭面板；按 `Escape` 关闭时焦点立即返回当前触发 `<button>`；面板打开后 `Tab` 键按自然 DOM 顺序遍历链接，移出面板末尾自动收起。
- 样式约束：直角边框（`border border-border-strong border-t-2 border-t-brand-navy bg-surface-raised shadow-modal`），过渡仅使用 `120–150 ms` `opacity/transform`，右侧两个槽位（`知产标准`、`报告与口径`）采用右对齐（`right-0`）防止小屏桌面右缘裁切。

### 2.3 窄屏与移动端（`<1024 px`）顶栏菜单抽屉

- 从 `AppShell` 移除公开门户的 `<TabBar />` 渲染与外层 `pb-tabbar` 内边距，全窄屏（含 `768–1023 px` 平板与 `390×844` 手机）释放 `56 px` 底部视口高度。
- 在 `AppHeader` 右侧动作区新增 `lg:hidden` 的“菜单”图标按钮（`IconMenu2`，`aria-label="打开全站导航菜单"`，`aria-expanded`），复用 `components/ui/sheet.tsx` 展开抽屉。
- 抽屉内按“产业总览 + V3.0 六大一级指标 + 报告与口径 + 数据管理”分组列出全部 14 个公开入口及 `/admin`，由 `resolveActiveNavKey(pathname, search)` 与规范链接精确标出当前项；点击任一链接自动关闭抽屉，按 `Escape` 关闭后焦点回菜单触发按钮。

## 三、统一全站搜索、`reg_hits` 拆域与标识符直达重构

### 3.1 交互流、防抖与 `reg_hits` 拆域

1. **移除弹层搜前范围下拉**：从 `HeaderSearchPanel` 删除 `<select aria-label="检索范围">`，输入框默认面向全站统一检索。输入框为空时展示高频热搜词（含 `uMR Jupiter`、`06971576830336`、`CQZ2400150`、`90181310`、`国械注准20223061141`、`YY 9706.233-2021`、`联影医疗`）。
2. **抽取共享搜索 Hook**：新增 `apps/web/src/lib/search/use-public-search.ts`，统一承载 `150 ms` 输入防抖、`search-index.ts` 动态按需加载、`useGlobalSearch`（合并 `v2_hits`、`reg_hits`、`observations`）与 `useTradeOverview` 查询合并、标准废止别名纠偏与建议项排序。`HeaderSearchDialog` 与 `/search` 的 `ScopedSearchBar` 共同调用该 Hook，消除重复代码；回车提交时读取输入框当前实时值（不受防抖延迟影响）；将 `ScopedSearchBar` 内的硬编码 `id="system-indicator-search"` 改为 `useId()`。
3. **按 V3.0 六域拆分 `reg_hits`（修正 `008432c` 的域混合）**：
   - 在 `apps/web/src/lib/search/search-scopes.ts` 的 `PublicSearchScope` / `PublicScopeParam` 中新增独立范围 `"/regulation/registrations"`（`param: "registrations"`，`label: "注册准入"`），与 `"/products"`（`label: "产品与 UDI"`）解耦；兼容旧 `?scope=products` 深链。
   - 修改 `apps/web/src/lib/search/search-index.ts` 第 `249–278` 行 `mapRegSearchHitToSuggestion()`：当 `hit.kind === "udi"` 时设置 `scope: "/products"`，当 `hit.kind === "innovation" || hit.kind === "priority"` 时设置 `scope: "/regulation/registrations"`。
   - 修改 `queryAllPublicGrouped()`（第 `921–958` 行）：将注册解析 `regSuggestions` 与静态注册记录归入 `"registrations"` 组，将权威型号与 `udi` `regSuggestions` 归入 `"products"` 组；同时保持两项既有契约不退化——一是全部命中行保留 `id="search-hit-reg-hit-..."` 供 `09-registration-parsing-udi.spec.ts` 定位，二是“全部结果”视图维持权威产品型号（`uMR Jupiter`、`uMR 880`）在前 8 条置顶（守护 `reg-portal-and-demo.test.tsx` 排序测试）。
4. **标识符识别与直达卡片**：新增 `apps/web/src/lib/search/identifier-matcher.ts`（纯函数），优先结合 `reg_hits` / 本地索引对明确编码置顶“直达实体”建议项并跳转 `subpageHref`：

| 输入模式 | 匹配示例（含 `008432c` 真实编码） | 直达目标路由 |
| --- | --- | --- |
| 8 位海关税号（支持带点写法，且先校验字典避免误判日期） | `90181310` / `9022.3000` | `/trade?tab=hs&q=90181310#trade-query` |
| 14 位医疗器械 `UDI-DI` | `06971576830336` / `04056869039176` | 命中型号档案时直达 `/products/umr-jupiter`，否则 `/products?q=06971576830336&channel=udi` |
| 器审受理号 | `CQZ2200057` / `CQZ2400150` / `CQZ2600324` | 命中 `reg_hits` 时直达 `/regulation/registrations?tab=<innovation\|priority>&id=<encodedId>`，否则 `/regulation/registrations?q=<no>` |
| 医疗器械注册证号 | `国械注准20223061141` / `国械注进20193060345` | `/regulation/registrations?tab=cert&q=<certNo>` |
| 废止或现行标准编号 | `GB 9706.233-2020` / `YY 9706.233-2021` | `/standards?q=YY%209706.233-2021`（触发标准纠偏提示） |
| 精确命中的产品型号 / 企业 / 机构 / 报告 / 指标 | `uMR Jupiter` / `联影医疗` / `38` | 对应 `item.subpageHref`（`/products/umr-jupiter`、`/enterprises/united-imaging`、`/system/38`） |

5. **结果页搜后计数分流**：按回车或点“查看全部结果”进入 `/search?q=...`。结果页顶部按 V3.0 域展示**命中计数 Tab**（`全部结果`、`注册准入`、`产品与 UDI`、`企业与机构`、`进出口贸易`、`政策与监管`、`知产与标准`、`研究报告与统计`、`指标与口径`、`实时观测`），单选即可在不重新输入关键词的情况下收窄结果。

## 四、`/trade` 贸易研究工作台重构设计

### 4.1 信息层级与首屏布局

桌面端（`1920×1080` 首屏露出搜索框及至少 3 行税号，`1440×900` 首屏可直接使用搜索框）与窄屏按统一顺序组织：

1. **页头（`PageHead`）**：标题 `医疗器械进出口贸易`；右侧放统一 `导出` Disclosure 菜单（三项：导出 A4 分析报告、导出双口径年度汇总 CSV、导出当前筛选明细 CSV）和 `统计口径` 链接（`/system/38?period=<当前期间>`）。
2. **紧凑期间与流向条（`trade-release-meta`）**：左侧展示 `统计期间 <period>`、`正式发布 · 中国海关统计`、`覆盖 <coveredHs8Count> / <applicableHs8Count> 项 8 位海关税号`；右侧放 `已发布期间` 下拉选择器与 `进口侧 / 出口侧` 流向切换。完整 `releaseId` 与字典版本下沉至折叠溯源区。
3. **五项核心读数**：进出口总额、出口额、进口额、贸易顺逆差、集中度 CR3（流向切换时标签同步为“进口来源集中度 CR3”或“出口目的地集中度 CR3”）。
   - **金额精度单阈值规则**：在 `apps/web/src/lib/trade-format.ts` 新增 `formatKpiUsdYi(usd: number)`，绝对值换算为亿美元后 `≥ 10` 保留 `2` 位小数（如 `104.86`、`+24.42`），`< 10` 保留 `4` 位小数（如 `1.1010`、`0.2038`）。副行仅显示同比（无基期显示 `—`）或简短口径提示，去掉原额美元（原额保留在明细表展开行、溯源区和导出中）。明细表金额列统一保留 4 位小数。
4. **一句核心观察 + 页内锚点**：从 `snap.narrativeSummary` 提炼一行高信号观察句，紧接四个平滑滚动锚点：`数据查询 (#trade-query)`、`统计图表 (#trade-figures)`、`态势研判 (#trade-analysis)`、`来源与口径 (#trade-source)`（点击 `#trade-source` 自动展开底部 `<details>`）。
5. **通栏查询台（`#trade-query`，位于图表之前）**：
   - 默认页签由 `categories` 切换为 `hs`（`8 位海关税号`），后接 `一级类别`、`贸易伙伴`、`贸易方式`、`收发货人注册地`，各页签直接显示当前命中数。
   - 通栏输入框（标签“查本期贸易明细”），表题明确提示“筛选仅作用于下方明细表，不改变全期指标与统计图表”。显式指定 `?tab=` 无命中时保留当前页签，并在上方提示其他有结果的页签一键切换或清空条件。
   - 表格交互：在 `DataTable` 新增可选 `clientPageSize` 与 `clientPageSizeOptions?: number[]`，先全量过滤与排序，再按当前每页条数切片（默认 `12`，支持切换 `12 / 20 / 50`），筛选词、页签或排序变更时强制页码归 `1`。表头标明统一单位，数字列右对齐并强制 `tabular-nums`，空值统一显示 `—`。
   - **单税号伙伴构成行内展开（与注册页统一交互，零新增接口）**：`TradeHsItemStat` 快照已含 `topImportPartners / topExportPartners`、`importConcentration / exportConcentration`（`cr1 / cr3 / cr5 / hhi`）、双计量数量及同比。在 `hs` 页签每行增加轻展开按钮，点击就地展开查看该税号前三位来源/目的伙伴、CR1/CR3/CR5/HHI 与原始美元；在 `390 px` 卡片视图下同样在卡片底部就地折叠展开，确保零横向溢出。
6. **四维统计图表（`#trade-figures`，位于查询台之后）**：
   - **搜索不卸载 + 视口懒加载**：删除 `{!normalizedQ && ...}` 条件卸载，确保筛选税号时下方全期图表不被销毁重建。扩展 `apps/web/src/lib/charts/lazy-chart.tsx`，新增 `deferUntilVisible?: boolean`（基于 `IntersectionObserver`，`rootMargin: "200px"`，SSR 与无 `IntersectionObserver` 环境回退立即渲染），在 `/trade` 图表区启用，使首屏加载时 ECharts 不阻塞首屏主线程。
   - **图 1（规模趋势）**：支持“完整自然年 / 历年同期 / 期内月度”三切换（详细口径见 4.2 节）。
   - **图 2（11 大类构成）**：将 `buildCategoryDonutOption` 替换为 `buildCategoryShareBarOption`（复用 `statistaHorizontalBarOption`，按当前流向占比降序绘制横向条形图，条尾直接标注金额与占比 `%`）。
   - **图 3（伙伴 / 省市 / 贸易方式前 10 排名）**与 **图 4（一级类别 CR3 集中度，保留 70% 预警参考线）**：保留并同步更新页脚。
   - **图卡页脚统一**：在 `StatistaFigure` 新增 `displaySource?: string`（界面展示简短来源，导出保留含完整 `releaseId` 的 `source`），并将底部三个平铺导出按钮收敛为统一“下载”下拉菜单（出版图卡 SVG、高清图片 PNG、数据表 CSV）。
7. **完整态势研判（`#trade-analysis`）**：排在图表之后，附带“集中度不等同于进口依赖率或国产替代率；收发货人注册地不等同于生产地”口径提示。
8. **默认折叠的溯源区（`#trade-source`）**：使用原生 `<details>` 承载 `snap.releaseId`、字典版本、覆盖税号与月份完整度、进口/出口四分组原始美元逐码对账结果及 `/system/38?period=...` 入口。

### 4.2 历年同期趋势（`sameWindowTrend`）后端与快照契约

- **共享类型（`packages/shared/src/trade.ts`）**：在 `TradeOverviewPublished` 新增可选字段：
  ```ts
  export type TradeSameWindowTrend = {
    months: readonly string[];
    windowLabel: string;
    points: readonly TradeAnnualTrendPoint[];
  };
  // TradeOverviewPublished 新增：
  sameWindowTrend?: TradeSameWindowTrend | null;
  ```
- **服务端与离线同构（`apps/api/src/trade.ts`、`apps/web/src/demo/demo-api.ts`）**：
  - 在 `apps/api/src/trade.ts` 构建年度与月度快照时，若存在最新非完整年（例如 `2026` 覆盖 `01–10` 月），提取该窗口月集合 `W = ["01".."10"]`，对历史各年汇总相同月份窗口的进口额、出口额、总额、顺逆差及可比同比，写入 `sameWindowTrend`；若某历史年窗口缺月，则标注 `isPartial: true` 并在图注写明缺期。
  - 在 `syncUntouchedSnapshotsStmt` 同步更新历史快照的 `$.sameWindowTrend`，确保切换任意已发布期间时历年同期序列一致；离线 `demo-api.ts` 保持字段结构兼容（无实采多月数据时返回 `null`）。
- **前端三切换与旧快照降级（`apps/web/src/pages/trade/trade-chart-options.ts`）**：
  - **完整自然年**：只将 `isPartial === false` 的完整年连成连续折线；当年非完整累计点脱离折线单独在图表上方信息条列示累计值与同期同比。
  - **历年同期（如 `1–10 月`）**：当 `snap.sameWindowTrend && snap.sameWindowTrend.points.length >= 2` 时开放该按钮；旧 D1 快照缺少该字段时自动隐藏按钮，向后兼容零报错。
  - **期内月度**：绘制 `snap.trend` 月度序列，月份不连续时标明缺期。

### 4.3 筛选明细导出与数据状态隔离

- **筛选明细 CSV 导出**：在 `apps/web/src/pages/trade/trade-report-export.ts` 新增 `exportFilteredTradeCsv(snap, { tab, query, flow, rows })`，按当前页签**全部命中行**导出 UTF-8 BOM CSV；文件首部写入期间、页签、筛选关键词、流向、单位、字典版本与 `releaseId`。
- **数据状态隔离（`apps/web/src/pages/trade/index.tsx`）**：加载中只渲染骨架屏（禁止闪现静态基准）；仅在接口返回 `status === "empty"` 时展示明确标注“静态基准参考（不可正式引用）”的参考视图，且仅开放有基准数据的 3 个页签；404 未发布期间切换可用期间时保留 `q`、`tab`、`flow`；请求失败渲染 `QueryError` 支持原条件重试。

## 五、注册页交互统一、跨页联动与外框清债

| 改造项 | 涉及文件（均基于 `008432c`） | 具体改动 |
| --- | --- | --- |
| 注册页保持行内展开 | `apps/web/src/pages/registrations/index.tsx` | 保持 `008432c` 已验收的四页签（`innovation / priority / cert / guideline`）、阶段分列计数、行内展开与防 N+1 详情拉取不动，与 `/trade` 税号行内展开保持全站一致 |
| 首页创新口径与轮播参数升级 | `apps/web/src/content/issue.ts` | `homepageStats[stat-innov].href` 改为 `REG_CLASS3_HREF`（`/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1`）；轮播 `slide-medtech.href` 升级为 `/regulation/registrations?tab=innovation&stage=approved`，文案标明“查看已获批创新精选案例” |
| 产品、市场与企业页链接及对比前置 | `apps/web/src/pages/product-detail/index.tsx`、`apps/web/src/pages/markets/index.tsx`、`apps/web/src/pages/products/index.tsx`、`apps/web/src/pages/enterprises/index.tsx` | 保留 `008432c` 新增的磁共振 UDI-DI 区块与写实配图；全部 `/trade?q=<hs8>` 统一改为 `/trade?tab=hs&q=<hs8>#trade-query`；证号链接统一使用 `?tab=cert&q=<certNo>`；产品与企业目录表头置顶“型号对比 / 企业对标”状态与操作入口 |
| 零破坏检查 `008432c` 联动页 | `apps/web/src/pages/enterprise-detail/index.tsx`、`apps/web/src/pages/system-detail/index.tsx`、`apps/web/src/demo/demo-api.ts` | 核对企业创新管线直达 `?tab=innovation&id=...`、`/system/02,03,05` 实时图表及离线 `demo-api.ts` 注册/搜索接口不受导航与搜索重构影响 |
| 浏览器标题与后台外框清债 | `apps/web/src/lib/theme.ts`、`apps/web/src/app/app-shell.tsx`、`apps/web/src/app/admin-shell.tsx` | 修复 `useDocumentTitle` 重复追加平台名；`AdminShell` 读取子路由 `handle.title` 并将主容器由 `max-w-7xl` 统一为 `max-w-content`（`1200 px`） |

## 六、受影响测试契约审计清单（基于 `008432c` 全量 10 份）

代码实施时，须同步更新并守护以下 10 份测试文件（含 `008432c` 新增的 2 套注册与 UDI 测试）：

| 测试文件（相对 `mdes-platform/`） | 现有受影响位置 | 现行旧断言 / 守护重点 | 改造后更新与新增断言 |
| --- | --- | --- | --- |
| `apps/web/tests/header-search-and-brief.test.tsx` | L585、L1085–1233 | 断言页眉 2 项、底部 `TabBar` 2 项、弹层含 2 项 `检索范围` `<select>` | 断言 8 槽 V3.0 顶栏、Disclosure 属性与 `resolveActiveNavKey` query 互斥高亮（`?tab=guideline` 高亮政策监管）；断言移除 `TabBar` 与弹层 `<select>` |
| `apps/web/tests/scoped-search.test.ts` | L40–46 及 `008432c` 扩展段 | 断言 `VISIBLE_PUBLIC_SCOPES` 仅 2 项、`reg_hits` 归 `/products` | 断言 `"/regulation/registrations"` 独立分栏、`mapRegSearchHitToSuggestion` 正确拆域，以及 `identifier-matcher.ts` 覆盖税号/14 位 UDI-DI/受理号/注册证号/标准号 |
| `apps/web/tests/reg-portal-and-demo.test.tsx` | 全文（`008432c` 新增） | 守护 `reg_hits` 召回、全部结果前 8 保留 `uMR Jupiter / uMR 880`、`?tab=cert`、防 N+1 与 `demo-api.ts` 5 接口 | 同步验证拆域后全部结果前 8 排序、创新/优先进“注册准入”与 UDI 进“产品”分组、以及离线 `demo-api.ts` 保持全绿 |
| `apps/web/tests/research-pages-minimal.test.tsx` | L236、L390 | 断言 `stat-innov` 指向 `/regulation/registrations?channel=innov` | 更新为 `stat-innov` 指向 `/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1`，轮播 `slide-medtech` 指向 `/regulation/registrations?tab=innovation&stage=approved` |
| `apps/web/tests/trade-g9-visualizations-report.test.tsx` | L7、L185–214 | 断言 `buildCategoryDonutOption` 返回 `pie`、旧导出按钮 `testid` 与 `#fig-trade-category-donut` | 更新为横向条形图；验证 `≥10 亿` 2 位 / `<10 亿` 4 位精度、`sameWindowTrend` 三切换与旧快照降级、查询在图表前、默认 `hs`、分页与单税号行内展开 |
| `apps/web/e2e/02-shell.spec.ts` | L6–26、L52、L84–123 | 断言桌面 2 项导航、弹层范围下拉、390 px 底部 `TabBar` | 验证 8 槽 V3.0 桌面导航、Disclosure 键盘 `Tab`/`Esc` 焦回、`?tab=guideline` 高亮“政策监管”；验证 `768×1024` 与 `390×844` 无 `TabBar`、顶栏菜单抽屉与零横向溢出 |
| `apps/web/e2e/05-refactor-alignment.spec.ts` | L59–72、L143、L191–210 | 断言弹层范围下拉、首页创新卡旧链接 | 更新为弹层统一检索进 `/search` 后切领域 Tab 筛选；更新首页 `stat-innov` 与轮播 `slide-medtech` 目标断言 |
| `apps/web/e2e/07-trade-backend.spec.ts` | L207–243 | 断言 `trade-release-meta` 直显 UUID、`#fig-trade-category-donut`、搜索时卸载图表 | 更新为展开 `<details>` 核对 `releaseId` 与四分组原额；校验默认 `8 位海关税号` 与 11 大类横条；校验搜索时图表保持挂载与筛选 CSV 导出；`<10 亿` 四位小数断言保持全绿 |
| `apps/web/e2e/08-v2-portal-acceptance.spec.ts` | L16、L265–301 | 断言 2 项导航与 2 项搜索下拉 | 更新为 8 槽 V3.0 导航、统一搜索直达与 `uMR Jupiter` 税号链接落点 `/trade?tab=hs&q=90181310#trade-query` |
| `apps/web/e2e/09-registration-parsing-udi.spec.ts` | L146–380（`008432c` 新增） | 守护注册行内展开、5 条真实磁共振 UDI、`/search` `search-hit-reg-hit-*` 召回（`06971576830336` / `CQZ2400150` / `CQZ2600324`）及 AC-026 无障碍 | 保持 `search-hit-reg-hit-*` DOM ID 与直达跳转全绿；补充验证窄屏无 `TabBar` 状态下 AC-026 浅深主题零溢出与零 WCAG 违规 |

## 七、分批工程实施路线与验收门禁

后续基于 `origin/feat/reg-admission`（`008432c`）新开工程分支 `feat/v3-nav-and-trade-workspace`，按 **4 个原子批次**推进，每批独立验证并提交：

| 实施批次 | 改造范围与核心文件 | 批次验收门槛 |
| --- | --- | --- |
| **Impl Batch 1：V3.0 外框、query 高亮与菜单抽屉** | `nav.ts`（含 `resolveActiveNavKey`）、`nav-disclosure.tsx`（新增）、`app-header.tsx`、`app-shell.tsx`、`admin-shell.tsx`、`lib/theme.ts`、`pages/design/` | `tokens:check`、`style-rules.test.ts`、`header-search-and-brief.test.tsx` 全绿；`1440 / 1024 / 768 / 390` 浅深截图零溢出；`?tab=guideline` 高亮“政策监管” |
| **Impl Batch 2：统一搜索、`reg_hits` 拆域与跨页链接** | `search-scopes.ts`、`search-index.ts`、`identifier-matcher.ts`、`use-public-search.ts`、`header-search-dialog.tsx`、`scoped-search-bar.tsx`、`pages/search/index.tsx`、`content/issue.ts`、`pages/{products,product-detail,markets,enterprises}/index.tsx` | `scoped-search.test.ts`、`reg-portal-and-demo.test.tsx`、`research-pages-minimal.test.tsx` 全绿；实测 `90181310`、`06971576830336`、`CQZ2400150`、`国械注准20223061141`、`GB 9706.233-2020` 直达正确落点 |
| **Impl Batch 3：贸易工作台与 `sameWindowTrend`** | `packages/shared/src/trade.ts`、`apps/api/src/trade.ts`、`apps/api/tests/trade-*.test.ts`、`demo-api.ts`、`data-table.tsx`、`statista-figure.tsx`、`lazy-chart.tsx`、`trade-format.ts`、`pages/trade/{index,live-trade-view,trade-chart-options,trade-report-export}.tsx` | `@mdes/shared`、`@mdes/api`、`@mdes/web` 全量单测（含 `copy-cleanliness.test.ts`）通过；验证三模式趋势与旧快照降级、11 大类横条、单税号行内展开、筛选 CSV、加载态不闪基准与视口懒加载 |
| **Impl Batch 4：全量 E2E 回归（含 09 套件）与收口** | 更新 5 份 E2E 规格（`02`、`05`、`07`、`08`、守护 `09`）并补窄屏菜单抽屉与贸易同期趋势用例 | 串行通过 5 步总门禁：`tokens:check` → `npm test` → `npm run build` → `npm run build:demo -w @mdes/web` → `npm run e2e`（含 `04-a11y.spec.ts` 与 `09-registration-parsing-udi.spec.ts` 全绿） |
