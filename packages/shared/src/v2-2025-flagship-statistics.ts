import { computeStatisticContentHash, type Statistic } from "./statistics";

/**
 * 2025 年度全真锁版统计成果库快照（11 项：5 项药监注册准入 + 6 项海关进出口贸易，版本统一为 "2026.12.1"）。
 * 严格遵循全站无英文千分位逗号、金额 2 位小数、整数无小数及政务统计公报表达规范。
 */

const PUBLISHED_AT_2025_FLAGSHIP = "2026-12-11T08:00:00Z";

const NMPA_2025_REPORT_URL =
  "https://www.nmpa.gov.cn/xxgk/fgwj/gzwj/gzwjylqx/20260224172356196.html";
const CUSTOMS_STATS_URL = "http://stats.customs.gov.cn/";

// ==================== A 组：注册系列（5 项） ====================

/**
 * 1. 国家药监局医疗器械注册批准总量及事项结构演进（2021–2025）
 */
const STAT_REG_2025_NMPA_OVERVIEW_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-NMPA-OVERVIEW",
  slug: "nmpa-2025-registration-approval-structure-trend",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_REG_2025_NMPA_OVERVIEW: Statistic = {
  ...STAT_REG_2025_NMPA_OVERVIEW_DRAFT,
  content_hash: computeStatisticContentHash(STAT_REG_2025_NMPA_OVERVIEW_DRAFT),
};

/**
 * 2. 中国境内第三类与进口医疗器械首次注册批准数量对比（2021–2025）
 */
const STAT_REG_2025_DOMESTIC_IMPORT_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-DOMESTIC-IMPORT",
  slug: "nmpa-2025-domestic-class3-vs-import-initial-trend",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_REG_2025_DOMESTIC_IMPORT: Statistic = {
  ...STAT_REG_2025_DOMESTIC_IMPORT_DRAFT,
  content_hash: computeStatisticContentHash(STAT_REG_2025_DOMESTIC_IMPORT_DRAFT),
};

/**
 * 3. 2025 年医疗器械与体外诊断试剂分管理类别注册受理及批准结构核算表（matrix_table）
 */
const STAT_REG_2025_CATEGORY_MATRIX_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-CATEGORY-MATRIX",
  slug: "nmpa-2025-device-ivd-category-matrix",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_REG_2025_CATEGORY_MATRIX: Statistic = {
  ...STAT_REG_2025_CATEGORY_MATRIX_DRAFT,
  content_hash: computeStatisticContentHash(STAT_REG_2025_CATEGORY_MATRIX_DRAFT),
};

/**
 * 4. 国家药监局创新医疗器械与优先审批医疗器械年度获批走势（2021–2025）
 */
const STAT_REG_2025_SPECIAL_CHANNELS_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-SPECIAL-CHANNELS",
  slug: "nmpa-2025-innovation-and-priority-approvals",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_REG_2025_SPECIAL_CHANNELS: Statistic = {
  ...STAT_REG_2025_SPECIAL_CHANNELS_DRAFT,
  content_hash: computeStatisticContentHash(STAT_REG_2025_SPECIAL_CHANNELS_DRAFT),
};

/**
 * 5. 全国省级药监部门境内第二类医疗器械批准总量与首次注册走势（2021–2025）
 */
const STAT_REG_2025_PROVINCIAL_CLASS2_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-REG-2025-PROVINCIAL-CLASS2",
  slug: "china-2025-provincial-class2-registration-trend",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_REG_2025_PROVINCIAL_CLASS2: Statistic = {
  ...STAT_REG_2025_PROVINCIAL_CLASS2_DRAFT,
  content_hash: computeStatisticContentHash(STAT_REG_2025_PROVINCIAL_CLASS2_DRAFT),
};

// ==================== B 组：进出口系列（6 项） ====================

/**
 * 6. 中国医疗器械进出口总额、出口额、进口额与贸易顺差演进（2022–2025）
 */
const STAT_TRD_2025_ANNUAL_BALANCE_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-ANNUAL-BALANCE",
  slug: "china-2025-medtech-annual-trade-and-surplus",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_TRD_2025_ANNUAL_BALANCE: Statistic = {
  ...STAT_TRD_2025_ANNUAL_BALANCE_DRAFT,
  content_hash: computeStatisticContentHash(STAT_TRD_2025_ANNUAL_BALANCE_DRAFT),
};

/**
 * 7. 2025 年中国医疗器械前十大外贸省市及主要海关贸易方式结构核算表（matrix_table）
 */
const STAT_TRD_2025_PROVINCE_REGIME_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-PROVINCE-REGIME",
  slug: "china-2025-medtech-provinces-and-trade-regimes",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_TRD_2025_PROVINCE_REGIME: Statistic = {
  ...STAT_TRD_2025_PROVINCE_REGIME_DRAFT,
  content_hash: computeStatisticContentHash(STAT_TRD_2025_PROVINCE_REGIME_DRAFT),
};

/**
 * 8. 2025 年中国医疗器械 11 大海关品类出口规模排名与上年对照
 */
const STAT_TRD_2025_EXPORT_CATEGORIES_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-EXPORT-CATEGORIES",
  slug: "china-2025-medtech-11-categories-export-ranking",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_TRD_2025_EXPORT_CATEGORIES: Statistic = {
  ...STAT_TRD_2025_EXPORT_CATEGORIES_DRAFT,
  content_hash: computeStatisticContentHash(STAT_TRD_2025_EXPORT_CATEGORIES_DRAFT),
};

/**
 * 9. 2025 年中国医疗器械前 12 大贸易伙伴出口额与进口额双向对照
 */
const STAT_TRD_2025_TOP_PARTNERS_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-TOP-PARTNERS",
  slug: "china-2025-medtech-top12-partners-bilateral",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_TRD_2025_TOP_PARTNERS: Statistic = {
  ...STAT_TRD_2025_TOP_PARTNERS_DRAFT,
  content_hash: computeStatisticContentHash(STAT_TRD_2025_TOP_PARTNERS_DRAFT),
};

/**
 * 10. 2025 年中国医疗器械主要海关品类进口伙伴集中度（CR3）排名
 */
const STAT_TRD_2025_IMPORT_CR3_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-IMPORT-CR3",
  slug: "china-2025-medtech-category-import-cr3",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_TRD_2025_IMPORT_CR3: Statistic = {
  ...STAT_TRD_2025_IMPORT_CR3_DRAFT,
  content_hash: computeStatisticContentHash(STAT_TRD_2025_IMPORT_CR3_DRAFT),
};

/**
 * 11. 中国磁共振成像装置成套整机与专用零件年度进口金额对比（2022–2025 完整年度锁版）
 */
const STAT_TRD_2025_MRI_PARTS_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-2025-MRI-PARTS",
  slug: "china-2025-mri-system-vs-parts-imports-annual",
  version: "2026.12.1",
  published_at: PUBLISHED_AT_2025_FLAGSHIP,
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

export const STAT_TRD_2025_MRI_PARTS: Statistic = {
  ...STAT_TRD_2025_MRI_PARTS_DRAFT,
  content_hash: computeStatisticContentHash(STAT_TRD_2025_MRI_PARTS_DRAFT),
};

// ==================== 分组与全量导出集合 ====================

export const V2_2025_REG_FLAGSHIP_STATISTICS: readonly Statistic[] = [
  STAT_REG_2025_NMPA_OVERVIEW,
  STAT_REG_2025_DOMESTIC_IMPORT,
  STAT_REG_2025_CATEGORY_MATRIX,
  STAT_REG_2025_SPECIAL_CHANNELS,
  STAT_REG_2025_PROVINCIAL_CLASS2,
];

export const V2_2025_TRD_FLAGSHIP_STATISTICS: readonly Statistic[] = [
  STAT_TRD_2025_ANNUAL_BALANCE,
  STAT_TRD_2025_PROVINCE_REGIME,
  STAT_TRD_2025_EXPORT_CATEGORIES,
  STAT_TRD_2025_TOP_PARTNERS,
  STAT_TRD_2025_IMPORT_CR3,
  STAT_TRD_2025_MRI_PARTS,
];

export const V2_2025_FLAGSHIP_STATISTICS: readonly Statistic[] = [
  ...V2_2025_REG_FLAGSHIP_STATISTICS,
  ...V2_2025_TRD_FLAGSHIP_STATISTICS,
];
