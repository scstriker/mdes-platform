# MDES Platform

- UI 规范见 `apps/web/design/itei/itei-design-system/AGENTS.md`（按其中的读取顺序读 README.md、platforms.md、tokens.css、components/*/README.md；`showcase.html` 是组件的视觉基准）。
- 重构决定见 `docs/decisions/ADR-002-ui-stack.md`；数据库选型（Cloudflare D1，本轮不含向量）见 `docs/decisions/ADR-003-cloudflare-d1.md`。ADR 没覆盖、或必须偏离 ADR 的情况，先找仓库所有者确认，定下来后在 ADR 里补记。
- 产品与接口文档：`docs/PRD.md`、`docs/TECH_SPEC.md`、`docs/API.md`、`docs/DATA_MODEL.md`、`docs/ACCEPTANCE.md`。

## 前端硬性规则

- **反 AI slop / 禁止断言式 KPI 卡片（全站顶层视觉与信息设计硬约束）**：面对部委领导与智库研究员的核心数据展示，**禁止**堆砌「顶部小字标签 + 中间超大数字 + 旁挂单位 + 底部小号同比」这类通用 SaaS / AI 仪表盘式的断言卡片（多字号混排、割裂无逻辑关系）。核心指标须采用**政务统计公报 / 智库出版物原生表达**：用完整自然的公报导读句交代口径与结论，配合**左对齐几何对比条**（直观呈现顺/逆差等差值关系）或**出版物三线核算表**（小数点垂直对齐、显式体现加减关系）；同一信息区内字体样式严格克制（≤ 2 档）、不重复写单位、不用数据库/工程黑话。
- **全站版式、字号阶梯、线条、控件与数字统一规范（一至四期全页面通用）**：
  - **四级字号阶梯**：页面主标题 `<h1>` 用 `title-page-compact`（28px 粗体黑字，单行刊头可竖线紧跟 15px 精简短导语）；主体栏目章头 `<h2>` 统一用 ITEI 45° 斜切深蓝序号块（`01 / 02 / 03 / 04`，`h-7 clip-slash`）+ `title-header`（20px 品牌深蓝，不挂冗余灰副文）；图卡标题 `<h3>` 用 `title-nav`（16px 粗体黑字）；正文/研判 `body`（15px）；表体与主按钮 `body-sm`（13px）；次级按钮、坐标轴与来源底栏 `caption`（12px）。
  - **线条克制与交替色带**：全页大栏目采用白底（`bg-surface`）/ 浅灰底（`bg-surface-sunken`）通栏交替；章头下方与顶部公报下方不画冗余分割灰线，全页统一把 `border-t-2 border-t-brand-navy` 留给内容卡片顶边，彻底避免“双横线夹窄缝”。
  - **两档控件高度**：页面/章头主控件统一 **`h-8`（32px）· `body-sm`（13px）· `rounded-sm` · `border-border-strong`**；图卡内部次级控件（图表/数据表、口径切换、维度切换、起止年下拉）严格统一 **`h-7`（28px）· `caption`（12px）· `rounded-sm` · `border-border-strong`**。
  - **数字格式口径**：全站正文、研判、柱图与明细表金额统一**不加千分位 + 2 位小数**（如 `1179.68 亿美元`，极小正值 `<0.01` 防假零）；折线图点标统一**不加千分位 + 1 位小数**；所有数值必带 `tabular-nums`。
  - **受控筛选输入框**：涉及中文输入法（IME）的搜索/筛选框必须使用本地 state + `compositionstart/compositionend` 护栏，严禁在每次 `onChange` 中直接同步改写路由 `searchParams`（改写路由参数时也必须携带 `preventScrollReset: true`）。
- token 唯一来源是设计系统目录里的 `tokens.json`；改了它就运行 `npm run tokens`，由 Style Dictionary 重新生成 `tokens.css`、`tokens.flat.json` 和 `apps/web/src/styles/generated/itei-theme.css`。`apps/web/src` 下不另存 token 副本。
- 组件优先用 `apps/web/src/components/itei`（ITEI 组件层，说明见同目录 README.md）与 `components/ui`（换皮后的 shadcn）；新组件先加到 `/__design` 验收页。
- 页面代码不写色值和任意值（如 `bg-[#...]`、`text-[13px]`），不写 `dark:` 前缀；只用 token 和 ITEI 组件。深色主题由 `[data-theme="dark"]` 与系统偏好驱动。`apps/web/tests/style-rules.test.ts` 会拦截违规写法。
- Cloudflare Pages 在没有 `404.html` 时才做 SPA 回退，`apps/web/dist` 里不要放 `404.html`。

## 常用命令

```bash
npm install
npm run db:migrate  # 本地 D1 建表（wrangler，数据在 apps/api/.wrangler/state）
npm run seed
npm run dev:api     # http://127.0.0.1:8787
npm run dev:web     # http://127.0.0.1:5173
npm run tokens      # tokens.json 改动后重新生成 token 产物
npm test
npm run build
npm run e2e          # Playwright：README 验收 + 外框 + 回归 + axe（独立端口，本地 D1 放在 apps/api/.wrangler/e2e）
```

每完成一块改动都跑 `npm test` 和 `npm run build`，界面改动再跑 `npm run e2e`；界面改动用 Playwright 截图自查（桌面 1440 / 手机 390，浅色 / 深色）。

- 重构前的界面基线：`docs/screenshots/baseline/`
- 组件验收截图（与 showcase.html 并排）：`node apps/web/scripts/design-screenshots.cjs`，输出到 `docs/screenshots/phase1/`
- 页面截图自查（五个页面 × 桌面 / 手机 × 浅色 / 深色）：`node apps/web/scripts/page-screenshots.cjs <输出目录>`；自查截图不入库
- 离线演示版（不连后端的单个 HTML，浏览器内模拟 API，hash 路由）：`npm run build:demo -w @mdes/web`，输出 `apps/web/dist-demo/mdes-demo.html`；正常构建不含 demo 代码
- 演示数据（虚构，覆盖多省份、多序列、混合单位、重复期间等切片情形）：`node scripts/make-demo-csv.mjs > /tmp/trd_demo.csv`，再在「数据导入」页上传
