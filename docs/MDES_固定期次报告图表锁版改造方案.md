# MDES 固定期次报告图表锁版改造方案

- **文档版本**：v1.0
- **关联议题**：P2-3（固定期次研究报告内嵌动态统计图卡的版本锁定与防漂移改造）
- **适用范围**：`packages/shared`、`apps/api`、`apps/web`（研究报告详情页、统计成果库及离线演示快照）

---

## 1. 背景与现状问题

MDES 平台现已发布两份 2026 年度旗舰研究报告，其中部分章节内嵌统计图卡采用固定版本号（如 `2026.12.1`、`2026.12.2`、`2026.12.3`），但仍有 **3 处内嵌图卡** 绑定为 `version: "latest"`（实时联动模式）：

| 所属报告 | 报告 ID | 章节与图号 | `statistic_id` | 当前绑定版本 | 图注与现状风险 |
| --- | --- | --- | --- | --- | --- |
| 中国医疗器械产业链运行监测与高端医学影像专题报告（2026年版） | `rep-brf-2026q3` | 第一章 · 图 1 | `STAT-TRD-OVERALL-ANNUAL` | `"latest"` | 正文口径固定为 `2022–2026 年 10 月`；后续海关新月度批次入库后，图卡将滚动到最新期次，与正文描述的 `1031.84 亿美元`、`1–10 月` 累计值产生偏离 |
| 医疗卫生装备大规模设备更新与重点攻关任务专题报告（2026年版） | `rep-topic-equipment-renewal` | 第二章 · 图 2 | `STAT-REG-INNOV-GALLERY` | `"latest"` | 正文写明“共 32 款重点医疗器械官方实拍图鉴”；后续三通道注册目录扩增新产品后，图鉴总数与分通道计数将动态增长，导致图文不一致 |
| 医疗卫生装备大规模设备更新与重点攻关任务专题报告（2026年版） | `rep-topic-equipment-renewal` | 第三章 · 图 4 | `STAT-TRD-MONTHLY-BRIEFING` | `"latest"` | **高风险漂移点**：图注标题写死为 `2026 年 10 月中国医疗器械海关进出口月度运行监测简报`，正文亦引用 `104.86 亿美元`、`24.42 亿美元` 等 10 月单月数据；一旦同步 `2026-11` 或更新月度数据，`latest` 会自动切换至新月份，造成图题与图表内容直接矛盾 |

> **本次前置进展说明**：在本次 PR 中，已先完成前端离线演示快照（`apps/web/src/demo/demo-api.ts`）的数值与报告正文口径对齐，确保当前无后端/演示环境与 `2026-10` 生产快照口径一致；但在真实 D1 生产环境持续同步新月份海关数据及新注册记录后，上述 3 处 `version: "latest"` 仍存在长期漂移风险，需要通过本方案进行系统性锁版改造。

---

## 2. 为什么不能直接改静态版本号

表面上看，似乎只需将 `v2-seed.ts` 中这 3 处 `version: "latest"` 改为固定字符串即可，但受现有派生统计机制与前端严格校验约束，**直接硬编码静态版本号会导致生产环境或跨环境直接拒渲染（报错不可用）**：

1. **海关动态派生统计的版本号绑定运行期 `releaseId`**
   - 在 `apps/api/src/routes/statistics.ts` 中，`TRADE_DERIVED_STAT_IDS`（含 `STAT-TRD-OVERALL-ANNUAL`、`STAT-TRD-MONTHLY-BRIEFING` 等）的版本号并非人工命名的固定语义版本，而是通过 `formatTradeStatisticVersion(period, releaseId, revision)` 动态拼装生成（形如 `2026-10.<releaseId前8位>.r3`）。
   - 不同环境（本地开发库、测试库、预发库、生产 D1、离线 `demo-api.ts`）同步海关数据时生成的 `releaseId` 彼此独立且不可预先写死；同理，`REG_DERIVED_STAT_IDS` 中的 `STAT-REG-INNOV-GALLERY` 由 `loadLiveRegDerivedStatistics(db)` 实时聚合 `reg_special_review` 表并随最新 `updated_at` 派生。
2. **前端 `ReportPinnedStatisticBlock` 存在严格版本一致性校验**
   - 在 `apps/web/src/pages/report-detail/index.tsx` 中，`ReportPinnedStatisticBlock` 对非 `"latest"` 的 `pinnedVersion` 会请求 `/api/statistics/:id?v=<pinnedVersion>`，并在客户端强制校验 `!isLiveLatest && statistic.version !== pinnedVersion`。
   - 一旦目标环境 D1 中不存在与硬编码版本号完全一致的 `statistic_version` 行（或动态派生 `releaseId` 不匹配），接口返回 `404` 或版本不匹配，组件会直接展示红色危险提示（“缺少或无法核验锁定的统计版本快照 / 已拒绝渲染以防数据漂移”），导致报告图表大面积报错。

因此，必须在“**不可变命名快照持久化**”与“**报告图卡绑定模式显式区分**”两层同时改造。

---

## 3. 推荐改造方案

采用 **“冻结命名快照入库 + 显式双轨绑定模式”** 方案：既保留平台对动态数据的实时监测能力，又确保已出版固定期次报告的图文终身可复现、不随新批次数据漂移。

### 3.1 后端与共享层：将报告期次对应的动态派生统计固化为不可变命名快照

1. **命名版本规范（与动态 `releaseId` 解耦）**
   - 为供固定期次报告引用的统计快照引入确定性的出版版本号规范，例如：`2026.10.rep1`（或沿用现有 `YYYY.MM.N` 语义版本，如 `2026.12.1`），与运行期派生版本 `2026-10.<rel8>.r3` 在命名空间上清晰隔离。
2. **不可变快照持久化落库**
   - **种子/基线期次（如 2026 年版两份旗舰报告）**：将 `2026-10` 对应时刻的 `STAT-TRD-OVERALL-ANNUAL`、`STAT-TRD-MONTHLY-BRIEFING` 与 32 款实拍图鉴时的 `STAT-REG-INNOV-GALLERY` 完整 `Statistic` 载荷（含准确 `content_hash`、`published_at`、`provenance`）纳入 `V2_HISTORICAL_STATISTIC_VERSIONS`（`packages/shared/src/v2-seed.ts`），经 `seedV2PortalData` / `seedV2Statements` 幂等写入 D1 `statistic_version` 表（`ON CONFLICT(statistic_id, version) DO NOTHING`）。
   - **后续常规出版工作流（管理端冻结接口）**：新增或复用 `POST /api/statistics/:id/freeze-snapshot`（或扩展 `/api/statistics/publish`），在研究报告定稿发布时，将当前活态派生的 `Statistic` 结果固化为指定 `version` 并写入 `statistic_version` 表，且**不回退 `statistic_def.latest_version`**（仅当新发布版本明确需要替代目录最新版时才推进 `latest_version`）。
3. **查询路由优先回落不可变表（支持 `TRADE_DERIVED` / `REG_DERIVED` 命中静态锁版）**
   - 在 `apps/api/src/routes/statistics.ts` 的 `GET /api/statistics/:id?v=<version>` 路径中：
     - 当请求携带显式 `?v=` 且命中 `statistic_version` 表中对应 `(statistic_id, version)` 不可变记录时，**直接返回该冻结快照**，不强求匹配当前 `trade_release.releaseId` 或实时聚合 `reg_special_review`。
     - 当不带 `?v=`（读取最新）或 `?v=` 为动态 `YYYY-MM.<rel8>.rN` 形态时，维持现有动态派生逻辑不变。
   - 同步在 `GET /api/statistics/:id/versions` 中合并去重返回：动态派生批次版本 + `statistic_version` 中已归档的命名出版快照，便于溯源核查。
   - 在离线演示层 `apps/web/src/demo/demo-api.ts` 中对齐同等查表优先级，确保 `?v=<frozenVersion>` 在无后端演示模式下同样精确命中冻结快照。

### 3.2 数据契约与前端渲染：显式区分“固定期次锁版图”与“实时联动活图”

在 `packages/shared/src/v2-types.ts`（或报告图卡结构定义）与 `ReportPinnedStatisticBlock` 中，将内嵌图卡的绑定语义显式化，避免仅凭 `"latest"` 魔术字符串隐式区分：

```ts
export type ReportStatisticBindingMode = "frozen" | "live";

export interface ReportPinnedStatistic {
  statistic_id: string;
  /** 绑定模式：frozen = 固定期次锁版快照（默认，要求固定 version）；live = 实时联动活图 */
  binding_mode?: ReportStatisticBindingMode;
  /** frozen 模式下必须为不可变具体版本号；live 模式下为 "latest" */
  version: string;
  figure_no?: string;
  caption?: string;
}
```

- **固定期次锁版图（`binding_mode: "frozen"`）**：
  - 适用于所有已出版静态专题报告（含 `rep-brf-2026q3` 图 1、`rep-topic-equipment-renewal` 图 2 与图 4）。
  - 强校验 `version !== "latest"`，卡片头部显示明确标识（如 `出版锁版 v2026.12.1 · 不可变快照`），并提供“对比最新实时数据”次级跳转链接（`/statistics/:id`），兼顾“正文数据终身一致”与“一键查看最新进展”。
- **实时联动活图（`binding_mode: "live"`）**：
  - 仅用于明确声明为“持续跟踪看板/动态简报”的活态专题页，禁止在图注标题中写死具体年月（如“2026 年 10 月”），改由组件从返回 `statistic.coverage.time_range` 或 `summary_kpi.period` 动态拼装期次副标题。
  - 卡片头部显示 `实时联动 · 随最新数据批次更新` 徽标，提示读者数据可能新于正文撰写日期。

---

## 4. 涉及改动文件、验收标准与回归检查清单

### 4.1 预计涉及改动文件

| 层级 | 文件路径 | 改动要点 |
| --- | --- | --- |
| 共享类型与种子 | `packages/shared/src/v2-types.ts`（或报告 schema 定义处） | 为 `pinned_statistics` 增加可选 `binding_mode: "frozen" \| "live"` 字段及类型校验 |
| 共享种子数据 | `packages/shared/src/v2-seed.ts` | 在 `V2_HISTORICAL_STATISTIC_VERSIONS` 补充 3 个冻结命名快照；将 `rep-brf-2026q3` 图 1 及 `rep-topic-equipment-renewal` 图 2、图 4 的 `version` 由 `"latest"` 切换为冻结版本号，同步更新报告 `summary_fields` 文案 |
| 后端统计路由 | `apps/api/src/routes/statistics.ts` | `GET /api/statistics/:id?v=` 支持对 `TRADE_DERIVED_STAT_IDS` / `REG_DERIVED_STAT_IDS` 优先命中 `statistic_version` 不可变冻结快照；`/versions` 合并展示冻结版本与动态批次版本；可选新增管理端冻结发布入口 |
| 前端离线演示层 | `apps/web/src/demo/demo-api.ts` | 对齐 `?v=<frozenVersion>` 查表逻辑，确保无后端模式下 3 张冻结图卡完整渲染 |
| 前端报告详情页 | `apps/web/src/pages/report-detail/index.tsx` | `ReportPinnedStatisticBlock` 根据 `binding_mode` 区分渲染锁版徽标与实时联动徽标，为锁版图增加“查看最新实时版本”辅助入口 |
| 自动化测试 | `apps/api/tests/v2-statistics-catalog.test.ts`、`apps/web` 相关单测 | 新增跨批次防漂移测试、冻结版本直查测试与离线演示一致性测试 |

### 4.2 验收标准

1. **全环境可复现**：在全新空白 D1、历史已种 D1 升级、以及前端纯离线 Demo 模式下，打开两份 2026 旗舰报告，全部内嵌图卡均正常渲染，无任何 `404` 或“版本不一致拒绝渲染”报错。
2. **新批次入库零漂移**：向测试 D1 写入新的 `2026-11` 海关 `trade_release` 批次及新的 `reg_special_review` 记录后：
   - 统计成果库列表及 `/api/statistics/STAT-TRD-MONTHLY-BRIEFING`（无 `?v=`）自动更新至 `2026-11`；
   - `rep-brf-2026q3`（图 1）与 `rep-topic-equipment-renewal`（图 2、图 4）仍精确锁定并渲染 `2026-10` / 32 款图鉴的冻结快照，与正文数字 100% 吻合。
3. **契约守卫生效**：静态校验或单测断言所有 `featured_in_catalog: true` 的固定期次报告中，若图注包含固定年月/期次数值，则其 `pinned_statistics` 不允许使用 `version: "latest"`。

### 4.3 回归检查清单

- [ ] `GET /api/statistics/STAT-TRD-OVERALL-ANNUAL`（无 `?v=`）仍返回当前最新 `trade_release` 派生版本，`ETag` / `If-None-Match` 缓存行为正常。
- [ ] `GET /api/statistics/STAT-TRD-OVERALL-ANNUAL?v=<dynamic_r3/r2/r1>` 原有历史批次查询与 `r1/r2/r3` 适配器回归测试全部通过。
- [ ] `GET /api/statistics/STAT-TRD-MONTHLY-BRIEFING?v=<frozenVersion>` 在新月份批次入库前后返回的 `content_hash` 与数值完全一致。
- [ ] `GET /api/statistics/STAT-REG-INNOV-GALLERY?v=<frozenVersion>` 在 `reg_special_review` 新增记录后仍返回冻结的 32 款图鉴快照，而无 `?v=` 请求返回最新总数。
- [ ] `ensureV2SeededOnce` 与离线 `seedV2Statements()` 重复执行时，不覆写既有不可变 `statistic_version` 行，也不回退库中更新的 `catalog_record` 与 `statistic_def`。
- [ ] 前端报告详情页在桌面端与移动端下，锁版徽标、版本号标签及“前往统计详情/查看最新实时数据”外链布局无溢出或遮挡。
