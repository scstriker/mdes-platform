# ADR-008　按 V3.0 指标体系重构全站导航、统一检索与贸易研究工作台

**状态**　已采纳（Accepted），2026-12-02。基于 `feat/reg-admission`（`008432c`）直接承接 [ADR-007 注册与准入解析域独立建模、FTS5 检索与磁共振 UDI 落地](ADR-007-registration-parsing-and-udi.md)，并修订 [ADR-006](ADR-006-minimalist-publication-ui.md) 的前台导航、搜索弹层与贸易页版式，明确 Web 门户与原生 App 在窄屏导航上的职责分工。完整保留 [ADR-002 界面技术栈](ADR-002-ui-stack.md)、[ADR-003 Cloudflare D1 选型](ADR-003-cloudflare-d1.md)、[ADR-004 海关贸易快照发布](ADR-004-trade-publication.md)、[ADR-005 列式统计与实体拆页](ADR-005-v2-statistics-and-entity-portal.md) 以及 ADR-007 的 `0011` 领域表、FTS5 索引与 `/api/registrations/*` 底座。

## 背景

在 `feat/reg-admission`（`008432c`，已合并 `main` @ `6905660` 全部改动）完成注册与准入解析、5 条磁共振真实 UDI-DI 与 FTS5 `reg_hits` 之后，前台外框、搜索和贸易页仍有四类结构缺口：

1. **前台入口过度收紧，与 V3.0 指标体系脱节**：提交 `c98b04a` 将页眉和手机底栏裁剪为仅剩“产业总览”和“进出口贸易”，隐藏了其余 12 个已路由公开页面。移动端又隐藏了 `AppFooter`，导致窄屏用户缺少系统级导航可达路径。早期评审稿（方案 C）按自定义任务拆出“市场与技术”，把同属《指标体系 V3.0》“四、政策与监管”的指导原则与产业政策拆散，也把属于“二、产品”的招采与装机移出产品域。
2. **导航组件语义、query 高亮与断点存在短板**：现行 `AppHeader` 在 `md`（`768 px`）切出桌面导航，在 `768–1023 px` 区间无法容纳多字中文页眉；下拉菜单复用了 Radix `DropdownMenu`（`role="menu"`）。按 W3C WAI-ARIA APG 规范，站点链接导航应使用 Disclosure 展开模式，`role="menu"` 仅用于应用命令菜单。同时，现行 `isCurrent()` 只匹配 `pathname` 不看 query，无法区分 `/regulation/registrations`（归“注册准入”）与 `/regulation/registrations?tab=guideline`（归“政策监管”）。Web 数据门户在平板和手机端常驻 `56 px` 底部 TabBar 会压缩首屏空间，在 `768–1023 px` 宽屏上也显得失衡。
3. **搜索范围不对称、性能浪费与 `reg_hits` 域错位**：`HeaderSearchDialog` 左侧下拉仅开放“全站搜索”和“进出口贸易”两项，每次击键无防抖触发 `useGlobalSearch` 与 `useTradeOverview`，点击建议项时忽略 `subpageHref`。同时，ADR-007 新增的 `mapRegSearchHitToSuggestion()` 将全部服务端 `reg_hits`（创新审批、优先审批与磁共振 UDI-DI）统一塞入 `"/products"` 分组，在按 V3.0 六域分流时会造成“注册准入”与“产品”的 Tab 计数错位。
4. **贸易页首屏偏重工程溯源、图表存在误导**：实机截图（`2026-12-02_172345.png`）显示，`releaseId` UUID、四段研判与 4 张大图将税号查询台压在页面最底端，搜索关键词时直接卸载全部 ECharts 实例。11 大类环形饼图出现外围标签截断重叠；年度趋势图把 10 个月累计的 `2026-YTD-10` 接在完整自然年 `2022–2025` 曲线末尾，产生视觉上的“假性暴跌”。

## 决定

### 1. 按 V3.0 六大一级指标重构单行 56 px 顶栏、query 感知高亮与 Disclosure 面板

- **顶栏 8 槽单行排布（高度维持 56 px）**：左侧保留 ITEI 标志与平台名（点击回 `/`）；主导航区依次放置显式“总览”入口、《指标体系 V3.0》全部 6 个一级指标入口，以及跨领域产出入口“报告与口径”，右侧保留全站搜索图标与主题菜单：
  1. `总览`（直达 `/`）
  2. `注册准入`（直达 `/regulation/registrations`，对应 V3.0 一、审评注册与上市准入）
  3. `产品`（展开：产品型号与 UDI `/products`、招采与临床装机 `/markets`，对应 V3.0 二、产品）
  4. `企业机构`（展开：企业研究档案 `/enterprises`、研发与服务机构 `/institutions`，对应 V3.0 三、企业与机构）
  5. `政策监管`（展开：产业政策条款 `/policies`、注册审查指导原则 `/regulation/registrations?tab=guideline`、官方年报与来源 `/sources`，对应 V3.0 四、政策与监管）
  6. `知产标准`（展开：国家与行业标准 `/standards`、技术路线与前沿文献 `/technologies`，对应 V3.0 五、知识产权与标准）
  7. `进出口贸易`（直达 `/trade`，对应 V3.0 六、进出口贸易）
  8. `报告与口径`（展开：研究报告 `/reports`、统计成果库 `/statistics`、V3.0 指标与口径 `/system`）
- **query 感知互斥高亮**：新增纯函数 `resolveActiveNavKey(pathname, search)` 替代仅看 `pathname` 的高亮判定。当路径为 `/regulation/registrations` 且 query 含 `tab=guideline` 或旧参数 `subkind=guideline` 时，唯一高亮 `政策监管`；其余 `/regulation/registrations` 参数组合唯一高亮 `注册准入`。详情页与子页自动高亮所属一级分组。
- **交互与无障碍**：全部 5 处分组展开改用原生 WAI-ARIA Disclosure 模式（`<button aria-expanded aria-controls>` + 语义化 `<ul>/<a>` 面板），点击展开、支持自然 `Tab` 键顺序遍历、按 `Escape` 关闭并将焦点恢复到触发按钮，点击面板外关闭。移除导航对 Radix `role="menu"` 的误用，且零新增第三方依赖。
- **桌面断点上移**：桌面水平主导航由 `md`（`768 px`）上移至 `lg`（`1024 px`）。经实测，8 槽共 30 汉字在 `1024 px` 容器下宽约 `580 px`，低于 `650 px` 可用宽度，单行不折行、不截断平台标题。

### 2. 窄屏（`<1024 px`）移除常驻底部 TabBar，改用顶栏菜单抽屉

- 明确区分 ITEI 规范中的“Web 门户”与“原生 App”：`AppShell` 在 `<1024 px`（含 `768–1023 px` 平板与 `390 px` 手机）移除常驻底部 `TabBar` 和底部的 `pb-tabbar` 占位，释放手机端 `56 px` 纵向首屏空间。
- 在 `AppHeader` 右侧搜索与主题按钮旁新增“菜单”触发按钮（`<1024 px` 显示），点击后展开按 V3.0 六大一级指标与横向产出分组的全站抽屉（复用现有 `Sheet` 原语），标出当前所在栏目，支持点击直达全部 14 个公开目的地及后台入口 `/admin`，关闭时焦点回触发按钮。`TabBar` 组件保留在 `components/itei/` 供需要 App 形态的场景复用，不再挂载于公开 Web 门户。

### 3. 统一全站检索、拆分 `reg_hits` 归属与标识符直达实体

- **移除搜前范围下拉**：删除 `HeaderSearchDialog` 左侧的检索范围 `<select>` 下拉框，弹层默认执行全站统一检索，避免用户因遗忘上次锁定的范围而得到零结果。
- **防抖与共享 Hook**：抽取共享检索 Hook（供 `HeaderSearchDialog` 与 `/search` 的 `ScopedSearchBar` 共用），对实时服务端查询（含 `v2_hits`、`reg_hits` 与 `observations`）增加 `150 ms` 输入防抖，消除两套组件逾 400 行重复逻辑，并修复 `ScopedSearchBar` 硬编码 `id="system-indicator-search"` 的冲突。
- **`reg_hits` 按 V3.0 域正确拆分**：修改 `mapRegSearchHitToSuggestion()` 与 `queryAllPublicGrouped()`，在 `PublicSearchScope` 中独立设立 `"/regulation/registrations"`（`注册准入`）。服务端 FTS5 返回的 `innovation` / `priority` 命中归入 `注册准入`，`udi` 命中归入 `产品`，同时保留既有 `search-hit-reg-hit-*` 元素 ID 与 `uMR Jupiter / uMR 880` 在全部结果前 8 条的置顶排序。
- **标识符直达实体**：覆盖 ADR-007 全部核心编码，对 8 位海关税号、14 位 `UDI-DI`（如 `06971576830336`）、器审受理号（如 `CQZ2200057` / `CQZ2400150`）、医疗器械注册证号（含 `国械注准` / `国械注进`）、标准编号（含废止别名纠偏）以及精确命中的产品型号与企业名，在建议列表置顶“直达”条目，点击时优先跳转 `subpageHref`。
- **搜后多 Tab 计数分流**：按回车进入 `/search?q=...` 后，顶部按 V3.0 六域、报告统计和实时观测展示各栏命中计数 Tab，在结果页完成搜后收窄。

### 4. `/trade` 贸易研究工作台重排、口径修正与性能优化

- **页面阅读顺序**：桌面与移动端统一按“页头（期间、流向切换、统一导出菜单、统计口径链接）→ 五项核心读数 → 一句核心观察 → 页内锚点（数据查询、统计图表、态势研判、来源与口径）→ 通栏查询台 → 四维统计图表 → 完整态势研判 → 默认折叠的数据来源与发布溯源”排布。完整 `releaseId`、字典版本和四分组原始美元对账明细下沉至折叠溯源区，并在所有导出文件中完整保留。
- **查询台增强与全站一致的行内展开**：默认激活“8 位海关税号”页签；在 `DataTable` 增加可选客户端分页 `clientPageSize`（先筛选、全量排序，再切片），默认每页 `12` 条并提供 `12 / 20 / 50` 切换，筛选或排序变更时强制页码归 `1`。表头统一标明单位，数值列右对齐并强制 `tabular-nums`。复用快照内已有 `topImportPartners / topExportPartners` 与 `importConcentration / exportConcentration` 字段，支持单税号行内展开查看前三位伙伴、CR1/CR3/CR5、HHI 与原始美元，零新增接口请求。
- **图表视觉与口径纠偏**：
  - 将 11 大类构成图由环形饼图替换为按占比降序的横向条形图（复用 `statistaHorizontalBarOption`），解决标签截断与视觉比较失真。
  - 在 `packages/shared` 与 `apps/api/src/trade.ts` 的 `TradeOverviewPublished` 中增补可选字段 `sameWindowTrend`（计算历年相同月份窗口累计值，如各年 1–10 月）。前端趋势图提供“完整自然年 / 历年同期 / 期内月度”三切换；完整自然年曲线仅绘制完整年度，非完整当年累计单独标示，消除假性断崖。旧快照缺少 `sameWindowTrend` 时自动降级隐藏“历年同期”选项并保持当年累计单列，向后兼容。
- **金额精度分层**：顶部五项读数按绝对值采用单阈值规则：`≥ 10` 亿美元时保留 2 位小数（如 `104.86`、`+24.42`），`< 10` 亿美元时保留 4 位小数（如 `1.1010`、`0.2038`），兼顾全行业大盘可读性与小口径单月数据精度；原始美元与 4 位小数保留在明细表、溯源区和导出文件中。明细表金额列统一保留 4 位小数。
- **性能与导出收敛**：搜索税号时不卸载下方四张图表，避免 ECharts 实例反复销毁重建；同时在 `LazyChart` 引入 `IntersectionObserver` 视口懒加载（`rootMargin: "200px"`），使 `/trade` 首屏渲染 KPI 与税号表时零 ECharts 解析阻塞。页头导出按钮收敛为单一“导出”菜单，新增“当前筛选明细 CSV”（按全部命中行导出，首部附期间、筛选词、单位与发布版本元信息）；图卡页脚 3 个导出按钮收敛为统一“下载”下拉菜单。
- **数据状态严格隔离**：请求加载中仅渲染骨架屏，禁止闪现静态基准数字；仅在接口明确返回空库时展示标注“静态基准参考（不可正式引用）”的参考视图，且仅开放有基准数据的 3 个页签。

### 5. 注册页交互统一、跨页参数收口与外框技术债清零

- **注册页保持行内展开与全站交互一致**：`/regulation/registrations` 直接保留 ADR-007 在 `008432c` 上已验收的四页签（`innovation / priority / cert / guideline`）、阶段分列、行内展开与防 N+1 单条按需拉取机制，与 `/trade` 税号表的行内展开保持全站统一的目录钻取心智；桌面右侧无遮罩时间轴抽屉不纳入本轮，留作独立后续迭代。
- **统一采用 `008432c` 规范注册参数**：
  - 首页“获批创新器械 56 件”改链 `/statistics/STAT-REG-CLASS3-TREND?v=2026.09.1`（与全国总值同源）；轮播“创新器械专题”升级为 `/regulation/registrations?tab=innovation&stage=approved`，明确标示“精选已获批案例”，读者可在页内切换查看公示中与审评中记录。
  - 顶栏“政策监管 → 注册审查指导原则”指向 `/regulation/registrations?tab=guideline`；产品与目录页的注册证链接统一使用 `/regulation/registrations?tab=cert&q=<certNo>`。
- **深链、对标与外框清债**：产品详情页与招采页的税号链接统一改为 `/trade?tab=hs&q=<hs8>#trade-query`；产品目录（在保留 `008432c` 磁共振 UDI-DI 区块的前提下）与企业目录表头置顶“型号对比 / 企业对标”状态与操作入口；修复 `useDocumentTitle` 重复追加平台名的问题；`AdminShell` 改为读取子路由 `handle.title` 并与 `AppHeader` 统一 `max-w-content` 容器宽度。

### 6. 保持既有工程与测试底座

- 继续执行 `style-rules.test.ts` 零违规、Token 单一真相源（`tokens.json`）、D1 `0010/0011` 存储与快照不可变性、离线单文件 `mdes-demo.html` 哈希路由同构（含 `demo-api.ts` 全部注册与贸易接口），以及 WCAG 2.1 AA 无障碍检查。

## 影响

- **架构统一性**：全站 14 个公开目的地与《指标体系 V3.0》六大一级指标一一对应，直接承接 ADR-007 的真实注册解析与磁共振 UDI 底座，全站目录明细统一采用行内展开交互；桌面 1–2 次点击直达全站任意页面，`<1024 px` 平板与手机端无导航死角、无底栏拉伸畸变。
- **首屏与运行时性能**：`AppHeader` 去掉导航用 Radix `DropdownMenu` 包装；`HeaderSearchDialog` 引入 150 ms 防抖；`/trade` 借助 `IntersectionObserver` 将约 `680 KB` ECharts 图表延迟到滚动接近图表区时再初始化，搜索税号零图表重建开销。
- **后续测试与文档联动**：落地代码时需同步更新并守护 10 份核心测试文件（含 `008432c` 新增的 `reg-portal-and-demo.test.tsx` 与 `09-registration-parsing-udi.spec.ts`）。详细设计与分批施工手册见 [MDES_V3布局导航与贸易工作台重构方案与实施计划.md](../MDES_V3布局导航与贸易工作台重构方案与实施计划.md)，两轮评审与决策记录见 [MDES_V3布局导航与贸易工作台评审与重构工作记录.md](../MDES_V3布局导航与贸易工作台评审与重构工作记录.md)。
