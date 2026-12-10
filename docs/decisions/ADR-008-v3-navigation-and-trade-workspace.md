# ADR-008　按 V3.0 指标体系重构全站导航、统一检索与贸易研究工作台

**状态**　已采纳（Accepted），2026-12-02（2026-12-03 经独立复审修订定稿）。基于 `origin/feat/reg-admission`（`008432c`）直接承接 [ADR-007 注册与准入解析域独立建模、FTS5 检索与磁共振 UDI 落地](ADR-007-registration-parsing-and-udi.md)，修订 [ADR-006](ADR-006-minimalist-publication-ui.md) 的前台导航、搜索弹层与贸易页版式，并明确 Web 门户与原生 App 在窄屏导航上的职责边界。完整保留 [ADR-002 界面技术栈](ADR-002-ui-stack.md)、[ADR-003 Cloudflare D1 选型](ADR-003-cloudflare-d1.md)、[ADR-004 海关贸易快照发布](ADR-004-trade-publication.md)、[ADR-005 列式统计与实体拆页](ADR-005-v2-statistics-and-entity-portal.md) 及 ADR-007 的 `0011` 领域表、FTS5 索引与 `/api/registrations/*` 底座。

## 背景

在 `feat/reg-admission`（`008432c`，已合入 `main` @ `6905660`）落地注册解析域、5 条磁共振真实 UDI-DI 与 FTS5 `reg_hits` 之后，前台外框、搜索与贸易工作台仍存在四类结构缺口，同时三轮评审暴露出六项必须先在架构层拍板的工程契约：

1. **前台入口过度收紧，与 V3.0 指标体系脱节**：`c98b04a` 将公开页眉与手机底栏裁剪为仅剩“产业总览”和“进出口贸易”，隐藏其余 12 个已路由公开页面。窄屏端 `AppFooter` 在 `<768 px` 隐藏、`TabBar` 在 `768–1023 px` 隐藏，导致窄屏缺失系统级页面直达路径。
2. **导航组件语义、1024 px 宽度余量与注册页高亮规则不完整**：现行 `AppHeader` 在 `md`（`768 px`）切出桌面导航，在 `768–1023 px` 无法容纳多字中文页眉；生产 ITEI 样式下（`px-8`、`gap-4`、`lg:gap-5`、`button` `15 px`、`title-header` `20 px`），8 槽主导航在 `1024 px` 实测宽 `685 px`，挤压 10 字平台名至 `95 / 98 px` 截断；下拉沿用 Radix `DropdownMenu`（`role="menu"`），违背 WAI-ARIA APG 站点链接菜单规范；现行 `isCurrent()` 只看 `pathname` 且与 `pages/registrations/index.tsx`（L271–286）的 `tab > subkind > channel > id > q` 优先级不一致。
3. **搜索范围不对称、竞态串数、`reg_hits` 归域错位与全页排序缺定义**：`HeaderSearchDialog` 与 `ScopedSearchBar` 保留仅 2 项的搜前范围下拉、无输入防抖、受 `useGlobalSearch` 的 `placeholderData: keepPreviousData` 影响在请求飞行期间混入上一关键词命中，且点击建议项忽略 `subpageHref`；`mapRegSearchHitToSuggestion()` 将全部 `reg_hits` 塞入 `"/products"`，`resolveCatalogSearchScope()` 忽略 `subkind`（把指导原则混入 `/products` 而静态指导原则在 `/reports`）；结果页仅按组截取前 8 条，缺少全页跨组前 8 排序定义与严格标识符校验。
4. **贸易页首屏偏重工程溯源、跨年曲线与锁版重放缺契约**：实机截图显示 `releaseId`、四段研判与 4 张大图将税号查询压在底部，筛选时卸载全部 ECharts 实例；11 大类环形图存在标签重叠；`annualTrend` 将非完整当年接在完整自然年折线末尾制造视觉断崖；`syncUntouchedSnapshotsStmt` 刷新旧期间 `trade_current_snapshot.payload_json` 时保留旧 `release_id`，若导出物不记录跨年趋势版本标识，则无法凭导出文件重放一致曲线；加载态闪现静态基准、404 期间列表未区分加载/失败/空库、离线 `demo-api.ts` 默认旅程也未与生产态对齐。

## 决定

### 1. 按 V3.0 六大一级指标重构单行 56 px 顶栏、1024/390 px 生产容量规范与共享路由高亮

- **顶栏 8 槽单行排布（行高 `56 px`，含底双线共 `62 px`）**：左侧保留 ITEI 标志与完整 10 字平台名“医疗器械产业数据平台”（点击回 `/`），主导航按《指标体系 V3.0》排列显式 `总览`、全部 6 个一级指标与跨领域产出 `报告与口径`，右侧保留全站搜索图标与主题菜单：
  1. `总览`（直达 `/`）
  2. `注册准入`（直达 `/regulation/registrations`，V3.0 一、审评注册与上市准入）
  3. `产品`（Disclosure 展开：产品型号与 UDI `/products`、招采与临床装机 `/markets`，V3.0 二、产品）
  4. `企业机构`（Disclosure 展开：企业研究档案 `/enterprises`、研发与服务机构 `/institutions`，V3.0 三、企业与机构）
  5. `政策监管`（Disclosure 展开：产业政策条款 `/policies`、注册审查指导原则 `/regulation/registrations?tab=guideline`、官方年报与来源 `/sources`，V3.0 四、政策与监管）
  6. `知产标准`（Disclosure 展开：国家与行业标准 `/standards`、技术路线与前沿文献 `/technologies`，V3.0 五、知识产权与标准）
  7. `进出口贸易`（直达 `/trade`，V3.0 六、进出口贸易）
  8. `报告与口径`（Disclosure 展开：研究报告 `/reports`、统计成果库 `/statistics`、V3.0 指标与口径 `/system`）
- **1024 px 桌面与 390 px 窄屏生产容量规范（纯 Tailwind 标准类，零任意值）**：桌面水平主导航断点上移至 `lg`（`1024 px`），完整保留 8 槽、5 个下拉箭头、10 字平台名、`15 px` `button` 导航字号及 `40×40 px`（`size-10`）图标触控尺寸；采用三档响应式间距与两档标题字号：
  - 外层容器：`mx-auto flex h-14 w-full max-w-content items-center gap-2 px-3 md:px-4 xl:gap-4 xl:px-8`
  - 平台标题：`min-w-0 flex-1 truncate title-nav text-brand-navy md:title-header`（`<768 px` 使用 `16 px` `title-nav`，`≥768 px` 维持 `20 px` `title-header`）
  - 桌面导航：`hidden h-full shrink-0 items-center lg:flex lg:gap-1.5 xl:gap-4`（`1024–1279 px` 槽间距 `6 px`，`≥1280 px` 槽间距 `16 px`）
  - 展开触发器内间距：`gap-0.5 xl:gap-1`（`2 px` / `4 px`）；右侧工具区：`flex shrink-0 items-center gap-0 md:gap-1`
  - 经生产 ITEI 样式无头 Chromium 内存探针实测（`1440 / 1280 / 1200 / 1024 / 768 / 390 px` × 浅深主题 × 微软雅黑/黑体/宋体，36 组全通过），`1024 px` 下导航宽 `577 px`（宋体 `607 px`），平台名实得 `259–262 px`（宋体 `227–229 px`，需 `200–204 px`），`390 px` 下三图标工具区宽 `120 px`，平台名实得 `180–185 px`（需 `163–166 px`），零标题截断、零换行、零碰撞、零横向溢出。
- **共享注册页签解析与 query 感知互斥高亮**：抽取共享纯函数 `resolveRegistrationTab(search)`（供 `pages/registrations/index.tsx` 与 `app/nav.ts` 共用），严格遵循 `tab > subkind > channel > id 前缀（priority:/reg-priority-/reg-cert-/cert-/gd-/reg-gd-/innov:）> q 注册证号回退 > 默认 innovation` 顺序；`resolveActiveNavKey(pathname, search)` 在 `/regulation/registrations` 上仅当解析结果为 `"guideline"` 时返回 `"policy"`（高亮 `政策监管`），其余全部返回 `"registration"`（高亮 `注册准入`），从而保证 `?tab=cert&subkind=guideline` 高亮 `注册准入`、`?id=gd-...` 与 `?id=reg-gd-...` 高亮 `政策监管`、`/reports?tab=guidelines` 与 `/products?channel=innov` 重定向落点高亮正确，且 `/search`、`/__design`、404 均返回 `null`（无业务栏目高亮）。
- **原生 WAI-ARIA Disclosure 交互与焦点保持**：5 处分组展开改用原生 `<button type="button" aria-expanded aria-controls>` + 语义化 `<ul><li><Link>`，移除导航对 Radix `role="menu"` 的误用，零新增第三方依赖。触发器 DOM 在开合及同路径切 query 时保持稳定不卸载，支持 `Tab` / `Shift+Tab` 顺序遍历、`Escape` 关闭且焦点归位至触发按钮、点击面板外关闭、路由或 query 变化自动关闭。
- **HashRouter 锚点兼容与外框清债**：生产与离线演示版（`createHashRouter`）禁止在页面内使用会篡改哈希路径的裸 `<a href="#...">`（修复 `AppShell`、`AdminShell` 跳至主内容链接与报告章节目录，贸易页内锚点改用 `<button type="button">` 滚动）；贸易页监听 `useLocation().hash` 兼容 `#trade-query`、历史 `#trade-directory-heading`、`#trade-figures`、`#trade-analysis`、`#trade-source`（自动展开 `<details>`）与 `#fig-trade-concentration`。同步修复 `useDocumentTitle` 重复追加平台名；`AdminShell` 读取子路由 `handle.title` 并对齐 `max-w-content` 容器；保留 `/observations` 重定向至 `/admin/observations` 及 `/__design` 验收页更新。

### 2. 窄屏（`<1024 px`）移除常驻底部 TabBar，改用顶栏菜单抽屉并承接页脚入口

- 明确区分 Web 门户与原生 App：`AppShell` 移除公开门户的 `<TabBar />` 渲染与外层 `pb-tabbar` 占位，在 `<1024 px`（含 `768–1023 px` 平板与 `390 px` 手机）释放 `56 px` 底部首屏空间；`TabBar` 组件仍保留于 `components/itei/` 供 App 形态按需复用。
- `AppHeader` 右侧新增 `lg:hidden` 的“菜单”图标按钮（`size-10`，与搜索、主题按钮并列），复用 `components/ui/sheet.tsx` 展开 V3.0 分组抽屉；抽屉完整列出全部 14 个公开目的地，并显式承接桌面页脚（`AppFooter` 设 `hidden lg:flex`）中的 `/statistics`、`/system` 与后台入口 `/admin`，关闭时焦点返回菜单触发按钮。

### 3. 统一全站检索、V3.0 六域完整映射、全页前 8 排序与竞态防护

- **移除搜前范围下拉并防抖防串数**：删除 `HeaderSearchDialog` 与 `ScopedSearchBar` 的 `<select aria-label="检索范围">` 下拉框，抽取共享 Hook `use-public-search.ts`（`150 ms` 防抖、复用 TanStack Query 缓存、`useId()` 消除硬编码 ID 冲突）。合并服务端 `v2_hits` / `reg_hits` / `observations` 时必须校验 `!isPlaceholderData && data.query.trim() === debouncedQ.trim()`，彻底阻断 `useGlobalSearch` 的 `keepPreviousData` 在新请求未返回前把上一关键词命中串入当前建议列表。
- **V3.0 六域统一归属（覆盖本地目录、`v2_hits`、`reg_hits`、白名单与深链）**：
  - `UnifiedSearchHit`（`packages/shared/src/statistics.ts`）增补可选字段 `subkind?: string | null`（API `v2-store.ts` 与 `demo-api.ts` 同步返回），使服务端 `v2_hits` 与本地目录共享同一套 `kind + subkind -> V3.0 域` 判定：
    - **注册准入（`/regulation/registrations`）**：`registration`（排除 `guideline`）+ `reg_hits` 的 `innovation` / `priority`；
    - **产品与招采（`/products`）**：`model` + `market_deal`（招采归产品）+ `reg_hits` 的 `udi`；
    - **企业与机构（`/enterprises`）**：`enterprise` + `institution`；
    - **政策与监管（`/policies`）**：`policy` + `registration(subkind="guideline")`（指导原则统一归政策，消除本地与静态割裂）+ `source`；
    - **知产与标准（`/standards`）**：`standard` + `technology`（技术路线与标准归知产标准）；
    - **进出口贸易（`/trade`）**：实时贸易快照或空库基准条目；
    - **横向产出与系统**：保留 `statistics`（统计成果库）、`reports`（研究报告）、`system`（指标与口径）与 `observations`（实时观测），兼容旧 `?scope=markets` 别名映射到产品域。
  - 修复 `apps/api/src/reg-store.ts` 受理号精确查询的大小写敏感问题（改为 `UPPER(acceptance_or_batch_no) = UPPER(?2)`），并避免 `search-index.ts` 对服务端已命中的 `v2_hits` 别名结果做二次客户端误杀。
- **全页前 8 跨组排序契约与计数口径**：
  - 在 `/search` 的 `scope="all"` 视图定义确定性跨组优先级（权威产品型号与精确标识命中置前），要求页面按 DOM 顺序渲染的前 8 个 `[id^="search-hit-"]` 节点必须包含权威型号 `search-hit-mdl-umr-jupiter` 与 `search-hit-mdl-umr-880`（验收时直接校验全页前 8 个元素 ID，而非仅查单组截取或整页文本）；各组保留 `search-hit-reg-hit-*` ID、真实深链与防 N+1 单条详情契约，并修复组内“查看全部”阈值（`> 6` 统一为 `> 8`）。
  - 明确计数含义：各业务领域 Tab 计数表示“当前已召回并合并去重的命中条数”（服务端明细按相关度召回上限 `30` 条，触顶时标注 `30+` 并提示进专题页查全库）；`实时观测` Tab 计数来自 SQL `COUNT(*)` 表示全库匹配总数。
- **严格标识符匹配与回车提交规则**：
  - 新增纯函数 `identifier-matcher.ts`：8 位税号（含四位加点写法如 `9022.3000`）必须通过 164 码医疗器械字典白名单校验（严格拒绝 `20261202` 等 8 位日期）；14 位 `UDI-DI` 按字符串保留前导零并优先采用 `reg_hits` 真实 `href`；器审受理号覆盖 `/^(?:[CJ][QS]Z|CQTS)\d{7}$/i`（覆盖 `CQZ / CSZ / JSZ / JQZ / CQTS` 全部真实前缀）；注册证号复用 `normalizeRegNo`（覆盖 `国械注准/进/许` 与 31 省简称）；标准号复用 `detectCatalogAliasCorrection`；宽泛词（如 `"联影"`）禁止伪造精确企业直达。
  - 交互边界：输入框未选中建议项时按 `Enter` 立即以**实时输入值**（绕过 `150 ms` 防抖）跳转 `/search?q=...`；仅当用户显式点击直达建议卡或键盘选中具体精确实体项按 `Enter` 时才直达实体 `subpageHref`；`/search?q=...` 页永不自动重定向离开。

### 4. `/trade` 贸易研究工作台：单快照一致性、同期趋势版本契约与性能规范

- **单快照一致性硬不变量**：当期 KPI、五类查询表、单税号展开详情、11 大类占比、前 10 排名、集中度图及导出元信息必须全部派生自同一份选定快照 `(dictVersion, period, releaseId?)`，禁止借用其他期间或静态基准数据混拼；任意已发布期间必须满足单税号同向金额不超过全国同向总额，总额与顺逆差由原始美元复算成立。
- **历年同期趋势（`sameWindowTrend`）与双版本可重放契约**：
  - 共享类型修改位于 **`packages/shared/src/types.ts`**（`TradeSameWindowTrendPoint`、`TradeSameWindowTrend` 及 `TradeOverviewPublished` 新增可选字段 `sameWindowTrend?: TradeSameWindowTrend | null`、`trendReleaseId?: string`、`trendAnchorPeriod?: string`），并在 `packages/shared/src/trade-report.ts` 的 `normalizeTradeOverviewSnapshot()` 完成旧快照向后兼容补缺。
  - **版本与重放契约**：保持 `ADR-004` 不可变历史表 `trade_period_snapshot(dict_version, period, release_id)` 与当前表 `trade_current_snapshot`（`rows_read = 1`）双表架构不变。`releaseId` 永远标识当期主体数据版本，`trendReleaseId` 与 `trendAnchorPeriod`（取当次发布必定写入 `trade_period_snapshot` 的代表期间）标识跨年趋势曲线（`annualTrend` / `sameWindowTrend` / `multiYearParagraph`）所属发布版本：
    - 锁版读取（`?period=P&releaseId=R1`）命中不可变 `trade_period_snapshot`，主体与跨年曲线均冻结在 `R1`（`trendReleaseId === R1`）。
    - 当前态读取（`?period=P`）命中 `trade_current_snapshot`（`rows_read = 1`）；新发布 `R2` 通过 `syncUntouchedSnapshotsStmt`（**两个 `json_set` 分支同步更新**，覆盖普通与暂存两条发布路径）刷新旧期间 `$.availablePeriods`、`$.annualTrend`、`$.sameWindowTrend`（最新年满 12 月时显式写 JSON `null` 清理旧窗口）、`$.trendReleaseId`、`$.trendAnchorPeriod` 与 `$.narrativeSummary.multiYearParagraph`，同时保留原行当期 `release_id = R1`。
    - 正式导出物（A4 HTML、图卡 SVG/PNG/CSV、双表汇总 CSV）写入 `releaseId`，且当跨年趋势版本不同时同步写入 `trendReleaseId` 与 `trendAnchorPeriod`，凭文件内标识即可分别从不可变 `trade_period_snapshot` 逐点重放当期数据与跨年曲线；筛选明细 CSV 仅涉当期，凭 `(period, releaseId)` 重放。
  - **统计口径**：复用 `buildSnapshotsForTargetPeriods` 已有 `productSumsByMonth`（零新增 D1 查询）；绝对额按当年适用税号定点汇总，同比按两年可比税号交集与 `computeYoyPct` 计算（分母为 `0` 或缺基期返回 `null`）；自然年满 12 月为完整年；最新年不满 12 月时提取其已发布月份集合 `W` 构建 `sameWindowTrend`（最新年满 12 月时为 `null`）；历史年缺 `W` 中任一月份标 `isPartial: true`、记录 `missingMonths` 且同比置 `null`；可比点少于 2 个或旧快照缺字段时前端自动隐藏“历年同期”按钮。
  - **容量边界实事求是区分**：`scripts/sync-trade-release-to-d1.mjs` 因生成内联 SQL 文件供 `wrangler d1 execute --file` 执行而受 `85 KB`（D1 `100 KB` SQL 文本上限余量）约束，已通过 `_trade_sync_blob_stage` 分片承载大快照（`syncUntouchedSnapshotsStmt` 原地改写当前快照会关闭零拷贝，仅略增覆盖暂存字节数）；Worker 运行时 `apps/api/src/trade.ts` 使用 D1 绑定参数，SQL 文本约 `650 B`，不适用 `85 KB` 脚本预算，但仍受 D1 行与参数上限约束。
- **版式重排、单阈值金额精度、表格与视口懒加载**：
  - 顺序统一为：页头（期间、流向、统一 `导出` 菜单、统计口径）→ 五项核心读数 → 一句观察与页内锚点 → 通栏查询台（默认 `hs`、`hs8` 行键、全量筛选→排序→客户端分页 `12/20/50`、桌面 `colSpan` 排除斑马纹位移与 390 px 卡片内展开、桌面与移动展开面板按 `useId()` 分域唯一 ID、仅展示快照实有前三伙伴名/税号总原额/分流向集中度而不虚构逐伙伴美元）→ 四维图表（搜索不卸载；11 大类改降序横条；`LazyChart` 仅延后 ECharts 初始化，未入视口占位不置 `aria-busy="true"` 以兼容 axe 等待；A4 离屏四幅 SVG 不依赖滚动即可导出；单月所选 `snap.trend` 按实际语义标为“当年 1 月至所选月走势”；图卡 CSV 补齐版本溯源首部注释）→ 完整态势研判 → 默认折叠 `<details>` 溯源区。
  - **跨阈值金额精度规则**：总/出/进/顺逆差各自先从原始美元独立计算，再按绝对值 `≥ 10` 亿美元 2 位小数、`< 10` 亿美元 4 位小数显示（例如出口 `56.64155` 亿→`56.64`、进口 `48.21845` 亿→`48.22`、合计 `104.86` 亿→`104.86`、顺差 `8.4231` 亿→`+8.4231`；明细与导出保留 4 位亿美元与完整原始美元）。
  - **六态隔离与离线演示默认旅程**：严格区分加载中（骨架屏，禁止闪现基准）、已发布（支持 URL `?releaseId=` 锁版回读）、明确空库（标注不可正式引用的 3 页签静态基准）、指定期间 404（可用期间列表独立区分 `useTradePeriods` 加载/失败/确实为空三子态，切换保留 `q/tab/flow`）、请求失败（`QueryError` 重试）、离线演示（维持 `demo-api.ts` 现状：裸 `/trade` 诚实落入明确空库静态基准视图，带 `?period=&releaseId=` 锁版引文落入已发布锁版样本视图，显式未发布期间落入 404，保护既有锁版单测不退化）。

### 5. V3.0 一期范围口径校正、注册页交互统一与四批原子施工门禁

- **校正 V3.0 一期交付范围**：严格以《医疗器械产业数据系统指标体系 V3.0 简报及三级指标解释.docx》原表为准（一期 `√` 共 9 项：`01, 02, 03, 05, 12, 13, 24, 28, 38`；一期 `部分` 1 项：`23`；非一期 `—` 共 23 项，含 `06`、`14–16` 等），在导航范围提示与文档中严格区分“指标一期范围”与“当前页面已有展示功能”。
- **注册页保持行内展开与规范参数收口**：保留 `008432c` 注册页四页签、阶段分列、行内展开与防 N+1 机制不动，与 `/trade` 税号行内展开形成全站一致的目录钻取交互；全站主动生成的链接收口为 `?tab=guideline`、`?tab=cert&q=`、`?tab=innovation&stage=approved`（保留 `?subkind=`、`?channel=` 向后兼容，不改动 `copy-cleanliness.test.ts` SHA-256 字节锁定的历史种子统计定义）。
- **四批原子施工顺序（依 `CLAUDE.md` 第 28 行）**：每批将引起断言变更的测试同步更新在同一批次内，做到 Batch 1（外框/高亮/Disclosure/抽屉）、Batch 2（统一搜索/六域/标识符/非贸易跨页链接）、Batch 3（贸易共享类型/发布锁版/页面/表格/图表/导出与贸易新锚点链接）、Batch 4（全量交叉回归/截图/离线构建/收口）各自独立编译、测试并提交；测试影响矩阵按全仓实有 46 份测试文件分类守护。

## 影响

- **架构与版本一致性**：全站 14 公开目的地与 V3.0 六大一级指标一一对齐；贸易单快照不变量与 `releaseId + trendReleaseId/trendAnchorPeriod` 双标识契约同时守住 `ADR-004` 不可变锁版重放与 `rows_read = 1` 读性能门禁。
- **首屏与运行时性能**：顶栏去 Radix `role="menu"`，1024 px 与 390 px 零溢出零截断；搜索 `150 ms` 防抖与 `keepPreviousData` 防串数消除冗余请求与误判；`/trade` 借助无 `aria-busy` 阻塞的 `IntersectionObserver` 视口懒加载避免首屏加载 `680 KB` ECharts 阻塞，且筛选税号零图表销毁重建。
- **工程落地与验证边界**：详细接口、数据契约、46 份全仓测试影响矩阵与四批施工手册见 [MDES_V3布局导航与贸易工作台重构方案与实施计划.md](../MDES_V3布局导航与贸易工作台重构方案与实施计划.md)；三轮评审实测证据、原型只读缺陷核验与生产阶段待验项清单见 [MDES_V3布局导航与贸易工作台评审与重构工作记录.md](../MDES_V3布局导航与贸易工作台评审与重构工作记录.md)。

---

## 阶段 5 修订补记（2026-12-10，分支 `feat/mvp-phase5-banner-search`）

在一期 MVP 第五阶段（Banner、顶栏导航、常驻搜索、页脚及《MDES 栏目与检索修订方案》落地）中，经多轮 `/grill-me` 决策与实机多视口核验，对本 ADR 原第 1–3 节的下列决策作出修订与演进（原第 4 节 `/trade` 贸易工作台单快照与版本契约保持不变）：

1. **顶栏由「单行 8 槽 + 按需搜索弹层」演进为「桌面两行紧凑 9 槽（95 px）+ 仅第 2 行吸顶 + 全站单 DOM 常驻搜索框」**：
   - 一级栏目调整为 9 槽：`总览`（`/`）、`报告与统计`（研究报告 / 统计成果库 / 指标与统计口径）、`注册准入`（注册与审批查询 / 注册审查指导原则）、`产品与采购`（产品型号与唯一标识 / 采购成交与临床启用）、`企业与机构`（企业档案 / 研发与服务机构）、`政策监管`（产业政策 / 监管年报与官方文件）、`知识产权`（论文 / 专利 / 标准）、`进出口贸易`（`/trade`）、`SWG26 工作组`（`/swg26`）。
   - 桌面端第 1 行（`48 px`）承载品牌、单一 DOM `HeaderSearchBar`（WAI-ARIA Combobox，提示语「输入名称、主题或编号」）与原生 Disclosure `ThemeMenu`；第 2 行（`40 px` + `6 px` 双线）承载 9 槽主导航并通过 `lg:sticky lg:-top-12` 仅此行吸顶，当键盘焦点进入第 1 行时自动展开至 `lg:top-0`（符合 WCAG 2.2 SC 2.4.11）。
   - 窄屏（`<1024 px`）通过 Flexbox `order` 将同一份常驻搜索框折行至第 2 行保留，9 槽导航收进右侧 Sheet 抽屉（共 17 项公开入口 + 底部 `数据管理 /admin`），继续不渲染公开底部 TabBar。
   - 导航下拉、抽屉与 `ThemeMenu` 全部去除 Radix `role="menu"`，采用纯中文页面名称（零域头、零长说明、零内部编号）；浏览器标签后缀统一为 `ITEI 医疗器械产业数据平台`。
2. **注册审查指导原则、`知识产权`、`SWG26 工作组` 与产品「技术路线」归属修订**：
   - `注册审查指导原则`（`/regulation/registrations?tab=guideline` 及兼容路由 `/policies/guidelines`）的导航高亮与搜索归属由原 `政策监管` 调整为 **`注册准入`**。
   - 新增 `/papers`（指标 36 论文）、`/patents`（指标 35 专利）与 `/swg26`（正式标题「全国医疗装备产业与应用标准化工作组」，职责与在研计划 `20243439-T-469` 以全国标准信息公共服务平台为准，未核验项严守零虚构空态）。
   - 「技术路线」收归具体产品型号档案（`/products/:slug#model-tech-section`，紧随「规格参数」之后），修复 `uMR 880`（3.0 T）与 `uMR Jupiter`（5.0 T）错配；跨型号比较归入「型号对比」（`/products?compare=...`）；`/technologies/ultra-high-field-5t-mri` 重定向至 `/products/umr-jupiter?section=technology`，`/technologies` 重定向至 `/products`（底层 `apps/web/src/pages/technologies/` 源码完整保留不硬删）。
3. **公开全站搜索边界与页脚净化**：
   - 公开搜索建议与 `/search` 彻底屏蔽内部后台「实时入库观测记录」（`#group-live-observations` 及 `/admin/observations` 链接仅保留于 `/admin` 后台），`/search` 复用页眉常驻搜索框不再重复渲染搜索栏，仅展示有命中域的 L1 `h-8` 筛选标签，全站搜索输入补齐三合一中文 IME 防闪空护栏（含 Safari `keyCode === 229`）与 `preventScrollReset: true`。
   - 实时贸易搜索索引清除 `releaseId` UUID、`字典 202601`、4 位小数与已失效的 `tab=categories` 链接。
   - `AppFooter` 严格对齐 `max-w-content`（1200 px）并避让右侧斜切装饰，公开页脚右侧更新为 `统计成果库 · 指标与统计口径 · SWG26 工作组`（移除公开 `/admin` 链接）。
4. **详细工作留痕**：完整实施决策、自主优化与终验记录见 [MDES_阶段5导航搜索改版工作记录.md](../MDES_阶段5导航搜索改版工作记录.md) 与 [MDES_一期MVP精细化调整记录.md](../MDES_一期MVP精细化调整记录.md) 第六、七章。
