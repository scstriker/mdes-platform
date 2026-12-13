import { computeStatisticContentHash, type Statistic } from "./statistics";

/**
 * 2025 年度全真锁版统计成果库快照：
 * 1. V2_2025_FLAGSHIP_HISTORICAL_V1_STATISTICS：字节级冻结原 "2026.12.1" 已发布快照（11 项），
 *    供 V2_HISTORICAL_STATISTIC_VERSIONS 承接 Cloudflare D1 不可变历史版本与 ?v=2026.12.1 锁版回放；
 * 2. V2_2025_FLAGSHIP_HISTORICAL_V2_STATISTICS：字节级冻结原 "2026.12.2" 已部署快照（15 项），
 *    确保线上 D1 历史 ?v=2026.12.2 请求 100% 不可变回放；
 * 3. V2_2025_FLAGSHIP_STATISTICS：全部 15 项升级至 "2026.12.3"，统一采用 14～16 字短标题并清空副标题与表底附注。
 */

const PUBLISHED_AT_2025_FLAGSHIP_V1 = "2026-12-11T08:00:00Z";
const PUBLISHED_AT_2025_FLAGSHIP_V2 = "2026-12-12T16:00:00Z";
const PUBLISHED_AT_2025_FLAGSHIP_V3 = "2026-12-12T20:00:00Z";

const NMPA_2025_REPORT_URL =
  "https://www.nmpa.gov.cn/xxgk/fgwj/gzwj/gzwjylqx/20260224172356196.html";
const NMPA_INNOV_LEDGER_DOCX_URL =
  "https://www.nmpa.gov.cn/directory/web/nmpa/images/1792994924516071379.docx";
const NMPA_STANDARDS_2025_REPORT_URL =
  "https://www.cnpharm.com/c/2026-02-25/1091555.shtml";
const NMPA_STANDARDS_2024_REPORT_URL =
  "https://www.nmpa.gov.cn/directory/web/nmpa/ylqx/ylqxjgdt/20250210104244139.html";
const CUSTOMS_STATS_URL = "http://stats.customs.gov.cn/";

function buildStatisticRecord(draft: Omit<Statistic, "content_hash">): Statistic {
  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
}

// ==================== 历史冻结基线：2026.12.1 原始快照（11 项，D1 不可变版本兼容） ====================

const STAT_REG_2025_NMPA_OVERVIEW_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-NMPA-OVERVIEW",
  slug: "nmpa-2025-registration-approval-structure-trend",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["01", "28"], v12_codes: ["REG-012", "REG-013"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["registration", "regulation", "overview"],
  title: "国家药监局医疗器械注册批准总量及事项结构演进",
  subtitle: "2021–2025 年度 · 国家药监局本级决算口径 · 单位：项",
  insight:
    "2025 年国家药监局本级共受理医疗器械首次注册、延续注册和变更注册申请 14647 项，批准注册总数达 14187 项（同比增长 8.03%），较 2021 年（11314 项）累计增长 25.39%；其中首次注册批准 3402 项、延续注册批准 5056 项、变更注册批准 5729 项，变更注册连续三年成为本级体量最大的注册审批事项。",
  summary_kpi: {
    headline_value: "14187",
    unit: "项",
    period: "2025 年本级批准总数",
    delta_label: "同比 +8.03%（受理 14647 项）",
    sparkline: [11314, 11942, 12213, 13133, 14187],
  },
  template_type: "time_series",
  output_form: "chart",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看注册与准入工作台",
      href: "/regulation/registrations",
      cluster_label: "一、审评注册与上市准入",
    },
  ],
  dimensions: [
    {
      key: "approval_type",
      label: "注册事项",
      values: ["批准注册总数", "首次注册批准", "延续注册批准", "变更注册批准"],
      filterable: true,
    },
  ],
  dataset: {
    periods: ["2021", "2022", "2023", "2024", "2025"],
    period_label: "年度",
    series: [
      {
        key: "total_approved",
        label: "批准注册总数",
        unit: "项",
        dims: { approval_type: "批准注册总数" },
        drill_href: "/regulation/registrations",
        values: [11314, 11942, 12213, 13133, 14187],
        status: ["A", "A", "A", "A", "A"],
      },
      {
        key: "initial_approved",
        label: "首次注册批准",
        unit: "项",
        dims: { approval_type: "首次注册批准" },
        drill_href: "/regulation/registrations",
        values: [1710, 2500, 2728, 3363, 3402],
        status: ["A", "A", "A", "A", "A"],
      },
      {
        key: "renewal_approved",
        label: "延续注册批准",
        unit: "项",
        dims: { approval_type: "延续注册批准" },
        drill_href: "/regulation/registrations",
        values: [6939, 5218, 4788, 4722, 5056],
        status: ["A", "A", "A", "A", "A"],
      },
      {
        key: "change_approved",
        label: "变更注册批准",
        unit: "项",
        dims: { approval_type: "变更注册批准" },
        drill_href: "/regulation/registrations",
        values: [2665, 4224, 4697, 5048, 5729],
        status: ["A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "line",
    allowed_chart_types: ["line", "bar", "grouped_bar"],
    zero_baseline: true,
    default_show_labels: true,
    metric_modes: [
      {
        key: "absolute",
        label: "批准项数",
        title_override: "国家药监局医疗器械注册批准总量及事项结构演进",
        subtitle_override: "2021–2025 年度 · 国家药监局本级决算口径 · 单位：项",
        unit: "项",
      },
      {
        key: "yoy_growth",
        label: "同比增速",
        title_override: "国家药监局医疗器械注册批准总量及分事项同比增速",
        subtitle_override: "2022–2025 年度 · 相邻完整年度可比增速 · 单位：%",
        unit: "%",
      },
    ],
  },
  methodology: {
    definition:
      "按国家药品监督管理局本级年度决算口径，统计境内第三类、进口第二类及进口第三类医疗器械（含按医疗器械管理的体外诊断试剂）首次注册、延续注册与变更注册（原许可事项变更）年度批准项数；2025 年国家药监局本级共受理上述三类注册申请 14647 项，批准 14187 项。",
    formula: "批准注册总数 = 首次注册批准项数 + 延续注册批准项数 + 变更注册批准项数",
    methodology_breaks: [],
    prohibited_inferences: [
      "国家药监局本级批准数不含各省级药监部门审批的境内第二类医疗器械及市级药监部门办理的第一类备案，不宜单独作为全国医疗器械准入总量。",
      "年度批准注册项数为期间审批流量指标，不宜将历年批准总数直接累加推算期末有效注册证存量。",
    ],
  },
  sources: [
    {
      organization: "国家药品监督管理局",
      document_title: "2021—2025 年度《医疗器械注册工作报告》",
      page_or_section: "2025 年度报告第二部分·注册审批总体情况",
      source_published_at: "2026-02-24",
      document_id: "rep-ann-28",
      source_url: NMPA_2025_REPORT_URL,
    },
  ],
  coverage: {
    time_span: "2021—2025 年",
    geographic_scope: "全国（含境外注册人在华获批）",
    sample_scope: "国家药监局本级审批的境内第三类、进口第二类及进口第三类医疗器械注册事项",
  },
  related_statistic_ids: [
    "STAT-REG-2025-DOMESTIC-IMPORT",
    "STAT-REG-2025-CATEGORY-MATRIX",
    "STAT-REG-2025-SPECIAL-CHANNELS",
    "STAT-REG-2025-PROVINCIAL-CLASS2",
  ],
};

const STAT_REG_2025_DOMESTIC_IMPORT_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-DOMESTIC-IMPORT",
  slug: "nmpa-2025-domestic-class3-vs-import-initial-trend",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["01", "28"], v12_codes: ["REG-012", "REG-013"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["registration", "regulation", "overview"],
  title: "中国境内第三类与进口医疗器械首次注册批准数量对比",
  subtitle: "2021–2025 年度 · 境内三类 vs 进口（二类+三类）首次注册 · 单位：项",
  insight:
    "2021 至 2025 年，境内第三类医疗器械首次注册批准数量由 1131 项增至 2760 项（四年复合增长率达 24.99%），占国家药监局本级首次注册批准总数的比重由 66.14% 持续攀升至 81.13%；同期进口医疗器械首次注册批准 642 项（含进口第三类 372 项、进口第二类 270 项），本土高风险医疗器械源头供给主导地位进一步巩固。",
  summary_kpi: {
    headline_value: "81.13",
    unit: "%",
    period: "2025 年境内三类占本级首次比重",
    delta_label: "境内三类首次 2760 项（四年复合增长 24.99%）",
    sparkline: [66.14, 73.76, 76.21, 78.95, 81.13],
  },
  template_type: "grouped_comparison",
  output_form: "chart",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看第三类医疗器械注册记录",
      href: "/regulation/registrations?tab=regular",
      cluster_label: "一、审评注册与上市准入",
    },
  ],
  dimensions: [
    {
      key: "origin_tier",
      label: "注册来源",
      values: ["境内第三类首次注册", "进口首次注册合计（二类+三类）"],
      filterable: true,
    },
  ],
  dataset: {
    periods: ["2021", "2022", "2023", "2024", "2025"],
    period_label: "年度",
    series: [
      {
        key: "domestic_c3_initial",
        label: "境内第三类首次注册",
        unit: "项",
        dims: { origin_tier: "境内第三类首次注册" },
        drill_href: "/regulation/registrations?tab=regular",
        values: [1131, 1844, 2079, 2655, 2760],
        status: ["A", "A", "A", "A", "A"],
      },
      {
        key: "import_initial_all",
        label: "进口首次注册合计（二类+三类）",
        unit: "项",
        dims: { origin_tier: "进口首次注册合计（二类+三类）" },
        drill_href: "/regulation/registrations?tab=regular",
        values: [579, 656, 649, 708, 642],
        status: ["A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "grouped_bar",
    allowed_chart_types: ["grouped_bar", "stacked_bar", "stacked_bar_100", "line"],
    zero_baseline: true,
    default_show_labels: true,
    metric_modes: [
      {
        key: "absolute",
        label: "批准项数",
        title_override: "中国境内第三类与进口医疗器械首次注册批准数量对比",
        subtitle_override: "2021–2025 年度 · 境内三类 vs 进口（二类+三类）首次注册 · 单位：项",
        unit: "项",
      },
      {
        key: "share_pct",
        label: "首次注册占比",
        title_override: "国家药监局本级首次注册中境内第三类与进口占比演进",
        subtitle_override: "2021–2025 年度 · 境内三类首次与进口首次合计 = 100% · 单位：%",
        unit: "%",
      },
    ],
  },
  methodology: {
    definition:
      "对比国家药监局本级批准的境内第三类首次注册与进口首次注册（进口第二类+进口第三类合计）年度项数。2025 年进口首次注册 642 项由进口第三类 372 项与进口第二类 270 项构成；按全部注册事项（首次+延续+变更）计，2025 年境内第三类总批准已达 8147 项，占国家药监局本级总批准量（14187 项）的 57.43%。",
    formula: "境内三类占本级首次注册比重 = 境内第三类首次注册批准数 ÷（境内第三类首次注册 + 进口二类及三类首次注册）× 100%",
    denominator_note:
      "切换至占比模式时，分母为当期国家药监局本级首次注册批准总数（2021—2025 年依次为 1710 项、2500 项、2728 项、3363 项、3402 项）。",
    methodology_breaks: [],
    prohibited_inferences: [
      "进口首次注册合计同时包含进口第二类与进口第三类，与境内第三类作同风险等级严格对标时应拆分进口第三类（2025 年为 372 项）单独核算。",
      "首次注册获批数量反映年度新增准入品种活跃度，不等同于各细分产品领域的院端销售份额或装机保有量。",
    ],
  },
  sources: [
    {
      organization: "国家药品监督管理局",
      document_title: "2021—2025 年度《医疗器械注册工作报告》",
      page_or_section: "2025 年度报告第二部分·分注册类别首次注册情况",
      source_published_at: "2026-02-24",
      document_id: "rep-ann-28",
      source_url: NMPA_2025_REPORT_URL,
    },
  ],
  coverage: {
    time_span: "2021—2025 年",
    geographic_scope: "中国境内及境外在华注册申请人",
    sample_scope: "国家药监局本级批准的全部首次注册医疗器械（含体外诊断试剂）",
  },
  related_statistic_ids: [
    "STAT-REG-2025-NMPA-OVERVIEW",
    "STAT-REG-2025-CATEGORY-MATRIX",
    "STAT-REG-2025-SPECIAL-CHANNELS",
  ],
};

const STAT_REG_2025_CATEGORY_MATRIX_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-CATEGORY-MATRIX",
  slug: "nmpa-2025-device-ivd-category-matrix",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["01", "28"], v12_codes: ["REG-012", "REG-013", "REG-018"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["registration", "regulation", "overview"],
  title: "2025 年医疗器械与体外诊断试剂分管理类别注册受理及批准结构核算表",
  subtitle: "2025 年度 · 国家药监局本级与省级药监部门决算口径 · 区分管理类别与器械/IVD 构成",
  insight:
    "2025 年全国第二、三类医疗器械注册批准总计 56112 项（同比增长 14.62%），其中首次注册 17868 项、延续注册 19116 项、变更注册 19128 项；国家药监局本级批准的 14187 项中，医疗器械（不含 IVD）10621 项（同比增长 9.55%），体外诊断试剂（IVD）3566 项（占本级批准总数的 25.14%，其中境内第三类 IVD 同比增长 20.38%）。",
  summary_kpi: {
    headline_value: "56112",
    unit: "项",
    period: "2025 年全国二三类注册批准总计",
    delta_label: "同比 +14.62%（本级 14187 项 · 省级二类 41925 项）",
  },
  template_type: "grouped_comparison",
  output_form: "matrix_table",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看注册与审批查询工作台",
      href: "/regulation/registrations",
      cluster_label: "一、审评注册与上市准入",
    },
  ],
  dimensions: [],
  dataset: {
    periods: ["境内第三类", "进口第二类", "进口第三类", "各省局境内第二类"],
    period_label: "管理类别",
    series: [
      {
        key: "initial_approved",
        label: "首次注册（项）",
        unit: "项",
        drill_href: "/regulation/registrations",
        values: [2760, 270, 372, 14466],
        status: ["A", "A", "A", "A"],
      },
      {
        key: "renewal_approved",
        label: "延续注册（项）",
        unit: "项",
        drill_href: "/regulation/registrations",
        values: [2456, 1450, 1150, 14060],
        status: ["A", "A", "A", "A"],
      },
      {
        key: "change_approved",
        label: "变更注册（项）",
        unit: "项",
        drill_href: "/regulation/registrations",
        values: [2931, 1382, 1416, 13399],
        status: ["A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "grouped_bar",
    allowed_chart_types: ["grouped_bar", "stacked_bar"],
    zero_baseline: true,
    default_show_labels: true,
  },
  artifact_payload: {
    kind: "matrix_table",
    summary_metrics: [
      { label: "全国二三类批准总计", value: "56112", unit: "项", note: "同比增长 14.62%" },
      { label: "国家药监局本级批准", value: "14187", unit: "项", note: "受理 14647 项 · 同比增长 8.03%" },
      { label: "各省局境内第二类批准", value: "41925", unit: "项", note: "首次注册 14466 项 · 同比增长 17.04%" },
      { label: "本级体外诊断试剂批准", value: "3566", unit: "项", note: "占本级批准总数 25.14%" },
    ],
    tables: [
      {
        id: "reg-2025-tier-matrix",
        title: "表 1：国家药监局本级与省级药监部门分管理类别注册批准核算（2025 年）",
        caption:
          "各省（区、市）药监局境内第二类注册部分在年度工作报告中未披露全国统一受理总数，表中以“—”表示；全国二三类注册总计为国家药监局本级小计与各省局境内第二类之和。",
        columns: [
          { key: "tier", label: "管理类别", align: "left" },
          { key: "accepted_2025", label: "2025 受理数（项）", align: "right" },
          { key: "approved_2025", label: "2025 批准总数（项）", align: "right" },
          { key: "yoy_growth", label: "同比增速", align: "right" },
          { key: "initial_2025", label: "首次注册（项）", align: "right" },
          { key: "renewal_2025", label: "延续注册（项）", align: "right" },
          { key: "change_2025", label: "变更注册（项）", align: "right" },
        ],
        rows: [
          {
            tier: "境内第三类",
            accepted_2025: "8766",
            approved_2025: "8147",
            yoy_growth: "+18.31%",
            initial_2025: "2760",
            renewal_2025: "2456",
            change_2025: "2931",
            _drill_href: "/regulation/registrations?tab=regular",
          },
          {
            tier: "进口第二类",
            accepted_2025: "2993",
            approved_2025: "3102",
            yoy_growth: "-3.90%",
            initial_2025: "270",
            renewal_2025: "1450",
            change_2025: "1382",
            _drill_href: "/regulation/registrations",
          },
          {
            tier: "进口第三类",
            accepted_2025: "2888",
            approved_2025: "2938",
            yoy_growth: "-2.68%",
            initial_2025: "372",
            renewal_2025: "1150",
            change_2025: "1416",
            _drill_href: "/regulation/registrations?tab=regular",
          },
          {
            tier: "国家药监局本级小计",
            accepted_2025: "14647",
            approved_2025: "14187",
            yoy_growth: "+8.03%",
            initial_2025: "3402",
            renewal_2025: "5056",
            change_2025: "5729",
          },
          {
            tier: "各省局境内第二类",
            accepted_2025: "—",
            approved_2025: "41925",
            yoy_growth: "+17.04%",
            initial_2025: "14466",
            renewal_2025: "14060",
            change_2025: "13399",
          },
          {
            tier: "全国二三类注册总计",
            accepted_2025: "—",
            approved_2025: "56112",
            yoy_growth: "+14.62%",
            initial_2025: "17868",
            renewal_2025: "19116",
            change_2025: "19128",
          },
        ],
      },
      {
        id: "reg-2025-ivd-split",
        title: "表 2：国家药监局本级医疗器械（不含 IVD）与体外诊断试剂（IVD）品种构成（2025 年）",
        caption:
          "按国家药监局本级批准注册总量（首次+延续+变更）拆分医疗器械（不含 IVD）与按医疗器械管理的体外诊断试剂（IVD）。",
        columns: [
          { key: "tier", label: "管理类别", align: "left" },
          { key: "device_approved", label: "器械批准数（项）", align: "right" },
          { key: "device_yoy", label: "器械同比增速", align: "right" },
          { key: "ivd_approved", label: "IVD 批准数（项）", align: "right" },
          { key: "ivd_yoy", label: "IVD 同比增速", align: "right" },
          { key: "total_approved", label: "本类批准合计（项）", align: "right" },
          { key: "ivd_share", label: "IVD 占比", align: "right" },
        ],
        rows: [
          {
            tier: "境内第三类",
            device_approved: "6204",
            device_yoy: "+17.68%",
            ivd_approved: "1943",
            ivd_yoy: "+20.38%",
            total_approved: "8147",
            ivd_share: "23.85%",
          },
          {
            tier: "进口第二类",
            device_approved: "1907",
            device_yoy: "+9.28%",
            ivd_approved: "1195",
            ivd_yoy: "-19.42%",
            total_approved: "3102",
            ivd_share: "38.52%",
          },
          {
            tier: "进口第三类",
            device_approved: "2510",
            device_yoy: "-6.27%",
            ivd_approved: "428",
            ivd_yoy: "+25.51%",
            total_approved: "2938",
            ivd_share: "14.57%",
          },
          {
            tier: "本级合计",
            device_approved: "10621",
            device_yoy: "+9.55%",
            ivd_approved: "3566",
            ivd_yoy: "+3.72%",
            total_approved: "14187",
            ivd_share: "25.14%",
          },
        ],
      },
    ],
  },
  methodology: {
    definition:
      "依据国家药品监督管理局《2025 年度医疗器械注册工作报告》逐项对齐国家药监局本级（境内第三类、进口第二类、进口第三类）及各省（区、市）药监局（境内第二类）注册受理、批准与事项构成，并对本级批准注册项数按医疗器械（不含 IVD）与体外诊断试剂（IVD）作双向交叉平衡核验。",
    formula: "全国二三类注册批准总计 = 国家药监局本级批准小计（14187 项）+ 各省局境内第二类批准数（41925 项）= 56112 项",
    methodology_breaks: [],
    prohibited_inferences: [
      "当年受理项数与当年批准项数属于跨期审评流程的不同节点（部分当年获批项目受理于上一年度），严禁用当年批准数直接除以当年受理数推算注册审评通过率。",
      "第一类医疗器械（含第一类体外诊断试剂）实行设区的市级药监部门备案管理（2025 年全国办理境内一类备案 23495 项、进口一类备案 1919 项），不计入上表第二、三类注册审批统计。",
    ],
  },
  sources: [
    {
      organization: "国家药品监督管理局",
      document_title: "2025 年度医疗器械注册工作报告",
      page_or_section: "第一至第四部分·注册受理、审批及分省境内第二类注册情况",
      source_published_at: "2026-02-24",
      document_id: "rep-ann-28",
      source_url: NMPA_2025_REPORT_URL,
    },
  ],
  coverage: {
    time_span: "2025 年",
    geographic_scope: "全国（国家药监局本级及 31 个省、自治区、直辖市药监部门）",
    sample_scope: "全国第二类、第三类医疗器械及体外诊断试剂全部注册审批事项",
  },
  related_statistic_ids: [
    "STAT-REG-2025-NMPA-OVERVIEW",
    "STAT-REG-2025-DOMESTIC-IMPORT",
    "STAT-REG-2025-PROVINCIAL-CLASS2",
    "STAT-REG-CHANNELS-MATRIX",
  ],
};

const STAT_REG_2025_SPECIAL_CHANNELS_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-SPECIAL-CHANNELS",
  slug: "nmpa-2025-innovation-and-priority-approvals",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["02", "03", "28"], v12_codes: ["INN-029", "REG-025"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["registration", "innovation", "regulation"],
  title: "国家药监局创新医疗器械与优先审批医疗器械年度获批走势",
  subtitle: "2021–2025 年度 · 特别审查绿色通道上市批准口径 · 单位：个",
  insight:
    "2025 年国家药监局批准创新医疗器械 76 个（同比增长 16.92%，创年度获批历史新高，2021 至 2025 年五年累计获批 292 个），同期批准优先审批医疗器械 25 个（较 2024 年的 8 个同比增长 212.50%），临床急需、罕见病及高端原创医疗装备审评上市明显提速。",
  summary_kpi: {
    headline_value: "76",
    unit: "个",
    period: "2025 年创新获批",
    delta_label: "同比 +16.9%（优先审批 25 个，+212.5%）",
    sparkline: [35, 55, 61, 65, 76],
  },
  template_type: "grouped_comparison",
  output_form: "chart",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看创新特别审查产品档案",
      href: "/regulation/registrations?tab=innovation",
      cluster_label: "一、审评注册与上市准入",
    },
    {
      label: "查看优先审批通道产品档案",
      href: "/regulation/registrations?tab=priority",
      cluster_label: "一、审评注册与上市准入",
    },
  ],
  dimensions: [
    {
      key: "special_channel",
      label: "绿色通道",
      values: ["创新医疗器械获批数", "优先审批医疗器械获批数"],
      filterable: true,
    },
  ],
  dataset: {
    periods: ["2021", "2022", "2023", "2024", "2025"],
    period_label: "年度",
    series: [
      {
        key: "innovation_approved",
        label: "创新医疗器械获批数",
        unit: "个",
        dims: { special_channel: "创新医疗器械获批数" },
        drill_href: "/regulation/registrations?tab=innovation",
        values: [35, 55, 61, 65, 76],
        status: ["A", "A", "A", "A", "A"],
      },
      {
        key: "priority_approved",
        label: "优先审批医疗器械获批数",
        unit: "个",
        dims: { special_channel: "优先审批医疗器械获批数" },
        drill_href: "/regulation/registrations?tab=priority",
        values: [19, 77, 12, 8, 25],
        status: ["A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "grouped_bar",
    allowed_chart_types: ["grouped_bar", "stacked_bar", "line"],
    zero_baseline: true,
    default_show_labels: true,
  },
  methodology: {
    definition:
      "分别统计依据《创新医疗器械特别审查程序》与《医疗器械优先审批程序》经国家药品监督管理局正式批准注册上市的产品数量（法定官方量词为“个”）；2022 年优先审批获批数较高主要受当年应急/临床急需诊断试剂集中获批影响。",
    methodology_breaks: [],
    prohibited_inferences: [
      "本指标仅统计已正式取得医疗器械注册证的获批上市产品（个），不含当期仅通过器审中心审查进入创新或优先公示名单但尚在临床试验或技术审评中的在审项目。",
      "创新与优先绿色通道获批产品同时已包含在国家药监局本级首次注册批准总数内，核算总量时严禁在首次注册总数外重复叠加。",
    ],
  },
  sources: [
    {
      organization: "国家药品监督管理局",
      document_title: "2021—2025 年度《医疗器械注册工作报告》",
      page_or_section: "2025 年度报告第三部分·创新及优先审批医疗器械情况",
      source_published_at: "2026-02-24",
      document_id: "rep-ann-28",
      source_url: NMPA_2025_REPORT_URL,
    },
  ],
  coverage: {
    time_span: "2021—2025 年",
    geographic_scope: "全国（含进口创新与优先获批产品）",
    sample_scope: "国家药监局创新特别审查与优先审批通道正式批准上市产品",
  },
  related_statistic_ids: [
    "STAT-REG-2025-NMPA-OVERVIEW",
    "STAT-REG-2025-DOMESTIC-IMPORT",
    "STAT-REG-CHANNELS-MATRIX",
    "STAT-REG-INNOV-GALLERY",
  ],
};

const STAT_REG_2025_PROVINCIAL_CLASS2_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-PROVINCIAL-CLASS2",
  slug: "china-2025-provincial-class2-registration-trend",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["01", "22", "28"], v12_codes: ["REG-012", "REG-018"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["registration", "regulation", "overview"],
  title: "全国省级药监部门境内第二类医疗器械批准总量与首次注册走势",
  subtitle: "2021–2025 年度 · 各省（区、市）药监局审批汇总决算口径 · 单位：项",
  insight:
    "2025 年全国各省（区、市）药监部门共批准境内第二类医疗器械注册 41925 项（同比增长 17.04%），首次突破 4 万项关口；其中境内第二类首次注册 14466 项（同比增长 2.61%）、延续注册 14060 项、变更注册 13399 项，存量产品技术迭代与延续换证需求同步释放。",
  summary_kpi: {
    headline_value: "41925",
    unit: "项",
    period: "2025 年省级二类批准",
    delta_label: "同比 +17.04%（首次注册 14466 项）",
    sparkline: [31509, 32889, 33584, 35821, 41925],
  },
  template_type: "grouped_comparison",
  output_form: "chart",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看注册与准入工作台",
      href: "/regulation/registrations",
      cluster_label: "一、审评注册与上市准入",
    },
  ],
  dimensions: [
    {
      key: "prov_metric",
      label: "统计口径",
      values: ["省级批准境内第二类总数", "境内第二类首次注册数"],
      filterable: true,
    },
  ],
  dataset: {
    periods: ["2021", "2022", "2023", "2024", "2025"],
    period_label: "年度",
    series: [
      {
        key: "prov_c2_total",
        label: "省级批准境内第二类总数",
        unit: "项",
        dims: { prov_metric: "省级批准境内第二类总数" },
        drill_href: "/regulation/registrations",
        values: [31509, 32889, 33584, 35821, 41925],
        status: ["A", "A", "A", "A", "A"],
      },
      {
        key: "prov_c2_initial",
        label: "境内第二类首次注册数",
        unit: "项",
        dims: { prov_metric: "境内第二类首次注册数" },
        drill_href: "/regulation/registrations",
        values: [13041, 13334, 13952, 14098, 14466],
        status: ["A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "grouped_bar",
    allowed_chart_types: ["grouped_bar", "line"],
    zero_baseline: true,
    default_show_labels: true,
    metric_modes: [
      {
        key: "absolute",
        label: "批准项数",
        title_override: "全国省级药监部门境内第二类医疗器械批准总量与首次注册走势",
        subtitle_override: "2021–2025 年度 · 各省（区、市）药监局审批汇总决算口径 · 单位：项",
        unit: "项",
      },
      {
        key: "yoy_growth",
        label: "同比增速",
        title_override: "全国省级境内第二类医疗器械批准总量与首次注册同比增速",
        subtitle_override: "2022–2025 年度 · 相邻完整年度可比增速 · 单位：%",
        unit: "%",
      },
    ],
  },
  methodology: {
    definition:
      "汇总全国 31 个省（自治区、直辖市）药品监督管理部门年度批准的境内第二类医疗器械注册总项数（含首次注册、延续注册与变更注册）及其中首次注册批准项数；2025 年批准总数 41925 项由首次注册 14466 项、延续注册 14060 项与变更注册 13399 项构成。",
    formula: "省级批准境内第二类总数 = 境内第二类首次注册 + 境内第二类延续注册 + 境内第二类变更注册",
    methodology_breaks: [],
    prohibited_inferences: [
      "境内第二类首次注册数是省级批准境内第二类总数的子项而非互斥并列项，严禁将两条序列数值相加。",
      "各省第二类审评产品结构受常规医用耗材、康复器械及中低风险诊断试剂分布影响较大，不宜仅凭二类获批数量评价区域高端装备研发实力。",
    ],
  },
  sources: [
    {
      organization: "国家药品监督管理局",
      document_title: "2021—2025 年度《医疗器械注册工作报告》",
      page_or_section: "2025 年度报告第四部分·各省级药监部门境内第二类注册审批情况",
      source_published_at: "2026-02-24",
      document_id: "rep-ann-28",
      source_url: NMPA_2025_REPORT_URL,
    },
  ],
  coverage: {
    time_span: "2021—2025 年",
    geographic_scope: "中国大陆 31 个省（自治区、直辖市）",
    sample_scope: "各省级药品监督管理部门审批的全部境内第二类医疗器械（含第二类体外诊断试剂）",
  },
  related_statistic_ids: [
    "STAT-REG-2025-CATEGORY-MATRIX",
    "STAT-REG-2025-NMPA-OVERVIEW",
    "STAT-REG-2025-DOMESTIC-IMPORT",
  ],
};

const STAT_TRD_2025_ANNUAL_BALANCE_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-ANNUAL-BALANCE",
  slug: "china-2025-medtech-annual-trade-and-surplus",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-002"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["trade", "overview"],
  title: "中国医疗器械进出口总额、出口额、进口额与贸易顺差演进",
  subtitle: "2022–2025 完整年度 · 164 项 8 位医疗器械海关税号同口径 · 单位：亿美元",
  insight:
    "2025 年中国医疗器械进出口总额达 1179.68 亿美元（同比增长 0.48%），连续两年稳步回升；其中出口额 673.74 亿美元（同比增长 2.30%），进口额 505.95 亿美元（同比下降 1.84%），全年贸易顺差扩大至 167.79 亿美元（同比增长 17.24%）。",
  summary_kpi: {
    headline_value: "1179.68",
    unit: "亿美元",
    period: "2025 年进出口总额",
    delta_label: "同比 +0.48%（贸易顺差 167.79 亿美元）",
    sparkline: [1282.81, 1126.64, 1174.02, 1179.68],
  },
  template_type: "time_series",
  output_form: "chart",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看 2025 全年进出口贸易工作台",
      href: "/trade?period=2025",
      cluster_label: "六、进出口贸易",
    },
  ],
  dimensions: [
    {
      key: "trade_flow",
      label: "贸易指标",
      values: ["进出口总额", "出口额", "进口额", "贸易顺差"],
      filterable: true,
    },
  ],
  dataset: {
    periods: ["2022", "2023", "2024", "2025"],
    period_label: "年度",
    series: [
      {
        key: "total_usd",
        label: "进出口总额",
        unit: "亿美元",
        dims: { trade_flow: "进出口总额" },
        drill_href: "/trade?period=2025",
        values: [1282.81, 1126.64, 1174.02, 1179.68],
        status: ["A", "A", "A", "A"],
      },
      {
        key: "export_usd",
        label: "出口额",
        unit: "亿美元",
        dims: { trade_flow: "出口额" },
        drill_href: "/trade?period=2025",
        values: [762.27, 611.46, 658.57, 673.74],
        status: ["A", "A", "A", "A"],
      },
      {
        key: "import_usd",
        label: "进口额",
        unit: "亿美元",
        dims: { trade_flow: "进口额" },
        drill_href: "/trade?period=2025",
        values: [520.54, 515.18, 515.45, 505.95],
        status: ["A", "A", "A", "A"],
      },
      {
        key: "surplus_usd",
        label: "贸易顺差",
        unit: "亿美元",
        dims: { trade_flow: "贸易顺差" },
        drill_href: "/trade?period=2025",
        values: [241.73, 96.29, 143.12, 167.79],
        status: ["A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "line",
    allowed_chart_types: ["line", "bar", "grouped_bar"],
    zero_baseline: true,
    default_show_labels: true,
    metric_modes: [
      {
        key: "absolute",
        label: "贸易金额",
        title_override: "中国医疗器械进出口总额、出口额、进口额与贸易顺差演进",
        subtitle_override: "2022–2025 完整年度 · 164 项 8 位医疗器械海关税号同口径 · 单位：亿美元",
        unit: "亿美元",
      },
      {
        key: "yoy_growth",
        label: "同比增速",
        title_override: "中国医疗器械进出口总额、出口、进口及顺差年度同比增速",
        subtitle_override: "2023–2025 年度 · 相邻完整年度可比增速 · 单位：%",
        unit: "%",
      },
    ],
  },
  methodology: {
    definition:
      "基于中华人民共和国海关总署月度公开报关统计，按 164 项 8 位医疗器械海关税号汇总完整日历年度出口额（FOB 美元口径）、进口额（CIF 美元口径）、双边进出口总额及贸易顺差（美元原值折算为亿美元，四舍五入保留 2 位小数）。",
    formula: "进出口总额 = 出口额 + 进口额；贸易顺差 = 出口额 − 进口额",
    methodology_breaks: [
      {
        effective_period: "2023",
        short_label: "2023 年增设手术机器人税号",
        explanation:
          "2023 版海关税则增列 90189080（内窥镜辅助手术设备），2022 年适用税号为 163 项，2023—2025 年适用税号为 164 项。",
        comparability: "expanded_scope",
      },
    ],
    prohibited_inferences: [
      "海关货物贸易统计仅反映跨越中国大陆关境的实体货物报关金额，不宜直接等同于国内医疗机构终端销售额或上市企业合并报表境外营业收入。",
      "美元原值先加总后折算亿美元保留 2 位小数，分项尾数存在 0.01 亿美元四舍五入正常尾差。",
    ],
  },
  sources: [
    {
      organization: "中华人民共和国海关总署",
      document_title: "中国海关统计数据在线查询平台（164 项 8 位医疗器械海关税号年度汇总）",
      page_or_section: "2022—2025 完整年度",
      source_published_at: "2026-01-20",
      source_url: CUSTOMS_STATS_URL,
    },
  ],
  coverage: {
    time_span: "2022—2025 年",
    geographic_scope: "中国大陆关境",
    sample_scope: "164 项 8 位医疗器械海关税号（2022 年适用 163 项，2023—2025 年适用 164 项）",
  },
  related_statistic_ids: [
    "STAT-TRD-2025-PROVINCE-REGIME",
    "STAT-TRD-2025-EXPORT-CATEGORIES",
    "STAT-TRD-2025-TOP-PARTNERS",
    "STAT-TRD-2025-IMPORT-CR3",
  ],
};

const STAT_TRD_2025_PROVINCE_REGIME_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-PROVINCE-REGIME",
  slug: "china-2025-medtech-provinces-and-trade-regimes",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-003"] },
  entity_refs: {
    regions: ["上海", "广东", "江苏", "北京", "浙江", "福建", "山东", "安徽", "湖北", "天津"],
  },
  topic_tags: ["trade", "overview"],
  title: "2025 年中国医疗器械前十大外贸省市及主要海关贸易方式结构核算表",
  subtitle: "2025 全年 · 国内收发货人注册地前 10 省市与前 6 大海关监管贸易方式 · 单位：亿美元",
  insight:
    "2025 年前十大外贸省市合计进出口 1094.91 亿美元（占全国总额的 92.81%），呈现鲜明功能分工：上海（进口 252.11 亿美元，占全国 49.83%）与北京（进口 115.13 亿美元，占全国 22.76%）构成跨国药械保税分拨与总部进口枢纽，广东（出口 164.81 亿美元）、浙江（出口 123.63 亿美元）与江苏（出口 110.78 亿美元）合计贡献全国 59.25% 的出口额；贸易方式上，一般贸易占全国出口的 72.57%，海关特殊监管区域物流货物占全国进口的 49.81%。",
  summary_kpi: {
    headline_value: "92.81",
    unit: "%",
    period: "2025 年前十省市进出口占比",
    delta_label: "一般贸易出口占比 72.57% · 特殊监管区域进口占比 49.81%",
  },
  template_type: "grouped_comparison",
  output_form: "matrix_table",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看 2025 年分省市与贸易方式明细",
      href: "/trade?period=2025",
      cluster_label: "六、进出口贸易",
    },
  ],
  dimensions: [],
  dataset: {
    periods: ["上海", "广东", "江苏", "北京", "浙江", "福建", "山东", "安徽", "湖北", "天津"],
    period_label: "省（市）",
    series: [
      {
        key: "province_export_usd",
        label: "出口额（亿美元）",
        unit: "亿美元",
        drill_href: "/trade?period=2025",
        values: [65.71, 164.81, 110.78, 25.98, 123.63, 42.29, 37.5, 15.55, 14.32, 9.87],
        status: ["A", "A", "A", "A", "A", "A", "A", "A", "A", "A"],
      },
      {
        key: "province_import_usd",
        label: "进口额（亿美元）",
        unit: "亿美元",
        drill_href: "/trade?period=2025",
        values: [252.11, 42.43, 38.93, 115.13, 8.96, 4.59, 6.11, 4.83, 4.46, 6.94],
        status: ["A", "A", "A", "A", "A", "A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "grouped_bar",
    allowed_chart_types: ["grouped_bar", "horizontal_bar"],
    zero_baseline: true,
    default_show_labels: true,
  },
  artifact_payload: {
    kind: "matrix_table",
    summary_metrics: [
      { label: "前十省市双边总额", value: "1094.91", unit: "亿美元", note: "占全国进出口总额 92.81%" },
      { label: "首位进口省市（上海）", value: "252.11", unit: "亿美元", note: "占全国进口额 49.83%" },
      { label: "首位出口省市（广东）", value: "164.81", unit: "亿美元", note: "占全国出口额 24.46%" },
      { label: "一般贸易双边总额", value: "691.41", unit: "亿美元", note: "占全国出口 72.57% · 进口 40.02%" },
    ],
    tables: [
      {
        id: "trd-2025-top10-provinces",
        title: "表 1：2025 年国内前 10 大收发货人注册省市医疗器械进出口核算",
        caption:
          "按海关境内收发货人注册地统计；贸易差额带“+”表示顺差、带“-”表示逆差（上海与北京承担全国保税分拨及跨国企业总部集中进口职能，账面呈口岸集中型逆差）。",
        columns: [
          { key: "rank", label: "排名", align: "right" },
          { key: "province", label: "省（市）", align: "left" },
          { key: "total_usd", label: "双边总额（亿美元）", align: "right" },
          { key: "export_usd", label: "出口额（亿美元）", align: "right" },
          { key: "export_share", label: "占全国出口比重", align: "right" },
          { key: "import_usd", label: "进口额（亿美元）", align: "right" },
          { key: "import_share", label: "占全国进口比重", align: "right" },
          { key: "balance_usd", label: "贸易差额（亿美元）", align: "right" },
        ],
        rows: [
          {
            rank: "1",
            province: "上海",
            total_usd: "317.82",
            export_usd: "65.71",
            export_share: "9.75%",
            import_usd: "252.11",
            import_share: "49.83%",
            balance_usd: "-186.40",
          },
          {
            rank: "2",
            province: "广东",
            total_usd: "207.23",
            export_usd: "164.81",
            export_share: "24.46%",
            import_usd: "42.43",
            import_share: "8.39%",
            balance_usd: "+122.38",
          },
          {
            rank: "3",
            province: "江苏",
            total_usd: "149.70",
            export_usd: "110.78",
            export_share: "16.44%",
            import_usd: "38.93",
            import_share: "7.69%",
            balance_usd: "+71.85",
          },
          {
            rank: "4",
            province: "北京",
            total_usd: "141.11",
            export_usd: "25.98",
            export_share: "3.86%",
            import_usd: "115.13",
            import_share: "22.76%",
            balance_usd: "-89.15",
          },
          {
            rank: "5",
            province: "浙江",
            total_usd: "132.59",
            export_usd: "123.63",
            export_share: "18.35%",
            import_usd: "8.96",
            import_share: "1.77%",
            balance_usd: "+114.67",
          },
          {
            rank: "6",
            province: "福建",
            total_usd: "46.89",
            export_usd: "42.29",
            export_share: "6.28%",
            import_usd: "4.59",
            import_share: "0.91%",
            balance_usd: "+37.70",
          },
          {
            rank: "7",
            province: "山东",
            total_usd: "43.60",
            export_usd: "37.50",
            export_share: "5.57%",
            import_usd: "6.11",
            import_share: "1.21%",
            balance_usd: "+31.39",
          },
          {
            rank: "8",
            province: "安徽",
            total_usd: "20.38",
            export_usd: "15.55",
            export_share: "2.31%",
            import_usd: "4.83",
            import_share: "0.95%",
            balance_usd: "+10.72",
          },
          {
            rank: "9",
            province: "湖北",
            total_usd: "18.78",
            export_usd: "14.32",
            export_share: "2.13%",
            import_usd: "4.46",
            import_share: "0.88%",
            balance_usd: "+9.86",
          },
          {
            rank: "10",
            province: "天津",
            total_usd: "16.81",
            export_usd: "9.87",
            export_share: "1.47%",
            import_usd: "6.94",
            import_share: "1.37%",
            balance_usd: "+2.93",
          },
        ],
      },
      {
        id: "trd-2025-top6-regimes",
        title: "表 2：2025 年前 6 大海关贸易方式进出口结构核算",
        caption:
          "占全国出口/进口比重分别以 2025 年全国医疗器械出口总额（673.74 亿美元）与进口总额（505.95 亿美元）为分母计算。",
        columns: [
          { key: "regime", label: "海关贸易方式", align: "left" },
          { key: "total_usd", label: "双边总额（亿美元）", align: "right" },
          { key: "export_usd", label: "出口额（亿美元）", align: "right" },
          { key: "export_share", label: "占全国出口比重", align: "right" },
          { key: "import_usd", label: "进口额（亿美元）", align: "right" },
          { key: "import_share", label: "占全国进口比重", align: "right" },
        ],
        rows: [
          {
            regime: "一般贸易",
            total_usd: "691.41",
            export_usd: "488.93",
            export_share: "72.57%",
            import_usd: "202.48",
            import_share: "40.02%",
            _drill_href: "/trade?period=2025",
          },
          {
            regime: "海关特殊监管区域物流货物",
            total_usd: "271.31",
            export_usd: "19.30",
            export_share: "2.87%",
            import_usd: "252.00",
            import_share: "49.81%",
            _drill_href: "/trade?period=2025",
          },
          {
            regime: "进料加工贸易",
            total_usd: "119.27",
            export_usd: "97.69",
            export_share: "14.50%",
            import_usd: "21.58",
            import_share: "4.27%",
            _drill_href: "/trade?period=2025",
          },
          {
            regime: "保税监管场所进出境货物",
            total_usd: "44.91",
            export_usd: "23.81",
            export_share: "3.53%",
            import_usd: "21.10",
            import_share: "4.17%",
            _drill_href: "/trade?period=2025",
          },
          {
            regime: "其他",
            total_usd: "33.25",
            export_usd: "28.05",
            export_share: "4.16%",
            import_usd: "5.20",
            import_share: "1.03%",
            _drill_href: "/trade?period=2025",
          },
          {
            regime: "来料加工贸易",
            total_usd: "9.72",
            export_usd: "8.19",
            export_share: "1.22%",
            import_usd: "1.53",
            import_share: "0.30%",
            _drill_href: "/trade?period=2025",
          },
        ],
      },
    ],
  },
  methodology: {
    definition:
      "按海关报关单“境内收发货人注册地”（31 个省、自治区、直辖市）与“海关监管方式”两个正交维度，对 2025 全年 164 项 8 位医疗器械海关税号进出口美元金额汇总核算，分别提取双边贸易额前 10 大省市与前 6 大贸易方式。",
    formula: "占全国出口（进口）比重 = 该省市或贸易方式出口（进口）额 ÷ 全国同口径出口（进口）总额 × 100%",
    methodology_breaks: [],
    prohibited_inferences: [
      "按境内收发货人注册地统计的进口额集中于上海（49.83%）和北京（22.76%），主要系跨国企业中国区总部与外高桥等保税物流分拨中心统一清关所致，不代表进口器械最终均在京沪本地医院消费装机。",
      "海关特殊监管区域物流货物含保税仓储与分拨流转货物，分析终端临床需求时应结合一般贸易进口与院端招采记录综合研判。",
    ],
  },
  sources: [
    {
      organization: "中华人民共和国海关总署",
      document_title: "中国海关统计数据在线查询平台（164 项 8 位医疗器械海关税号分省市及贸易方式汇总）",
      page_or_section: "2025 全年收发货人注册地与贸易方式分组表",
      source_published_at: "2026-01-20",
      source_url: CUSTOMS_STATS_URL,
    },
  ],
  coverage: {
    time_span: "2025 年",
    geographic_scope: "中国大陆关境（覆盖 31 个省、自治区、直辖市收发货人）",
    sample_scope: "164 项 8 位医疗器械海关税号全部监管贸易方式记录",
  },
  related_statistic_ids: [
    "STAT-TRD-2025-ANNUAL-BALANCE",
    "STAT-TRD-2025-EXPORT-CATEGORIES",
    "STAT-TRD-2025-TOP-PARTNERS",
  ],
};

const STAT_TRD_2025_EXPORT_CATEGORIES_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-EXPORT-CATEGORIES",
  slug: "china-2025-medtech-11-categories-export-ranking",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-002"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["trade", "products", "overview"],
  title: "2025 年中国医疗器械 11 大海关品类出口规模排名与上年对照",
  subtitle: "2025 全年 · 按出口金额降序排列（附 2024 年同口径出口基数） · 单位：亿美元",
  insight:
    "2025 年中国医疗器械出口结构加速向高技术壁垒诊疗装备与高值耗材升级：传统大类感染防护与医院配套（175.07 亿美元）及康复医疗装备（147.04 亿美元）小幅回调，而治疗装备（31.86 亿美元，同比 +17.31%）、植介入器械（16.34 亿美元，同比 +11.72%）、专科医疗器械（17.88 亿美元，同比 +11.06%）、医用耗材及无源器械（78.18 亿美元，同比 +9.72%）、IVD（85.23 亿美元，同比 +8.21%）及医用诊断装备（81.02 亿美元，同比 +7.62%）实现全面高增。",
  summary_kpi: {
    headline_value: "673.74",
    unit: "亿美元",
    period: "2025 年 11 大品类出口总额",
    delta_label: "治疗装备同比 +17.31% · 植介入器械同比 +11.72%",
    sparkline: [175.07, 147.04, 85.23, 81.02, 78.18],
  },
  template_type: "entity_ranking",
  output_form: "chart",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看 2025 年 11 大品类进出口明细",
      href: "/trade?period=2025",
      cluster_label: "六、进出口贸易",
    },
  ],
  dimensions: [],
  dataset: {
    periods: [
      "感染防护与医院配套",
      "康复医疗装备",
      "IVD",
      "医用诊断装备",
      "医用耗材及无源器械",
      "治疗装备",
      "生命支持装备",
      "专科医疗器械",
      "其他",
      "植介入器械",
      "急救与应急专用装备",
    ],
    period_label: "海关品类",
    denominators: {
      label: "2024 年出口金额",
      unit: "亿美元",
      values: [180.63, 153.16, 78.77, 75.29, 71.25, 27.16, 20.55, 16.1, 18.55, 14.63, 2.48],
    },
    series: [
      {
        key: "export_2025_usd",
        label: "2025 年出口金额",
        unit: "亿美元",
        drill_href: "/trade?period=2025",
        values: [175.07, 147.04, 85.23, 81.02, 78.18, 31.86, 21.56, 17.88, 17.14, 16.34, 2.41],
        status: ["A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "horizontal_bar",
    allowed_chart_types: ["horizontal_bar", "bar"],
    zero_baseline: true,
    default_sort: "desc",
    default_show_labels: true,
  },
  methodology: {
    definition:
      "将 164 项 8 位医疗器械海关税号按平台官方 11 大医疗器械海关品类互斥归并，汇总 2025 全年各品类 FOB 出口金额，并在数据表补充列同步提供 2024 年同口径出口金额基数（各品类同比增速均按底层精确美元原值核算）。",
    denominator_note: "补充参照列为 2024 全年同口径各海关品类出口金额（合计 658.57 亿美元）。",
    methodology_breaks: [],
    prohibited_inferences: [
      "海关税号品类归并受国际协调制度（HS）目录颗粒度限制，部分医用敷料与康复辅助器具兼具院用和家用属性，解读临床高端装备出口竞争力时应聚焦诊断、治疗、生命支持与植介入等核心品类。",
    ],
  },
  sources: [
    {
      organization: "中华人民共和国海关总署",
      document_title: "中国海关统计数据在线查询平台（11 大医疗器械海关品类年度出口汇总）",
      page_or_section: "2024—2025 全年分品类出口对照",
      source_published_at: "2026-01-20",
      source_url: CUSTOMS_STATS_URL,
    },
  ],
  coverage: {
    time_span: "2025 年（附 2024 年对照基数）",
    geographic_scope: "中国大陆关境",
    sample_scope: "官方 11 大医疗器械海关品类（覆盖全部 164 项 8 位医疗器械海关税号）",
  },
  related_statistic_ids: [
    "STAT-TRD-2025-ANNUAL-BALANCE",
    "STAT-TRD-2025-IMPORT-CR3",
    "STAT-TRD-2025-TOP-PARTNERS",
  ],
};

const STAT_TRD_2025_TOP_PARTNERS_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-TOP-PARTNERS",
  slug: "china-2025-medtech-top12-partners-bilateral",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-005"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["trade", "markets", "overview"],
  title: "2025 年中国医疗器械前 12 大贸易伙伴出口额与进口额双向对照",
  subtitle: "2025 全年 · 按双边贸易总额排序前 12 位国家（地区） · 单位：亿美元",
  insight:
    "2025 年美国（双边 249.37 亿美元）、德国（115.39 亿美元）与日本（76.55 亿美元）位列中国医疗器械前三大贸易伙伴；出口端市场多元化成效显现，对美出口占比由 2022 年的 24.71% 降至 21.39%，全行业出口 CR3 回落至 31.92%；进口端爱尔兰（41.59 亿美元）、瑞士（41.39 亿美元）与墨西哥（26.45 亿美元）呈显著顺差输入，折射出跨国药械龙头全球化生产基地布局。",
  summary_kpi: {
    headline_value: "31.92",
    unit: "%",
    period: "2025 年全行业出口 CR3",
    delta_label: "对美出口占比由 24.71% 降至 21.39%",
    sparkline: [35.53, 35.18, 35.11, 31.92],
  },
  template_type: "grouped_comparison",
  output_form: "chart",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看 2025 年贸易伙伴明细",
      href: "/trade?period=2025",
      cluster_label: "六、进出口贸易",
    },
  ],
  dimensions: [
    {
      key: "flow",
      label: "贸易方向",
      values: ["对其出口额", "自其进口额"],
      filterable: true,
    },
  ],
  dataset: {
    periods: [
      "美国",
      "德国",
      "日本",
      "爱尔兰",
      "瑞士",
      "墨西哥",
      "英国",
      "韩国",
      "意大利",
      "荷兰",
      "法国",
      "俄罗斯",
    ],
    period_label: "贸易伙伴",
    series: [
      {
        key: "partner_export_usd",
        label: "对其出口额",
        unit: "亿美元",
        dims: { flow: "对其出口额" },
        drill_href: "/trade?period=2025",
        values: [144.11, 33.87, 37.1, 1.71, 1.77, 9.71, 19.26, 19.0, 16.35, 19.25, 13.65, 25.39],
        status: ["A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A"],
      },
      {
        key: "partner_import_usd",
        label: "自其进口额",
        unit: "亿美元",
        dims: { flow: "自其进口额" },
        drill_href: "/trade?period=2025",
        values: [105.26, 81.52, 39.45, 41.59, 41.39, 26.45, 11.47, 10.86, 12.08, 8.1, 12.52, 0.16],
        status: ["A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "grouped_bar",
    allowed_chart_types: ["grouped_bar", "horizontal_bar", "stacked_bar"],
    zero_baseline: true,
    default_show_labels: true,
  },
  methodology: {
    definition:
      "按海关出口最终目的国（地区）与进口原产国（地区）汇总 2025 全年 164 项 8 位医疗器械海关税号双边贸易额（剔除“中华人民共和国”原产国复进口技术统计项），选取双边贸易总额排名前 12 位的贸易伙伴列示出口与进口双向规模；sparkline 为 2022—2025 年全行业出口前三大伙伴集中度（CR3）演进序列。",
    formula: "双边贸易总额 = 对该伙伴出口额 + 自该伙伴进口额；全行业出口 CR3 = 前三大出口目的国出口额之和 ÷ 全国医疗器械出口总额 × 100%",
    methodology_breaks: [],
    prohibited_inferences: [
      "海关进口按货物原产国统计：自爱尔兰、墨西哥、新加坡等国进口的大额高值耗材与仪器多为美欧跨国药械企业在当地设立的全球制造工厂产出，评估技术品牌归属时不可简单等同于原产国本土品牌。",
      "荷兰、比利时等欧洲港口国出口数据包含部分经鹿特丹、安特卫普港转口分拨至欧盟腹地的医疗器械货值。",
    ],
  },
  sources: [
    {
      organization: "中华人民共和国海关总署",
      document_title: "中国海关统计数据在线查询平台（164 项 8 位医疗器械海关税号分伙伴国汇总）",
      page_or_section: "2025 全年贸易伙伴双边统计表",
      source_published_at: "2026-01-20",
      source_url: CUSTOMS_STATS_URL,
    },
  ],
  coverage: {
    time_span: "2025 年（出口 CR3 趋势序列覆盖 2022—2025 年）",
    geographic_scope: "中国大陆与全球主要贸易伙伴国家（地区）",
    sample_scope: "双边贸易总额前 12 位贸易伙伴（覆盖 164 项 8 位医疗器械海关税号）",
  },
  related_statistic_ids: [
    "STAT-TRD-2025-ANNUAL-BALANCE",
    "STAT-TRD-2025-IMPORT-CR3",
    "STAT-TRD-2025-PROVINCE-REGIME",
  ],
};

const STAT_TRD_2025_IMPORT_CR3_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-IMPORT-CR3",
  slug: "china-2025-medtech-category-import-cr3",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-005"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["trade", "supply_chain"],
  title: "2025 年中国医疗器械主要海关品类进口伙伴集中度（CR3）排名",
  subtitle: "2025 全年 · 前三大进口来源地合计份额（剔除进口低于 0.1 亿美元小基数项） · 单位：%",
  insight:
    "2025 年中国医疗器械全行业进口前三大来源地集中度（CR3）为 45.14%，较 2023 年（51.01%）回落 5.87 个百分点；分品类看，专科医疗器械进口 CR3 达 70.26%（进口额 11.81 亿美元），高于 70% 高集中度参考线，医用诊断装备（61.12%，进口额 52.76 亿美元）与治疗装备（57.84%，进口额 47.58 亿美元）位居第二、三位，第一大进口品类 IVD（进口额 264.46 亿美元）进口 CR3 为 50.86%。",
  summary_kpi: {
    headline_value: "45.14",
    unit: "%",
    period: "2025 年全行业进口 CR3",
    delta_label: "较 2023 年（51.01%）回落 5.87 个百分点",
    sparkline: [50.79, 51.01, 48.65, 45.14],
  },
  template_type: "entity_ranking",
  output_form: "chart",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看 2025 年各品类进口来源明细",
      href: "/trade?period=2025",
      cluster_label: "六、进出口贸易",
    },
  ],
  dimensions: [],
  dataset: {
    periods: [
      "专科医疗器械",
      "医用诊断装备",
      "治疗装备",
      "其他",
      "IVD",
      "医用耗材及无源器械",
      "生命支持装备",
      "植介入器械",
      "康复医疗装备",
      "感染防护与医院配套",
    ],
    period_label: "海关品类",
    denominators: {
      label: "2025 年进口金额",
      unit: "亿美元",
      values: [11.81, 52.76, 47.58, 12.31, 264.46, 37.7, 3.63, 40.33, 21.25, 14.1],
    },
    series: [
      {
        key: "import_cr3_2025",
        label: "前三大来源地进口占比（CR3）",
        unit: "%",
        drill_href: "/trade?period=2025",
        values: [70.26, 61.12, 57.84, 53.53, 50.86, 49.29, 49.29, 45.94, 38.5, 35.51],
        status: ["A", "A", "A", "A", "A", "A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "horizontal_bar",
    allowed_chart_types: ["horizontal_bar", "bar"],
    zero_baseline: true,
    default_sort: "desc",
    default_show_labels: true,
    reference_lines: [{ value: 70, label: "高集中度参考线（70%）", tone: "warning" }],
  },
  methodology: {
    definition:
      "按官方医疗器械海关品类分组汇总 2025 全年各原产国（地区）进口金额，计算各品类前三大进口来源地合计占该品类进口总额的百分比（CR3）；为消除极小贸易基数受单笔订单扰动造成的统计失真，主排名剔除全年进口额低于 0.1 亿美元的急救与应急专用装备（2025 年进口额约 0.03 亿美元）。sparkline 为 2022—2025 年全行业进口 CR3 年度序列。",
    formula: "品类进口 CR3 = 该品类前三大进口来源地进口额之和 ÷ 该品类全年进口总额 × 100%",
    denominator_note: "补充列为 2025 全年对应海关品类进口总额（10 大常规体量品类合计 505.93 亿美元，全行业 11 品类合计 505.95 亿美元）。",
    methodology_breaks: [],
    prohibited_inferences: [
      "海关原产国集中度反映跨境货物生产地分布，不等同于外资跨国医疗器械品牌在华本土化工厂生产并内销的市场份额。",
      "品类层级 CR3 适中不代表细分核心零部件无单一来源依赖，评估具体设备供应链安全需进一步下钻至 8 位海关税号核查。",
    ],
  },
  sources: [
    {
      organization: "中华人民共和国海关总署",
      document_title: "中国海关统计数据在线查询平台（11 大品类进口原产国集中度核算）",
      page_or_section: "2025 全年各品类进口伙伴集中度表",
      source_published_at: "2026-01-20",
      source_url: CUSTOMS_STATS_URL,
    },
  ],
  coverage: {
    time_span: "2025 年（全行业进口 CR3 序列覆盖 2022—2025 年）",
    geographic_scope: "中国大陆关境",
    sample_scope: "进口规模不低于 0.1 亿美元的 10 大官方医疗器械海关品类",
  },
  related_statistic_ids: [
    "STAT-TRD-2025-TOP-PARTNERS",
    "STAT-TRD-2025-MRI-PARTS",
    "STAT-TRD-2025-ANNUAL-BALANCE",
    "STAT-TRD-PARTNER-CR3",
  ],
};

const STAT_TRD_2025_MRI_PARTS_V1_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-MRI-PARTS",
  slug: "china-2025-mri-system-vs-parts-imports-annual",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V1,
  indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-004"] },
  entity_refs: { product_categories: ["mri"], hs_codes: ["90181310", "90181390"], regions: ["CN"] },
  topic_tags: ["trade", "imaging", "supply_chain"],
  title: "中国磁共振成像装置成套整机与专用零件年度进口金额对比",
  subtitle: "2022–2025 完整年度 · 8 位海关税号 90181310（整机）与 90181390（零件） · 单位：百万美元",
  insight:
    "2022 至 2025 年，中国成套核磁共振成像装置（8 位海关税号 90181310）进口额由 535.31 百万美元降至 171.46 百万美元，四年累计下降 67.97%；核磁共振成像装置专用零件（8 位海关税号 90181390）进口额自 2024 年（312.48 百万美元，占整零合计 54.29%）首次反超整机后，2025 年保持 284.80 百万美元，占整零进口合计（456.26 百万美元）比重进一步升至 62.42%。",
  summary_kpi: {
    headline_value: "62.42",
    unit: "%",
    period: "2025 年专用零件占整零进口比重",
    delta_label: "整机进口四年累计下降 67.97%，零件占比升至 62.42%",
    sparkline: [36.8, 48.05, 54.29, 62.42],
  },
  template_type: "grouped_comparison",
  output_form: "chart",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看 901813 磁共振税号贸易明细",
      href: "/trade?q=901813",
      cluster_label: "六、进出口贸易",
    },
  ],
  dimensions: [
    {
      key: "customs_item",
      label: "8 位海关税号",
      values: ["90181310 成套核磁共振成像装置", "90181390 核磁共振成像装置专用零件"],
      filterable: true,
    },
  ],
  dataset: {
    periods: ["2022", "2023", "2024", "2025"],
    period_label: "年度",
    series: [
      {
        key: "hs_90181310_import",
        label: "90181310 成套核磁共振成像装置",
        unit: "百万美元",
        dims: { customs_item: "90181310 成套核磁共振成像装置" },
        drill_href: "/trade?q=90181310",
        values: [535.31, 369.54, 263.11, 171.46],
        status: ["A", "A", "A", "A"],
      },
      {
        key: "hs_90181390_import",
        label: "90181390 核磁共振成像装置专用零件",
        unit: "百万美元",
        dims: { customs_item: "90181390 核磁共振成像装置专用零件" },
        drill_href: "/trade?q=90181390",
        values: [311.73, 341.8, 312.48, 284.8],
        status: ["A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "grouped_bar",
    allowed_chart_types: ["grouped_bar", "stacked_bar", "stacked_bar_100", "line"],
    zero_baseline: true,
    default_show_labels: true,
    metric_modes: [
      {
        key: "absolute",
        label: "进口金额（百万美元）",
        title_override: "中国磁共振成像装置成套整机与专用零件年度进口金额对比",
        subtitle_override:
          "2022–2025 完整年度 · 8 位海关税号 90181310（整机）与 90181390（零件） · 单位：百万美元",
        unit: "百万美元",
      },
      {
        key: "share_pct",
        label: "整零进口占比",
        title_override: "中国磁共振成像装置成套整机与专用零件进口构成比例",
        subtitle_override: "2022–2025 完整年度 · 同年度 90181310 与 90181390 进口额之和 = 100% · 单位：%",
        unit: "%",
      },
    ],
  },
  methodology: {
    definition:
      "按 8 位海关税号 90181310（成套的核磁共振成像装置）与 90181390（核磁共振成像装置的零件、附件）分别汇总 2022—2025 四个完整日历年度 CIF 进口美元原值并折算为百万美元（保留 2 位小数）；整零进口合计在 2022—2025 年依次为 847.04 百万美元、711.34 百万美元、575.59 百万美元与 456.26 百万美元。",
    formula: "专用零件占整零进口比重 = 90181390 零件进口额 ÷（90181310 整机进口额 + 90181390 零件进口额）× 100%",
    denominator_note: "切换至整零进口占比模式时，分母为同年度 90181310 与 90181390 两项税号进口金额之和。",
    methodology_breaks: [],
    prohibited_inferences: [
      "海关税号 90181310 仅统计跨境整机报关金额，不区分 1.5T、3.0T、5.0T 等场强档次及具体品牌；场强结构与具体型号临床装机分析须结合国家药监局注册证及公立医院公开招采记录。",
      "90181390 专用零件进口同时包含跨国厂商在华本土化组装产线进口部件、国内整机厂商全球采购部件及存量装机售后维保替换件，不宜全部归因为单一环节。",
    ],
  },
  sources: [
    {
      organization: "中华人民共和国海关总署",
      document_title: "中国海关统计数据在线查询平台（税号 90181310 / 90181390 年度进口统计）",
      page_or_section: "2022—2025 完整年度分税号记录",
      source_published_at: "2026-01-20",
      source_url: CUSTOMS_STATS_URL,
    },
  ],
  coverage: {
    time_span: "2022—2025 年",
    geographic_scope: "中国大陆关境",
    sample_scope: "8 位海关税号 90181310 与 90181390 全量报关进口汇总",
  },
  related_statistic_ids: [
    "STAT-TRD-2025-ANNUAL-BALANCE",
    "STAT-TRD-2025-IMPORT-CR3",
    "STAT-PRD-5T-MRI-SPEC",
    "STAT-ENT-UIH-RD-RATIO",
  ],
};

export const V2_2025_FLAGSHIP_HISTORICAL_V1_STATISTICS: readonly Statistic[] = [
  buildStatisticRecord(STAT_REG_2025_NMPA_OVERVIEW_V1_DRAFT),
  buildStatisticRecord(STAT_REG_2025_DOMESTIC_IMPORT_V1_DRAFT),
  buildStatisticRecord(STAT_REG_2025_CATEGORY_MATRIX_V1_DRAFT),
  buildStatisticRecord(STAT_REG_2025_SPECIAL_CHANNELS_V1_DRAFT),
  buildStatisticRecord(STAT_REG_2025_PROVINCIAL_CLASS2_V1_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_ANNUAL_BALANCE_V1_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_PROVINCE_REGIME_V1_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_EXPORT_CATEGORIES_V1_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_TOP_PARTNERS_V1_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_IMPORT_CR3_V1_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_MRI_PARTS_V1_DRAFT),
];

// ==================== 历史冻结基线：2026.12.2 原始快照（15 项，适配线上 D1 不可变版本回放） ====================

// -------------------- A 组：注册准入与技术标准系列（7 项） --------------------

/**
 * 1. 国家药监局医疗器械注册批准总量及事项构成变化（2021–2025）
 */
const STAT_REG_2025_NMPA_OVERVIEW_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_NMPA_OVERVIEW_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "国家药监局医疗器械注册批准总量及事项构成变化",
  summary_kpi: {
    ...STAT_REG_2025_NMPA_OVERVIEW_V1_DRAFT.summary_kpi,
    delta_label: "同比增长 8.03%（受理 14647 项）",
  },
  visualization: {
    ...STAT_REG_2025_NMPA_OVERVIEW_V1_DRAFT.visualization,
    metric_modes: [
      {
        key: "absolute",
        label: "批准项数",
        title_override: "国家药监局医疗器械注册批准总量及事项构成变化",
        subtitle_override: "2021–2025 年度 · 国家药监局本级决算口径 · 单位：项",
        unit: "项",
      },
      {
        key: "yoy_growth",
        label: "同比增速",
        title_override: "国家药监局医疗器械注册批准总量及分事项同比增速",
        subtitle_override: "2022–2025 年度 · 相邻完整年度可比增速 · 单位：%",
        unit: "%",
      },
    ],
  },
  related_statistic_ids: [
    "STAT-REG-2025-DOMESTIC-IMPORT",
    "STAT-REG-2025-CATEGORY-MATRIX",
    "STAT-REG-2025-SPECIAL-CHANNELS",
    "STAT-REG-2025-PROVINCIAL-CLASS2",
    "STAT-REG-2025-STANDARDS-SYSTEM",
  ],
};


/**
 * 2. 中国境内第三类与进口医疗器械首次注册批准数量对比（2021–2025）
 */
const STAT_REG_2025_DOMESTIC_IMPORT_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_DOMESTIC_IMPORT_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "中国境内第三类与进口医疗器械首次注册批准数量对比",
  subtitle: "2021–2025 年度 · 境内三类与进口（二类及三类）首次注册 · 单位：项",
  insight:
    "2021 至 2025 年，境内第三类医疗器械首次注册批准数量由 1131 项增至 2760 项（四年复合增长率达 24.99%），占国家药监局本级首次注册批准总数的比重由 66.14% 升至 81.13%；同期进口医疗器械首次注册批准 642 项（含进口第三类 372 项、进口第二类 270 项），本土高风险医疗器械源头供给占比持续提高。",
  visualization: {
    ...STAT_REG_2025_DOMESTIC_IMPORT_V1_DRAFT.visualization,
    metric_modes: [
      {
        key: "absolute",
        label: "批准项数",
        title_override: "中国境内第三类与进口医疗器械首次注册批准数量对比",
        subtitle_override: "2021–2025 年度 · 境内三类与进口（二类及三类）首次注册 · 单位：项",
        unit: "项",
      },
      {
        key: "share_pct",
        label: "首次注册占比",
        title_override: "国家药监局本级首次注册中境内第三类与进口占比变化",
        subtitle_override: "2021–2025 年度 · 境内三类首次与进口首次合计 = 100% · 单位：%",
        unit: "%",
      },
    ],
  },
};


/**
 * 3. 2025 年医疗器械与体外诊断试剂分管理类别注册受理及批准结构核算表（matrix_table）
 */
const STAT_REG_2025_CATEGORY_MATRIX_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_CATEGORY_MATRIX_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "2025 年医疗器械与体外诊断试剂分管理类别注册受理及批准结构核算表",
  summary_kpi: {
    ...STAT_REG_2025_CATEGORY_MATRIX_V1_DRAFT.summary_kpi,
    delta_label: "同比增长 14.62%（本级 14187 项 · 省级二类 41925 项）",
  },
  artifact_payload: {
    kind: "matrix_table",
    summary_metrics: [
      { label: "全国二三类批准总计", value: "56112", unit: "项", note: "同比增长 14.62%" },
      { label: "国家药监局本级批准", value: "14187", unit: "项", note: "受理 14647 项 · 同比增长 8.03%" },
      { label: "各省局境内第二类批准", value: "41925", unit: "项", note: "首次注册 14466 项 · 同比增长 17.04%" },
      { label: "本级体外诊断试剂批准", value: "3566", unit: "项", note: "占本级批准总数 25.14%" },
    ],
    tables: [
      {
        id: "reg-2025-tier-matrix",
        title: "表 1：分管理类别注册批准核算",
        caption:
          "各省（区、市）药监局境内第二类注册部分在年度工作报告中未披露全国统一受理总数，表中以“—”表示；全国二三类注册总计为国家药监局本级小计与各省局境内第二类之和，同比增速列负号表示同比下降。",
        columns: [
          { key: "tier", label: "管理类别", align: "left" },
          { key: "accepted_2025", label: "2025 受理数（项）", align: "right" },
          { key: "approved_2025", label: "2025 批准总数（项）", align: "right" },
          { key: "yoy_growth", label: "同比增速", align: "right" },
          { key: "initial_2025", label: "首次注册（项）", align: "right" },
          { key: "renewal_2025", label: "延续注册（项）", align: "right" },
          { key: "change_2025", label: "变更注册（项）", align: "right" },
        ],
        rows: [
          {
            tier: "境内第三类",
            accepted_2025: "8766",
            approved_2025: "8147",
            yoy_growth: "18.31%",
            initial_2025: "2760",
            renewal_2025: "2456",
            change_2025: "2931",
            _drill_href: "/regulation/registrations?tab=regular",
          },
          {
            tier: "进口第二类",
            accepted_2025: "2993",
            approved_2025: "3102",
            yoy_growth: "-3.90%",
            initial_2025: "270",
            renewal_2025: "1450",
            change_2025: "1382",
            _drill_href: "/regulation/registrations",
          },
          {
            tier: "进口第三类",
            accepted_2025: "2888",
            approved_2025: "2938",
            yoy_growth: "-2.68%",
            initial_2025: "372",
            renewal_2025: "1150",
            change_2025: "1416",
            _drill_href: "/regulation/registrations?tab=regular",
          },
          {
            tier: "国家药监局本级小计",
            accepted_2025: "14647",
            approved_2025: "14187",
            yoy_growth: "8.03%",
            initial_2025: "3402",
            renewal_2025: "5056",
            change_2025: "5729",
          },
          {
            tier: "各省局境内第二类",
            accepted_2025: "—",
            approved_2025: "41925",
            yoy_growth: "17.04%",
            initial_2025: "14466",
            renewal_2025: "14060",
            change_2025: "13399",
          },
          {
            tier: "全国二三类注册总计",
            accepted_2025: "—",
            approved_2025: "56112",
            yoy_growth: "14.62%",
            initial_2025: "17868",
            renewal_2025: "19116",
            change_2025: "19128",
          },
        ],
      },
      {
        id: "reg-2025-ivd-split",
        title: "表 2：本级器械与体外诊断构成",
        caption:
          "按国家药监局本级批准注册总量（首次、延续与变更合计）拆分医疗器械（不含 IVD）与按医疗器械管理的体外诊断试剂（IVD）。",
        columns: [
          { key: "tier", label: "管理类别", align: "left" },
          { key: "device_approved", label: "器械批准数（项）", align: "right" },
          { key: "device_yoy", label: "器械同比增速", align: "right" },
          { key: "ivd_approved", label: "IVD 批准数（项）", align: "right" },
          { key: "ivd_yoy", label: "IVD 同比增速", align: "right" },
          { key: "total_approved", label: "本类批准合计（项）", align: "right" },
          { key: "ivd_share", label: "IVD 占比", align: "right" },
        ],
        rows: [
          {
            tier: "境内第三类",
            device_approved: "6204",
            device_yoy: "17.68%",
            ivd_approved: "1943",
            ivd_yoy: "20.38%",
            total_approved: "8147",
            ivd_share: "23.85%",
          },
          {
            tier: "进口第二类",
            device_approved: "1907",
            device_yoy: "9.28%",
            ivd_approved: "1195",
            ivd_yoy: "-19.42%",
            total_approved: "3102",
            ivd_share: "38.52%",
          },
          {
            tier: "进口第三类",
            device_approved: "2510",
            device_yoy: "-6.27%",
            ivd_approved: "428",
            ivd_yoy: "25.51%",
            total_approved: "2938",
            ivd_share: "14.57%",
          },
          {
            tier: "本级合计",
            device_approved: "10621",
            device_yoy: "9.55%",
            ivd_approved: "3566",
            ivd_yoy: "3.72%",
            total_approved: "14187",
            ivd_share: "25.14%",
          },
        ],
      },
    ],
  },
  methodology: {
    ...STAT_REG_2025_CATEGORY_MATRIX_V1_DRAFT.methodology,
    prohibited_inferences: [
      "当年受理项数与当年批准项数属于跨期审评流程的不同节点（部分当年获批项目受理于上一年度），严禁用当年批准数直接除以当年受理数推算注册审评通过率。",
      "第一类医疗器械（含第一类体外诊断试剂）实行备案管理（2025 年全国新增第一类备案 23400 项，其中设区的市级药监部门办理境内一类新增备案 21574 项、国家药监局办理进口一类新增备案 1826 项），不计入上表第二、三类注册审批统计；合并全国二、三类首次注册（17868 项）与新增一类备案（23400 项）后，2025 年全国一、二、三类医疗器械首次准入总计 41268 项（国产占 94.02%）。",
    ],
  },
};


/**
 * 4. 国家药监局创新医疗器械与优先审批医疗器械年度获批走势（2021–2025）
 */
const STAT_REG_2025_SPECIAL_CHANNELS_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_SPECIAL_CHANNELS_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "国家药监局创新医疗器械与优先审批医疗器械年度获批走势",
  summary_kpi: {
    ...STAT_REG_2025_SPECIAL_CHANNELS_V1_DRAFT.summary_kpi,
    delta_label: "同比增长 16.92%（优先审批 25 个，同比增长 212.50%）",
  },
  related_statistic_ids: [
    "STAT-REG-2025-INNOV-SPECTRUM",
    "STAT-REG-2025-NMPA-OVERVIEW",
    "STAT-REG-2025-DOMESTIC-IMPORT",
    "STAT-REG-CHANNELS-MATRIX",
  ],
};


/**
 * 5. 全国省级药监部门境内第二类医疗器械批准总量与首次注册走势（2021–2025）
 */
const STAT_REG_2025_PROVINCIAL_CLASS2_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_PROVINCIAL_CLASS2_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "全国省级药监部门境内第二类医疗器械批准总量与首次注册走势",
  summary_kpi: {
    ...STAT_REG_2025_PROVINCIAL_CLASS2_V1_DRAFT.summary_kpi,
    delta_label: "同比增长 17.04%（首次注册 14466 项）",
  },
};


/**
 * 6. [新增 1] 2025 年国家药监局获批创新医疗器械目录分布与累计省域构成核算表（matrix_table）
 */
const STAT_REG_2025_INNOV_SPECTRUM_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-INNOV-SPECTRUM",
  slug: "nmpa-2025-innovative-devices-catalog-and-provincial-spectrum",
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  indicator_refs: { v3_seqs: ["02", "28"], v12_codes: ["INN-029", "INN-030", "REG-021"] },
  entity_refs: { regions: ["CN", "北京", "上海", "江苏", "广东", "浙江"] },
  topic_tags: ["registration", "innovation", "regulation"],
  title: "2025 年国家药监局获批创新医疗器械目录分布与累计省域构成核算表",
  subtitle: "2025 年获批创新器械（境内 64 个、有源 45 个；累计 391 个中京沪苏粤浙占 73.91%）",
  insight:
    "2025 年国家药监局收到创新医疗器械特别审查申请 457 项、同意进入通道 104 项、正式批准上市 76 个（同比增长 16.92%），其中境内创新 64 个（占 84.21%）、进口创新 12 个（占 15.79%），有源医疗器械 45 个（59.21%）、无源医疗器械 29 个（38.16%）、体外诊断试剂 2 个（2.63%）；按分类目录排名前五依次为有源手术器械（26 个）、无源植入器械（19 个）、有源植入器械（8 个）、眼科器械（6 个）和神经和心血管手术器械（4 个）。2014 至 2025 年累计批准 391 个创新医疗器械，北京、上海、江苏、广东、浙江五省市合计获批 289 个，占全国累计总数的 73.91%。",
  summary_kpi: {
    headline_value: "76",
    unit: "个",
    period: "2025 年获批创新器械",
    delta_label: "境内 64 个、有源 45 个；累计 391 个中京沪苏粤浙占 73.91%",
  },
  template_type: "entity_ranking",
  output_form: "matrix_table",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看创新特别审查产品档案",
      href: "/regulation/registrations?tab=innovation",
      cluster_label: "一、审评注册与上市准入",
    },
  ],
  dimensions: [],
  dataset: {
    periods: [
      "01 有源手术器械",
      "13 无源植入器械",
      "12 有源植入器械",
      "16 眼科器械",
      "03 神经和心血管手术器械",
      "06 医用成像器械",
      "14 注输、护理和防护器械",
      "21 医用软件",
      "22 临床检验器械",
      "6840 体外诊断试剂",
      "05 放射治疗器械",
      "07 医用诊察和监护器械",
      "09 物理治疗器械",
    ],
    period_label: "分类子目录",
    series: [
      {
        key: "innov_approved_2025",
        label: "2025 年获批数量（个）",
        unit: "个",
        drill_href: "/regulation/registrations?tab=innovation",
        values: [26, 19, 8, 6, 4, 2, 2, 2, 2, 2, 1, 1, 1],
        status: ["A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A"],
      },
      {
        key: "innov_share_2025",
        label: "占 2025 年获批总数比重（%）",
        unit: "%",
        drill_href: "/regulation/registrations?tab=innovation",
        values: [34.21, 25.0, 10.53, 7.89, 5.26, 2.63, 2.63, 2.63, 2.63, 2.63, 1.32, 1.32, 1.32],
        status: ["A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "horizontal_bar",
    allowed_chart_types: ["horizontal_bar", "bar"],
    zero_baseline: true,
    default_sort: "desc",
    default_show_labels: true,
  },
  artifact_payload: {
    kind: "matrix_table",
    summary_metrics: [
      { label: "2025 年获批创新器械", value: "76", unit: "个", note: "境内 64 个 · 进口 12 个" },
      { label: "2025 年有源创新品种", value: "45", unit: "个", note: "无源 29 个 · 体外诊断 2 个" },
      { label: "2014—2025 累计获批", value: "391", unit: "个", note: "境内 336 个 · 进口 55 个" },
      { label: "京沪苏粤浙累计占比", value: "73.91", unit: "%", note: "五省市合计 289 个" },
    ],
    tables: [
      {
        id: "innov-2025-catalog-matrix",
        title: "表 1：获批产品分类目录分布",
        caption:
          "依据国家药监局《2025 年度医疗器械注册工作报告》与官网《国家药监局已批准的创新医疗器械》逐项台账（序号 316 至 391）交叉核验；前五大子目录合计 63 个，占 2025 年获批总数的 82.89%。",
        columns: [
          { key: "rank", label: "排名", align: "right" },
          { key: "code", label: "目录代码", align: "left" },
          { key: "category", label: "《医疗器械分类目录》子目录", align: "left" },
          { key: "count_2025", label: "2025 获批数（个）", align: "right" },
          { key: "share_2025", label: "占当年比重", align: "right" },
          { key: "highlight", label: "代表获批技术与品种方向", align: "left" },
        ],
        rows: [
          {
            rank: "1",
            code: "01",
            category: "有源手术器械",
            count_2025: "26",
            share_2025: "34.21%",
            highlight: "腔镜与骨科手术机器人、神经外科导航、脉冲电场消融仪与激光治疗设备",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "2",
            code: "13",
            category: "无源植入器械",
            count_2025: "19",
            share_2025: "25.00%",
            highlight: "主动脉覆膜支架、经导管心脏瓣膜修复与置换系统、新型骨科植入物",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "3",
            code: "12",
            category: "有源植入器械",
            count_2025: "8",
            share_2025: "10.53%",
            highlight: "介入式左心室辅助设备、植入式心脏起搏与神经刺激调控系统",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "4",
            code: "16",
            category: "眼科器械",
            count_2025: "6",
            share_2025: "7.89%",
            highlight: "2024 年为 0 个；2025 年有晶体眼及焦深延长型人工晶状体等 6 款获批",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "5",
            code: "03",
            category: "神经和心血管手术器械",
            count_2025: "4",
            share_2025: "5.26%",
            highlight: "药物涂层外周球囊扩张导管、冠脉及神经介入输送导管",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "6",
            code: "06",
            category: "医用成像器械",
            count_2025: "2",
            share_2025: "2.63%",
            highlight: "国产光子计数能谱 CT（联影医疗、东软医疗）等高端成像系统",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "6",
            code: "14",
            category: "注输、护理和防护器械",
            count_2025: "2",
            share_2025: "2.63%",
            highlight: "新型精密给药与创面修复护理器械（并列第 6 位）",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "6",
            code: "21",
            category: "医用软件",
            count_2025: "2",
            share_2025: "2.63%",
            highlight: "前列腺癌磁共振图像辅助检测软件等深度学习辅助决策软件",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "6",
            code: "22",
            category: "临床检验器械",
            count_2025: "2",
            share_2025: "2.63%",
            highlight: "新型高敏临床检验分析仪器（并列第 6 位）",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "6",
            code: "6840",
            category: "体外诊断试剂",
            count_2025: "2",
            share_2025: "2.63%",
            highlight: "基因甲基化检测试剂盒、微卫星不稳定性（MSI）检测试剂盒",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "11",
            code: "05",
            category: "放射治疗器械",
            count_2025: "1",
            share_2025: "1.32%",
            highlight: "精准图像引导放射治疗装备（并列第 11 位）",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "11",
            code: "07",
            category: "医用诊察和监护器械",
            count_2025: "1",
            share_2025: "1.32%",
            highlight: "高端重症生理参数监测设备（并列第 11 位）",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "11",
            code: "09",
            category: "物理治疗器械",
            count_2025: "1",
            share_2025: "1.32%",
            highlight: "肿瘤电场治疗仪",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "—",
            code: "合计",
            category: "12 个器械子目录及体外诊断试剂",
            count_2025: "76",
            share_2025: "100.00%",
            highlight: "境内 64 个（84.21%）、进口 12 个（15.79%）；有源 45 个、无源 29 个、试剂 2 个",
          },
        ],
      },
      {
        id: "innov-2014-2025-province-matrix",
        title: "表 2：累计获批省域与进口构成",
        caption:
          "按 2014—2025 年全部 391 个已批准创新医疗器械注册人所在地逐条统计：境内 336 个（覆盖 17 个省市 223 家企业），进口 55 个（覆盖美 39、德 8、以 4、加 2、韩 1、日 1 共 6 国 30 家企业）；其余 12 省市依次为天津 10、湖南 6、陕西 5、山东 5、湖北 4、四川 4、福建 3、辽宁 3、重庆 2、安徽 2、甘肃 2、山西 1。",
        columns: [
          { key: "rank", label: "排名", align: "right" },
          { key: "region", label: "省市 / 来源构成", align: "left" },
          { key: "cumulative_count", label: "2014—2025 累计（个）", align: "right" },
          { key: "national_share", label: "占全国累计比重", align: "right" },
          { key: "domestic_share", label: "占境内累计比重", align: "right" },
          { key: "added_2025", label: "2025 新增（个）", align: "right" },
        ],
        rows: [
          {
            rank: "1",
            region: "北京",
            cumulative_count: "82",
            national_share: "20.97%",
            domestic_share: "24.40%",
            added_2025: "10",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "2",
            region: "上海",
            cumulative_count: "66",
            national_share: "16.88%",
            domestic_share: "19.64%",
            added_2025: "9",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "3",
            region: "江苏",
            cumulative_count: "56",
            national_share: "14.32%",
            domestic_share: "16.67%",
            added_2025: "15",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "4",
            region: "广东",
            cumulative_count: "53",
            national_share: "13.55%",
            domestic_share: "15.77%",
            added_2025: "11",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "5",
            region: "浙江",
            cumulative_count: "32",
            national_share: "8.18%",
            domestic_share: "9.52%",
            added_2025: "5",
            _drill_href: "/regulation/registrations?tab=innovation",
          },
          {
            rank: "—",
            region: "前五省市小计（京沪苏粤浙）",
            cumulative_count: "289",
            national_share: "73.91%",
            domestic_share: "86.01%",
            added_2025: "50",
          },
          {
            rank: "—",
            region: "其余 12 省市合计",
            cumulative_count: "47",
            national_share: "12.02%",
            domestic_share: "13.99%",
            added_2025: "14",
          },
          {
            rank: "—",
            region: "进口 6 国合计（美德以加韩日）",
            cumulative_count: "55",
            national_share: "14.07%",
            domestic_share: "—",
            added_2025: "12",
          },
          {
            rank: "—",
            region: "全国总计",
            cumulative_count: "391",
            national_share: "100.00%",
            domestic_share: "—",
            added_2025: "76",
          },
        ],
      },
    ],
  },
  methodology: {
    definition:
      "依据国家药品监督管理局《2025 年度医疗器械注册工作报告》及国家药监局官网发布的《国家药监局已批准的创新医疗器械》官方完整台账（序号 1 至 391，其中 2025 年获批序号 316 至 391 共 76 个），按注册证号对应的《医疗器械分类目录》子目录编码（及 6840 体外诊断试剂）与注册人所在省市/国别进行双向闭合核算。",
    formula:
      "子目录占比 = 当年该子目录获批数 ÷ 2025 年创新获批总数（76 个）× 100%；省域累计占全国比重 = 该省市累计获批数 ÷ 全国累计获批总数（391 个）× 100%",
    denominator_note:
      "表 1 分母为 2025 年全年正式批准上市的 76 个创新医疗器械；表 2 全国累计比重分母为 2014—2025 年累计获批 391 个，境内累计比重分母为境内累计获批 336 个。",
    methodology_breaks: [],
    prohibited_inferences: [
      "本表仅统计已正式取得医疗器械注册证的获批上市产品（法定单位为“个”），不含 2025 年仅获准进入创新特别审查程序（104 项）但尚未完成临床试验与注册审评的在研项目。",
      "2025 年获批的 76 个创新医疗器械已包含在国家药监局本级首次注册批准总数（3402 项）中，核算全国注册总量时严禁重复累加。",
    ],
  },
  sources: [
    {
      organization: "国家药品监督管理局",
      document_title: "2025 年度医疗器械注册工作报告",
      page_or_section: "第三部分·创新医疗器械注册审批情况（图 18 及省域累计分布）",
      source_published_at: "2026-02-24",
      document_id: "rep-ann-28",
      source_url: NMPA_2025_REPORT_URL,
    },
    {
      organization: "国家药品监督管理局",
      document_title: "《国家药监局已批准的创新医疗器械》官方逐项台账名录",
      page_or_section: "序号 1（2014-12-10）至序号 391（2025-12-23）全量记录",
      source_published_at: "2026-02-24",
      source_url: NMPA_INNOV_LEDGER_DOCX_URL,
    },
  ],
  coverage: {
    time_span: "2025 年度及 2014—2025 年累计",
    geographic_scope: "全国 17 个获批省（直辖市）及 6 个进口来源国",
    sample_scope: "国家药监局经创新医疗器械特别审查程序正式批准上市的全部 391 个产品（含 2025 年新增 76 个）",
  },
  related_statistic_ids: [
    "STAT-REG-2025-SPECIAL-CHANNELS",
    "STAT-REG-2025-STANDARDS-SYSTEM",
    "STAT-REG-2025-NMPA-OVERVIEW",
    "STAT-REG-INNOV-GALLERY",
  ],
};


/**
 * 7. [新增 2] 中国现行医疗器械标准体系构成与五年制修订进展核算表（matrix_table）
 */
const STAT_REG_2025_STANDARDS_SYSTEM_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-STANDARDS-SYSTEM",
  slug: "china-2025-medical-device-standards-system-matrix",
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  indicator_refs: { v3_seqs: ["37", "24", "28"], v12_codes: ["INN-039", "POL-127", "REG-024"] },
  entity_refs: {
    regions: ["CN"],
    standards: ["YY 9706.233-2021", "YY/T 1987-2025", "YY/T 1996-2025"],
  },
  topic_tags: ["regulation", "standards", "registration"],
  title: "中国现行医疗器械标准体系构成与五年制修订进展核算表",
  subtitle: "国家标准 325 项、行业标准 1757 项；2021—2025 年累计新发布 779 项",
  insight:
    "截至 2025 年 12 月 31 日，中国现行有效医疗器械标准共 2082 项（较 2020 年末 1758 项增长 18.43%，与国际标准一致性程度达 93%），其中国家标准 325 项（占 15.61%）、行业标准 1757 项（占 84.39%）；按功能属性分为产品标准 1171 项（56.24%）、方法标准 507 项（24.35%）、基础标准 351 项（16.86%）与管理标准 53 项（2.55%）。2021 至 2025 年累计批准发布标准 779 项，超额完成“十四五”规划 500 项制定任务，并于 2025 年 9 月全球首发 2 项脑机接口医疗器械行业标准（YY/T 1987—2025、YY/T 1996—2025）。",
  summary_kpi: {
    headline_value: "2082",
    unit: "项",
    period: "截至 2025 年末现行有效标准",
    delta_label: "国家标准 325 项、行业标准 1757 项；2021—2025 年累计新发布 779 项",
    sparkline: [1758, 1849, 1919, 1974, 2023, 2082],
  },
  template_type: "time_series",
  output_form: "matrix_table",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看注册审查指导原则工作台",
      href: "/regulation/registrations?tab=guideline",
      cluster_label: "五、知识产权与标准",
    },
  ],
  dimensions: [],
  dataset: {
    periods: ["2020", "2021", "2022", "2023", "2024", "2025"],
    period_label: "年度",
    series: [
      {
        key: "active_standards_total",
        label: "年末现行有效标准总数（项）",
        unit: "项",
        drill_href: "/regulation/registrations?tab=guideline",
        values: [1758, 1849, 1919, 1974, 2023, 2082],
        status: ["A", "A", "A", "A", "A", "A"],
      },
      {
        key: "active_national_standards",
        label: "现行国家标准（项）",
        unit: "项",
        drill_href: "/regulation/registrations?tab=guideline",
        values: [226, 235, 260, 271, 296, 325],
        status: ["A", "A", "A", "A", "A", "A"],
      },
      {
        key: "active_industry_standards",
        label: "现行行业标准（项）",
        unit: "项",
        drill_href: "/regulation/registrations?tab=guideline",
        values: [1532, 1614, 1659, 1703, 1727, 1757],
        status: ["A", "A", "A", "A", "A", "A"],
      },
      {
        key: "annual_newly_published",
        label: "当年新发布标准数（项）",
        unit: "项",
        drill_href: "/regulation/registrations?tab=guideline",
        values: [149, 181, 154, 159, 139, 146],
        status: ["A", "A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "grouped_bar",
    allowed_chart_types: ["grouped_bar", "line"],
    zero_baseline: true,
    default_show_labels: true,
  },
  artifact_payload: {
    kind: "matrix_table",
    summary_metrics: [
      { label: "2025 年末现行标准", value: "2082", unit: "项", note: "较 2020 年末增长 18.43%" },
      { label: "国家标准 / 行业标准", value: "325 / 1757", unit: "项", note: "国标 15.61% · 行标 84.39%" },
      { label: "2021—2025 累计新发", value: "779", unit: "项", note: "2025 年新发 146 项（国 66 / 行 80）" },
      { label: "国际标准一致性程度", value: "93", unit: "%", note: "2025 年首发 2 项脑机接口行标" },
    ],
    tables: [
      {
        id: "std-2020-2025-series",
        title: "表 1：现行标准存量与年度新发",
        caption:
          "数据逐年提取自国家药监局 2021—2025 年度《中国医疗器械标准管理年报》；2021—2025 年累计批准发布 181 + 154 + 159 + 139 + 146 = 779 项（同期废止整合旧标后净增 324 项）；2020 年基期未在公开正文单列新发国标与行标拆分，以“—”列示。",
        columns: [
          { key: "year", label: "年份", align: "left" },
          { key: "active_total", label: "年末现行总数（项）", align: "right" },
          { key: "active_gb", label: "国家标准（项）", align: "right" },
          { key: "active_yy", label: "行业标准（项）", align: "right" },
          { key: "newly_published", label: "当年新发布（项）", align: "right" },
          { key: "new_gb_yy", label: "新发国标 / 行标（项）", align: "right" },
          { key: "annual_note", label: "年度强推结构与关键进展官方记录", align: "left" },
        ],
        rows: [
          {
            year: "2020 年",
            active_total: "1758",
            active_gb: "226",
            active_yy: "1532",
            newly_published: "149",
            new_gb_yy: "—",
            annual_note: "“十三五”末基期；存量强制性标准 397 项（GB 92 项、YY 305 项）",
          },
          {
            year: "2021 年",
            active_total: "1849",
            active_gb: "235",
            active_yy: "1614",
            newly_published: "181",
            new_gb_yy: "35 / 146",
            annual_note: "“十四五”开局；现行国标 235 项含强制性 GB 91 项、推荐性 GB/T 144 项",
          },
          {
            year: "2022 年",
            active_total: "1919",
            active_gb: "260",
            active_yy: "1659",
            newly_published: "154",
            new_gb_yy: "40 / 114",
            annual_note: "强标优化提质；存量强标 284 项（GB 96、YY 188）、推标 1635 项",
          },
          {
            year: "2023 年",
            active_total: "1974",
            active_gb: "271",
            active_yy: "1703",
            newly_published: "159",
            new_gb_yy: "28 / 131",
            annual_note: "当年新发国标含 GB 5 / GB T 21 / GB Z 2；新发行标含 YY 33 / YY T 98",
          },
          {
            year: "2024 年",
            active_total: "2023",
            active_gb: "296",
            active_yy: "1727",
            newly_published: "139",
            new_gb_yy: "49 / 90",
            annual_note: "10 月现行总数破 2000 项；存量 GB 89 / GB T 201 / GB Z 6，YY 176 / YY T 1551",
          },
          {
            year: "2025 年",
            active_total: "2082",
            active_gb: "325",
            active_yy: "1757",
            newly_published: "146",
            new_gb_yy: "66 / 80",
            annual_note: "新发 GB 8 / GB T 57 / GB Z 1、YY 10 / YY T 70；另废止国标 3 项、行标 14 项",
          },
        ],
      },
      {
        id: "std-2025-function-split",
        title: "表 2：现行标准功能属性分布",
        caption:
          "截至 2025 年末现行有效标准与国际标准一致性程度达 93%；2025 年 9 月国家药监局以第 91 号、第 94 号公告全球首发脑机接口医疗器械行标 YY/T 1987—2025 与 YY/T 1996—2025，全年同步制修订注册审查指导原则 99 项，全国备案医疗器械临床试验机构达 1645 家。",
        columns: [
          { key: "func_type", label: "标准功能属性", align: "left" },
          { key: "stock_2025", label: "2025 年末存量（项）", align: "right" },
          { key: "stock_share", label: "占现行总数比重", align: "right" },
          { key: "new_2025", label: "2025 新发布（项）", align: "right" },
          { key: "new_share", label: "占当年新发比重", align: "right" },
          { key: "support_note", label: "审评支撑定位与 2025 年代表性进展", align: "left" },
        ],
        rows: [
          {
            func_type: "产品标准",
            stock_2025: "1171",
            stock_share: "56.24%",
            new_2025: "86",
            new_share: "58.90%",
            support_note: "规定细分产品安全与性能技术指标（如磁共振安全专用行标 YY 9706.233—2021）",
          },
          {
            func_type: "方法标准",
            stock_2025: "507",
            stock_share: "24.35%",
            new_2025: "36",
            new_share: "24.66%",
            support_note: "统一检验测试与评价基准（含植入式神经刺激感知与响应测试行标 YY/T 1996—2025）",
          },
          {
            func_type: "基础标准",
            stock_2025: "351",
            stock_share: "16.86%",
            new_2025: "20",
            new_share: "13.70%",
            support_note: "界定通用术语、符号与分类规范（含全球首发《采用脑机接口技术的医疗器械 术语》YY/T 1987—2025）",
          },
          {
            func_type: "管理标准",
            stock_2025: "53",
            stock_share: "2.55%",
            new_2025: "4",
            new_share: "2.74%",
            support_note: "规范质量管理体系、风险管理与医疗器械唯一标识（UDI）编码实施要求",
          },
          {
            func_type: "合计",
            stock_2025: "2082",
            stock_share: "100.00%",
            new_2025: "146",
            new_share: "100.00%",
            support_note: "与国际标准一致性程度达 93%；与全国医疗装备产业与应用标准化工作组（SAC/SWG26）形成上下游互补",
          },
        ],
      },
    ],
  },
  methodology: {
    definition:
      "依据国家药品监督管理局《中国医疗器械标准管理年报（2025 年度）》及 2021—2024 年度标准管理年报，统计截至各年末现行有效的医疗器械国家标准（GB、GB/T、GB/Z）与医疗器械行业标准（YY、YY/T）存量、当年批准发布数量，以及按功能属性（产品标准、方法标准、基础标准、管理标准）的四维构成。",
    formula:
      "年末现行有效标准总数 = 现行国家标准数（325 项）+ 现行行业标准数（1757 项）= 产品标准（1171 项）+ 方法标准（507 项）+ 基础标准（351 项）+ 管理标准（53 项）= 2082 项",
    methodology_breaks: [
      {
        effective_period: "2022",
        short_label: "2022 年强制性标准优化整合",
        explanation:
          "依据强制性标准精简优化工作部署，部分早期细分产品强制性行业标准废止或转化为推荐性标准，跨年对比强制性标准占比时需结合当期标准体系结构改革背景。",
        comparability: "adjusted",
      },
    ],
    prohibited_inferences: [
      "因标准制修订过程中同步伴随旧标准废止与整合替代（如 2025 年新发布 146 项，同年废止国标 3 项、行标 14 项及部分替代旧标），严禁将上年现行存量直接加上当年新发布数量推算年末存量。",
      "《中国医疗器械标准管理年报（2025 年度）》公开正文直接披露存量国标 325 项、行标 1757 项及当年新发 146 项的强推明细，未在公开正文中转写年末存量强推交叉数，引用存量强推分项时应以 2024 年末官方原图基准（强制 265 项、推荐 1752 项、指导 6 项）作披露边界说明，严禁自行估算。",
    ],
  },
  sources: [
    {
      organization: "国家药品监督管理局",
      document_title: "中国医疗器械标准管理年报（2025 年度）",
      page_or_section: "全文·医疗器械标准制修订与现行标准构成",
      source_published_at: "2026-02-24",
      source_url: NMPA_STANDARDS_2025_REPORT_URL,
    },
    {
      organization: "国家药品监督管理局",
      document_title: "2025 年度医疗器械注册工作报告",
      page_or_section: "第一部分第七节·持续健全医疗器械标准体系",
      source_published_at: "2026-02-24",
      document_id: "rep-ann-28",
      source_url: NMPA_2025_REPORT_URL,
    },
    {
      organization: "国家药品监督管理局",
      document_title: "中国医疗器械标准管理年报（2024 年度，含 2020—2024 年国标与行标序列统计）",
      page_or_section: "现行标准层级及年度发布序列",
      source_published_at: "2025-02-10",
      source_url: NMPA_STANDARDS_2024_REPORT_URL,
    },
  ],
  coverage: {
    time_span: "2020—2025 年（存量截面截至 2025-12-31）",
    geographic_scope: "全国",
    sample_scope: "国家药监局归口管理的全部现行有效医疗器械国家标准与行业标准（共 2082 项）",
  },
  related_statistic_ids: [
    "STAT-REG-2025-NMPA-OVERVIEW",
    "STAT-REG-2025-INNOV-SPECTRUM",
    "STAT-PRD-5T-MRI-SPEC",
  ],
};


// -------------------- B 组：海关进出口、外部规制与企业出海系列（8 项） --------------------

/**
 * 8. 中国医疗器械进出口总额、出口额、进口额与贸易顺差变化（2022–2025）
 */
const STAT_TRD_2025_ANNUAL_BALANCE_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_ANNUAL_BALANCE_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "中国医疗器械进出口总额、出口额、进口额与贸易顺差变化",
  summary_kpi: {
    ...STAT_TRD_2025_ANNUAL_BALANCE_V1_DRAFT.summary_kpi,
    delta_label: "同比增长 0.48%（贸易顺差 167.79 亿美元）",
  },
  visualization: {
    ...STAT_TRD_2025_ANNUAL_BALANCE_V1_DRAFT.visualization,
    metric_modes: [
      {
        key: "absolute",
        label: "贸易金额",
        title_override: "中国医疗器械进出口总额、出口额、进口额与贸易顺差变化",
        subtitle_override: "2022–2025 完整年度 · 164 项 8 位医疗器械海关税号同口径 · 单位：亿美元",
        unit: "亿美元",
      },
      {
        key: "yoy_growth",
        label: "同比增速",
        title_override: "中国医疗器械进出口总额、出口、进口及顺差年度同比增速",
        subtitle_override: "2023–2025 年度 · 相邻完整年度可比增速 · 单位：%",
        unit: "%",
      },
    ],
  },
  methodology: {
    ...STAT_TRD_2025_ANNUAL_BALANCE_V1_DRAFT.methodology,
    prohibited_inferences: [
      "海关货物贸易统计仅反映跨越中国大陆关境的实体货物报关金额，不宜直接等同于国内医疗机构终端销售额或上市企业合并报表境外营业收入。",
      "本统计按平台 164 项 8 位医疗器械海关税号全口径汇总（2025 年进出口总额 1179.68 亿美元），与中国医药保健品进出口商会窄口径统计（2025 年进出口 853.04 亿美元，其中出口 504.69 亿美元、进口 348.35 亿美元）在 3822 章诊断试剂及部分康复防护制品归并范围上存在固定口径差异，跨文献对比时须核明税号范围。",
      "美元原值先加总后折算亿美元保留 2 位小数，分项尾数存在 0.01 亿美元四舍五入正常尾差。",
    ],
  },
  related_statistic_ids: [
    "STAT-TRD-2025-PROVINCE-REGIME",
    "STAT-TRD-2025-EXPORT-CATEGORIES",
    "STAT-TRD-2025-TOP-PARTNERS",
    "STAT-TRD-2025-TRADE-BARRIERS",
  ],
};


/**
 * 9. 2025 年中国医疗器械前十大外贸省市及主要海关贸易方式结构核算表（matrix_table）
 */
const STAT_TRD_2025_PROVINCE_REGIME_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_PROVINCE_REGIME_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "2025 年中国医疗器械前十大外贸省市及主要海关贸易方式结构核算表",
  artifact_payload: {
    kind: "matrix_table",
    summary_metrics: [
      { label: "前十省市双边总额", value: "1094.91", unit: "亿美元", note: "占全国进出口总额 92.81%" },
      { label: "首位进口省市（上海）", value: "252.11", unit: "亿美元", note: "占全国进口额 49.83%" },
      { label: "首位出口省市（广东）", value: "164.81", unit: "亿美元", note: "占全国出口额 24.46%" },
      { label: "一般贸易双边总额", value: "691.41", unit: "亿美元", note: "占全国出口 72.57% · 进口 40.02%" },
    ],
    tables: [
      {
        id: "trd-2025-top10-provinces",
        title: "表 1：前十大外贸省市进出口核算",
        caption:
          "按海关境内收发货人注册地统计；贸易差额正值表示顺差、负值表示逆差（上海与北京承担全国保税分拨及跨国企业总部集中进口职能，账面呈口岸集中型逆差）。",
        columns: [
          { key: "rank", label: "排名", align: "right" },
          { key: "province", label: "省（市）", align: "left" },
          { key: "total_usd", label: "双边总额（亿美元）", align: "right" },
          { key: "export_usd", label: "出口额（亿美元）", align: "right" },
          { key: "export_share", label: "占全国出口比重", align: "right" },
          { key: "import_usd", label: "进口额（亿美元）", align: "right" },
          { key: "import_share", label: "占全国进口比重", align: "right" },
          { key: "balance_usd", label: "贸易差额（亿美元）", align: "right" },
        ],
        rows: [
          {
            rank: "1",
            province: "上海",
            total_usd: "317.82",
            export_usd: "65.71",
            export_share: "9.75%",
            import_usd: "252.11",
            import_share: "49.83%",
            balance_usd: "-186.40",
          },
          {
            rank: "2",
            province: "广东",
            total_usd: "207.23",
            export_usd: "164.81",
            export_share: "24.46%",
            import_usd: "42.43",
            import_share: "8.39%",
            balance_usd: "122.38",
          },
          {
            rank: "3",
            province: "江苏",
            total_usd: "149.70",
            export_usd: "110.78",
            export_share: "16.44%",
            import_usd: "38.93",
            import_share: "7.69%",
            balance_usd: "71.85",
          },
          {
            rank: "4",
            province: "北京",
            total_usd: "141.11",
            export_usd: "25.98",
            export_share: "3.86%",
            import_usd: "115.13",
            import_share: "22.76%",
            balance_usd: "-89.15",
          },
          {
            rank: "5",
            province: "浙江",
            total_usd: "132.59",
            export_usd: "123.63",
            export_share: "18.35%",
            import_usd: "8.96",
            import_share: "1.77%",
            balance_usd: "114.67",
          },
          {
            rank: "6",
            province: "福建",
            total_usd: "46.89",
            export_usd: "42.29",
            export_share: "6.28%",
            import_usd: "4.59",
            import_share: "0.91%",
            balance_usd: "37.70",
          },
          {
            rank: "7",
            province: "山东",
            total_usd: "43.60",
            export_usd: "37.50",
            export_share: "5.57%",
            import_usd: "6.11",
            import_share: "1.21%",
            balance_usd: "31.39",
          },
          {
            rank: "8",
            province: "安徽",
            total_usd: "20.38",
            export_usd: "15.55",
            export_share: "2.31%",
            import_usd: "4.83",
            import_share: "0.95%",
            balance_usd: "10.72",
          },
          {
            rank: "9",
            province: "湖北",
            total_usd: "18.78",
            export_usd: "14.32",
            export_share: "2.13%",
            import_usd: "4.46",
            import_share: "0.88%",
            balance_usd: "9.86",
          },
          {
            rank: "10",
            province: "天津",
            total_usd: "16.81",
            export_usd: "9.87",
            export_share: "1.47%",
            import_usd: "6.94",
            import_share: "1.37%",
            balance_usd: "2.93",
          },
        ],
      },
      {
        id: "trd-2025-top6-regimes",
        title: "表 2：主要海关贸易方式构成",
        caption:
          "占全国出口/进口比重分别以 2025 年全国医疗器械出口总额（673.74 亿美元）与进口总额（505.95 亿美元）为分母计算。",
        columns:
          STAT_TRD_2025_PROVINCE_REGIME_V1_DRAFT.artifact_payload?.kind === "matrix_table"
            ? STAT_TRD_2025_PROVINCE_REGIME_V1_DRAFT.artifact_payload.tables[1]!.columns
            : [],
        rows:
          STAT_TRD_2025_PROVINCE_REGIME_V1_DRAFT.artifact_payload?.kind === "matrix_table"
            ? STAT_TRD_2025_PROVINCE_REGIME_V1_DRAFT.artifact_payload.tables[1]!.rows
            : [],
      },
    ],
  },
};


/**
 * 10. 2025 年中国医疗器械 11 大海关品类出口规模排名与上年对照
 */
const STAT_TRD_2025_EXPORT_CATEGORIES_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_EXPORT_CATEGORIES_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "2025 年中国医疗器械 11 大海关品类出口规模排名与上年对照",
  insight:
    "2025 年中国医疗器械出口结构加快向高技术诊疗装备与高值耗材升级：传统大类感染防护与医院配套（175.07 亿美元）及康复医疗装备（147.04 亿美元）小幅回调，而治疗装备（31.86 亿美元，同比增长 17.31%）、植介入器械（16.34 亿美元，同比增长 11.72%）、专科医疗器械（17.88 亿美元，同比增长 11.06%）、医用耗材及无源器械（78.18 亿美元，同比增长 9.72%）、IVD（85.23 亿美元，同比增长 8.21%）及医用诊断装备（81.02 亿美元，同比增长 7.62%）保持较快增长。",
  summary_kpi: {
    ...STAT_TRD_2025_EXPORT_CATEGORIES_V1_DRAFT.summary_kpi,
    delta_label: "治疗装备同比增长 17.31% · 植介入器械同比增长 11.72%",
  },
};


/**
 * 11. 2025 年中国医疗器械前 12 大贸易伙伴出口额与进口额双向对照
 */
const STAT_TRD_2025_TOP_PARTNERS_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_TOP_PARTNERS_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "2025 年中国医疗器械前 12 大贸易伙伴出口额与进口额双向对照",
  insight:
    "2025 年美国（双边 249.37 亿美元）、德国（115.39 亿美元）与日本（76.55 亿美元）位列中国医疗器械前三大贸易伙伴；出口端新兴市场拓展成效明显，对美出口占比由 2022 年的 24.71% 降至 21.39%，全行业出口 CR3 回落至 31.92%；进口端爱尔兰（41.59 亿美元）、瑞士（41.39 亿美元）与墨西哥（26.45 亿美元）呈净输入特征，反映跨国药械企业全球生产基地分布。",
  methodology: {
    ...STAT_TRD_2025_TOP_PARTNERS_V1_DRAFT.methodology,
    definition:
      "按海关出口最终目的国（地区）与进口原产国（地区）汇总 2025 全年 164 项 8 位医疗器械海关税号双边贸易额（剔除“中华人民共和国”原产国复进口技术统计项），选取双边贸易总额排名前 12 位的贸易伙伴列示出口与进口双向规模；迷你趋势序列为 2022—2025 年全行业出口前三大伙伴集中度（CR3）年度变化序列。",
  },
};


/**
 * 12. 2025 年中国医疗器械主要海关品类进口伙伴集中度（CR3）排名
 */
const STAT_TRD_2025_IMPORT_CR3_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_IMPORT_CR3_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "2025 年中国医疗器械主要海关品类进口伙伴集中度（CR3）排名",
};


/**
 * 13. 中国磁共振成像装置成套整机与专用零件年度进口金额对比（2022–2025 完整年度锁版）
 */
const STAT_TRD_2025_MRI_PARTS_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_MRI_PARTS_V1_DRAFT,
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  title: "中国磁共振成像装置成套整机与专用零件年度进口金额对比",
};


/**
 * 14. [新增 3] 2025 年中外医疗器械主要关税调整、政府采购与法规准入措施对照表（matrix_table）
 */
const STAT_TRD_2025_TRADE_BARRIERS_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-TRADE-BARRIERS",
  slug: "medtech-2025-tariffs-procurement-and-regulatory-measures",
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  indicator_refs: { v3_seqs: ["38", "23"], v12_codes: ["TRD-010", "POL-116", "POL-121"] },
  entity_refs: { regions: ["CN", "US", "EU"] },
  topic_tags: ["trade", "policies", "regulation"],
  title: "2025 年中外医疗器械主要关税调整、政府采购与法规准入措施对照表",
  subtitle:
    "覆盖中美关税调整、欧盟 500 万欧元公采限制、我国 4500 万元对等采购措施、欧盟 IVDR 过渡期与出口销售证明双轨新规",
  insight:
    "2025 年全球医疗器械跨境关税、政府采购与市场准入法规密集调整：中美双边经 5 月日内瓦会谈及税委会 2025 年第 7 号、第 8 号、第 10 号公告保留 10% 基准加征并继续暂停 24% 对等税率一年（美方对医用注射器 100%、医用手套 50% 等 301 条款专项关税仍维持执行）；欧盟自 2025 年 6 月 30 日起施行 (EU) 2025/1197 执行条例，在不含增值税预算 500 万欧元及以上的医疗器械公共采购中排除中国企业投标并设 50% 中国原产上限；我国财政部自 7 月 6 日起施行财库〔2025〕19 号对预算 4500 万元人民币以上的政府采购项目实施对等限制并豁免在华欧资境内生产产品；同期欧盟 (EU) 2024/1860 分档延长体外诊断遗留器械过渡期，国家药监局发布 2025 年第 126 号公告确立已注册与未注册出口产品双轨销售证明制度。",
  summary_kpi: {
    headline_value: "5",
    unit: "项核心规制",
    period: "2025 年中外医疗器械贸易与准入政策",
    delta_label: "欧盟公采门槛 500 万欧元 · 我国对等政采门槛 4500 万元",
  },
  template_type: "grouped_comparison",
  output_form: "matrix_table",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看 2025 年贸易伙伴与进出口明细",
      href: "/trade?period=2025",
      cluster_label: "六、进出口贸易",
    },
  ],
  dimensions: [],
  dataset: {
    periods: [
      "中美双边关税调整序列",
      "欧盟 IPI 医疗器械公采执行条例",
      "中国政府采购对等限制措施",
      "欧盟 IVDR 过渡期与断供通报条例",
      "中国医疗器械出口销售证明双轨新规",
    ],
    period_label: "规制措施",
    series: [
      {
        key: "core_ratio_or_cap_pct",
        label: "保留基准加征税率或原产货值比例上限（%）",
        unit: "%",
        drill_href: "/trade?period=2025",
        values: [10, 50, 50, null, null],
        status: ["A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "horizontal_bar",
    allowed_chart_types: ["horizontal_bar", "bar"],
    zero_baseline: true,
    default_show_labels: true,
  },
  artifact_payload: {
    kind: "matrix_table",
    summary_metrics: [
      { label: "核心贸易与准入规制", value: "5", unit: "项", note: "关税、公采与准入法规" },
      { label: "中美保留基准加征", value: "10", unit: "%", note: "24% 对等税率自 11 月续停一年" },
      { label: "欧盟 IPI 公采门槛", value: "500", unit: "万欧元", note: "中国原产货值上限 50%" },
      { label: "我国对等政采门槛", value: "4500", unit: "万元", note: "豁免在华欧资境内生产产品" },
    ],
    tables: [
      {
        id: "trd-2025-barriers-matrix",
        title: "表 1：2025 年中外医疗器械主要关税调整、政府采购与法规准入措施对照",
        caption:
          "全部文号、生效日期、预算阈值及豁免条款均逐条核对自美国联邦公报、中国国务院关税税则委员会、欧盟官方公报（EUR-Lex）、中国财政部法规库及国家药品监督管理局正式公告原文。",
        columns: [
          { key: "measure", label: "措施名称与规制性质", align: "left" },
          { key: "authority_doc", label: "发布机关与正式文号", align: "left" },
          { key: "timeline", label: "发布与生效节点", align: "left" },
          { key: "threshold_scope", label: "金额阈值与适用范围", align: "left" },
          { key: "exemption_support", label: "豁免、过渡期与支持条款", align: "left" },
        ],
        rows: [
          {
            measure: "中美 2025 年关税调整序列（美 301 专项及对等关税与中方反制降税安排）",
            authority_doc:
              "美国贸易代表办公室、白宫（89 FR 76581、EO 14257）；中国国务院关税税则委员会（税委会公告 2025 年第 4、5、6、7、8、10 号）",
            timeline:
              "美 301 注射器 100% 自 2024-09-27 生效、医用手套 50% 自 2025/2026 分步生效；2025-04 对等税率一度升至 125%；第 7 号自 2025-05-14 起调为 10% 并暂停 24%；第 8 号（2025-08-12）与第 10 号（2025-11-10 起）续停 24% 一年",
            threshold_scope:
              "美方对华注射器及针头加征 100% 301 关税、医用口罩与外科手套加征 25%—50%，叠加对监护、彩超、麻醉、IVD 等 25% 301 关税及 10% 基准对等关税；中方对原产美国的进口医疗设备、耗材及试剂保留 10% 反制加征税率",
            exemption_support:
              "美方豁免肠内营养注射器至 2026-01-01；中方保留市场化采购排除机制，并自 2025-11-10 起在一年内继续暂停实施 24% 对美加征关税税率",
            _drill_href: "/trade?period=2025",
          },
          {
            measure: "欧盟《国际采购工具（IPI）》首案执行条例（限制中企参与欧盟大型医疗器械公采）",
            authority_doc:
              "欧盟委员会（Commission Implementing Regulation (EU) 2025/1197）",
            timeline:
              "2025-06-19 通过，2025-06-20 刊登《欧盟官方公报》，2025-06-30 正式生效（有效期 5 年）",
            threshold_scope:
              "适用于欧盟成员国不含增值税估算合同价值 500 万欧元及以上、CPV 编码 33100000-1 至 33199000-1 项下全部医疗器械公共采购：排除中国经济运营商投标，且中标合同中中国原产医疗器械价值占比不得超过 50%",
            exemption_support:
              "不含增值税预算低于 500 万欧元的采购标的不受限制；非中国投标人仍可配置不超过合同总额 50% 的中国原产器械；无替代供应来源或紧急公共卫生需求情形可依 (EU) 2022/1031 第 7 条申请豁免",
            _drill_href: "/trade?period=2025",
          },
          {
            measure: "中国政府采购对等措施（限制欧盟企业及自欧盟进口医疗器械参与大额政采）",
            authority_doc:
              "中华人民共和国财政部（财库〔2025〕19 号）",
            timeline:
              "2025-07-03 颁布，2025-07-06 正式施行",
            threshold_scope:
              "采购预算金额 4500 万元人民币以上的医疗器械政府采购项目确需采购进口产品的：排除欧盟企业（不包括在华欧资企业）参与；非欧盟企业（及在华欧资企业）提供的自欧盟进口医疗器械金额占比不得超过项目合同总金额的 50%",
            exemption_support:
              "明确豁免在华欧资企业参与投标资格，且其在华境内生产获证产品不受 50% 比例限制；仅自欧盟进口医疗器械能够满足采购需求的项目不适用；2025-07-06 前已发中标或成交结果公告的项目不追溯",
            _drill_href: "/trade?period=2025",
          },
          {
            measure: "欧盟 IVDR 与 MDR 修订条例（延长体外诊断过渡期并实施断供提前通报）",
            authority_doc:
              "欧洲议会与欧盟理事会（Regulation (EU) 2024/1860）",
            timeline:
              "2024-07-09 生效；第 10a 条断供提前 6 个月通报义务自 2025-01-10 强制实施；高风险 Class D 遗留器械质量管理体系与正式申请截止节点为 2025-05-26",
            threshold_scope:
              "按风险分档延长 IVDD 遗留器械过渡期：持证器械及 Class D 延至 2027-12-31、Class C 延至 2028-12-31、Class B 及无菌 Class A 延至 2029-12-31；EUDAMED 数据库改为单模块验证公告后 6 个月分步强制",
            exemption_support:
              "为国产体外诊断出海企业提供 2.5 至 4.5 年合规缓冲期；适用条件为无重大设计变更、最迟于 2025-05-26 建立符合 IVDR 的质量管理体系，并分别于 2025、2026、2027 年 5 月 26 日前提交对应等级正式审评申请",
          },
          {
            measure: "中国《医疗器械出口销售证明管理规定》新规（创设已注册与未注册双轨出口证明）",
            authority_doc:
              "国家药品监督管理局（国家药监局公告 2025 年第 126 号）",
            timeline:
              "2025-12-24 成文，2025-12-25 发布，2026-05-01 起施行（同时废止 2015 年第 18 号通告）",
            threshold_scope:
              "覆盖中国境内医疗器械注册人、备案人及生产企业，设立两类证明：《证明（I）》面向境内已取得注册证或备案产品；《证明（II）》面向境内按医疗器械管理但未在中国境内注册或备案的拟出口产品（含未注册规格型号）",
            exemption_support:
              "解除“须先境内注册方可开具出口证明”限制：未境内注册的定制出口产品只要生产企业具备对应子目录或一级类别生产范围且符合医疗器械生产质量管理规范，即可申办《证明（II）》（省级办结时限证明 I 为 10 个工作日、证明 II 为 20 个工作日）",
            _drill_href: "/regulation/registrations",
          },
        ],
      },
    ],
  },
  methodology: {
    definition:
      "系统梳理 2025 年直接影响中国医疗器械跨境货物进出口、海外公共采购投标及产品法规注册准入的 5 项中外核心官方政策法规，统一提取法定发布机关、正式文号、生效时间节点、量化金额或税率阈值以及豁免与支持条款。",
    methodology_breaks: [],
    prohibited_inferences: [
      "政府采购准入限制（如欧盟 500 万欧元 IPI 门槛与我国 4500 万元财库〔2025〕19 号门槛）仅适用于达到法定预算阈值的公立或政府采购招标项目，不等同于禁止相关产品通过私立医疗机构、商业分销或预算阈值以下标段开展正常进出口贸易。",
      "关税税率调整存在在途货物宽限期、301 专项税率叠加及特定品目排除清单差异，具体单个 8 位海关税号的实际综合税负须按报关时点适用税则逐项核定。",
    ],
  },
  sources: [
    {
      organization: "中国国务院关税税则委员会 / 美国贸易代表办公室",
      document_title: "税委会公告 2025 年第 7 号、第 8 号、第 10 号及美国联邦公报 89 FR 76581",
      page_or_section: "对美加征关税调整公告与 301 条款医疗耗材税率表",
      source_published_at: "2025-11-05",
      source_url: "http://m.mof.gov.cn/zcfb/202511/t20251105_3975756.htm",
    },
    {
      organization: "欧盟委员会（European Commission）",
      document_title: "Commission Implementing Regulation (EU) 2025/1197 (OJ L, 2025/1197)",
      page_or_section: "Article 1 & Article 2（500 万欧元阈值与 50% 原产上限）",
      source_published_at: "2025-06-20",
      source_url: "https://eur-lex.europa.eu/eli/reg_impl/2025/1197/oj/eng",
    },
    {
      organization: "中华人民共和国财政部",
      document_title: "《财政部关于在政府采购活动中对自欧盟进口的医疗器械采取相关措施的通知》（财库〔2025〕19 号）",
      page_or_section: "正文第 1—4 条（4500 万元阈值与在华欧资豁免条款）",
      source_published_at: "2025-07-03",
      source_url: "http://fgk.mof.gov.cn/ui/src/views/law_html/1942489141434429441.html",
    },
    {
      organization: "欧洲议会与欧盟理事会",
      document_title: "Regulation (EU) 2024/1860 amending Regulations (EU) 2017/745 and (EU) 2017/746",
      page_or_section: "Article 1 (10a) & Article 2（IVDR 过渡期分档延期）",
      source_published_at: "2024-07-09",
      source_url: "https://eur-lex.europa.eu/eli/reg/2024/1860/oj/eng",
    },
    {
      organization: "国家药品监督管理局",
      document_title: "《国家药监局关于发布医疗器械出口销售证明管理规定的公告》（2025 年第 126 号）",
      page_or_section: "全文·出口销售证明（I）与（II）双轨管理制度",
      source_published_at: "2025-12-25",
      source_url: "https://www.nmpa.gov.cn/xxgk/fgwj/xzhgfxwj/20251225100838171.html",
    },
  ],
  coverage: {
    time_span: "2024 年 9 月—2026 年 5 月（核心生效与实施窗口为 2025 全年）",
    geographic_scope: "中国、美国、欧盟",
    sample_scope: "2025 年度影响医疗器械进出口关税、大型公共采购及产品注册出口证明的 5 项标志性官方规制",
  },
  related_statistic_ids: [
    "STAT-TRD-2025-TOP-PARTNERS",
    "STAT-TRD-2025-LEADING-FIRMS-OVERSEAS",
    "STAT-TRD-2025-ANNUAL-BALANCE",
  ],
};


/**
 * 15. [新增 4] 2025 年中国代表性上市医疗器械企业境外业务收入与海外研产布局核算表（matrix_table）
 */
const STAT_TRD_2025_LEADING_FIRMS_OVERSEAS_V2_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-LEADING-FIRMS-OVERSEAS",
  slug: "china-2025-leading-listed-medtech-overseas-revenue-and-layout",
  version: "2026.12.2",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V2,
  indicator_refs: { v3_seqs: ["16", "14", "38"], v12_codes: ["ENT-072", "ENT-086", "TRD-002"] },
  entity_refs: {
    enterprises: ["mindray", "united-imaging", "microport", "snibe", "yuwell", "sonoscape", "mgi"],
    regions: ["CN"],
  },
  topic_tags: ["trade", "enterprises", "markets"],
  title: "2025 年中国代表性上市医疗器械企业境外业务收入与海外研产布局核算表",
  subtitle: "代表性龙头迈瑞医疗 2025 年境外收入占比（176.50 亿元）；联影医疗海外收入同比增长 51.39%",
  insight:
    "依据 7 家代表性中国上市医疗器械企业经审计的 2025 年年度报告核算，头部企业境外业务收入增速普遍快于国内业务，国际化经营由单一产品出口转向海外本地研发、本地生产与直属维保服务：迈瑞医疗 2025 年境外收入达 176.50 亿元（同比增长 7.40%），占总营收比重达 53.03%，已在 11 个国家启动本地化生产；微创医疗非中国外部客户收入折合人民币 41.22 亿元（5.86 亿美元，同比增长 15.22%），占总营收 53.05%；联影医疗海外业务总收入 34.31 亿元（占比 24.86%），同比增长 51.39%；新产业、鱼跃医疗、开立医疗境外收入分别同比增长 19.13%、29.86% 与 17.46%，华大智造海外主营收入 8.61 亿元（占比 30.99%）并达成 1.20 亿美元海外技术授权合作。",
  summary_kpi: {
    headline_value: "53.03",
    unit: "%",
    period: "2025 年迈瑞医疗境外收入占比",
    delta_label: "迈瑞境外收入 176.50 亿元；联影海外收入同比增长 51.39%",
  },
  template_type: "multi_entity_benchmark",
  output_form: "matrix_table",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看全球百强及中国上市企业名录",
      href: "/statistics/STAT-ENT-BENCHMARK-POOL",
      cluster_label: "三、企业与机构",
    },
    {
      label: "查看 2025 年海关出口品类明细",
      href: "/trade?period=2025",
      cluster_label: "六、进出口贸易",
    },
  ],
  dimensions: [],
  dataset: {
    periods: [
      "迈瑞医疗（300760.SZ）",
      "微创医疗（00853.HK）",
      "联影医疗（688271.SH）",
      "新产业（300832.SZ）",
      "鱼跃医疗（002223.SZ）",
      "开立医疗（300633.SZ）",
      "华大智造（688114.SH）",
    ],
    period_label: "上市企业",
    denominators: {
      label: "2025 营业总收入",
      unit: "亿元",
      values: [332.82, 77.7, 138.0, 45.77, 79.55, 23.09, 27.8],
    },
    series: [
      {
        key: "overseas_revenue_rmb_100m",
        label: "2025 境外/国际收入（亿元）",
        unit: "亿元",
        values: [176.5, 41.22, 34.31, 20.09, 12.32, 11.4, 8.61],
        status: ["A", "A", "A", "A", "A", "A", "A"],
      },
      {
        key: "overseas_share_pct",
        label: "占总营收比重（%）",
        unit: "%",
        values: [53.03, 53.05, 24.86, 43.89, 15.49, 49.36, 30.99],
        status: ["A", "A", "A", "A", "A", "A", "A"],
      },
      {
        key: "overseas_yoy_pct",
        label: "境外收入同比增速（%）",
        unit: "%",
        values: [7.4, 15.22, 51.39, 19.13, 29.86, 17.46, -5.67],
        status: ["A", "A", "A", "A", "A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "grouped_bar",
    allowed_chart_types: ["grouped_bar", "horizontal_bar"],
    zero_baseline: true,
    default_show_labels: true,
  },
  artifact_payload: {
    kind: "matrix_table",
    summary_metrics: [
      { label: "迈瑞医疗境外收入", value: "176.50", unit: "亿元", note: "占总营收 53.03% · 增长 7.40%" },
      { label: "微创医疗海外收入", value: "41.22", unit: "亿元", note: "原币 5.86 亿美元 · 占 53.05%" },
      { label: "联影医疗海外收入", value: "34.31", unit: "亿元", note: "占总营收 24.86% · 增长 51.39%" },
      { label: "新产业国外收入", value: "20.09", unit: "亿元", note: "占总营收 43.89% · 增长 19.13%" },
    ],
    tables: [
      {
        id: "firms-2025-overseas-revenue",
        title: "表 1：代表企业境外收入核算",
        caption:
          "全部财务数值提取自各公司经审计的 2025 年年度报告；微创医疗（00853.HK）原币报表以千美元列示（总收入 1105381 千美元、非中国外部客户收入 586433 千美元），表中人民币金额按 2025 年末即期汇率 7.0288 折算（其控股 A 股子公司心脉医疗 688016.SH 国外收入 2.57 亿元、同比增长 56.53%）；联影医疗与新产业同步在口径列注明全部营业收入分地区口径与主营业务分地区口径。",
        columns: [
          { key: "firm", label: "企业简称（证券代码）", align: "left" },
          { key: "total_rev", label: "2025 营业总收入（亿元）", align: "right" },
          { key: "total_yoy", label: "总营收同比", align: "right" },
          { key: "overseas_rev", label: "2025 境外收入（亿元）", align: "right" },
          { key: "overseas_share", label: "占总营收比重", align: "right" },
          { key: "overseas_yoy", label: "境外同比增速", align: "right" },
        ],
        rows: [
          {
            firm: "迈瑞医疗（300760.SZ）",
            total_rev: "332.82",
            total_yoy: "-9.38%",
            overseas_rev: "176.50",
            overseas_share: "53.03%",
            overseas_yoy: "7.40%",
          },
          {
            firm: "微创医疗（00853.HK）",
            total_rev: "77.70",
            total_yoy: "7.20%",
            overseas_rev: "41.22",
            overseas_share: "53.05%",
            overseas_yoy: "15.22%",
          },
          {
            firm: "联影医疗（688271.SH）",
            total_rev: "138.00",
            total_yoy: "33.98%",
            overseas_rev: "34.31",
            overseas_share: "24.86%",
            overseas_yoy: "51.39%",
          },
          {
            firm: "新产业（300832.SZ）",
            total_rev: "45.77",
            total_yoy: "0.91%",
            overseas_rev: "20.09",
            overseas_share: "43.89%",
            overseas_yoy: "19.13%",
          },
          {
            firm: "鱼跃医疗（002223.SZ）",
            total_rev: "79.55",
            total_yoy: "5.14%",
            overseas_rev: "12.32",
            overseas_share: "15.49%",
            overseas_yoy: "29.86%",
          },
          {
            firm: "开立医疗（300633.SZ）",
            total_rev: "23.09",
            total_yoy: "14.65%",
            overseas_rev: "11.40",
            overseas_share: "49.36%",
            overseas_yoy: "17.46%",
          },
          {
            firm: "华大智造（688114.SH）",
            total_rev: "27.80",
            total_yoy: "-7.73%",
            overseas_rev: "8.61",
            overseas_share: "30.99%",
            overseas_yoy: "-5.67%",
          },
        ],
      },
      {
        id: "firms-2025-overseas-layout",
        title: "表 2：海外研发与本地化生产",
        caption:
          "根据各公司 2025 年年度报告“公司概况”“经营情况讨论与分析”及合并报表附注核验整理；联影医疗主营分地区口径境外收入为 33.93 亿元（占主营 25.79%，增长 52.81%），新产业海外主营口径收入为 20.07 亿元（增长 19.16%，海外仪器毛利率 39.98%）。",
        columns: [
          { key: "firm", label: "企业简称（证券代码）", align: "left" },
          { key: "domain", label: "核心业务领域", align: "left" },
          { key: "overseas_rd", label: "海外研发中心布局", align: "left" },
          { key: "overseas_mfg", label: "海外生产基地与本地化运营实证", align: "left" },
        ],
        rows: [
          {
            firm: "迈瑞医疗（300760.SZ）",
            domain: "生命信息与支持、体外诊断、医学影像",
            overseas_rd:
              "5 个海外研发中心（美国硅谷、新泽西、明尼苏达、芬兰图尔库海肽生物、德国霍尔茨海姆德赛诊断），全球共 12 个研发中心",
            overseas_mfg:
              "在超 40 个国家和地区设 64 家境外子公司（外籍本地员工占比超 90%）；全球 14 国规划本地化生产，截至 2025 年末已在 11 国启动投产，德国欧洲区域物流仓储中心于 2025 年投运，欧洲收入增长 17%",
          },
          {
            firm: "微创医疗（00853.HK）",
            domain: "心血管、骨科、心律管理、神经介入与手术机器人",
            overseas_rd:
              "依托美国尔湾与孟菲斯、法国巴黎克拉马尔、意大利米兰萨卢贾、德国亚琛、英国牛津等 9 大海外核心研发与工程节点",
            overseas_mfg:
              "在美国孟菲斯（骨科）、法国克拉马尔与意大利萨卢贾（心律管理）、多米尼加圣多明哥及哥斯达黎加圣何塞（介入器械）建有海外生产基地；2025 年在 53 个海外市场获 407 项首次注册证，旗下微创机器人海外收入 0.56 亿美元（增长 286.60%）",
          },
          {
            firm: "联影医疗（688271.SH）",
            domain: "高端医学影像（MR/CT/PET-CT/XR）与放射治疗装备",
            overseas_rd:
              "在美国（含休斯敦未来实验室及北美多中心研发团队）、荷兰鹿特丹、阿联酋迪拜、新加坡等地设立区域总部与研发中心",
            overseas_mfg:
              "建有美国休斯敦海外生产基地（与上海、常州、武汉构成全球四大产能基地）；设 30 家境外子公司及办事处、12 国区域服务中心与 44 个海外服务驻点，产品进驻全球 100 多个国家和地区（美国累计装机逾 640 台套）",
          },
          {
            firm: "新产业（300832.SZ）",
            domain: "全自动化学发光免疫分析仪器及配套试剂",
            overseas_rd:
              "研发集中于深圳总部，依托全球临床专家网络开展海外多中心评估与本地法规注册",
            overseas_mfg:
              "采取深圳研发制造基地全球集中供应与海外区域化运营协同模式，产品销往 163 个国家和地区；2025 年新设韩国、孟加拉全资子公司及菲律宾分公司，在 16 个重点国家或地区建有本地化分支机构",
          },
          {
            firm: "鱼跃医疗（002223.SZ）",
            domain: "呼吸制氧、连续血糖监测（CGM）、家用检测与急救器械",
            overseas_rd:
              "设德国罗特维尔海外研发中心（全球共 7 个研发中心），开展自动体外除颤器（AED）与心脏急救技术研发",
            overseas_mfg:
              "依托拥有 50 余年急救制造积淀的德国控股孙公司普美康（Metrax / Primedic）生产基地拓展全球急救市场；设泰国全资子公司并战略参股美国制氧机企业 Inogen，连续血糖监测产品 Anytime 4/5 获欧盟 CE 认证上市",
          },
          {
            firm: "开立医疗（300633.SZ）",
            domain: "医用超声诊断设备与软式、硬式内窥镜",
            overseas_rd:
              "4 个海外研发中心（美国硅谷圣何塞、美国西雅图贝尔维尤、日本东京、德国图特林根内镜与微创外科中心），全球共 7 个研发中心",
            overseas_mfg:
              "制造基地位于深圳、上海、东莞；境外在美、德、荷、法、意、日、新、印、巴、墨等国设有 23 家合并报表全资子公司，2025 年国外业务毛利率达 59.81%",
          },
          {
            firm: "华大智造（688114.SH）",
            domain: "基因测序仪、实验室自动化与多组学设备试剂",
            overseas_rd:
              "全球布局 9 个研发中心与 13 个客户体验中心（含德国柏林、新加坡等海外体验与技术支持中心）",
            overseas_mfg:
              "全球 7 大生产基地中包含欧洲拉脱维亚基地（实现主流测序仪及试剂本地化量产并通过 ISO13485 认证）及美国试剂产线；2025 年 10 月以 1.20 亿美元授权费加销售分成将 CoolMPS 测序技术授权瑞士企业 Swiss Rockets",
          },
        ],
      },
    ],
  },
  methodology: {
    definition:
      "选取覆盖综合医疗设备、高端医学影像、心血管与手术机器人高值耗材、体外诊断化学发光、家用康复急救、超声内镜及基因测序仪 7 大细分领域的中国代表性上市医疗器械企业，逐一依据上海证券交易所、深圳证券交易所及香港联合交易所披露的 2025 年经审计年度报告提取营业总收入、分地区境外（国际/国外/外销）营业收入、海外研发中心及海外生产基地实证。",
    formula: "境外收入占总营收比重 = 2025 年度分地区境外（国际/国外/外销）营业收入 ÷ 2025 年度营业总收入 × 100%",
    denominator_note:
      "联影医疗（688271.SH）与新产业（300832.SZ）主表采用全部营业收入分地区口径（与营业总收入分母严格一致），并在表注中同步列示财务附注主营业务分地区口径。",
    methodology_breaks: [],
    prohibited_inferences: [
      "上市公司合并报表“境外营业收入”包含企业境外生产基地本地制造销售、海外并购子公司营收、技术授权及售后维保服务收入，与海关总署按货物跨越中国大陆关境统计的 FOB 出口报关金额属于不同统计体系，严禁将企业境外收入直接除以全国海关出口额推算出口份额。",
      "微创医疗（00853.HK）法定合并报表以千美元计价（2025 年外部客户总收入 1105381 千美元、非中国收入 586433 千美元），表中人民币金额按 2025 年 12 月 31 日人民币兑美元即期汇率 7.0288 统一折算仅供规模对照，其同比增速（15.22%）按原币报表口径计算。",
    ],
  },
  sources: [
    {
      organization: "深圳迈瑞生物医疗电子股份有限公司",
      document_title: "2025 年年度报告（300760.SZ）",
      page_or_section: "营业收入构成—分地区（境外）及全球研发与本地化生产章节",
      source_published_at: "2026-03-31",
      source_url:
        "http://money.finance.sina.com.cn/corp/view/vCB_AllBulletinDetail.php?stockid=300760&id=12044611",
    },
    {
      organization: "上海联影医疗科技股份有限公司",
      document_title: "2025 年年度报告（688271.SH）",
      page_or_section: "第三节管理层讨论与分析·海外业务收入及主营业务分地区情况表",
      source_published_at: "2026-04-29",
      source_url:
        "https://money.finance.sina.com.cn/corp/view/vCB_AllBulletinDetail.php?stockid=688271&id=12249293",
    },
    {
      organization: "微创医疗科学有限公司",
      document_title: "2025 年度报告（00853.HK）",
      page_or_section: "第 6 页公司概况及财务报表附注 3(b)(iii) 地区资料",
      source_published_at: "2026-05-08",
      source_url:
        "https://www.microport.com.cn/upload/file/20260508/898c15c1fb655a362500c71ed6e89051.pdf",
    },
    {
      organization: "深圳市新产业生物医学工程股份有限公司",
      document_title: "2025 年年度报告（300832.SZ，公告编号 2026-029）",
      page_or_section: "营业收入构成—分地区（国外）及海外子公司布局",
      source_published_at: "2026-04-28",
      source_url: "https://static.cninfo.com.cn/finalpage/2026-04-28/1225208419.PDF",
    },
    {
      organization: "江苏鱼跃医疗设备股份有限公司 / 深圳开立生物医疗科技股份有限公司 / 深圳华大智造科技股份有限公司",
      document_title: "鱼跃医疗（002223.SZ）、开立医疗（300633.SZ）、华大智造（688114.SH）2025 年年度报告",
      page_or_section: "分地区营业收入附注及境外研发制造子公司披露章节",
      source_published_at: "2026-04-25",
      source_url:
        "https://money.finance.sina.com.cn/corp/view/vCB_AllBulletinDetail.php?stockid=300633&id=12101109",
    },
  ],
  coverage: {
    time_span: "2025 会计年度（经审计完整年报）",
    geographic_scope: "各样本上市公司全球合并报表范围",
    sample_scope: "7 家中国代表性 A 股及港股上市医疗器械企业（附微创控股子公司心脉医疗及微创机器人披露参照）",
  },
  related_statistic_ids: [
    "STAT-ENT-BENCHMARK-POOL",
    "STAT-ENT-UIH-RD-RATIO",
    "STAT-TRD-2025-TRADE-BARRIERS",
    "STAT-TRD-2025-EXPORT-CATEGORIES",
  ],
};



export const V2_2025_FLAGSHIP_HISTORICAL_V2_STATISTICS: readonly Statistic[] = [
  buildStatisticRecord(STAT_REG_2025_NMPA_OVERVIEW_V2_DRAFT),
  buildStatisticRecord(STAT_REG_2025_DOMESTIC_IMPORT_V2_DRAFT),
  buildStatisticRecord(STAT_REG_2025_CATEGORY_MATRIX_V2_DRAFT),
  buildStatisticRecord(STAT_REG_2025_SPECIAL_CHANNELS_V2_DRAFT),
  buildStatisticRecord(STAT_REG_2025_PROVINCIAL_CLASS2_V2_DRAFT),
  buildStatisticRecord(STAT_REG_2025_INNOV_SPECTRUM_V2_DRAFT),
  buildStatisticRecord(STAT_REG_2025_STANDARDS_SYSTEM_V2_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_ANNUAL_BALANCE_V2_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_PROVINCE_REGIME_V2_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_EXPORT_CATEGORIES_V2_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_TOP_PARTNERS_V2_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_IMPORT_CR3_V2_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_MRI_PARTS_V2_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_TRADE_BARRIERS_V2_DRAFT),
  buildStatisticRecord(STAT_TRD_2025_LEADING_FIRMS_OVERSEAS_V2_DRAFT),
];

// ==================== 现行活跃版：2026.12.3 旗舰统计成果（15 项短标题无副标无表注版） ====================

function clearMatrixTableCaptions(
  payload: Statistic["artifact_payload"],
  titleOverrides?: Record<number, string>,
): Statistic["artifact_payload"] {
  if (!payload || payload.kind !== "matrix_table") return payload;
  return {
    ...payload,
    tables: payload.tables.map((tbl, idx) => ({
      ...tbl,
      title: titleOverrides?.[idx] ?? tbl.title,
      caption: "",
    })),
  };
}

// -------------------- A 组：《2025医疗器械注册报告》7 项（@2026.12.3） --------------------

const STAT_REG_2025_NMPA_OVERVIEW_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_NMPA_OVERVIEW_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "国家药监局注册批准量及事项构成",
  subtitle: "",
  visualization: {
    ...STAT_REG_2025_NMPA_OVERVIEW_V2_DRAFT.visualization,
    metric_modes: [
      {
        key: "absolute",
        label: "批准项数",
        title_override: "国家药监局注册批准量及事项构成",
        subtitle_override: "",
        unit: "项",
      },
      {
        key: "yoy_growth",
        label: "同比增速",
        title_override: "国家药监局注册批准量同比增速",
        subtitle_override: "",
        unit: "%",
      },
    ],
  },
};

export const STAT_REG_2025_NMPA_OVERVIEW: Statistic = buildStatisticRecord(
  STAT_REG_2025_NMPA_OVERVIEW_DRAFT,
);

const STAT_REG_2025_DOMESTIC_IMPORT_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_DOMESTIC_IMPORT_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "境内三类与进口首次注册量对比",
  subtitle: "",
  visualization: {
    ...STAT_REG_2025_DOMESTIC_IMPORT_V2_DRAFT.visualization,
    metric_modes: [
      {
        key: "absolute",
        label: "批准项数",
        title_override: "境内三类与进口首次注册量对比",
        subtitle_override: "",
        unit: "项",
      },
      {
        key: "share_pct",
        label: "首次注册占比",
        title_override: "境内三类与进口首次注册占比",
        subtitle_override: "",
        unit: "%",
      },
    ],
  },
};

export const STAT_REG_2025_DOMESTIC_IMPORT: Statistic = buildStatisticRecord(
  STAT_REG_2025_DOMESTIC_IMPORT_DRAFT,
);

const STAT_REG_2025_CATEGORY_MATRIX_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_CATEGORY_MATRIX_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "分管理类别与体外诊断注册结构",
  subtitle: "",
  artifact_payload: clearMatrixTableCaptions(STAT_REG_2025_CATEGORY_MATRIX_V2_DRAFT.artifact_payload),
};

export const STAT_REG_2025_CATEGORY_MATRIX: Statistic = buildStatisticRecord(
  STAT_REG_2025_CATEGORY_MATRIX_DRAFT,
);

const STAT_REG_2025_SPECIAL_CHANNELS_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_SPECIAL_CHANNELS_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "创新与优先审批器械年度获批数",
  subtitle: "",
};

export const STAT_REG_2025_SPECIAL_CHANNELS: Statistic = buildStatisticRecord(
  STAT_REG_2025_SPECIAL_CHANNELS_DRAFT,
);

const STAT_REG_2025_PROVINCIAL_CLASS2_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_PROVINCIAL_CLASS2_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "省级境内二类批准总量与首次注册",
  subtitle: "",
  visualization: {
    ...STAT_REG_2025_PROVINCIAL_CLASS2_V2_DRAFT.visualization,
    metric_modes: [
      {
        key: "absolute",
        label: "批准项数",
        title_override: "省级境内二类批准总量与首次注册",
        subtitle_override: "",
        unit: "项",
      },
      {
        key: "yoy_growth",
        label: "同比增速",
        title_override: "省级境内二类批准量同比增速",
        subtitle_override: "",
        unit: "%",
      },
    ],
  },
};

export const STAT_REG_2025_PROVINCIAL_CLASS2: Statistic = buildStatisticRecord(
  STAT_REG_2025_PROVINCIAL_CLASS2_DRAFT,
);

const STAT_REG_2025_INNOV_SPECTRUM_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_INNOV_SPECTRUM_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "创新器械目录分布与累计省域构成",
  subtitle: "",
  artifact_payload: clearMatrixTableCaptions(STAT_REG_2025_INNOV_SPECTRUM_V2_DRAFT.artifact_payload),
};

export const STAT_REG_2025_INNOV_SPECTRUM: Statistic = buildStatisticRecord(
  STAT_REG_2025_INNOV_SPECTRUM_DRAFT,
);

const STAT_REG_2025_STANDARDS_SYSTEM_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_REG_2025_STANDARDS_SYSTEM_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "现行医疗器械标准构成与年度新发",
  subtitle: "",
  artifact_payload: clearMatrixTableCaptions(STAT_REG_2025_STANDARDS_SYSTEM_V2_DRAFT.artifact_payload),
};

export const STAT_REG_2025_STANDARDS_SYSTEM: Statistic = buildStatisticRecord(
  STAT_REG_2025_STANDARDS_SYSTEM_DRAFT,
);

// -------------------- B 组：《2025医疗器械进出口分析报告》8 项（@2026.12.3） --------------------

const STAT_TRD_2025_ANNUAL_BALANCE_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_ANNUAL_BALANCE_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "医疗器械年度进出口额与贸易顺差",
  subtitle: "",
  visualization: {
    ...STAT_TRD_2025_ANNUAL_BALANCE_V2_DRAFT.visualization,
    metric_modes: [
      {
        key: "absolute",
        label: "贸易金额",
        title_override: "医疗器械年度进出口额与贸易顺差",
        subtitle_override: "",
        unit: "亿美元",
      },
      {
        key: "yoy_growth",
        label: "同比增速",
        title_override: "医疗器械年度进出口同比增速",
        subtitle_override: "",
        unit: "%",
      },
    ],
  },
};

export const STAT_TRD_2025_ANNUAL_BALANCE: Statistic = buildStatisticRecord(
  STAT_TRD_2025_ANNUAL_BALANCE_DRAFT,
);

const STAT_TRD_2025_PROVINCE_REGIME_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_PROVINCE_REGIME_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "前十大外贸省市与海关贸易方式",
  subtitle: "",
  artifact_payload: clearMatrixTableCaptions(STAT_TRD_2025_PROVINCE_REGIME_V2_DRAFT.artifact_payload),
};

export const STAT_TRD_2025_PROVINCE_REGIME: Statistic = buildStatisticRecord(
  STAT_TRD_2025_PROVINCE_REGIME_DRAFT,
);

const STAT_TRD_2025_EXPORT_CATEGORIES_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_EXPORT_CATEGORIES_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "十一大海关品类出口额与上年对比",
  subtitle: "",
};

export const STAT_TRD_2025_EXPORT_CATEGORIES: Statistic = buildStatisticRecord(
  STAT_TRD_2025_EXPORT_CATEGORIES_DRAFT,
);

const STAT_TRD_2025_TOP_PARTNERS_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_TOP_PARTNERS_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "前十二大贸易伙伴进出口双向对比",
  subtitle: "",
};

export const STAT_TRD_2025_TOP_PARTNERS: Statistic = buildStatisticRecord(
  STAT_TRD_2025_TOP_PARTNERS_DRAFT,
);

const STAT_TRD_2025_IMPORT_CR3_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_IMPORT_CR3_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "主要海关品类进口来源集中度排名",
  subtitle: "",
};

export const STAT_TRD_2025_IMPORT_CR3: Statistic = buildStatisticRecord(
  STAT_TRD_2025_IMPORT_CR3_DRAFT,
);

const STAT_TRD_2025_MRI_PARTS_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_MRI_PARTS_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "磁共振整机与专用零件进口额对比",
  subtitle: "",
  visualization: {
    ...STAT_TRD_2025_MRI_PARTS_V2_DRAFT.visualization,
    metric_modes: [
      {
        key: "absolute",
        label: "进口金额（百万美元）",
        title_override: "磁共振整机与专用零件进口额对比",
        subtitle_override: "",
        unit: "百万美元",
      },
      {
        key: "share_pct",
        label: "整零进口占比",
        title_override: "磁共振整机与专用零件进口占比",
        subtitle_override: "",
        unit: "%",
      },
    ],
  },
};

export const STAT_TRD_2025_MRI_PARTS: Statistic = buildStatisticRecord(
  STAT_TRD_2025_MRI_PARTS_DRAFT,
);

const STAT_TRD_2025_TRADE_BARRIERS_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_TRADE_BARRIERS_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "中外医疗器械主要贸易与采购政策",
  subtitle: "",
  artifact_payload: clearMatrixTableCaptions(STAT_TRD_2025_TRADE_BARRIERS_V2_DRAFT.artifact_payload, {
    0: "中外主要贸易与采购政策对照",
  }),
};

export const STAT_TRD_2025_TRADE_BARRIERS: Statistic = buildStatisticRecord(
  STAT_TRD_2025_TRADE_BARRIERS_DRAFT,
);

const STAT_TRD_2025_LEADING_FIRMS_OVERSEAS_DRAFT: Omit<Statistic, "content_hash"> = {
  ...STAT_TRD_2025_LEADING_FIRMS_OVERSEAS_V2_DRAFT,
  version: "2026.12.3",
  published_at: PUBLISHED_AT_2025_FLAGSHIP_V3,
  title: "代表性上市械企境外收入与研产布局",
  subtitle: "",
  artifact_payload: clearMatrixTableCaptions(
    STAT_TRD_2025_LEADING_FIRMS_OVERSEAS_V2_DRAFT.artifact_payload,
  ),
  methodology: {
    ...STAT_TRD_2025_LEADING_FIRMS_OVERSEAS_V2_DRAFT.methodology,
    denominator_note:
      "联影医疗（688271.SH）与新产业（300832.SZ）采用全部营业收入分地区口径（与营业总收入分母一致）。",
  },
};

export const STAT_TRD_2025_LEADING_FIRMS_OVERSEAS: Statistic = buildStatisticRecord(
  STAT_TRD_2025_LEADING_FIRMS_OVERSEAS_DRAFT,
);

// ==================== 分组与全量活跃导出集合（15 项 @ 2026.12.3） ====================

export const V2_2025_REG_FLAGSHIP_STATISTICS: readonly Statistic[] = [
  STAT_REG_2025_NMPA_OVERVIEW,
  STAT_REG_2025_DOMESTIC_IMPORT,
  STAT_REG_2025_CATEGORY_MATRIX,
  STAT_REG_2025_SPECIAL_CHANNELS,
  STAT_REG_2025_PROVINCIAL_CLASS2,
  STAT_REG_2025_INNOV_SPECTRUM,
  STAT_REG_2025_STANDARDS_SYSTEM,
];

export const V2_2025_TRD_FLAGSHIP_STATISTICS: readonly Statistic[] = [
  STAT_TRD_2025_ANNUAL_BALANCE,
  STAT_TRD_2025_PROVINCE_REGIME,
  STAT_TRD_2025_EXPORT_CATEGORIES,
  STAT_TRD_2025_TOP_PARTNERS,
  STAT_TRD_2025_IMPORT_CR3,
  STAT_TRD_2025_MRI_PARTS,
  STAT_TRD_2025_TRADE_BARRIERS,
  STAT_TRD_2025_LEADING_FIRMS_OVERSEAS,
];

export const V2_2025_FLAGSHIP_STATISTICS: readonly Statistic[] = [
  ...V2_2025_REG_FLAGSHIP_STATISTICS,
  ...V2_2025_TRD_FLAGSHIP_STATISTICS,
];
