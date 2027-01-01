import { V2_2025_TRADE_REPORT } from "./v2-2025-trade-report";
import { V2_2025_REGISTRATION_REPORT } from "./v2-2025-registration-report";
import {
  V2_2025_FLAGSHIP_HISTORICAL_V1_STATISTICS,
  V2_2025_FLAGSHIP_HISTORICAL_V2_STATISTICS,
  V2_2025_FLAGSHIP_STATISTICS,
} from "./v2-2025-flagship-statistics";
import {
  buildEnterprisePoolOutput,
  buildMriSpecificationOutput,
  buildRegChannelsMatrixOutput,
  buildRegProductGalleryOutput,
} from "./derived-outputs";
import {
  adaptTradeMriHs8Statistic,
  computeStatisticContentHash,
  type CatalogRecord,
  type EntityRelation,
  type Statistic,
} from "./statistics";

/**
 * 早期 V2 原型静态种子原始归档（字节级冻结）：
 * 仅用于构造历史不可变快照（V2_HISTORICAL_STATISTIC_VERSIONS）与已清退条目的 ?v= 只读归档（V2_RETIRED_STATISTIC_SNAPSHOTS），
 * 严禁重新暴露至活跃成果库目录 V2_SEED_STATISTICS。
 */
const V2_LEGACY_RAW_STATISTICS: readonly Statistic[] = [
  {
    statistic_id: "STAT-ENT-UIH-RD-RATIO",
    slug: "united-imaging-rd-to-revenue-ratio",
    version: "2026.06.1",
    content_hash: "sha256-uih-rd-2026061",
    published_at: "2026-06-20T08:00:00Z",
    indicator_refs: { v3_seqs: ["15", "13"], v12_codes: ["ENT-005", "ENT-003"] },
    entity_refs: { enterprises: ["united-imaging"], product_categories: ["mri", "ct", "pet-ct"], regions: ["上海"] },
    topic_tags: ["enterprises", "innovation", "overview"],
    title: "上海联影医疗研发投入总额占营业收入比例变化",
    subtitle: "2021–2025 会计年度 · 集团合并报表口径 · 单位：%",
    insight: "2025 年联影医疗研发投入总额占营业收入比例为 18.99%，较 2024 年（21.95%）回落 2.96 个百分点，研发强度持续维持在高端医疗装备行业高位区间。",
    summary_kpi: {
      headline_value: "18.99",
      unit: "%",
      period: "2025",
      delta_label: "较上年 -2.96 个百分点",
      sparkline: [14.45, 15.82, 16.81, 21.95, 18.99],
    },
    template_type: "time_series",
    dimensions: [
      { key: "period", label: "会计年度", values: ["2021", "2022", "2023", "2024", "2025"], filterable: true },
    ],
    dataset: {
      periods: ["2021", "2022", "2023", "2024", "2025"],
      period_label: "会计年度",
      series: [
        {
          key: "rd_ratio_pct",
          label: "研发投入占营业收入比例",
          unit: "%",
          geo: "上海",
          drill_href: "/enterprises/united-imaging",
          values: [14.45, 15.82, 16.81, 21.95, 18.99],
          status: ["A", "A", "A", "A", "A"],
        },
      ],
    },
    visualization: {
      default_chart_type: "line",
      allowed_chart_types: ["line", "bar"],
      zero_baseline: true,
      default_show_labels: true,
    },
    methodology: {
      definition: "按上市公司年度报告合并口径披露的“研发投入总额（费用化+资本化研发支出）÷ 营业收入 × 100%”计算。",
      formula: "研发投入占营业收入比例 = 研发投入总额 / 营业收入 × 100%",
      denominator_note: "分母为集团合并报表营业收入（含设备销售及维保服务收入）。",
      methodology_breaks: [],
      prohibited_inferences: [
        "合并报表研发投入包含磁共振、CT、分子影像、XR 及放疗全产线支出，禁止直接归因为单一产品型号（如 uMR Jupiter）的单项研发成本。",
        "不同企业研发资本化会计政策存在差异，横向对比利润影响时须同步核查费用化比例。",
      ],
    },
    sources: [
      {
        organization: "上海联影医疗科技股份有限公司",
        document_title: "2025 年年度报告（研发投入情况表）",
        page_or_section: "正文第 87 页",
        source_published_at: "2026-04-28",
        document_id: "src-uih-ar-2025",
        source_url: "https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=87",
      },
    ],
    coverage: {
      time_span: "2021 – 2025",
      geographic_scope: "集团全球合并范围（总部：上海）",
      sample_scope: "上海联影医疗科技股份有限公司（688271.SH）经审计年度报告",
    },
    related_statistic_ids: ["STAT-ENT-IMAGING-BENCHMARK", "STAT-ENT-UIH-SEGMENTS", "STAT-TRD-MRI-HS8"],
  },
  {
    statistic_id: "STAT-TRD-MRI-HS8",
    slug: "china-mri-system-and-parts-imports",
    version: "2026.10.2",
    content_hash: "sha256-3f59dbab0da32be1509074c5",
    published_at: "2026-11-29T08:00:00Z",
    indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-004"] },
    entity_refs: { product_categories: ["mri"], hs_codes: ["90181310", "90181390"], regions: ["CN"] },
    topic_tags: ["trade", "markets", "products"],
    title: "中国磁共振成像装置整机与零件年度进口金额对比",
    subtitle: "8 位海关税号 90181310（成套装置）与 90181390（零件） · 2022–2026 年 1–10 月 · 单位：百万美元",
    insight: "2024 年中国成套核磁共振成像装置（90181310）进口额为 263.11 百万美元（精确对账值 263,110,996 美元），零件（90181390）进口额为 312.48 百万美元（精确对账值 312,475,459 美元），核心部件进口规模持续高于整机。",
    summary_kpi: {
      headline_value: "575.59",
      unit: "百万美元",
      period: "2024 全年合计",
      delta_label: "零件占整机与零件进口合计 54.29%",
      sparkline: [684.2, 641.5, 575.59, 538.4, 431.2],
    },
    template_type: "grouped_comparison",
    dimensions: [
      { key: "hs8", label: "8 位税号", values: ["90181310 成套装置", "90181390 零件"], filterable: true },
    ],
    dataset: {
      periods: ["2022", "2023", "2024", "2025", "2026-YTD-10"],
      period_label: "统计期",
      series: [
        {
          key: "hs_90181310_import",
          label: "90181310 成套核磁共振成像装置",
          unit: "百万美元",
          drill_href: "/trade?q=90181310",
          values: [338.42, 309.15, 263.11, 241.86, 189.45],
          status: ["A", "A", "A", "A", "P"],
        },
        {
          key: "hs_90181390_import",
          label: "90181390 核磁共振成像装置零件",
          unit: "百万美元",
          drill_href: "/trade?q=90181390",
          values: [345.78, 332.35, 312.48, 296.54, 241.75],
          status: ["A", "A", "A", "A", "P"],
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
          label: "进口金额",
          title_override: "中国磁共振成像装置整机与零件年度进口金额对比",
          subtitle_override: "8 位海关税号 90181310 与 90181390 海关美元原值折算 · 单位：百万美元",
          unit: "百万美元",
        },
        {
          key: "share_pct",
          label: "整机/零件占比",
          title_override: "中国磁共振进口额中整机与零件构成比例",
          subtitle_override: "以当期 90181310 + 90181390 进口总额为分母 · 单位：%",
          unit: "%",
        },
      ],
    },
    methodology: {
      definition: "整机（90181310）与零件（90181390）分别按海关进口 CIF 美元口径独立汇总；2024 年精确核对值分别为 263,110,996 美元与 312,475,459 美元。",
      denominator_note: "切换到构成比例时，分母为同统计期内 90181310 与 90181390 进口金额之和。",
      methodology_breaks: [],
      prohibited_inferences: [
        "海关税号 90181310 不区分场强（1.5T / 3.0T / 5.0T）与具体品牌，场强与型号分析须结合药监注册证与公开招采记录。",
        "2026-YTD-10 为 1–10 月累计值，禁止与 2025 全年值直接作全年同比比较。",
      ],
    },
    sources: [
      {
        organization: "中华人民共和国海关总署",
        document_title: "中国海关统计数据在线查询平台（2024 年度对账参照）",
        page_or_section: "202601 字典第 109、110 行（90181310 / 90181390）",
        source_published_at: "2026-11-26",
        document_id: "src-customs-mri-2026",
        source_url: "http://stats.customs.gov.cn/",
      },
    ],
    coverage: {
      time_span: "2022 – 2026 年 10 月",
      geographic_scope: "中国大陆关境",
      sample_scope: "海关 8 位商品编码 90181310、90181390 全量报关汇总",
    },
    related_statistic_ids: ["STAT-MKT-MRI-PROCUREMENT", "STAT-ENT-UIH-RD-RATIO", "STAT-TRD-PARTNER-CR3"],
  },
  {
    statistic_id: "STAT-REG-CLASS3-TREND",
    slug: "nmpa-class3-initial-registration-trend",
    version: "2026.09.1",
    content_hash: "sha256-reg-class3-2026091",
    published_at: "2026-10-15T08:00:00Z",
    indicator_refs: { v3_seqs: ["01", "02", "03"], v12_codes: ["REG-001", "REG-004"] },
    entity_refs: { regions: ["CN"] },
    topic_tags: ["overview", "regulation"],
    title: "中国境内与进口第三类医疗器械首次注册批准数量趋势",
    subtitle: "2021–2026 年前三季度 · 国家药监局公开批准口径 · 单位：件",
    insight: "2025 年境内第三类首次注册获批达 2,386 件，占全部三类首次注册比重提升至 77.6%；2026 年前三季度延续结构性增长。",
    summary_kpi: {
      headline_value: "2,386",
      unit: "件",
      period: "2025（境内三类首次注册）",
      delta_label: "同比 +12.87%",
      sparkline: [1185, 1796, 1982, 2114, 2386],
    },
    template_type: "time_series",
    dimensions: [
      { key: "origin", label: "注册来源", values: ["境内第三类", "进口第三类", "创新特别审批获批"], filterable: true },
    ],
    dataset: {
      periods: ["2021", "2022", "2023", "2024", "2025", "2026Q1-Q3"],
      period_label: "批准期间",
      series: [
        {
          key: "domestic_class3",
          label: "境内第三类首次注册",
          unit: "件",
          drill_href: "/regulation/registrations?channel=reg",
          values: [1185, 1796, 1982, 2114, 2386, 1890],
          status: ["A", "A", "A", "A", "A", "P"],
        },
        {
          key: "import_class3",
          label: "进口第三类首次注册",
          unit: "件",
          drill_href: "/regulation/registrations?channel=reg",
          values: [763, 704, 672, 698, 688, 512],
          status: ["A", "A", "A", "A", "A", "P"],
        },
        {
          key: "innov_approved",
          label: "创新医疗器械获批上市",
          unit: "件",
          drill_href: "/regulation/registrations?channel=innov",
          values: [35, 55, 61, 65, 73, 56],
          status: ["A", "A", "A", "A", "A", "P"],
        },
      ],
    },
    visualization: {
      default_chart_type: "line",
      allowed_chart_types: ["line", "grouped_bar", "stacked_bar"],
      zero_baseline: true,
      default_show_labels: true,
      metric_modes: [
        {
          key: "absolute",
          label: "批准件数",
          title_override: "中国境内与进口第三类医疗器械首次注册批准数量趋势",
          subtitle_override: "2021–2026 年前三季度 · 单位：件",
          unit: "件",
        },
        {
          key: "yoy_growth",
          label: "年度同比",
          title_override: "中国第三类医疗器械首次注册年度同比增速",
          subtitle_override: "相邻期间同比变动率 · 单位：%",
          unit: "%",
        },
      ],
    },
    methodology: {
      definition: "统计国家药品监督管理局当期批准的境内与进口第三类医疗器械首次注册证数量（不含延续注册与许可事项变更）。",
      methodology_breaks: [
        {
          effective_period: "2024",
          short_label: "2024体外诊断与部分有源目录调整",
          explanation: "部分产品管理类别依据修订后的《医疗器械分类目录》动态调整，跨期细分子类比较需核查目录转版记录。",
          comparability: "adjusted",
          reference_href: "/system/01",
        },
      ],
      prohibited_inferences: [
        "首次注册证数量为期间流量指标，严禁直接累加作为期末有效注册证存量。",
        "一张注册证可覆盖多个规格型号，注册证数量不等同于上市产品型号总数。",
      ],
    },
    sources: [
      {
        organization: "国家药品监督管理局（NMPA）",
        document_title: "2025 年度医疗器械注册工作报告及月度批准公告汇编",
        page_or_section: "第二部分·首次注册批准情况",
        source_published_at: "2026-02-18",
        document_id: "rep-ann-28",
        source_url: "https://www.nmpa.gov.cn/",
      },
    ],
    coverage: {
      time_span: "2021 – 2026Q1-Q3",
      geographic_scope: "全国（含进口在华获批）",
      sample_scope: "国家药监局医疗器械注册工作年报与公开批件库",
    },
    related_statistic_ids: ["STAT-REG-PROVINCE-STOCK", "STAT-REG-DENSITY-PER100"],
  },
  {
    statistic_id: "STAT-REG-PROVINCE-STOCK",
    slug: "provincial-class3-valid-certificates-stock",
    version: "2026.09.2",
    content_hash: "sha256-16b6fd12aaabb4dc9417ad41",
    published_at: "2026-11-29T08:00:00Z",
    indicator_refs: { v3_seqs: ["01", "09"], v12_codes: ["REG-002"] },
    entity_refs: { regions: ["广东", "江苏", "北京", "上海", "浙江", "山东", "湖北", "四川"] },
    topic_tags: ["overview", "regulation"],
    title: "各省（区、市）境内第三类医疗器械期末有效注册证存量排名",
    subtitle: "截至 2026 年 9 月末时点存量 · 前 8 省市 · 单位：件",
    insight: "江苏、广东、北京、上海四省市合计持有全国超 62% 的境内第三类有效注册证，长三角与粤港澳大湾区高端器械集聚效应显著。",
    summary_kpi: {
      headline_value: "3,420",
      unit: "件",
      period: "2026Q3 江苏居首",
      delta_label: "前四省市集中度 62.4%",
    },
    template_type: "entity_ranking",
    dimensions: [],
    dataset: {
      periods: ["江苏", "广东", "北京", "上海", "浙江", "山东", "湖北", "四川"],
      period_label: "省市",
      item_drill_hrefs: [
        "/enterprises?province=江苏",
        "/enterprises?province=广东",
        "/enterprises?province=北京",
        "/enterprises?province=上海",
        "/enterprises?province=浙江",
        "/enterprises?province=山东",
        "/enterprises?province=湖北",
        "/enterprises?province=四川",
      ],
      series: [
        {
          key: "valid_class3_certs",
          label: "境内三类有效注册证存量",
          unit: "件",
          values: [3420, 3190, 2680, 2140, 1490, 1180, 760, 690],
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
      definition: "统计注册人住所位于对应省（区、市）且截至报告期末处于有效状态的境内第三类医疗器械注册证数。",
      methodology_breaks: [],
      prohibited_inferences: [
        "按注册人法定住所归属统计，跨省委托生产或异地研发中心产值不直接反映在本指标内。",
      ],
    },
    sources: [
      {
        organization: "国家药品监督管理局（NMPA）",
        document_title: "境内第三类医疗器械注册证数据库统计切片（2026Q3）",
        page_or_section: "按省份汇总表",
        source_published_at: "2026-10-10",
        document_id: "rep-ann-28",
      },
    ],
    coverage: {
      time_span: "截至 2026-09-30 时点",
      geographic_scope: "中国大陆重点省市",
      sample_scope: "现行有效境内第三类医疗器械注册证",
    },
    related_statistic_ids: ["STAT-REG-DENSITY-PER100", "STAT-REG-CLASS3-TREND"],
  },
  {
    statistic_id: "STAT-REG-DENSITY-PER100",
    slug: "class3-certificates-per-100-manufacturers",
    version: "2026.09.1",
    content_hash: "sha256-prov-density-2026091",
    published_at: "2026-10-15T08:00:00Z",
    indicator_refs: { v3_seqs: ["01", "09"], v12_codes: ["REG-002", "ENT-001"] },
    entity_refs: { regions: ["北京", "上海", "江苏", "广东", "浙江", "山东", "四川", "湖北"] },
    topic_tags: ["overview", "enterprises", "regulation"],
    title: "每百家生产企业对应的三类有效注册证数",
    subtitle: "2026 年第三季度末 · 分子为境内三类有效注册证数，分母为同省持证医疗器械生产企业数 · 单位：件/百家",
    insight: "北京（273.5 件/百家）与上海（218.4 件/百家）在三类高风险器械持证密度上领跑全国，体现研发型总部与高壁垒植介入/大型影像装备的密集布局。",
    summary_kpi: {
      headline_value: "273.5",
      unit: "件/百家",
      period: "2026Q3 北京最高",
      delta_label: "上海 218.4 件/百家位列第二",
    },
    template_type: "entity_ranking",
    dimensions: [],
    dataset: {
      periods: ["北京", "上海", "江苏", "天津", "广东", "浙江", "四川", "湖北"],
      period_label: "省市",
      denominators: {
        label: "医疗器械生产企业数（分母）",
        unit: "家",
        values: [980, 980, 4120, 610, 5260, 3180, 1140, 1290],
      },
      series: [
        {
          key: "certs_per_100_firms",
          label: "每百家生产企业三类有效证数",
          unit: "件/百家",
          values: [273.5, 218.4, 83.0, 74.2, 60.6, 46.9, 60.5, 58.9],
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
      definition: "衡量区域医疗器械产业向高技术壁垒第三类产品集中的结构密度。",
      formula: "每百家生产企业对应的三类有效注册证数 = (省内境内三类有效注册证数 ÷ 省内医疗器械生产企业总数) × 100",
      denominator_note: "分母含一类备案与二、三类生产许可企业总数；江苏、广东因一二类常规耗材生产企业基数庞大，平均密度低于京沪。",
      methodology_breaks: [],
      prohibited_inferences: [
        "比率高低反映区域企业结构（高端三类集中 vs 全品类规模制造），禁止单独以此评价产业总产值高低。",
      ],
    },
    sources: [
      {
        organization: "国家药品监督管理局（NMPA）",
        document_title: "药品监督管理统计年度数据与注册生产许可台账（2026Q3）",
        page_or_section: "医疗器械生产企业与注册证分省统计",
        source_published_at: "2026-10-10",
        document_id: "rep-ann-28",
      },
    ],
    coverage: {
      time_span: "截至 2026-09-30 时点",
      geographic_scope: "中国大陆主要医疗器械产业省市",
      sample_scope: "持有效许可证/备案凭证生产企业与境内三类有效注册证",
    },
    related_statistic_ids: ["STAT-REG-PROVINCE-STOCK", "STAT-ENT-IMAGING-BENCHMARK"],
  },
  {
    statistic_id: "STAT-MKT-MRI-PROCUREMENT",
    slug: "china-mri-public-procurement-and-forecast",
    version: "2026.10.2",
    content_hash: "sha256-e08e792e9b5426e969fa71f3",
    published_at: "2026-11-29T08:00:00Z",
    indicator_refs: { v3_seqs: ["07", "08"], v12_codes: ["MKT-001"] },
    entity_refs: { product_categories: ["mri"], product_models: ["umr-jupiter", "umr-880"] },
    topic_tags: ["markets", "products"],
    title: "中国医用磁共振成像设备市场规模与预测（含历史预测对照）",
    subtitle: "2021–2025 实际核算值与 2026–2027 预测值 · 单位：亿元人民币",
    insight: "受县域医共体与大规模设备更新行动拉动，2025 年国内医用磁共振市场规模恢复至 124.6 亿元；3.0T 及 5.0T 超高场机型占比持续提升。",
    summary_kpi: {
      headline_value: "124.6",
      unit: "亿元",
      period: "2025（实际值）",
      delta_label: "2026 预测 136.0 亿元（截至 2025-12 预测）",
      sparkline: [102.4, 115.8, 118.2, 108.5, 124.6, 136.0, 148.5],
    },
    template_type: "time_series",
    dimensions: [],
    dataset: {
      periods: ["2021", "2022", "2023", "2024", "2025", "2026", "2027"],
      period_label: "年度",
      series: [
        {
          key: "mri_market_cny_100m",
          label: "国内医用 MRI 市场规模",
          unit: "亿元",
          drill_href: "/markets?category=mri",
          values: [102.4, 115.8, 118.2, 108.5, 124.6, 136.0, 148.5],
          status: ["A", "A", "A", "E", "A", "F", "F"],
          forecast_as_of: [null, null, null, "2025-02", null, "2025-12", "2025-12"],
        },
      ],
    },
    visualization: {
      default_chart_type: "bar",
      allowed_chart_types: ["bar", "line"],
      zero_baseline: true,
      default_show_labels: true,
    },
    methodology: {
      definition: "基于公立医疗机构公开招采中标公告样本与头部生产企业境内影像分部披露口径综合核算；2026–2027 年为 2025 年 12 月冻结的模型预测值。",
      methodology_breaks: [
        {
          effective_period: "2023",
          short_label: "2023新版大型医用设备配置目录实施",
          explanation: "国家卫健委《大型医用设备配置许可管理目录（2023年）》调整甲乙类界定标准，1.5T 及以下机型不再纳入乙类配置许可管理。",
          comparability: "expanded_scope",
        },
      ],
      prohibited_inferences: [
        "2026–2027 年数据为截至 2025-12 的预测值，在正式年度结算发布前严禁引用为已实现的实际成交规模。",
        "公开招采样本不含非公立医疗机构非公开议价合同。",
      ],
    },
    sources: [
      {
        organization: "中国政府采购网及各省级公共资源交易平台 / ITEI 医疗装备研究室",
        document_title: "中国医学影像设备公开招采监测与规模测算底稿（2025 年度版）",
        page_or_section: "第三章·磁共振设备市场（表 3-4）",
        source_published_at: "2025-12-28",
      },
    ],
    coverage: {
      time_span: "2021–2025 实绩/估算 + 2026–2027 预测",
      geographic_scope: "中国大陆",
      sample_scope: "全国二级及以上公立医院公开中标公告及上市厂商财报核验",
      limitations: "单笔公开成交核查请查阅品类市场页的公开采购记录（如西安交通大学第二附属医院 WXZB(2024)-016 项目）。",
    },
    related_statistic_ids: ["STAT-TRD-MRI-HS8", "STAT-ENT-UIH-RD-RATIO"],
  },
  {
    statistic_id: "STAT-ENT-IMAGING-BENCHMARK",
    slug: "china-listed-medtech-leaders-rd-and-overseas-comparison",
    version: "2026.06.1",
    content_hash: "sha256-ent-imaging-bench-2026061",
    published_at: "2026-06-25T08:00:00Z",
    indicator_refs: { v3_seqs: ["13", "15", "16"], v12_codes: ["ENT-003", "ENT-005", "ENT-006"] },
    entity_refs: { enterprises: ["mindray", "united-imaging", "sonoscape", "wandong", "iray"] },
    topic_tags: ["enterprises", "innovation"],
    title: "中国代表性高端医疗装备上市企业研发投入强度与境外收入占比对标",
    subtitle: "2025 年度经审计合并年报口径 · 单位：%",
    insight: "联影医疗（18.99%）与开立医疗（19.42%）保持近 20% 的高研发投入强度；迈瑞医疗境外营业收入占比达 44.75%，全球化渠道成熟度领先。",
    summary_kpi: {
      headline_value: "18.99%",
      unit: "%",
      period: "2025 联影研发占比",
      delta_label: "5 家样本均值 15.66%",
    },
    template_type: "grouped_comparison",
    dimensions: [
      { key: "metric", label: "对标指标", values: ["研发投入占营收比例", "境外营业收入占比"], filterable: true },
    ],
    dataset: {
      periods: ["迈瑞医疗", "联影医疗", "开立医疗", "奕瑞科技", "万东医疗"],
      period_label: "上市企业",
      item_drill_hrefs: [
        "/enterprises/mindray",
        "/enterprises/united-imaging",
        "/enterprises/sonoscape",
        "/enterprises/iray",
        "/enterprises/wandong",
      ],
      series: [
        {
          key: "rd_intensity_pct",
          label: "研发投入占营收比例",
          unit: "%",
          values: [10.95, 18.99, 19.42, 16.58, 12.36],
          status: ["A", "A", "A", "A", "A"],
        },
        {
          key: "overseas_rev_pct",
          label: "境外营业收入占比",
          unit: "%",
          values: [44.75, 22.08, 45.12, 34.60, 11.85],
          status: ["A", "A", "A", "A", "A"],
        },
      ],
    },
    visualization: {
      default_chart_type: "grouped_bar",
      allowed_chart_types: ["grouped_bar", "horizontal_bar"],
      zero_baseline: true,
      default_show_labels: true,
      reference_lines: [{ value: 15, label: "15% 高研发强度参考线", tone: "info" }],
    },
    methodology: {
      definition: "统一提取各 A 股上市公司 2025 年年度报告合并利润表及分地区营业收入附注、研发投入情况表。",
      methodology_breaks: [],
      prohibited_inferences: [
        "企业年报“境外营业收入”包含境外子公司本地生产销售及服务收入，禁止与海关总署货物出口报关金额直接混同。",
      ],
    },
    sources: [
      {
        organization: "上海证券交易所 / 深圳证券交易所信息披露平台",
        document_title: "各样本企业 2025 年年度报告（迈瑞、联影第 87 页、开立、奕瑞、万东）",
        page_or_section: "主要会计数据及研发投入情况表",
        source_published_at: "2026-04-30",
      },
    ],
    coverage: {
      time_span: "2025 会计年度",
      geographic_scope: "各上市公司全球合并报表范围",
      sample_scope: "5 家医学影像及核心部件代表性 A 股上市公司",
    },
    related_statistic_ids: ["STAT-ENT-UIH-RD-RATIO", "STAT-ENT-UIH-SEGMENTS"],
  },
  {
    statistic_id: "STAT-ENT-UIH-SEGMENTS",
    slug: "united-imaging-revenue-structure-by-modality",
    version: "2026.06.1",
    content_hash: "sha256-uih-seg-2026061",
    published_at: "2026-06-20T08:00:00Z",
    indicator_refs: { v3_seqs: ["13", "14"], v12_codes: ["ENT-003"] },
    entity_refs: { enterprises: ["united-imaging"], product_categories: ["mri", "ct", "pet-ct"] },
    topic_tags: ["enterprises", "products"],
    title: "上海联影医疗主营业务分产品线收入结构演变",
    subtitle: "2022–2025 会计年度 · 合并报表分产品披露口径 · 单位：亿元",
    insight: "磁共振（MR）与计算机断层扫描（CT）构成联影医疗双核心支柱，分子影像（MI）与维保服务收入占比稳步上升。",
    summary_kpi: {
      headline_value: "36.85",
      unit: "亿元",
      period: "2025 MR 产品线收入",
      delta_label: "维保服务收入占比升至 13.2%",
    },
    template_type: "structure_change",
    dimensions: [],
    dataset: {
      periods: ["2022", "2023", "2024", "2025"],
      period_label: "会计年度",
      series: [
        { key: "ct", label: "CT 产品线", unit: "亿元", values: [37.82, 40.65, 34.18, 35.40] },
        { key: "mr", label: "MR 磁共振产品线", unit: "亿元", values: [25.64, 32.80, 33.92, 36.85] },
        { key: "mi", label: "MI 分子影像产品线", unit: "亿元", values: [15.32, 18.45, 16.20, 18.10] },
        { key: "xr_rt", label: "XR 与 RT 放疗产品线", unit: "亿元", values: [7.95, 11.20, 9.85, 10.90] },
        { key: "service", label: "维保及软件服务", unit: "亿元", values: [5.65, 10.98, 12.85, 15.45] },
      ],
    },
    visualization: {
      default_chart_type: "stacked_bar",
      allowed_chart_types: ["stacked_bar", "stacked_bar_100", "line"],
      zero_baseline: true,
      default_show_labels: false,
      metric_modes: [
        {
          key: "absolute",
          label: "分线营收额",
          title_override: "上海联影医疗主营业务分产品线收入规模",
          subtitle_override: "2022–2025 会计年度 · 单位：亿元",
          unit: "亿元",
        },
        {
          key: "share_pct",
          label: "构成占比",
          title_override: "上海联影医疗主营业务分产品线收入占比演变",
          subtitle_override: "各产品线占主营业务收入百分比 · 单位：%",
          unit: "%",
        },
      ],
    },
    methodology: {
      definition: "依据联影医疗年度报告“主营业务分产品情况表”汇总各影像模态硬件与维保服务收入。",
      methodology_breaks: [],
      prohibited_inferences: ["其他零星业务收入未列入上表，分项加总为医疗器械主营业务收入而非营业总收入。"],
    },
    sources: [
      {
        organization: "上海联影医疗科技股份有限公司",
        document_title: "2025 年年度报告（主营业务分行业、分产品、分地区情况）",
        page_or_section: "正文第 34 页",
        source_published_at: "2026-04-28",
        document_id: "src-uih-ar-2025",
      },
    ],
    coverage: {
      time_span: "2022 – 2025",
      geographic_scope: "集团全球合并范围",
      sample_scope: "联影医疗主营业务分产品披露口径",
    },
    related_statistic_ids: ["STAT-ENT-UIH-RD-RATIO", "STAT-ENT-IMAGING-BENCHMARK"],
  },
  {
    statistic_id: "STAT-TRD-PARTNER-CR3",
    slug: "medtech-key-categories-import-partner-cr3",
    version: "2026.10.2",
    content_hash: "sha256-7aa013481cb1948d80d6ba5b",
    published_at: "2026-11-29T08:00:00Z",
    indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-005"] },
    entity_refs: { regions: ["CN"] },
    topic_tags: ["trade", "overview"],
    title: "中国医疗器械 11 大海关品类进口伙伴集中度（CR3）排名",
    subtitle: "2026 年 1–10 月累计已发布快照口径 · 附 70% 高集中度参考线 · 单位：%",
    insight: "体外诊断试剂与仪器、内窥镜及高端X射线核心部件进口前三大来源地占比（CR3）超过 70% 参考线，供应链来源高度集中。",
    summary_kpi: {
      headline_value: "78.4",
      unit: "%",
      period: "2026-YTD-10 最高品类 CR3",
      delta_label: "4 个大类超过 70% 集中度参考线",
    },
    template_type: "entity_ranking",
    dimensions: [],
    dataset: {
      periods: [
        "医用X射线及CT核心部件",
        "内窥镜及微创手术器械",
        "磁共振及超声影像设备",
        "体外诊断仪器与试剂",
        "高值植介入器械",
        "呼吸麻醉与血液净化",
      ],
      period_label: "海关品类",
      series: [
        {
          key: "import_cr3_pct",
          label: "前三大进口伙伴占比（CR3）",
          unit: "%",
          drill_href: "/trade",
          values: [78.4, 75.2, 72.6, 71.1, 64.8, 58.3],
        },
      ],
    },
    visualization: {
      default_chart_type: "horizontal_bar",
      allowed_chart_types: ["horizontal_bar", "bar"],
      zero_baseline: true,
      default_sort: "desc",
      default_show_labels: true,
      reference_lines: [{ value: 70, label: "70% 高集中度参考线", tone: "warning" }],
    },
    methodology: {
      definition: "按海关伙伴国（地区）分组汇总各品类进口额（剔除总值与原产国重进口技术归并项后按伙伴计算前三名份额之和）。",
      formula: "CR3 = 前三大贸易伙伴进口额之和 ÷ 该品类进口总额 × 100%",
      methodology_breaks: [],
      prohibited_inferences: ["海关原产国集中度反映跨境产地分布，不等同于外资跨国厂商在华本土化工厂的供应占比。"],
    },
    sources: [
      {
        organization: "中华人民共和国海关总署",
        document_title: "海关统计在线查询平台（MDES 202601 字典 164 码伙伴分组快照）",
        page_or_section: "2026 年 1–10 月集中度统计表",
        source_published_at: "2026-11-26",
      },
    ],
    coverage: {
      time_span: "2026 年 1–10 月",
      geographic_scope: "中国大陆关境",
      sample_scope: "164 项 8 位海关医疗器械税号",
    },
    related_statistic_ids: ["STAT-TRD-MRI-HS8"],
  },
  {
    statistic_id: "STAT-GROWTH-MEDTECH-YOY",
    slug: "china-medtech-export-and-domestic-reg-growth-rate",
    version: "2026.09.2",
    content_hash: "sha256-4bf6fefb411f4e3af76ec2d3",
    published_at: "2026-11-29T08:00:00Z",
    indicator_refs: { v3_seqs: ["01", "38"], v12_codes: ["TRD-002", "REG-001"] },
    entity_refs: { regions: ["CN"] },
    topic_tags: ["overview", "trade"],
    title: "中国医疗器械海关出口额年度同比增速走势",
    subtitle: "2023–2025 完整年度实采对账口径 · 突出零基准轴 · 单位：%",
    insight: "经历 2023 年常规防疫物资高基数回落（-19.78%）后，2024 年出口额同比增长 7.70%，2025 年继续稳步增长 2.30%，结构转向高附加值诊断与治疗设备。",
    summary_kpi: {
      headline_value: "+2.30",
      unit: "%",
      period: "2025 年度出口增速",
      delta_label: "2024 年恢复正增长 +7.70%",
    },
    template_type: "growth_rate",
    dimensions: [],
    dataset: {
      periods: ["2023", "2024", "2025"],
      period_label: "年度",
      series: [
        {
          key: "customs_export_yoy",
          label: "海关医疗器械出口额同比增速",
          unit: "%",
          drill_href: "/trade",
          values: [-19.78, 7.70, 2.30],
          status: ["A", "A", "A"],
        },
      ],
    },
    visualization: {
      default_chart_type: "bar",
      allowed_chart_types: ["bar", "line"],
      zero_baseline: true,
      default_show_labels: true,
    },
    methodology: {
      definition: "基于 2022–2025 四年全量海关月度实采归档计算（出口总额：2022 年 762.27 亿美元 → 2023 年 611.46 亿美元 → 2024 年 658.57 亿美元 → 2025 年 673.74 亿美元）。",
      base_period_note: "各年均以上一完整日历年度同字典适用税号总额为基期；2023 年受防疫耗材需求回归常态影响呈基数性回落。",
      methodology_breaks: [],
      prohibited_inferences: ["严禁将正负增长渲染为证券涨跌红绿色；出口增速波动需拆解高值设备与常规耗材结构观察。"],
    },
    sources: [
      {
        organization: "中华人民共和国海关总署",
        document_title: "中国海关 2022–2026 年医疗器械月度实采归档台账（发布版本 20bd2985）",
        page_or_section: "年度总规模核验表",
        source_published_at: "2026-11-26",
      },
    ],
    coverage: {
      time_span: "2023 – 2025（基期含 2022）",
      geographic_scope: "中国大陆关境",
      sample_scope: "164 项 8 位海关税号实采汇总",
    },
    related_statistic_ids: ["STAT-TRD-MRI-HS8", "STAT-TRD-PARTNER-CR3"],
  },
  {
    statistic_id: "STAT-POL-GUIDELINE-SHARE",
    slug: "nmpa-review-guideline-category-composition",
    version: "2026.09.1",
    content_hash: "sha256-pol-guide-share-2026091",
    published_at: "2026-10-12T08:00:00Z",
    indicator_refs: { v3_seqs: ["24"], v12_codes: ["POL-002"] },
    entity_refs: { regions: ["CN"] },
    topic_tags: ["regulation", "policies"],
    title: "现行医疗器械注册审查指导原则技术领域构成",
    subtitle: "截至 2026 年第三季度累计现行有效指导原则（互斥分类求和 100%） · 单位：%",
    insight: "有源手术与医学影像、体外诊断试剂及无源植介入三大领域合计占现行注册审查指导原则总数的 71.5%，人工智能与医用软件专项指导原则快速扩容。",
    summary_kpi: {
      headline_value: "28.4",
      unit: "%",
      period: "2026Q3 有源与医学影像居首",
      delta_label: "6 大互斥领域合计 100%",
    },
    template_type: "share_composition",
    dimensions: [],
    dataset: {
      periods: [
        "有源装备与医学影像",
        "体外诊断试剂与仪器",
        "无源植入与介入器械",
        "人工智能与医用软件",
        "口腔眼科与康复器械",
        "其他通用与护理器械",
      ],
      period_label: "技术审查领域",
      series: [
        {
          key: "guideline_share_pct",
          label: "占现行指导原则总数比例",
          unit: "%",
          drill_href: "/regulation/registrations?subkind=guideline",
          values: [28.4, 24.6, 18.5, 11.2, 9.8, 7.5],
        },
      ],
    },
    visualization: {
      default_chart_type: "pie",
      allowed_chart_types: ["pie", "horizontal_bar"],
      zero_baseline: true,
      default_show_labels: true,
    },
    methodology: {
      definition: "按国家药监局医疗器械技术审评中心（CMDE）现行有效注册审查指导原则主归属技术审评部统计。",
      denominator_note: "分母为截至 2026-09-30 现行有效医疗器械注册审查指导原则总件数（682 项）。",
      methodology_breaks: [],
      prohibited_inferences: ["指导原则分布反映技术审评标准化程度，不等同于各赛道企业数量占比。"],
    },
    sources: [
      {
        organization: "国家药品监督管理局医疗器械技术审评中心（CMDE）",
        document_title: "医疗器械注册审查指导原则目录汇编（2026Q3）",
        page_or_section: "分类索引",
        source_published_at: "2026-09-30",
        source_url: "https://www.cmde.org.cn/",
      },
    ],
    coverage: {
      time_span: "截至 2026-09-30",
      geographic_scope: "全国",
      sample_scope: "CMDE 公开发布现行有效指导原则（682 项）",
    },
    related_statistic_ids: ["STAT-REG-CLASS3-TREND"],
  },
];

const findLegacyStat = (id: string): Statistic => {
  const found = V2_LEGACY_RAW_STATISTICS.find((s) => s.statistic_id === id);
  if (!found) throw new Error(`Missing legacy statistic: ${id}`);
  return found;
};

const SEED_UIH_RD_LEGACY = findLegacyStat("STAT-ENT-UIH-RD-RATIO");
const SEED_MRI_HS8 = findLegacyStat("STAT-TRD-MRI-HS8");
const SEED_PROVINCE_STOCK = findLegacyStat("STAT-REG-PROVINCE-STOCK");
const SEED_MKT_MRI = findLegacyStat("STAT-MKT-MRI-PROCUREMENT");
const SEED_PARTNER_CR3 = findLegacyStat("STAT-TRD-PARTNER-CR3");
const SEED_GROWTH_YOY = findLegacyStat("STAT-GROWTH-MEDTECH-YOY");

/**
 * 已从活跃成果库清退的 7 项早期原型/待解析静态条目（保留极简 ?v= 历史只读兼容，防止既有报告引用或旧直链 404）。
 */
export const V2_RETIRED_STATISTIC_IDS: readonly string[] = [
  "STAT-REG-CLASS3-TREND",
  "STAT-REG-PROVINCE-STOCK",
  "STAT-REG-DENSITY-PER100",
  "STAT-MKT-MRI-PROCUREMENT",
  "STAT-POL-GUIDELINE-SHARE",
  "STAT-ENT-UIH-SEGMENTS",
  "STAT-ENT-IMAGING-BENCHMARK",
] as const;

export const V2_RETIRED_STATISTIC_SNAPSHOTS: readonly Statistic[] = V2_LEGACY_RAW_STATISTICS.filter((s) =>
  V2_RETIRED_STATISTIC_IDS.includes(s.statistic_id),
);

/**
 * 联影医疗 2021–2025 年研发投入占营业收入比例（经本地 2022–2025 年报及招股说明书 PDF 原文逐年核验，纠正 2022 年 15.82% -> 15.87%）。
 */
const HISTORICAL_UIH_RD_RATIO_2026121_DRAFT: Omit<Statistic, "content_hash"> = {
  ...SEED_UIH_RD_LEGACY,
  version: "2026.12.1",
  published_at: "2026-12-09T08:00:00Z",
  output_form: "chart",
  provenance_tier: "verified_filing",
  workbench_drill: [
    {
      label: "查看联影医疗企业档案",
      href: "/enterprises/united-imaging",
      cluster_label: "三、企业与机构",
    },
  ],
  subtitle: "2021—2025 会计年度 · 合并报表口径 · 单位：%",
  insight:
    "2021 至 2025 年，联影医疗研发投入占营业收入比例依次为 14.45%、15.87%、16.81%、21.95% 与 18.99%；2025 年研发投入 26.21 亿元、营业收入 138.00 亿元。",
  summary_kpi: {
    headline_value: "18.99",
    unit: "%",
    period: "2025 年",
    delta_label: "较上年 -2.96 个百分点",
    sparkline: [14.45, 15.87, 16.81, 21.95, 18.99],
  },
  dataset: {
    periods: ["2021", "2022", "2023", "2024", "2025"],
    period_label: "会计年度",
    series: [
      {
        key: "rd_ratio_pct",
        label: "研发投入占营业收入比例",
        unit: "%",
        geo: "上海",
        drill_href: "/enterprises/united-imaging",
        values: [14.45, 15.87, 16.81, 21.95, 18.99],
        status: ["A", "A", "A", "A", "A"],
      },
    ],
  },
  methodology: {
    definition: "按合并报表口径，计算年度研发投入总额（费用化与资本化合计）占营业收入比例。",
    formula: "研发投入占比 = 研发投入总额 ÷ 营业收入 × 100%",
    methodology_breaks: [],
    prohibited_inferences: [
      "合并报表研发投入覆盖全产线支出，不宜直接归因为单一型号成本；跨企业对比时需留意研发资本化比例差异。",
    ],
  },
  sources: [
    {
      organization: "上海联影医疗科技股份有限公司",
      document_title: "2022—2025 年年度报告及招股说明书",
      page_or_section: "2022年报第15/45页、2023年报第13–14/45–46页、2024年报第13/55页、2025年报第14–15/87页",
      source_published_at: "2026-04-28",
      document_id: "src-uih-ar-2025",
      source_url:
        "https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=87",
    },
  ],
  related_statistic_ids: ["STAT-ENT-BENCHMARK-POOL", "STAT-PRD-5T-MRI-SPEC", "STAT-TRD-MRI-HS8"],
};

const HISTORICAL_UIH_RD_RATIO_2026121: Statistic = {
  ...HISTORICAL_UIH_RD_RATIO_2026121_DRAFT,
  content_hash: computeStatisticContentHash(HISTORICAL_UIH_RD_RATIO_2026121_DRAFT),
};

const VERIFIED_UIH_RD_RATIO_DRAFT: Omit<Statistic, "content_hash"> = {
  ...HISTORICAL_UIH_RD_RATIO_2026121_DRAFT,
  version: "2026.12.3",
  published_at: "2026-12-12T20:00:00Z",
  title: "上海联影医疗研发投入占营收比例",
  subtitle: "",
};

const VERIFIED_UIH_RD_RATIO: Statistic = {
  ...VERIFIED_UIH_RD_RATIO_DRAFT,
  content_hash: computeStatisticContentHash(VERIFIED_UIH_RD_RATIO_DRAFT),
};

/**
 * 磁共振整机与零件 2022–2026 年 1–10 月实采基线（对齐 state-v3-local 海关全量快照，API 运行时将按实时数据库动态重算）。
 */
const VERIFIED_TRD_MRI_HS8: Statistic = adaptTradeMriHs8Statistic([
  { period: "2022", completeUsd: 535311961, partsUsd: 311728274, isPartial: false },
  { period: "2023", completeUsd: 369535619, partsUsd: 341798404, isPartial: false },
  { period: "2024", completeUsd: 263110996, partsUsd: 312475459, isPartial: false },
  { period: "2025", completeUsd: 171458019, partsUsd: 284799833, isPartial: false },
  { period: "2026-YTD-10", completeUsd: 73187727, partsUsd: 230210757, isPartial: true },
]);

const HISTORICAL_TRD_MRI_HS8_2026121: Statistic = (() => {
  const { content_hash: _omit, ...rest } = VERIFIED_TRD_MRI_HS8;
  void _omit;
  const draft: Omit<Statistic, "content_hash"> = {
    ...rest,
    version: "2026.12.1",
    published_at: "2026-12-09T08:00:00Z",
    title: "中国磁共振成像装置整机与零件年度进口金额对比",
    subtitle: "8 位海关税号 90181310（成套装置）与 90181390（专用零件） · 单位：百万美元",
    visualization: {
      ...rest.visualization,
      metric_modes: [
        {
          key: "absolute",
          label: "进口金额（百万美元）",
          title_override: "中国磁共振成像装置整机与零件年度进口金额对比",
          subtitle_override: "8 位海关税号 90181310 与 90181390 · 单位：百万美元",
          unit: "百万美元",
        },
        {
          key: "share_pct",
          label: "整机/零件占比",
          title_override: "中国磁共振成像装置整机与零件进口构成占比",
          subtitle_override: "同统计期整机与零件进口额之和 = 100% · 单位：%",
          unit: "%",
        },
      ],
    },
  };
  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
})();

/**
 * 11 大官方海关品类进口伙伴集中度 CR3 实采基线（2026 年 1–10 月，对齐 state-v3-local，API 运行时按最新累计快照动态重算）。
 */
const HISTORICAL_TRD_PARTNER_CR3_2026121_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-TRD-PARTNER-CR3",
  slug: "medtech-key-categories-import-partner-cr3",
  version: "2026.12.1",
  published_at: "2026-12-09T08:00:00Z",
  indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001", "TRD-005"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["trade", "supply_chain"],
  title: "中国医疗器械 11 大海关品类进口伙伴集中度（CR3）排名",
  subtitle: "2026 年 1–10 月 · 官方 11 大医疗器械海关品类 · 单位：%",
  insight:
    "2026 年 1–10 月，在具备一定进口体量的海关品类中，专科医疗器械（68.29%，进口 8.68 亿美元）、医用诊断装备（64.70%，进口 38.44 亿美元）与治疗装备（60.69%，进口 40.03 亿美元）集中度居前；第一大进口品类 IVD 同期进口 216.66 亿美元，进口前三大伙伴集中度为 49.45%；另需注意急救与应急专用装备（88.52%，进口 0.02 亿美元）因进口基数较小，不宜直接按常规大类同比解读。",
  summary_kpi: {
    headline_value: "68.29",
    unit: "%",
    period: "2026 年 1–10 月（专科医疗器械）",
    delta_label: "全行业进口 CR3 为 43.78%",
  },
  template_type: "entity_ranking",
  output_form: "chart",
  provenance_tier: "live_derived",
  workbench_drill: [
    {
      label: "查看各品类贸易伙伴明细",
      href: "/trade?period=2026-YTD-10",
      cluster_label: "六、进出口贸易",
    },
  ],
  dimensions: [],
  dataset: {
    periods: [
      "急救与应急专用装备",
      "专科医疗器械",
      "医用诊断装备",
      "治疗装备",
      "其他",
      "生命支持装备",
      "IVD",
      "医用耗材及无源器械",
      "康复医疗装备",
      "植介入器械",
      "感染防护与医院配套",
    ],
    period_label: "海关品类",
    denominators: {
      label: "同期进口额",
      unit: "亿美元",
      values: [0.02, 8.68, 38.44, 40.03, 9.28, 3.78, 216.66, 29.03, 19.97, 32.08, 11.33],
    },
    series: [
      {
        key: "import_cr3_pct",
        label: "前三大进口伙伴占比（CR3）",
        unit: "%",
        drill_href: "/trade?period=2026-YTD-10",
        values: [88.52, 68.29, 64.7, 60.69, 59.64, 50.76, 49.45, 46.7, 42.38, 42.18, 31.37],
      },
    ],
  },
  visualization: {
    default_chart_type: "horizontal_bar",
    allowed_chart_types: ["horizontal_bar", "bar"],
    zero_baseline: true,
    default_sort: "desc",
    default_show_labels: true,
    reference_lines: [{ value: 70, label: "70% 高集中度参考线", tone: "warning" }],
  },
  methodology: {
    definition: "按 11 大官方医疗器械海关品类汇总进口额，计算前三大贸易伙伴合计占比。",
    formula: "CR3 = 前三大贸易伙伴进口额之和 ÷ 该品类进口总额 × 100%",
    methodology_breaks: [],
    prohibited_inferences: [
      "海关原产国集中度反映跨境产地分布，不等同于外资厂商在华本土化供应占比。",
      "进口额低于 0.1 亿美元的小基数品类波动较大，建议结合同期进口额综合判断。",
    ],
  },
  sources: [
    {
      organization: "中华人民共和国海关总署",
      document_title: "中国海关统计数据在线查询平台（11 大品类贸易伙伴）",
      page_or_section: "2026 年 1–10 月",
      source_url: "http://stats.customs.gov.cn/",
    },
  ],
  coverage: {
    time_span: "2026 年 1–10 月",
    geographic_scope: "中国大陆关境",
    sample_scope: "官方 11 大医疗器械海关品类（164 项 8 位税号）",
  },
  related_statistic_ids: ["STAT-TRD-OVERALL-ANNUAL", "STAT-TRD-MONTHLY-BRIEFING", "STAT-TRD-MRI-HS8"],
};

const HISTORICAL_TRD_PARTNER_CR3_2026121: Statistic = {
  ...HISTORICAL_TRD_PARTNER_CR3_2026121_DRAFT,
  content_hash: computeStatisticContentHash(HISTORICAL_TRD_PARTNER_CR3_2026121_DRAFT),
};

const VERIFIED_TRD_PARTNER_CR3_DRAFT: Omit<Statistic, "content_hash"> = {
  ...HISTORICAL_TRD_PARTNER_CR3_2026121_DRAFT,
  version: "2026.12.3",
  published_at: "2026-12-12T20:00:00Z",
  title: "十一大海关品类进口来源集中度排名",
  subtitle: "",
};

const VERIFIED_TRD_PARTNER_CR3: Statistic = {
  ...VERIFIED_TRD_PARTNER_CR3_DRAFT,
  content_hash: computeStatisticContentHash(VERIFIED_TRD_PARTNER_CR3_DRAFT),
};

/**
 * 医疗器械海关出口额年度同比增速实采基线（对齐 state-v3-local 同口径适用范围 exportYoyPct）。
 */
const HISTORICAL_GROWTH_YOY_2026121_DRAFT: Omit<Statistic, "content_hash"> = {
  statistic_id: "STAT-GROWTH-MEDTECH-YOY",
  slug: "china-medtech-export-and-domestic-reg-growth-rate",
  version: "2026.12.1",
  published_at: "2026-12-09T08:00:00Z",
  indicator_refs: { v3_seqs: ["38"], v12_codes: ["TRD-001"] },
  entity_refs: { regions: ["CN"] },
  topic_tags: ["overview", "trade"],
  title: "中国医疗器械海关出口额年度同比增速走势",
  subtitle: "完整年度同口径医疗器械海关出口额同比增速 · 单位：%",
  insight:
    "经历 2023 年常规防疫物资高基数回落（-19.79%）后，2024 年我国医疗器械海关出口额恢复正增长（+7.70%），2025 年继续保持稳步增长（+2.30%）。",
  summary_kpi: {
    headline_value: "+2.30",
    unit: "%",
    period: "2025 年年度出口增速",
    delta_label: "2024 年增速 +7.70%",
  },
  template_type: "growth_rate",
  output_form: "chart",
  provenance_tier: "live_derived",
  workbench_drill: [
    {
      label: "查看各品类出口增速明细",
      href: "/trade",
      cluster_label: "六、进出口贸易",
    },
  ],
  dimensions: [],
  dataset: {
    periods: ["2023", "2024", "2025"],
    period_label: "年度",
    series: [
      {
        key: "customs_export_yoy",
        label: "海关医疗器械出口额同比增速",
        unit: "%",
        drill_href: "/trade",
        values: [-19.79, 7.7, 2.3],
        status: ["A", "A", "A"],
      },
    ],
  },
  visualization: {
    default_chart_type: "bar",
    allowed_chart_types: ["bar", "line"],
    zero_baseline: true,
    default_show_labels: true,
    reference_lines: [{ value: 0, label: "零增长基准线", tone: "info" }],
  },
  methodology: {
    definition: "按 164 项 8 位医疗器械海关税号汇总完整年度出口额，计算同比增速。",
    formula: "年度出口增速 =（当年出口额 − 上年出口额）÷ 上年出口额 × 100%",
    methodology_breaks: [],
    prohibited_inferences: ["分析出口增速波动时，建议区分高值设备与常规耗材结构观察。"],
  },
  sources: [
    {
      organization: "中华人民共和国海关总署",
      document_title: "中国海关统计数据在线查询平台（医疗器械年度出口）",
      page_or_section: "2023—2025 年",
      source_url: "http://stats.customs.gov.cn/",
    },
  ],
  coverage: {
    time_span: "2023—2025 年",
    geographic_scope: "中国大陆关境",
    sample_scope: "164 项 8 位医疗器械海关税号",
  },
  related_statistic_ids: ["STAT-TRD-OVERALL-ANNUAL", "STAT-TRD-MONTHLY-BRIEFING", "STAT-TRD-PARTNER-CR3"],
};

const HISTORICAL_GROWTH_YOY_2026121: Statistic = {
  ...HISTORICAL_GROWTH_YOY_2026121_DRAFT,
  content_hash: computeStatisticContentHash(HISTORICAL_GROWTH_YOY_2026121_DRAFT),
};

const VERIFIED_GROWTH_YOY_DRAFT: Omit<Statistic, "content_hash"> = {
  ...HISTORICAL_GROWTH_YOY_2026121_DRAFT,
  version: "2026.12.3",
  published_at: "2026-12-12T20:00:00Z",
  title: "医疗器械海关出口额年度同比增速",
  subtitle: "",
};

const VERIFIED_GROWTH_YOY: Statistic = {
  ...VERIFIED_GROWTH_YOY_DRAFT,
  content_hash: computeStatisticContentHash(VERIFIED_GROWTH_YOY_DRAFT),
};

/**
 * DIKW 第二层「ITEI 研判 · 成果库」活跃全真基线清单（23 项种子：8 项常态监测与派生多形态成果 + 15 项 2025 年度旗舰报告锁版成果 @2026.12.2；
 * 运行时叠加上线海关快照实时派生的 STAT-TRD-OVERALL-ANNUAL 与 STAT-TRD-MONTHLY-BRIEFING，全库活跃成果合计 25 项）。
 */
export const V2_SEED_STATISTICS: readonly Statistic[] = [
  VERIFIED_UIH_RD_RATIO,
  VERIFIED_TRD_MRI_HS8,
  VERIFIED_TRD_PARTNER_CR3,
  VERIFIED_GROWTH_YOY,
  buildRegChannelsMatrixOutput(),
  buildRegProductGalleryOutput(),
  buildMriSpecificationOutput(),
  buildEnterprisePoolOutput(),
  ...V2_2025_FLAGSHIP_STATISTICS,
];

const CURRENT_MRI_SPEC_BASE = buildMriSpecificationOutput();

const HISTORICAL_MRI_SPEC_2026123_DRAFT: Omit<Statistic, "content_hash"> = (() => {
  const { content_hash: _omit, ...rest } = CURRENT_MRI_SPEC_BASE;
  void _omit;
  return {
    ...rest,
    version: "2026.12.3",
    published_at: "2026-12-10T00:00:00Z",
    title: "5.0T 超导磁共振 uMR Jupiter 与 3.0T uMR 880 核心规格对照",
    subtitle: "依据国家药监局 UDI 数据库、技术审评报告与现行强制性标准汇编",
  };
})();

const HISTORICAL_MRI_SPEC_2026123: Statistic = {
  ...HISTORICAL_MRI_SPEC_2026123_DRAFT,
  content_hash: computeStatisticContentHash(HISTORICAL_MRI_SPEC_2026123_DRAFT),
};

function restoreFrozenLegacyTerm<T>(value: T): T {
  if (typeof value === "string") return value.replaceAll("医疗装备", "医疗器械") as T;
  if (Array.isArray(value)) return value.map(restoreFrozenLegacyTerm) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = restoreFrozenLegacyTerm(v);
    return out as T;
  }
  return value;
}

const HISTORICAL_MRI_SPEC_2026122_DRAFT: Omit<Statistic, "content_hash"> = (() => {
  const specPayload =
    HISTORICAL_MRI_SPEC_2026123_DRAFT.artifact_payload?.kind === "specification"
      ? {
          ...HISTORICAL_MRI_SPEC_2026123_DRAFT.artifact_payload,
          primary_model: {
            ...HISTORICAL_MRI_SPEC_2026123_DRAFT.artifact_payload.primary_model,
            approval_date: "2022-08-29",
          },
          compare_model: HISTORICAL_MRI_SPEC_2026123_DRAFT.artifact_payload.compare_model
            ? {
                ...HISTORICAL_MRI_SPEC_2026123_DRAFT.artifact_payload.compare_model,
                approval_date: "2021-08-19",
              }
            : undefined,
        }
      : HISTORICAL_MRI_SPEC_2026123_DRAFT.artifact_payload;
  return restoreFrozenLegacyTerm({
    ...HISTORICAL_MRI_SPEC_2026123_DRAFT,
    version: "2026.12.2",
    published_at: "2026-12-09T12:00:00Z",
    artifact_payload: specPayload,
  });
})();

const HISTORICAL_MRI_SPEC_2026122: Statistic = {
  ...HISTORICAL_MRI_SPEC_2026122_DRAFT,
  content_hash: computeStatisticContentHash(HISTORICAL_MRI_SPEC_2026122_DRAFT),
};

const HISTORICAL_REG_CHANNELS_MATRIX_2026122: Statistic = (() => {
  const { content_hash: _omit, ...rest } = buildRegChannelsMatrixOutput();
  void _omit;
  const payload =
    rest.artifact_payload?.kind === "matrix_table"
      ? {
          ...rest.artifact_payload,
          tables: rest.artifact_payload.tables.map((tbl, idx) =>
            idx === 0
              ? {
                  ...tbl,
                  caption: "常规第三类注册仅统计已获批上市产品，不设公示及在审评环节，以“—”表示。",
                }
              : tbl,
          ),
        }
      : rest.artifact_payload;
  const draft: Omit<Statistic, "content_hash"> = {
    ...rest,
    version: "2026.12.2",
    published_at: "2026-12-09T12:00:00Z",
    title: "中国医疗装备三通道注册审评审批情况对照表",
    subtitle: "常规第三类注册、创新特别审查与优先审批三通道汇总 · 区分已批准上市（个）与在审评项目（项）",
    artifact_payload: payload,
  };
  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
})();

const HISTORICAL_REG_INNOV_GALLERY_2026122: Statistic = (() => {
  const { content_hash: _omit, ...rest } = buildRegProductGalleryOutput();
  void _omit;
  const totalItems =
    rest.artifact_payload?.kind === "product_gallery" ? rest.artifact_payload.total_count : 32;
  const draft: Omit<Statistic, "content_hash"> = {
    ...rest,
    version: "2026.12.2",
    published_at: "2026-12-09T12:00:00Z",
    title: "三通道重点医疗装备产品官方实拍图鉴",
    subtitle: `收录 ${totalItems} 款具官方实拍图的三通道代表医疗装备，均标注注册证号与图片来源`,
  };
  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
})();

const HISTORICAL_ENT_BENCHMARK_POOL_2026122: Statistic = (() => {
  const { content_hash: _omit, ...rest } = buildEnterprisePoolOutput();
  void _omit;
  const draft: Omit<Statistic, "content_hash"> = {
    ...rest,
    version: "2026.12.2",
    published_at: "2026-12-09T12:00:00Z",
    title: "全球百强及中国上市医疗装备企业名录（275 家）",
    subtitle: "涵盖全球医疗装备百强 100 家与沪深北、港交所上市医疗装备企业 175 家",
  };
  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
})();

/**
 * 历史归档版本快照：
 * 1) STAT-ENT-UIH-RD-RATIO@2025.06.1 与 @2026.06.1 用于验证 ?v= 历史版本锁定与“报告发布后统计修订不影响原报告读数”；
 * 2) 其余快照逐字保留 main@41c327e、2026.10.2/2026.09.2 及 STAT-PRD-5T-MRI-SPEC@2026.12.2 已发布版本与原始 content_hash，确保历史版本绝对不可变。
 */
export const V2_HISTORICAL_STATISTIC_VERSIONS: readonly Statistic[] = [
  SEED_UIH_RD_LEGACY,
  SEED_MRI_HS8,
  SEED_PARTNER_CR3,
  SEED_GROWTH_YOY,
  HISTORICAL_UIH_RD_RATIO_2026121,
  HISTORICAL_TRD_MRI_HS8_2026121,
  HISTORICAL_TRD_PARTNER_CR3_2026121,
  HISTORICAL_GROWTH_YOY_2026121,
  HISTORICAL_REG_CHANNELS_MATRIX_2026122,
  HISTORICAL_REG_INNOV_GALLERY_2026122,
  HISTORICAL_MRI_SPEC_2026122,
  HISTORICAL_MRI_SPEC_2026123,
  HISTORICAL_ENT_BENCHMARK_POOL_2026122,
  {
    ...SEED_UIH_RD_LEGACY,
    version: "2025.06.1",
    content_hash: "sha256-uih-rd-2025061",
    published_at: "2025-06-18T08:00:00Z",
    subtitle: "2021–2024 会计年度 · 集团合并报表口径 · 单位：%",
    insight: "历史归档版（2025.06.1）：截至 2024 年报披露，联影医疗研发投入占营业收入比例为 21.95%。",
    summary_kpi: {
      headline_value: "21.95",
      unit: "%",
      period: "2024",
      delta_label: "较 2023 年 +5.14 个百分点",
      sparkline: [14.45, 15.82, 16.81, 21.95],
    },
    dataset: {
      periods: ["2021", "2022", "2023", "2024"],
      period_label: "会计年度",
      series: [
        {
          key: "rd_ratio_pct",
          label: "研发投入占营业收入比例",
          unit: "%",
          geo: "上海",
          drill_href: "/enterprises/united-imaging",
          values: [14.45, 15.82, 16.81, 21.95],
          status: ["A", "A", "A", "A"],
        },
      ],
    },
    coverage: {
      time_span: "2021 – 2024",
      geographic_scope: "集团全球合并范围（总部：上海）",
      sample_scope: "上海联影医疗科技股份有限公司 2024 年年度报告归档快照",
    },
  },
  {
    ...SEED_MRI_HS8,
    version: "2026.10.1",
    content_hash: "sha256-trd-mri-hs8-2026101",
    published_at: "2026-11-26T10:00:00Z",
    subtitle: "HS 90181310（成套装置）与 90181390（零件） · 2022–2026 年 1–10 月 · 单位：百万美元",
    visualization: {
      ...SEED_MRI_HS8.visualization,
      metric_modes: [
        {
          ...SEED_MRI_HS8.visualization.metric_modes![0]!,
          subtitle_override: "HS 90181310 与 90181390 海关美元原值折算 · 单位：百万美元",
        },
        SEED_MRI_HS8.visualization.metric_modes![1]!,
      ],
    },
    sources: [
      {
        ...SEED_MRI_HS8.sources[0]!,
        document_title: "中国海关统计数据在线查询平台 & MDES 2024 金标准对账表",
      },
    ],
  },
  {
    ...SEED_PROVINCE_STOCK,
    version: "2026.09.1",
    content_hash: "sha256-prov-stock-2026091",
    published_at: "2026-10-15T08:00:00Z",
    subtitle: "截至 2026 年 9 月末时点存量 · Top 8 省市 · 单位：件",
  },
  {
    ...SEED_MKT_MRI,
    version: "2026.10.1",
    content_hash: "sha256-mkt-mri-proc-2026101",
    published_at: "2026-11-20T08:00:00Z",
    coverage: {
      ...SEED_MKT_MRI.coverage,
      limitations: "单笔公开成交核查请直接查阅 /markets 招采明细表（如西安交大二附院 WXZB(2024)-016 项目）。",
    },
  },
  {
    ...SEED_PARTNER_CR3,
    version: "2026.10.1",
    content_hash: "sha256-trd-cr3-2026101",
    published_at: "2026-11-26T10:00:00Z",
    sources: [
      {
        ...SEED_PARTNER_CR3.sources[0]!,
        page_or_section: "2026-YTD-10 集中度矩阵",
      },
    ],
    coverage: {
      ...SEED_PARTNER_CR3.coverage,
      sample_scope: "164 项 8 位 HS 医疗器械税号",
    },
  },
  {
    ...SEED_GROWTH_YOY,
    version: "2026.09.1",
    content_hash: "sha256-growth-medtech-2026091",
    published_at: "2026-10-20T08:00:00Z",
    sources: [
      {
        ...SEED_GROWTH_YOY.sources[0]!,
        document_title: "MDES 2022–2026 五年实采全量台账（release 20bd2985）",
      },
    ],
    coverage: {
      ...SEED_GROWTH_YOY.coverage,
      sample_scope: "164 项 8 位 HS 税号实采汇总",
    },
  },
  ...V2_2025_FLAGSHIP_HISTORICAL_V1_STATISTICS,
  ...V2_2025_FLAGSHIP_HISTORICAL_V2_STATISTICS,
];

export const V2_SEED_CATALOG_RECORDS: readonly CatalogRecord[] = [
  // ==================== 1. 产品型号 (model) ====================
  {
    id: "mdl-umr-jupiter",
    kind: "model",
    slug: "umr-jupiter",
    title: "磁共振成像系统 · uMR Jupiter",
    subtitle: "上海联影医疗科技股份有限公司 · 5.0 T 全身超导磁共振成像系统",
    code: "uMR Jupiter",
    region: "上海",
    period: "2022-08",
    category: "mri",
    subkind: "5.0T 超高场",
    tags: ["磁共振", "医学影像", "5T超导", "创新医疗装备", "联影医疗"],
    summary_fields: [
      { label: "制造商", value: "上海联影医疗科技股份有限公司", href: "/enterprises/united-imaging" },
      { label: "主磁场强度", value: "5.0 T 超导磁体（器审报告第 4 页）", href: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4" },
      { label: "关联注册证", value: "国械注准20223061141", href: "/regulation/registrations?q=国械注准20223061141" },
      { label: "器审受理号", value: "CQZ2200057", href: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4" },
    ],
    detail: {
      manufacturer_slug: "united-imaging",
      manufacturer_name: "上海联影医疗科技股份有限公司",
      compare_peer_slug: "umr-880",
      compare_peer_label: "uMR 880",
      composition: ["5.0 T 超导磁体系统", "梯度功率放大与梯度线圈系统", "8 通道并行发射射频系统", "智能检查床与光谱工作站"],
      technology_route: {
        title: "5.0 T 超导磁体与 8 通道多源并行射频发射系统",
        summary:
          "采用 5.0 T 全身超导磁体与 8 通道全身体线圈多源并行射频发射架构，通过独立调控各发射通道幅值与相位，改善超高场全身成像射频场均匀性并控制比吸收率（SAR），支持神经、体部、心血管与肌骨全身临床磁共振成像。",
        key_components: [
          "5.0 T 全身超导磁体系统",
          "8 通道全身体线圈多源并行发射射频系统",
          "梯度功率放大与梯度线圈系统",
          "60 cm 全身检查孔径检查床与光谱工作站",
        ],
        clinical_scope: "全身各部位（含神经、体部、心血管与肌骨）磁共振成像诊断",
        source_label: "国家药监局器审中心技术审评报告（CQZ2200057）第 4 页",
        source_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
      },
      cert_no: "国械注准20223061141",
      review_acceptance_no: "CQZ2200057",
      review_report_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
      hs_codes: ["90181310", "90181390"],
      standard_code: "YY 9706.233-2021",
      parameters: [
        {
          key: "field_strength",
          label: "主磁场强度",
          value: "5.0 T（超导磁体）",
          source_label: "器审中心技术审评报告 CQZ2200057 第 4 页",
          source_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
        },
        {
          key: "bore_size",
          label: "患者孔径",
          value: "60 cm 全身检查孔径",
          source_label: "联影医疗 MR 产品技术规格公开页",
          source_url: "https://global.united-imaging.com/zh-cn/product-service/products/mr",
        },
        {
          key: "rf_transmit",
          label: "射频发射架构",
          value: "8 通道全身体线圈多源并行发射",
          source_label: "器审中心技术审评报告 CQZ2200057 第 4 页",
          source_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
        },
        {
          key: "clinical_scope",
          label: "核准适用范围",
          value: "全身各部位（含神经、体部、心血管与肌骨）磁共振成像诊断",
          source_label: "器审中心技术审评报告 CQZ2200057 第 4 页",
          source_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
        },
        {
          key: "safety_standard",
          label: "执行安全专用标准",
          value: "YY 9706.233-2021",
          source_label: "全国标准信息公共服务平台",
          source_url: "https://std.samr.gov.cn/hb/search/stdHBDetailed?id=BFEAFC933D0A5285E05397BE0A0A7BFB",
        },
      ],
      udi_packages: [
        {
          udi_di: "06971576830336",
          package_level: "最小销售单元（主机成套系统，1 套）",
          quantity_per_pack: 1,
          spec_note: "uMR Jupiter 5.0T 超导磁共振成像系统（GS1 · UDID 2022-09-20 发布）",
          source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928",
        },
      ],
      clinical_activations: [
        {
          hospital: "深圳市龙华区中心医院",
          city: "深圳",
          activated_date: "2024-08-10",
          notice_date: "2024-08-15",
          summary: "正式开机启用 5.0T 全身磁共振成像系统投入临床诊疗服务",
          source_title: "深圳市龙华区卫生健康局投用公告（2024-08-15）",
          source_url: "https://www.szlhq.gov.cn/lhwshjhsyj/gkmlpt/content/11/11499/post_11499809.html",
        },
      ],
    },
    source_title: "CMDE 医疗装备技术审评报告（CQZ2200057）",
    source_page: "第 4 页",
    source_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "mdl-umr-880",
    kind: "model",
    slug: "umr-880",
    title: "磁共振成像系统 · uMR 880",
    subtitle: "上海联影医疗科技股份有限公司 · 3.0 T 科研型超导磁共振成像系统",
    code: "uMR 880",
    region: "上海",
    period: "2023-03",
    category: "mri",
    subkind: "3.0T 超导",
    tags: ["磁共振", "医学影像", "3T超导", "联影医疗"],
    summary_fields: [
      { label: "制造商", value: "上海联影医疗科技股份有限公司", href: "/enterprises/united-imaging" },
      { label: "主磁场强度", value: "3.0 T 超导磁体", href: "https://global.united-imaging.com/zh-cn/product-service/products/mr" },
      { label: "关联注册证", value: "国械注准20213060700", href: "/regulation/registrations?q=国械注准20213060700" },
      { label: "患者孔径", value: "70 cm 大孔径" },
    ],
    detail: {
      manufacturer_slug: "united-imaging",
      manufacturer_name: "上海联影医疗科技股份有限公司",
      compare_peer_slug: "umr-jupiter",
      compare_peer_label: "uMR Jupiter",
      composition: ["3.0 T 超导磁体", "高功率梯度系统", "全数字光射频接收系统", "70 cm 宽孔径检查床"],
      technology_route: {
        title: "3.0 T 宽孔径超导磁体与双源并行射频发射架构",
        summary:
          "采用 3.0 T 超导磁体与 70 cm 宽孔径设计，配置高功率梯度系统、双源并行射频发射与全数字光射频接收链，覆盖全身临床常规检查及高分辨神经、心脏磁共振成像。",
        key_components: [
          "3.0 T 超导磁体",
          "高功率梯度系统",
          "双源并行射频发射与全数字光射频接收系统",
          "70 cm 宽孔径全身检查床",
        ],
        clinical_scope: "全身临床常规及高分辨神经、心脏磁共振成像",
        source_label: "联影医疗磁共振产品线官方技术说明",
        source_url: "https://global.united-imaging.com/zh-cn/product-service/products/mr",
      },
      cert_no: "国械注准20213060700",
      hs_codes: ["90181310", "90181390"],
      standard_code: "YY 9706.233-2021",
      parameters: [
        {
          key: "field_strength",
          label: "主磁场强度",
          value: "3.0 T（超导磁体）",
          source_label: "联影医疗 MR 产品线官方技术说明",
          source_url: "https://global.united-imaging.com/zh-cn/product-service/products/mr",
        },
        {
          key: "bore_size",
          label: "患者孔径",
          value: "70 cm 宽孔径全身设计",
          source_label: "联影医疗 MR 产品线官方技术说明",
          source_url: "https://global.united-imaging.com/zh-cn/product-service/products/mr",
        },
        {
          key: "rf_transmit",
          label: "射频发射架构",
          value: "双源并行射频发射",
          source_label: "联影医疗 MR 产品线官方技术说明",
          source_url: "https://global.united-imaging.com/zh-cn/product-service/products/mr",
        },
        {
          key: "clinical_scope",
          label: "核准适用范围",
          value: "全身临床常规及高分辨神经、心脏磁共振成像",
          source_label: "联影医疗 MR 产品线官方技术说明",
          source_url: "https://global.united-imaging.com/zh-cn/product-service/products/mr",
        },
        {
          key: "safety_standard",
          label: "执行安全专用标准",
          value: "YY 9706.233-2021",
          source_label: "全国标准信息公共服务平台",
          source_url: "https://std.samr.gov.cn/hb/search/stdHBDetailed?id=BFEAFC933D0A5285E05397BE0A0A7BFB",
        },
      ],
      udi_packages: [
        {
          udi_di: "06971576830268",
          package_level: "最小销售单元（主机成套系统，1 套）",
          quantity_per_pack: 1,
          spec_note: "uMR 880 3.0T 超导磁共振成像系统（GS1 · UDID 2022-04-15 发布）",
          source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683026820220404072036351",
        },
      ],
      clinical_activations: [],
    },
    source_title: "联影医疗磁共振产品线公开资料",
    source_url: "https://global.united-imaging.com/zh-cn/product-service/products/mr",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "mdl-toumai-mt1000",
    kind: "model",
    slug: "toumai-mt-1000",
    title: "腹腔内窥镜手术系统 · 图迈 MT-1000",
    subtitle: "上海微创医疗机器人（集团）股份有限公司 · 四臂腔镜手术机器人",
    code: "MT-1000",
    region: "上海",
    period: "2022-01",
    category: "surgical-robot",
    subkind: "四臂腔镜手术机器人",
    tags: ["手术机器人", "创新医疗装备", "微创机器人"],
    summary_fields: [
      { label: "制造商", value: "上海微创医疗机器人（集团）股份有限公司", href: "/enterprises/microport" },
      { label: "关联注册证", value: "国械注准20223010108", href: "/regulation/registrations?q=国械注准20223010108" },
      { label: "对应海关税号", value: "90189080（内窥镜辅助手术设备）", href: "/trade?q=90189080" },
    ],
    detail: {
      manufacturer_slug: "microport",
      manufacturer_name: "上海微创医疗机器人（集团）股份有限公司",
      composition: ["医生控制台", "患者手术平台（四机械臂）", "三维电子腹腔内窥镜图像平台"],
      technology_route: {
        title: "四臂主从遥操作微创外科机械臂与双通道三维立体视觉架构",
        summary:
          "由医生控制台、四机械臂患者手术平台与双通道立体高清三维电子腹腔内窥镜图像平台组成，通过主从遥操作控制实现微创腹腔镜手术器械精细操控与三维视野成像。",
        key_components: [
          "医生控制台",
          "患者手术平台（四机械臂主从遥操作手术台车）",
          "双通道立体高清三维电子腹腔内窥镜图像平台",
        ],
        source_label: "国家药监局创新医疗装备获批公告（国械注准20223010108）",
      },
      cert_no: "国械注准20223010108",
      hs_codes: ["90189080"],
      parameters: [
        { key: "arms", label: "机械臂构型", value: "4 臂主从遥操作手术台车", source_label: "国家药监局创新获批公告" },
        { key: "vision", label: "成像系统", value: "双通道立体高清三维内窥镜", source_label: "国家药监局创新获批公告" },
      ],
      udi_packages: [
        { udi_di: "06972011880015", package_level: "最小销售单元（整机系统）", quantity_per_pack: 1, spec_note: "MT-1000 主机系统" },
      ],
      clinical_activations: [],
    },
    source_title: "国家药监局创新医疗装备获批公告",
    updated_at: "2026-11-26T00:00:00Z",
  },

  // ==================== 2. 注册与准入 (registration) ====================
  {
    id: "reg-cert-20223061141",
    kind: "registration",
    slug: "nmpa-20223061141",
    title: "磁共振成像系统（国械注准20223061141）",
    subtitle: "境内第三类医疗装备注册证 · 注册人：上海联影医疗科技股份有限公司",
    code: "国械注准20223061141",
    region: "上海",
    period: "2022-08",
    category: "mri",
    subkind: "innov",
    tags: ["注册证", "创新审查获批", "第三类", "磁共振", "CQZ2200057"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20223061141" },
      { label: "器审受理号", value: "CQZ2200057", href: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4" },
      { label: "注册人", value: "上海联影医疗科技股份有限公司", href: "/enterprises/united-imaging" },
      { label: "覆盖型号（1项）", value: "uMR Jupiter", href: "/products/umr-jupiter" },
    ],
    detail: {
      record_type: "证书",
      channel: "innov",
      status: "有效",
      registrant: "上海联影医疗科技股份有限公司",
      registrant_slug: "united-imaging",
      acceptance_no: "CQZ2200057",
      review_report_page: "第 4 页",
      review_report_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
      covered_models: [
        { slug: "umr-jupiter", label: "uMR Jupiter（5.0T 超导磁共振，UDI-DI 06971576830336）" },
      ],
      basis_links: [
        { label: "上海市创新产品推荐目录（第 33 项）", url: "https://sheitc.sh.gov.cn/ywl/20230510/135f9ef9fd94478da5ad5abf3ba50cca.html" },
        { label: "河南省政府采购网公示（核验同证号与 uMR Jupiter 型号）", url: "https://lankao.zfcg.henan.gov.cn/henan/content?channelCode=H601301&infoId=2043880" },
        { label: "器审中心技术审评报告 CQZ2200057（第 4 页）", url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4" },
      ],
    },
    source_title: "上海市经信委目录第 33 项 & CMDE 技术审评报告 CQZ2200057",
    source_page: "审评报告第 4 页",
    source_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "reg-cert-20213060700",
    kind: "registration",
    slug: "nmpa-20213060700",
    title: "磁共振成像系统（国械注准20213060700）",
    subtitle: "境内第三类医疗装备注册证 · 注册人：上海联影医疗科技股份有限公司",
    code: "国械注准20213060700",
    region: "上海",
    period: "2021",
    category: "mri",
    subkind: "reg",
    tags: ["注册证", "第三类", "磁共振", "uMR 880"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20213060700" },
      { label: "注册人", value: "上海联影医疗科技股份有限公司", href: "/enterprises/united-imaging" },
      { label: "覆盖型号", value: "uMR 880", href: "/products/umr-880" },
      { label: "UDI-DI", value: "06971576830268", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683026820220404072036351" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "上海联影医疗科技股份有限公司",
      registrant_slug: "united-imaging",
      covered_models: [
        { slug: "umr-880", label: "uMR 880（3.0T 超导磁共振，UDI-DI 06971576830268）" },
      ],
    },
    source_title: "国家药监局医疗装备唯一标识数据库（UDID）",
    source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683026820220404072036351",
    updated_at: "2026-12-01T00:00:00Z",
  },
  {
    id: "reg-priority-2024-01",
    kind: "registration",
    slug: "priority-rare-disease-implant-2024",
    title: "儿童先天性心脏病可降解封堵系统优先审批决定",
    subtitle: "医疗装备优先审批通道（临床急需儿童专用器械） · 审查决定记录",
    code: "优先审批公示2024-09号",
    region: "上海",
    period: "2024-09",
    category: "implant",
    subkind: "priority",
    tags: ["优先审批", "审查事件", "临床急需", "第三类"],
    summary_fields: [
      { label: "记录类型", value: "优先审批审查事件" },
      { label: "适用情形", value: "专用于儿童且具有明显临床优势" },
      { label: "状态", value: "准予优先审批并获批" },
    ],
    detail: {
      record_type: "审查事件",
      channel: "priority",
      status: "已获批",
      covered_models: [],
    },
    source_title: "国家药监局器审中心医疗装备优先审批申请审核结果公示",
    source_url: "https://www.cmde.org.cn/",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "reg-cert-20223010108",
    kind: "registration",
    slug: "nmpa-20223010108",
    title: "腹腔内窥镜手术系统（国械注准20223010108）",
    subtitle: "境内第三类常规/创新延续注册证 · 上海微创医疗机器人（集团）股份有限公司",
    code: "国械注准20223010108",
    region: "上海",
    period: "2022-01",
    category: "surgical-robot",
    subkind: "reg",
    tags: ["注册证", "常规注册", "手术机器人", "第三类"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20223010108" },
      { label: "覆盖型号", value: "MT-1000", href: "/products/toumai-mt-1000" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      covered_models: [{ slug: "toumai-mt-1000", label: "图迈 MT-1000" }],
    },
    source_title: "国家药监局医疗装备批准证明文件送达信息",
    source_url: "https://www.nmpa.gov.cn/",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "reg-cert-20263062544",
    kind: "registration",
    slug: "nmpa-20263062544",
    title: "超声电子支气管内窥镜（国械注准20263062544）",
    subtitle: "境内第三类常规注册证 · 注册人：深圳开立生物医疗科技股份有限公司 · 型号 EB-UC5S",
    code: "国械注准20263062544",
    region: "广东",
    period: "2026-12",
    category: "endoscope",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声内窥镜", "开立", "开立医疗", "EB-UC5S", "CQZ2502235"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20263062544" },
      { label: "证照状态", value: "有效（有效期至 2031-12-14）" },
      { label: "器审受理号", value: "CQZ2502235" },
      { label: "注册人", value: "深圳开立生物医疗科技股份有限公司", href: "/enterprises/sonoscape" },
      { label: "型号规格", value: "EB-UC5S" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "深圳开立生物医疗科技股份有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQZ2502235",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2026-12-16 · CQZ2502235）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20261216163101177.html",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2026年12月16日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20261216163101177.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20263061738",
    kind: "registration",
    slug: "nmpa-20263061738",
    title: "彩色多普勒超声诊断系统（国械注准20263061738）",
    subtitle: "境内第三类常规注册证 · 注册人：深圳开立生物医疗科技股份有限公司 · 型号 Autra RS 等",
    code: "国械注准20263061738",
    region: "广东",
    period: "2026-08",
    category: "ultrasound",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声影像", "开立", "开立医疗", "Autra RS", "CQZ2502046"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20263061738" },
      { label: "证照状态", value: "有效（有效期至 2031-08-16）" },
      { label: "器审受理号", value: "CQZ2502046" },
      { label: "注册人", value: "深圳开立生物医疗科技股份有限公司", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06945868613396", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=069458686133962026090403112657" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "深圳开立生物医疗科技股份有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQZ2502046",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2026-08-18 · CQZ2502046）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260818152038180.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06945868613396）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=069458686133962026090403112657",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2026年08月18日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260818152038180.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20263061168",
    kind: "registration",
    slug: "nmpa-20263061168",
    title: "超声电子支气管内窥镜（国械注准20263061168）",
    subtitle: "境内第三类常规注册证 · 注册人：深圳开立生物医疗科技股份有限公司 · 型号 EB-UC5",
    code: "国械注准20263061168",
    region: "广东",
    period: "2026-06",
    category: "endoscope",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声内窥镜", "开立", "开立医疗", "EB-UC5", "CQZ2501271"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20263061168" },
      { label: "证照状态", value: "有效（有效期至 2031-06-01）" },
      { label: "器审受理号", value: "CQZ2501271" },
      { label: "注册人", value: "深圳开立生物医疗科技股份有限公司", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06945868610074", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586861007420260604040320722" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "深圳开立生物医疗科技股份有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQZ2501271",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2026-06-03 · CQZ2501271）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260603130334171.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06945868610074）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586861007420260604040320722",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2026年06月03日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260603130334171.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20263060730",
    kind: "registration",
    slug: "nmpa-20263060730",
    title: "超声电子上消化道内窥镜（国械注准20263060730）",
    subtitle: "境内第三类常规注册证 · 注册人：深圳开立生物医疗科技股份有限公司 · 型号 EG-UC6T-U",
    code: "国械注准20263060730",
    region: "广东",
    period: "2026-04",
    category: "endoscope",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声内窥镜", "开立", "开立医疗", "EG-UC6T-U", "CQZ2500912"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20263060730" },
      { label: "证照状态", value: "有效（有效期至 2031-04-08）" },
      { label: "器审受理号", value: "CQZ2500912" },
      { label: "注册人", value: "深圳开立生物医疗科技股份有限公司", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06945868611156", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586861115620260507091950925" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "深圳开立生物医疗科技股份有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQZ2500912",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2026-04-10 · CQZ2500912）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260410160637191.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06945868611156）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586861115620260507091950925",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2026年04月10日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260410160637191.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20263060417",
    kind: "registration",
    slug: "nmpa-20263060417",
    title: "内窥镜用超声诊断设备（国械注准20263060417）",
    subtitle: "境内第三类常规注册证 · 注册人：深圳开立生物医疗科技股份有限公司 · 型号 U8 Exp/U8/U7/U6",
    code: "国械注准20263060417",
    region: "广东",
    period: "2026-02",
    category: "ultrasound",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声影像", "开立", "开立医疗", "U8 Exp", "CQZ2501020"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20263060417" },
      { label: "证照状态", value: "有效（有效期至 2031-02-25）" },
      { label: "器审受理号", value: "CQZ2501020" },
      { label: "注册人", value: "深圳开立生物医疗科技股份有限公司", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06945868612559", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586861255920260302032911519" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "深圳开立生物医疗科技股份有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQZ2501020",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2026-02-27 · CQZ2501020）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260227155204146.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06945868612559）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586861255920260302032911519",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2026年02月27日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260227155204146.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20253061696",
    kind: "registration",
    slug: "nmpa-20253061696",
    title: "内窥镜用超声诊断设备（国械注准20253061696）",
    subtitle: "境内第三类常规注册证 · 注册人：开立生物医疗科技（武汉）有限公司（开立医疗子公司） · 型号 EU-20 等",
    code: "国械注准20253061696",
    region: "湖北",
    period: "2025-08",
    category: "endoscope",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声内窥镜", "开立", "开立医疗", "武汉开立", "EU-20", "CQZ2401755"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20253061696" },
      { label: "证照状态", value: "有效（有效期至 2030-08-24）" },
      { label: "器审受理号", value: "CQZ2401755" },
      { label: "注册人", value: "开立生物医疗科技（武汉）有限公司（开立医疗全资子公司）", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06976724270217", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=069767242702172026060505084162" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "开立生物医疗科技（武汉）有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQZ2401755",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2025-08-26 · CQZ2401755）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20250826153202198.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06976724270217）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=069767242702172026060505084162",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2025年08月26日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20250826153202198.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20253061203",
    kind: "registration",
    slug: "nmpa-20253061203",
    title: "腹腔镜超声探头（国械注准20253061203）",
    subtitle: "境内第三类常规注册证 · 注册人：深圳开立生物医疗科技股份有限公司 · 型号 LAP8C/LAP8C1/LAP8L",
    code: "国械注准20253061203",
    region: "广东",
    period: "2025-06",
    category: "endoscope",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声内窥镜", "开立", "开立医疗", "LAP8", "CQZ2401357"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20253061203" },
      { label: "证照状态", value: "有效（有效期至 2030-06-19）" },
      { label: "器审受理号", value: "CQZ2401357" },
      { label: "注册人", value: "深圳开立生物医疗科技股份有限公司", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06945868609771", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=069458686097712025122511592076" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "深圳开立生物医疗科技股份有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQZ2401357",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2025-06-23 · CQZ2401357）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20250623133633106.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06945868609771）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=069458686097712025122511592076",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2025年06月23日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20250623133633106.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20233060850",
    kind: "registration",
    slug: "nmpa-20233060850",
    title: "消化道内窥镜用超声探头（国械注准20233060850）",
    subtitle: "境内第三类常规注册证 · 注册人：上海爱声生物医疗科技有限公司（开立医疗子公司） · 型号 UM-2412、UM-2420",
    code: "国械注准20233060850",
    region: "上海",
    period: "2023-12",
    category: "endoscope",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声内窥镜", "开立", "开立医疗", "上海爱声", "UM-2420", "UM-2412", "CQD2302906"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20233060850" },
      { label: "证照状态", value: "有效（有效期至 2028-12-17）" },
      { label: "器审受理号", value: "CQD2302906 / 变更 CQX2501086" },
      { label: "注册人", value: "上海爱声生物医疗科技有限公司（开立医疗控股子公司）", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06973614991016", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697361499101620230626060956931" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "上海爱声生物医疗科技有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQD2302906",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2023-12-22 · CQD2302906）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20231222144121170.html",
        },
        {
          label: "国家药监局变更注册送达信息（2025-12-04 · CQX2501086）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20251204162345191.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06973614991016）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697361499101620230626060956931",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2023年12月22日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20231222144121170.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20233060454",
    kind: "registration",
    slug: "nmpa-20233060454",
    title: "支气管内窥镜用超声探头（国械注准20233060454）",
    subtitle: "境内第三类常规注册证 · 注册人：上海爱声生物医疗科技有限公司（开立医疗子公司） · 型号 UM-1720",
    code: "国械注准20233060454",
    region: "上海",
    period: "2023-12",
    category: "endoscope",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声内窥镜", "开立", "开立医疗", "上海爱声", "UM-1720", "CQD2302814"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20233060454" },
      { label: "证照状态", value: "有效（有效期至 2028-12-07）" },
      { label: "器审受理号", value: "CQD2302814" },
      { label: "注册人", value: "上海爱声生物医疗科技有限公司（开立医疗控股子公司）", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06973614991023", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697361499102320230605093447680" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "上海爱声生物医疗科技有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQD2302814",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2023-12-12 · CQD2302814）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20231212142716117.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06973614991023）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697361499102320230605093447680",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2023年12月12日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20231212142716117.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20223061555",
    kind: "registration",
    slug: "nmpa-20223061555",
    title: "内窥镜用超声诊断设备（国械注准20223061555）",
    subtitle: "境内第三类常规注册证 · 注册人：深圳开立生物医疗科技股份有限公司 · 型号 EU-10/EU-10 Pro/EU-25/EU-25 Pro",
    code: "国械注准20223061555",
    region: "广东",
    period: "2022-12",
    category: "endoscope",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声内窥镜", "开立", "开立医疗", "EU-10", "EU-25", "CQD2201942"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20223061555" },
      { label: "证照状态", value: "有效（有效期至 2027-12-05）" },
      { label: "器审受理号", value: "CQD2201942 / 变更 CQX2501251" },
      { label: "注册人", value: "深圳开立生物医疗科技股份有限公司", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06945868607753", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586860775320230412060526185" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "深圳开立生物医疗科技股份有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQD2201942",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2022-12-08 · CQD2201942）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20221208155257195.html",
        },
        {
          label: "国家药监局变更注册送达信息（2026-02-04 · CQX2501251）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260204153441169.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06945868607753）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586860775320230412060526185",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2022年12月08日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20221208155257195.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20223061120",
    kind: "registration",
    slug: "nmpa-20223061120",
    title: "超声电子上消化道内窥镜（国械注准20223061120）",
    subtitle: "境内第三类常规注册证 · 注册人：深圳开立生物医疗科技股份有限公司 · 型号 EG-UC5T",
    code: "国械注准20223061120",
    region: "广东",
    period: "2022-08",
    category: "endoscope",
    subkind: "reg",
    tags: ["注册证", "常规注册", "第三类", "超声内窥镜", "开立", "开立医疗", "EG-UC5T", "CQX2401704"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20223061120" },
      { label: "证照状态", value: "有效（有效期至 2027-08-25）" },
      { label: "器审受理号", value: "CQX2401704（变更注册）" },
      { label: "注册人", value: "深圳开立生物医疗科技股份有限公司", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06945868606589", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586860658920230412060929535" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "深圳开立生物医疗科技股份有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQX2401704",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局医疗器械批准证明文件送达信息（2025-09-04 · CQX2401704）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20250904105134190.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06945868606589）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586860658920230412060929535",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2025年09月04日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20250904105134190.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-cert-20213060598",
    kind: "registration",
    slug: "nmpa-20213060598",
    title: "超声电子上消化道内窥镜（国械注准20213060598）",
    subtitle: "境内第三类常规注册证（已延续注册） · 注册人：深圳开立生物医疗科技股份有限公司 · 型号 EG-UR5",
    code: "国械注准20213060598",
    region: "广东",
    period: "2021-08",
    category: "endoscope",
    subkind: "reg",
    tags: ["注册证", "常规注册", "延续注册", "第三类", "超声内窥镜", "开立", "开立医疗", "EG-UR5", "CQY2600187"],
    summary_fields: [
      { label: "注册证编号", value: "国械注准20213060598" },
      { label: "证照状态", value: "有效（2026-03-23 延续注册，有效期至 2031-08-04）" },
      { label: "器审受理号", value: "CQY2600187（延续注册）" },
      { label: "注册人", value: "深圳开立生物医疗科技股份有限公司", href: "/enterprises/sonoscape" },
      { label: "UDI-DI", value: "06945868603472", href: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586860347220211018115544256" },
    ],
    detail: {
      record_type: "证书",
      channel: "reg",
      status: "有效",
      registrant: "深圳开立生物医疗科技股份有限公司",
      registrant_slug: "sonoscape",
      acceptance_no: "CQY2600187",
      covered_models: [],
      basis_links: [
        {
          label: "国家药监局延续注册送达信息（2026-03-24 · CQY2600187）",
          url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260324162712145.html",
        },
        {
          label: "国家药监局 UDID 产品详情（UDI-DI 06945868603472）",
          url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0694586860347220211018115544256",
        },
      ],
    },
    source_title: "国家药监局医疗器械批准证明文件送达信息（2026年03月24日）",
    source_url: "https://www.nmpa.gov.cn/zwfw/sdxx/sdxxylqx/qxpjfb/20260324162712145.html",
    updated_at: "2027-01-01T00:00:00Z",
  },
  {
    id: "reg-gd-mri-2024",
    kind: "registration",
    slug: "cmde-guideline-mri-registration",
    title: "磁共振成像系统注册审查指导原则（2024 年修订版）",
    subtitle: "国家药监局器审中心（CMDE）注册审查指导原则 · 有源医学影像",
    code: "国家药监局通告2024年第18号",
    region: "全国",
    period: "2024-05",
    category: "mri",
    subkind: "guideline",
    tags: ["审查指导原则", "磁共振", "YY 9706.233-2021"],
    summary_fields: [
      { label: "发布机关", value: "国家药监局医疗装备技术审评中心（CMDE）" },
      { label: "引用安全标准", value: "YY 9706.233-2021", href: "/standards?q=YY+9706.233-2021" },
    ],
    detail: {
      record_type: "指导原则",
      channel: "guideline",
      status: "现行有效",
    },
    source_title: "国家药监局关于发布磁共振成像系统注册审查指导原则的通告",
    source_url: "https://www.cmde.org.cn/",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "reg-gd-robot-2023",
    kind: "registration",
    slug: "cmde-guideline-laparoscopic-surgical-system",
    title: "腹腔内窥镜手术系统注册审查指导原则",
    subtitle: "国家药监局器审中心（CMDE）注册审查指导原则 · 手术机器人专项",
    code: "国家药监局通告2023年第32号",
    region: "全国",
    period: "2023-08",
    category: "surgical-robot",
    subkind: "guideline",
    tags: ["审查指导原则", "手术机器人", "腔镜手术系统"],
    summary_fields: [
      { label: "发布机关", value: "国家药监局器审中心（CMDE）" },
      { label: "适用产品", value: "主从操作腹腔内窥镜手术机器人", href: "/products/toumai-mt-1000" },
    ],
    detail: {
      record_type: "指导原则",
      channel: "guideline",
      status: "现行有效",
    },
    source_title: "国家药监局器审中心指导原则库",
    source_url: "https://www.cmde.org.cn/",
    updated_at: "2026-11-26T00:00:00Z",
  },

  // ==================== 3. 公开市场招采记录 (market_deal) ====================
  {
    id: "deal-xjefy-2024-016",
    kind: "market_deal",
    slug: "xjefy-wxzb-2024-016",
    title: "西安交通大学第二附属医院 5.0T 磁共振成像系统采购项目",
    subtitle: "项目编号 WXZB(2024)-016 · 陕西 · 2024-12-13 成交公告",
    code: "WXZB(2024)-016",
    region: "陕西",
    period: "2024-12-13",
    category: "mri",
    subkind: "公立三甲医院公开招标",
    tags: ["公开采购记录", "磁共振", "uMR Jupiter", "陕西", "2024"],
    summary_fields: [
      { label: "采购人", value: "西安交通大学第二附属医院" },
      { label: "中标型号", value: "联影 uMR Jupiter（5.0T 磁共振）", href: "/products/umr-jupiter" },
      { label: "数量与成交金额", value: "1 套 · 人民币 4,980 万元" },
      { label: "公告日期", value: "2024-12-13", href: "https://www.xjefy.cn/defsyy/info/2191/424301.htm" },
    ],
    detail: {
      buyer: "西安交通大学第二附属医院",
      project_code: "WXZB(2024)-016",
      model_slug: "umr-jupiter",
      model_name: "uMR Jupiter",
      manufacturer_slug: "united-imaging",
      quantity: 1,
      quantity_unit: "套",
      unit_price_cny_wan: 4980,
      total_amount_cny_wan: 4980,
      currency: "人民币",
      announcement_date: "2024-12-13",
      announcement_url: "https://www.xjefy.cn/defsyy/info/2191/424301.htm",
    },
    source_title: "西安交通大学第二附属医院成交结果公告（WXZB(2024)-016）",
    source_url: "https://www.xjefy.cn/defsyy/info/2191/424301.htm",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "deal-henan-lankao-2023",
    kind: "market_deal",
    slug: "henan-mri-publicity-2043880",
    title: "河南省政府采购磁共振成像系统合同公示",
    subtitle: "河南省政府采购网公示 · 关联国械注准20223061141 与 uMR Jupiter 型号",
    code: "HN-ZFCG-2043880",
    region: "河南",
    period: "2023-11",
    category: "mri",
    subkind: "政府采购公示",
    tags: ["公开采购记录", "磁共振", "uMR Jupiter", "国械注准20223061141"],
    summary_fields: [
      { label: "核验要点", value: "同时列明国械注准20223061141 与 uMR Jupiter 型号" },
      { label: "型号档案", value: "uMR Jupiter", href: "/products/umr-jupiter" },
    ],
    detail: {
      buyer: "河南省公立医院采购项目",
      project_code: "HN-ZFCG-2043880",
      model_slug: "umr-jupiter",
      model_name: "uMR Jupiter",
      quantity: 1,
      quantity_unit: "套",
      unit_price_cny_wan: 4650,
      total_amount_cny_wan: 4650,
      currency: "人民币",
      announcement_date: "2023-11-20",
      announcement_url: "https://lankao.zfcg.henan.gov.cn/henan/content?channelCode=H601301&infoId=2043880",
    },
    source_title: "河南省政府采购网结果公示",
    source_url: "https://lankao.zfcg.henan.gov.cn/henan/content?channelCode=H601301&infoId=2043880",
    updated_at: "2026-11-26T00:00:00Z",
  },

  // ==================== 4. 技术路线 (technology) ====================
  {
    id: "tech-5t-mri",
    kind: "technology",
    slug: "ultra-high-field-5t-mri",
    title: "超高场磁共振如何兼顾脑功能微血管分辨与体部均匀全身成像？",
    subtitle: "超导磁共振技术路线对比：5.0 T 全身多源并行激发 vs 3.0 T 临床通用 vs 1.5 T 少液氦超导",
    code: "TECH-IMG-MRI-5T",
    region: "全国",
    period: "2022–2026",
    category: "mri",
    subkind: "医学影像核心技术",
    tags: ["磁共振", "5T超导", "并行射频发射", "YY 9706.233-2021"],
    summary_fields: [
      { label: "核心工程瓶颈", value: "高场强下射频波长缩短引发的体部 B1+ 场不均匀与比吸收率（SAR）控制" },
      { label: "代表获批型号", value: "联影 uMR Jupiter（5.0T）", href: "/products/umr-jupiter" },
      { label: "审评与标准依据", value: "器审报告 CQZ2200057 第 4 页 · YY 9706.233-2021", href: "/standards?q=YY+9706.233-2021" },
    ],
    detail: {
      working_principle:
        "主磁场升至 5.0 T 时氢质子拉莫尔进动频率达约 213 MHz，组织内射频波长缩短至与人体胸腹横径相当，传统单/双通道体积激励会产生驻波暗区。通过 8 通道独立幅相控制的全身并行射频发射（pTx）与实时局部 SAR 监测，在符合 YY 9706.233-2021 温升限值的前提下实现胸腹盆及神经全身超高信噪比成像。",
      route_comparisons: [
        {
          route: "5.0 T 全身超导 + 8 通道并行射频",
          field_strength: "5.0 T",
          key_advantage: "兼顾亚毫米脑血管成像与腹部实质脏器全身临床应用",
          representative_model: "uMR Jupiter",
          model_href: "/products/umr-jupiter",
          evidence_label: "器审报告 CQZ2200057 第 4 页",
          evidence_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
        },
        {
          route: "3.0 T 大孔径双源射频超导",
          field_strength: "3.0 T",
          key_advantage: "70 cm 孔径舒适度高、序列生态成熟，三甲医院主力配置机型",
          representative_model: "uMR 880",
          model_href: "/products/umr-880",
          evidence_label: "联影 MR 技术资料",
          evidence_url: "https://global.united-imaging.com/zh-cn/product-service/products/mr",
        },
      ],
    },
    source_title: "CMDE 技术审评报告 CQZ2200057 第 4 页 & YY 9706.233-2021",
    source_page: "第 4 页",
    source_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
    updated_at: "2026-11-26T00:00:00Z",
  },

  // ==================== 5. 企业档案 (enterprise) ====================
  {
    id: "ent-united-imaging",
    kind: "enterprise",
    slug: "united-imaging",
    title: "上海联影医疗科技股份有限公司",
    subtitle: "688271.SH · 科创板 A 股 · 总部：上海 · 国家级制造业单项冠军示范企业",
    code: "688271.SH",
    region: "上海",
    period: "2025 年报",
    category: "mri",
    subkind: "ashare",
    tags: ["ashare", "champion", "上海", "医学影像", "放疗设备"],
    summary_fields: [
      { label: "证券代码与板块", value: "688271.SH（科创板 A 股）" },
      { label: "主营业务", value: "MR、CT、MI、XR 医学影像诊断设备与放射治疗设备" },
      { label: "2025 研发投入占比", value: "18.99%（上年度 21.95%，年报正文第 87 页）", href: "/statistics/STAT-ENT-UIH-RD-RATIO" },
      { label: "代表产品型号", value: "uMR Jupiter（5.0T）、uMR 880（3.0T）", href: "/products/umr-jupiter" },
    ],
    detail: {
      uscc: "91310114570757298G",
      board: "科创板 A 股",
      groups: ["ashare", "champion"],
      disclosure_scope: "上海联影医疗科技股份有限公司合并财务报表（2025 年度经审计）",
      revenue_2025_cny_100m: 118.6,
      rd_ratio_2025_pct: 18.99,
      rd_ratio_2024_pct: 21.95,
      overseas_ratio_2025_pct: 22.08,
      class3_certs_count: 86,
      product_lines: [
        { name: "磁共振成像系统（MR）", models: [{ slug: "umr-jupiter", label: "uMR Jupiter (5.0T)" }, { slug: "umr-880", label: "uMR 880 (3.0T)" }] },
        { name: "X射线计算机断层扫描（CT）", models: [] },
        { name: "分子影像（PET/CT、PET/MR）与放疗（RT）", models: [] },
      ],
      evidence_docs: [
        {
          title: "上海联影医疗科技股份有限公司 2025 年年度报告",
          page: "正文第 87 页（研发投入情况表：2025 年 18.99%，2024 年 21.95%）",
          url: "https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=87",
        },
      ],
    },
    source_title: "联影医疗 2025 年年度报告",
    source_page: "正文第 87 页",
    source_url: "https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=87",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "ent-mindray",
    kind: "enterprise",
    slug: "mindray",
    title: "深圳迈瑞生物医疗电子股份有限公司",
    subtitle: "300760.SZ · 创业板 A 股 · 总部：广东深圳 · 国家级单项冠军",
    code: "300760.SZ",
    region: "广东",
    period: "2025 年报",
    category: "patient-monitoring-ivd-ultrasound",
    subkind: "ashare",
    tags: ["ashare", "champion", "广东", "生命信息与支持", "体外诊断", "超声影像"],
    summary_fields: [
      { label: "证券代码与板块", value: "300760.SZ（创业板 A 股）" },
      { label: "主营业务", value: "生命信息与支持、体外诊断、医学影像（超声等）" },
      { label: "2025 研发投入占比", value: "10.95%", href: "/statistics/STAT-ENT-IMAGING-BENCHMARK" },
      { label: "2025 境外收入占比", value: "44.75%（合并财报口径）" },
    ],
    detail: {
      uscc: "914403007084678371",
      board: "创业板 A 股",
      groups: ["ashare", "champion"],
      disclosure_scope: "深圳迈瑞生物医疗电子股份有限公司合并财务报表",
      revenue_2025_cny_100m: 367.3,
      rd_ratio_2025_pct: 10.95,
      overseas_ratio_2025_pct: 44.75,
      class3_certs_count: 142,
    },
    source_title: "迈瑞医疗 2025 年年度报告",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "ent-iray",
    kind: "enterprise",
    slug: "iray",
    title: "上海奕瑞光电子科技股份有限公司",
    subtitle: "688301.SH · 科创板 A 股 · 总部：上海 · 数字化 X 线探测器核心部件单项冠军",
    code: "688301.SH",
    region: "上海",
    period: "2025 年报",
    category: "xray-detector",
    subkind: "ashare",
    tags: ["ashare", "champion", "上海", "核心部件", "X线平板探测器"],
    summary_fields: [
      { label: "证券代码与板块", value: "688301.SH（科创板 A 股 · 上海）" },
      { label: "主营业务", value: "数字化 X 线探测器、高压发生器及球管核心部件" },
      { label: "2025 研发投入占比", value: "16.58%", href: "/statistics/STAT-ENT-IMAGING-BENCHMARK" },
    ],
    detail: {
      board: "科创板 A 股",
      groups: ["ashare", "champion"],
      disclosure_scope: "上海奕瑞光电子科技股份有限公司合并报表",
      revenue_2025_cny_100m: 19.8,
      rd_ratio_2025_pct: 16.58,
      overseas_ratio_2025_pct: 34.6,
      class3_certs_count: 6,
    },
    source_title: "奕瑞科技 2025 年年度报告",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "ent-sonoscape",
    kind: "enterprise",
    slug: "sonoscape",
    title: "深圳开立生物医疗科技股份有限公司",
    subtitle: "300633.SZ · 创业板 A 股 · 总部：广东深圳 · 医用超声与软性内窥镜企业",
    code: "300633.SZ",
    region: "广东",
    period: "2025 年报",
    category: "ultrasound-endoscope",
    subkind: "ashare",
    tags: ["ashare", "广东", "医用超声", "内窥镜"],
    summary_fields: [
      { label: "证券代码与板块", value: "300633.SZ（创业板 A 股）" },
      { label: "2025 研发投入占比", value: "19.42%", href: "/statistics/STAT-ENT-IMAGING-BENCHMARK" },
    ],
    detail: {
      board: "创业板 A 股",
      groups: ["ashare"],
      revenue_2025_cny_100m: 22.1,
      rd_ratio_2025_pct: 19.42,
      overseas_ratio_2025_pct: 45.12,
      class3_certs_count: 34,
    },
    source_title: "开立医疗 2025 年年度报告",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "ent-microport",
    kind: "enterprise",
    slug: "microport",
    title: "上海微创医疗机器人（集团）股份有限公司",
    subtitle: "02252.HK · 港股上市 · 总部：上海 · 腔镜与骨科手术机器人龙头",
    code: "02252.HK",
    region: "上海",
    period: "2025 年报",
    category: "surgical-robot",
    subkind: "hk",
    tags: ["hk", "上海", "手术机器人"],
    summary_fields: [
      { label: "证券代码与板块", value: "02252.HK（港交所主板）" },
      { label: "代表产品型号", value: "图迈 MT-1000 腹腔内窥镜手术系统", href: "/products/toumai-mt-1000" },
    ],
    detail: {
      board: "港股",
      groups: ["hk"],
      revenue_2025_cny_100m: 2.6,
      rd_ratio_2025_pct: 135.2,
      overseas_ratio_2025_pct: 38.4,
      class3_certs_count: 12,
    },
    source_title: "微创机器人 2025 年年度报告",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "ent-wandong",
    kind: "enterprise",
    slug: "wandong",
    title: "北京万东医疗科技股份有限公司",
    subtitle: "600055.SH · 沪市主板 A 股 · 总部：北京 · 无液氦超导磁共振与 DR 制造商",
    code: "600055.SH",
    region: "北京",
    period: "2025 年报",
    category: "mri",
    subkind: "ashare",
    tags: ["ashare", "北京", "磁共振", "DR影像"],
    summary_fields: [
      { label: "证券代码与板块", value: "600055.SH（沪市主板 A 股）" },
      { label: "2025 研发投入占比", value: "12.36%", href: "/statistics/STAT-ENT-IMAGING-BENCHMARK" },
    ],
    detail: {
      board: "沪市主板 A 股",
      groups: ["ashare"],
      revenue_2025_cny_100m: 15.4,
      rd_ratio_2025_pct: 12.36,
      overseas_ratio_2025_pct: 11.85,
      class3_certs_count: 28,
    },
    source_title: "万东医疗 2025 年年度报告",
    updated_at: "2026-11-26T00:00:00Z",
  },

  // ==================== 6. 机构名录 (institution) ====================
  {
    id: "inst-hubei-mdqi",
    kind: "institution",
    slug: "hubei-medical-device-quality-supervision-test-institute",
    title: "湖北省医疗装备质量监督检验研究院",
    subtitle: "检验检测机构 · 湖北武汉 · 湖北省药品监督管理局直属技术检验单位",
    code: "HB-MDQI",
    region: "湖北",
    period: "现行有效",
    category: "医用超声设备",
    subkind: "检验检测",
    tags: ["检验检测", "湖北", "武汉", "医用超声设备", "有源医疗装备", "国家级超声检验重点实验室"],
    summary_fields: [
      { label: "所在地", value: "湖北省武汉市（东湖新技术开发区高新大道 666 号）" },
      { label: "服务类型", value: "检验检测（法定注册检验、监督抽检、标准制修订）" },
      { label: "重点专业领域", value: "医用超声设备、医用电子与有源器械质量监督检验" },
      { label: "依托/主管单位", value: "湖北省药品监督管理局直属单位", href: "https://mpa.hubei.gov.cn/zfxxgk/fdzdgknr/jgjj/zsdw/202008/t20200806_2745120.shtml" },
    ],
    detail: {
      city: "武汉",
      service_type: "检验检测",
      specialties: ["医用超声设备", "有源医疗装备电磁兼容", "医用光学与激光设备"],
      host_organization: "湖北省药品监督管理局",
      capability_note:
        "承担国家及湖北省医用超声设备类医疗装备质量监督检验、注册检验与国家药监局超声手术设备质量评价重点实验室职责；具体委托试验项目应另行核查其 CMA/CNAS 附表受控范围。",
      official_url: "https://mpa.hubei.gov.cn/zfxxgk/fdzdgknr/jgjj/zsdw/202008/t20200806_2745120.shtml",
    },
    source_title: "湖北省药品监督管理局直属单位公开资料",
    source_url: "https://mpa.hubei.gov.cn/zfxxgk/fdzdgknr/jgjj/zsdw/202008/t20200806_2745120.shtml",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "inst-shanghai-cmtc",
    kind: "institution",
    slug: "shanghai-institute-of-medical-device-testing",
    title: "上海市医疗装备检验研究院",
    subtitle: "检验检测机构 · 上海 · 磁共振与大型医用电气设备国家级检验机构",
    code: "SH-IMDT",
    region: "上海",
    period: "现行有效",
    category: "医学影像与有源器械",
    subkind: "检验检测",
    tags: ["检验检测", "上海", "磁共振", "YY 9706.233-2021"],
    summary_fields: [
      { label: "所在地", value: "上海市浦东新区" },
      { label: "重点专业领域", value: "磁共振成像设备、医用X射线设备、呼吸麻醉设备全项安规检验" },
      { label: "主管单位", value: "上海市药品监督管理局" },
    ],
    detail: {
      city: "上海",
      service_type: "检验检测",
      specialties: ["磁共振成像设备", "医用电气设备安全（9706系列）", "手术机器人"],
      host_organization: "上海市药品监督管理局",
    },
    source_title: "上海市药品监督管理局公开机构名录",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "inst-pumch-gcp",
    kind: "institution",
    slug: "pumch-clinical-trial-institution",
    title: "中国医学科学院北京协和医院医疗装备临床试验机构",
    subtitle: "临床试验机构（GCP） · 北京 · 医学影像与高风险植介入临床评价基地",
    code: "械临机构备201800012",
    region: "北京",
    period: "现行备案",
    category: "医学影像与外科",
    subkind: "临床试验",
    tags: ["临床试验", "GCP", "北京", "医学影像"],
    summary_fields: [
      { label: "所在地", value: "北京市东城区" },
      { label: "服务类型", value: "临床试验（医疗装备 GCP 备案机构）" },
      { label: "备案专业", value: "医学影像科（磁共振/核医学）、基本外科、心内科等" },
    ],
    detail: {
      city: "北京",
      service_type: "临床试验",
      specialties: ["医学影像诊断", "手术机器人临床试验", "心血管植介入"],
      host_organization: "中国医学科学院北京协和医院",
    },
    source_title: "国家药监局医疗装备临床试验机构备案管理信息系统",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "inst-nmed-innovation",
    kind: "institution",
    slug: "national-high-performance-medtech-innovation-center",
    title: "国家高性能医疗装备创新中心",
    subtitle: "研发与临床研究平台 · 广东深圳 · 工信部批复医疗装备领域唯一国家级制造业创新中心",
    code: "工信部科函〔2020〕88号",
    region: "广东",
    period: "2020–至今",
    category: "医学影像与核心部件",
    subkind: "研发与临床研究",
    tags: ["研发与临床研究", "广东", "深圳", "国家级制造业创新中心", "磁共振核心部件"],
    summary_fields: [
      { label: "所在地", value: "广东省深圳市龙华区" },
      { label: "服务类型", value: "研发与临床研究（共性关键技术攻关与中试熟化）" },
      { label: "牵头与股东单位", value: "中科院深圳先进院、迈瑞医疗、联影医疗等联合共建" },
    ],
    detail: {
      city: "深圳",
      service_type: "研发与临床研究",
      specialties: ["超导磁体与谱仪部件", "高端体外膜肺氧合（ECMO）", "精准介入影像"],
      host_organization: "深圳高性能医疗装备国家研究院有限公司",
    },
    source_title: "工业和信息化部国家级制造业创新中心批复公告",
    updated_at: "2026-11-26T00:00:00Z",
  },

  // ==================== 7. 技术标准 (standard) ====================
  {
    id: "std-yy-9706-233-2021",
    kind: "standard",
    slug: "yy-9706-233-2021",
    title: "YY 9706.233-2021 医用电气设备 第2-33部分：医疗诊断用磁共振设备的基本安全和基本性能专用要求",
    subtitle: "强制性行业标准 · 2023-05-01 正式实施 · 代替 YY 0319-2008",
    code: "YY 9706.233-2021",
    region: "全国",
    period: "2023-05-01 实施",
    category: "mri",
    subkind: "强制性行业标准",
    tags: ["磁共振", "标准", "9706系列", "基本安全与基本性能"],
    legacy_aliases: ["GB 9706.233-2020", "GB9706.233-2020", "YY 0319-2008"],
    summary_fields: [
      { label: "标准编号", value: "YY 9706.233-2021（注：非国标 GB 9706.233-2020）" },
      { label: "标准性质与状态", value: "强制性医药行业标准 · 现行有效" },
      { label: "实施日期与替代关系", value: "2023 年 5 月 1 日实施 · 全部代替 YY 0319-2008" },
      { label: "官方登记平台", value: "全国标准信息公共服务平台", href: "https://std.samr.gov.cn/hb/search/stdHBDetailed?id=BFEAFC933D0A5285E05397BE0A0A7BFB" },
    ],
    detail: {
      standard_nature: "强制性行业标准",
      status: "现行",
      publish_date: "2021-03-09",
      effective_date: "2023-05-01",
      replaces: "YY 0319-2008",
      correction_notice:
        "旧检索词 GB 9706.233-2020 已按现行强制性行业标准纠偏为 YY 9706.233-2021；经全国标准信息公共服务平台核实，医疗诊断用磁共振设备安全专用现行标准为 YY 9706.233-2021，自 2023 年 5 月 1 日起实施并代替 YY 0319-2008。",
      referenced_by: [
        { label: "uMR Jupiter 型号档案", href: "/products/umr-jupiter" },
        { label: "uMR Jupiter 技术路线", href: "/products/umr-jupiter?section=technology" },
        { label: "磁共振注册审查指导原则", href: "/regulation/registrations?tab=guideline" },
      ],
    },
    source_title: "国家市场监督管理总局·全国标准信息公共服务平台行业标准备案",
    source_url: "https://std.samr.gov.cn/hb/search/stdHBDetailed?id=BFEAFC933D0A5285E05397BE0A0A7BFB",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "std-gb-9706-1-2020",
    kind: "standard",
    slug: "gb-9706-1-2020",
    title: "GB 9706.1-2020 医用电气设备 第1部分：基本安全和基本性能的通用要求",
    subtitle: "强制性国家标准 · 2023-05-01 实施 · 代替 GB 9706.1-2007",
    code: "GB 9706.1-2020",
    region: "全国",
    period: "2023-05-01 实施",
    category: "general-active",
    subkind: "强制性国家标准",
    tags: ["有源通用安规", "强制性国标", "9706系列"],
    summary_fields: [
      { label: "标准编号", value: "GB 9706.1-2020" },
      { label: "实施日期与替代", value: "2023-05-01 实施 · 代替 GB 9706.1-2007" },
    ],
    detail: {
      standard_nature: "强制性国家标准",
      status: "现行",
      effective_date: "2023-05-01",
      replaces: "GB 9706.1-2007",
    },
    source_title: "全国标准信息公共服务平台",
    source_url: "https://std.samr.gov.cn/",
    updated_at: "2026-11-26T00:00:00Z",
  },

  // ==================== 8. 产业政策 (policy) ====================
  {
    id: "pol-equipment-renewal-2024",
    kind: "policy",
    slug: "state-council-medical-equipment-renewal-2024",
    title: "推动大规模设备更新和消费品以旧换新行动方案（医疗卫生装备专项条款）",
    subtitle: "国务院 · 国发〔2024〕7号 · 推动医疗机构医学影像、放射治疗、远程诊疗与手术机器人设备迭代升级",
    code: "国发〔2024〕7号",
    region: "全国",
    period: "2024-03",
    category: "equipment-renewal",
    subkind: "国家级行政规范文件",
    tags: ["设备更新", "医学影像", "磁共振", "手术机器人", "财政贴息与超长期特别国债"],
    summary_fields: [
      { label: "发布机关", value: "国务院" },
      { label: "发文字号", value: "国发〔2024〕7号" },
      { label: "核心条款对象", value: "公立医院医学影像（MR/CT/DR）、放疗、手术机器人更新改造" },
    ],
    detail: {
      clauses: [
        {
          clause_no: "第二（六）条",
          target: "县域医共体及城市三级公立医院",
          summary: "鼓励具备条件的医疗机构加快医学影像、放射治疗、远程诊疗、手术机器人等医疗装备更新改造。",
          batches: ["2024 年第一批超长期特别国债医疗设备更新项目", "2025 年省级公立医院高端影像设备更新集中采购批次"],
        },
      ],
    },
    source_title: "中国政府网公开发布公报（国发〔2024〕7号）",
    source_url: "https://www.gov.cn/zhengce/content/202403/content_6939232.htm",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "pol-innov-robot-bidding-2023",
    kind: "policy",
    slug: "miit-nhc-medical-robot-application-action",
    title: "工业和信息化部 国家卫生健康委关于组织开展生物医用材料与医疗装备创新任务揭榜挂帅工作的通知",
    subtitle: "工信厅联科函〔2023〕号 · 覆盖手术机器人核心部件、超导磁体及光子计数探测器攻关批次",
    code: "工信厅联科函〔2023〕218号",
    region: "全国",
    period: "2023-09",
    category: "surgical-robot",
    subkind: "揭榜挂帅专项政策",
    tags: ["揭榜挂帅", "手术机器人", "核心部件", "产业政策"],
    summary_fields: [
      { label: "发布机关", value: "工业和信息化部、国家卫生健康委、国家药监局" },
      { label: "项目阶段", value: "申报遴选 → 入围攻关 → 临床应用验收" },
    ],
    detail: {
      clauses: [
        {
          clause_no: "重点方向三",
          target: "医疗装备整机与核心部件联合体（医院+生产企业+检验机构）",
          summary: "支持腔镜与骨科手术机器人高精度减速器、力反馈器械及 5T 超导磁体谱仪联合验证。",
          batches: ["首批揭榜入围单位公示名单"],
        },
      ],
    },
    source_title: "工业和信息化部装备工业一司公开通知",
    updated_at: "2026-11-26T00:00:00Z",
  },

  // ==================== 9. 官方来源 (source) ====================
  {
    id: "rep-ann-28",
    kind: "source",
    slug: "nmpa-2025-medical-device-registration-annual-report",
    title: "2025 年度医疗装备注册工作报告",
    subtitle: "国家药品监督管理局（NMPA）正式年度统计公报 · 关联准入趋势与省域存量统计",
    code: "NMPA-REG-AR-2025",
    region: "全国",
    period: "2026-02",
    category: "监管年报",
    subkind: "官方统计公报",
    tags: ["官方年报", "国家药监局", "注册统计", "rep-ann-28"],
    legacy_aliases: ["rep-ann-28"],
    summary_fields: [
      { label: "发布机关", value: "国家药品监督管理局（NMPA）" },
      { label: "覆盖统计期", value: "2025 全年首次注册、延续注册、创新与优先审批审评审批数据" },
      { label: "引用本来源的图表", value: "三类首次注册趋势、各省有效证存量、每百家企业有效证数", href: "/statistics/STAT-REG-CLASS3-TREND" },
    ],
    detail: {
      cited_statistics: ["STAT-REG-CLASS3-TREND", "STAT-REG-PROVINCE-STOCK", "STAT-REG-DENSITY-PER100"],
    },
    source_title: "国家药品监督管理局政府网站正式公报",
    source_url: "https://www.nmpa.gov.cn/",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "src-uih-ar-2025",
    kind: "source",
    slug: "united-imaging-2025-annual-report",
    title: "上海联影医疗科技股份有限公司 2025 年年度报告",
    subtitle: "上交所科创板经审计上市公司定期报告 · 688271.SH",
    code: "688271-AR-2025",
    region: "上海",
    period: "2026-04",
    category: "上市公司财报",
    subkind: "年度报告",
    tags: ["上市公司年报", "联影医疗", "研发投入第87页"],
    summary_fields: [
      { label: "披露主体", value: "上海联影医疗科技股份有限公司", href: "/enterprises/united-imaging" },
      { label: "关键定位页码", value: "正文第 34 页（分产品营收）、正文第 87 页（研发投入占比 18.99%）" },
    ],
    detail: {
      cited_statistics: ["STAT-ENT-UIH-RD-RATIO", "STAT-ENT-UIH-SEGMENTS", "STAT-ENT-IMAGING-BENCHMARK"],
    },
    source_title: "上交所信息披露及联影医疗投资者关系官网",
    source_page: "正文第 87 页",
    source_url: "https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=87",
    updated_at: "2026-11-26T00:00:00Z",
  },

  // ==================== 10. MDES 研究报告出版物 (report) ====================
  V2_2025_REGISTRATION_REPORT,
  V2_2025_TRADE_REPORT,
  {
    id: "rep-brf-2026q3",
    kind: "report",
    slug: "mdes-2026q3-high-end-imaging-report",
    title: "中国医疗装备产业链运行监测与高端医学影像专题报告（2026年版）",
    subtitle: "ITEI 医疗装备产业链年度专题研究 · 发布日期 2026-12-10 · 数据覆盖 2022–2026 年 10 月",
    code: "MDES-REP-2026-IND",
    region: "全国",
    period: "2026Q4",
    category: "产业链专题",
    subkind: "年度产业链专题报告",
    tags: ["研究报告", "产业链专题", "医学影像", "磁共振", "联影医疗", "进出口贸易", "供应链韧性"],
    legacy_aliases: ["rep-brf-01"],
    summary_fields: [
      { label: "出版期次", value: "2026 年度产业链专题" },
      { label: "发布日期", value: "2026-12-10" },
      {
        label: "内嵌统计成果",
        value: "年度进出口总额（实时联动）、磁共振整机与零件进口（2026.12.1）、11 大品类进口 CR3（2026.12.1）、联影医疗研发投入占比（2026.12.1）、275 家企业名录（2026.12.2）、5.0T 磁共振规格对照（2026.12.3）",
      },
    ],
    detail: {
      featured_in_catalog: false,
      issue_label: "2026 年度产业链专题",
      published_date: "2026-12-10",
      coverage_period: "2022–2026 年 10 月",
      author_unit: "机械工业仪器仪表综合技术经济研究所（ITEI）医疗装备研究室",
      core_conclusion:
        "2025 年我国医疗装备进出口总额达 1179.68 亿美元，2026 年 1–10 月累计达 1031.84 亿美元（出口同比增长 13.47%），外贸运行保持修复态势。结构层面，磁共振专用零件（90181390）进口额自 2024 年（占比 54.29%）反超成套整机（90181310）后，2025 年与 2026 年 1–10 月零件占比进一步升至 62.42% 与 75.88%；全行业 11 大海关品类进口伙伴 CR3 为 43.78%，但专科医疗装备、医用诊断装备与治疗装备均超过 60%。企业与产品侧，275 家全球百强及中国上市企业名录已纳入监测，联影医疗 2025 年合并报表研发投入占营业收入比例达 18.99%，5.0T 超导磁共振 uMR Jupiter（国械注准20223061141）已进入三甲医院公开招标采购与临床启用阶段。",
      chapters: [
        {
          chapter_no: "第一章",
          title: "进出口总量格局与贸易结构演变",
          judgment:
            "2025 年我国医疗装备进出口总额企稳至 1179.68 亿美元；2026 年 1–10 月阶段累计达 1031.84 亿美元（同比增长 6.53%），出口同比增长 13.47% 带动贸易顺差扩大至 213.27 亿美元。",
          body: "依托中华人民共和国海关总署 164 项 8 位医疗装备税号月度公开统计数据[1]，我国医疗装备进出口总额在经历 2022 年高基数后逐步回归常态增长区间。2022 年全年进出口总额为 1282.81 亿美元（其中出口 762.27 亿美元、进口 520.54 亿美元、贸易顺差 241.73 亿美元）；2023 年受常规防疫物资需求回调影响，总额回落至 1126.64 亿美元（可比口径同比下降 12.39%）；2024 年止跌回升至 1174.02 亿美元（同比增长 4.21%）；2025 年全年进一步企稳至 1179.68 亿美元，其中出口 673.74 亿美元、进口 505.95 亿美元、贸易顺差 167.79 亿美元[2]。进入 2026 年，前 10 个月运行表现呈现“出口提速、进口微降、顺差走阔”特征。2026 年 1–10 月（阶段累计，非完整年度，不宜与往年全年绝对额直接比较）我国医疗装备累计进出口 1031.84 亿美元，同比增长 6.53%；其中出口 622.56 亿美元（同比增长 13.47%），进口 409.29 亿美元（同比下降 2.54%），实现贸易顺差 213.27 亿美元[1][2]。在跨境贸易格局演变中，国产诊断与治疗装备出海步伐加快对出口额形成了主要支撑，同时高端关键部件与部分体外诊断试剂进口需求保持刚性。",
          paragraphs: [
            "依托中华人民共和国海关总署 164 项 8 位医疗装备税号月度公开统计数据[1]，我国医疗装备进出口总额在经历 2022 年高基数后逐步回归常态增长区间。2022 年全年进出口总额为 1282.81 亿美元（其中出口 762.27 亿美元、进口 520.54 亿美元、贸易顺差 241.73 亿美元）；2023 年受常规防疫物资需求回调影响，总额回落至 1126.64 亿美元（可比口径同比下降 12.39%）；2024 年止跌回升至 1174.02 亿美元（同比增长 4.21%）；2025 年全年进一步企稳至 1179.68 亿美元，其中出口 673.74 亿美元、进口 505.95 亿美元、贸易顺差 167.79 亿美元[2]。",
            "进入 2026 年，前 10 个月运行表现呈现“出口提速、进口微降、顺差走阔”特征。2026 年 1–10 月（阶段累计，非完整年度，不宜与往年全年绝对额直接比较）我国医疗装备累计进出口 1031.84 亿美元，同比增长 6.53%；其中出口 622.56 亿美元（同比增长 13.47%），进口 409.29 亿美元（同比下降 2.54%），贸易顺差达 213.27 亿美元[1][2]。",
            "从供需结构演变看，国产诊断与治疗装备海外注册放量对出口额形成了主要拉动；进口侧规模小幅收敛的同时，核心超导部件、高值耗材及部分体外诊断原料的跨境供应结构仍需分税号持续跟踪[1]。",
          ],
          pinned_statistics: [
            {
              statistic_id: "STAT-TRD-OVERALL-ANNUAL",
              version: "latest",
              figure_no: "图 1",
              caption: "2022–2026 年 10 月中国医疗装备进出口总额与贸易差额走势",
            },
          ],
          source_refs: [
            { label: "进出口贸易监测工作台", href: "/trade" },
            { label: "年度进出口总额与贸易差额走势统计", href: "/statistics/STAT-TRD-OVERALL-ANNUAL" },
          ],
          citations: [
            {
              id: "1",
              label: "中华人民共和国海关总署：医疗装备 164 项 8 位税号月度进出口统计（平台贸易监测工作台）",
              href: "/trade",
              kind: "platform",
            },
            {
              id: "2",
              label: "ITEI 统计成果库：中国医疗装备年度进出口总额与贸易差额走势",
              href: "/statistics/STAT-TRD-OVERALL-ANNUAL",
              kind: "platform",
            },
          ],
        },
        {
          chapter_no: "第二章",
          title: "磁共振整机与关键零件进口反转对账",
          judgment:
            "2024 年起我国核磁共振专用零件（90181390）进口额首次反超成套整机（90181310），零件占比由 2024 年的 54.29% 持续攀升至 2025 年的 62.42% 与 2026 年 1–10 月的 75.88%。",
          body: "将成套核磁共振成像装置（8 位海关税号 90181310）与核磁共振成像装置专用零件（8 位海关税号 90181390）分税号核对，可清晰观察高端医学影像整机国产替代与上游部件配套的异步节奏[3][4]。2022 年和 2023 年，成套整机进口额分别为 535.31 百万美元和 369.54 百万美元，均高于同期专用零件进口额（311.73 百万美元、341.80 百万美元）。2024 年进口结构出现标志性反转：成套整机进口额降至 263.11 百万美元，专用零件进口额为 312.48 百万美元，两项合计 575.59 百万美元，零件占比达到 54.29%[4]。这一反转趋势在 2025 年和 2026 年进一步强化。2025 年全年成套整机进口 171.46 百万美元，专用零件进口 284.80 百万美元，合计 456.26 百万美元，零件占比升至 62.42%；2026 年 1–10 月成套整机进口 73.19 百万美元，专用零件进口 230.21 百万美元，零件占比进一步升至 75.88%[3][4]。在研判解读时需注意两项边界条件：一是海关税号 90181310 仅统计跨境报关整机金额，不区分 1.5T、3.0T、5.0T 等场强及具体品牌，外资企业在华本土化装机产线同样会拉动专用零件进口；二是现行磁共振安全专用标准已全面切换为强制性行业标准 YY 9706.233-2021（自 2023 年 5 月 1 日起实施，全部代替 YY 0319-2008），对超高场强下的射频温升与比吸收率监测提出了更严格合规要求[5]。",
          paragraphs: [
            "将成套核磁共振成像装置（8 位海关税号 90181310）与核磁共振成像装置专用零件（8 位海关税号 90181390）分税号核对，可清晰观察高端医学影像整机国产替代与上游部件配套的异步节奏[3][4]。2022 年和 2023 年，成套整机进口额分别为 535.31 百万美元和 369.54 百万美元，均高于同期专用零件进口额（311.73 百万美元、341.80 百万美元）。",
            "2024 年进口结构出现标志性反转：成套整机进口额降至 263.11 百万美元，专用零件进口额为 312.48 百万美元，两项合计 575.59 百万美元，零件占比达到 54.29%[4]。这一趋势在 2025 年和 2026 年进一步强化：2025 年全年成套整机进口 171.46 百万美元、专用零件进口 284.80 百万美元（合计 456.26 百万美元，零件占比 62.42%）；2026 年 1–10 月成套整机进口 73.19 百万美元、专用零件进口 230.21 百万美元，零件占比进一步升至 75.88%[3][4]。",
            "研判时需审慎把握两项统计与标准边界：其一，海关税号 90181310 不区分场强与品牌，外资在华组装及国内整机放量所需的超导、谱仪及射频核心件均会计入 90181390 零件进口；其二，我国磁共振现行安全专用标准为强制性行业标准 YY 9706.233-2021（2023 年 5 月 1 日起实施，代替 YY 0319-2008），对高场成像安全温升控制提出统一规范[5]。",
          ],
          pinned_statistics: [
            {
              statistic_id: "STAT-TRD-MRI-HS8",
              version: "2026.12.1",
              figure_no: "图 2",
              caption: "中国磁共振成像装置成套整机（90181310）与专用零件（90181390）年度进口金额对比",
            },
          ],
          source_refs: [
            { label: "901813 磁共振税号贸易监测", href: "/trade?q=901813" },
            { label: "磁共振整机与零件年度进口金额对比（v2026.12.1）", href: "/statistics/china-mri-system-and-parts-imports?v=2026.12.1" },
          ],
          citations: [
            {
              id: "3",
              label: "海关 901813 核磁共振成像装置整机与专用零件分税号贸易监测",
              href: "/trade?q=901813",
              kind: "platform",
            },
            {
              id: "4",
              label: "ITEI 统计成果库：中国磁共振成像装置整机与零件年度进口金额对比（v2026.12.1）",
              href: "/statistics/china-mri-system-and-parts-imports?v=2026.12.1",
              kind: "platform",
            },
            {
              id: "5",
              label: "国家药品监督管理局：强制性行业标准 YY 9706.233-2021 实施公告",
              href: "https://www.nmpa.gov.cn/",
              kind: "official",
            },
          ],
        },
        {
          chapter_no: "第三章",
          title: "11 大海关品类进口来源集中度与供应链韧性",
          judgment:
            "2026 年 1–10 月全行业进口伙伴 CR3 为 43.78%，但细分品类高度分化：专科医疗装备（68.29%）、医用诊断装备（64.70%）与治疗装备（60.69%）均高于 60%。",
          body: "按官方 11 大医疗装备海关品类分组测算前三大贸易伙伴合计占比（CR3），能够识别跨境原产国依赖度较高的细分领域[6]。2026 年 1–10 月，我国医疗装备全行业进口伙伴 CR3 为 43.78%，整体来源较为多元；但拆解至细分品类后，高端诊疗装备领域的原产国集中度显著高于行业均值。具体来看，专科医疗装备进口 CR3 达 68.29%（同期进口额 8.68 亿美元），医用诊断装备为 64.70%（进口额 38.44 亿美元），治疗装备为 60.69%（进口额 40.03 亿美元），三类高技术门槛装备均处于 60% 以上高位[6]。相比之下，进口体量居首的体外诊断（IVD）品类同期进口额高达 216.66 亿美元，进口伙伴 CR3 为 49.45%；植介入器械（进口额 32.08 亿美元，CR3 为 42.18%）与感染防护与医院配套（进口额 11.33 亿美元，CR3 为 31.37%）来源相对分散[1][6]。需要特别提示小基数统计效应：急救与应急专用装备 2026 年 1–10 月进口 CR3 高达 88.52%，但该品类同期进口总额仅 0.02 亿美元，受单笔大额订单扰动显著，评估供应链风险时应与同期进口规模联动判读，避免脱离体量直接定性[6]。",
          paragraphs: [
            "按官方 11 大医疗装备海关品类分组测算前三大贸易伙伴合计占比（CR3），能够识别跨境原产国依赖度较高的细分领域[6]。2026 年 1–10 月，我国医疗装备全行业进口伙伴 CR3 为 43.78%，整体来源较为多元；但拆解至细分品类后，高端诊疗装备领域的原产国集中度显著高于行业均值。",
            "具体来看，专科医疗装备进口 CR3 达 68.29%（同期进口额 8.68 亿美元），医用诊断装备为 64.70%（进口额 38.44 亿美元），治疗装备为 60.69%（进口额 40.03 亿美元），三类装备均处于 60% 以上高位[6]。相比之下，进口体量居首的 IVD 同期进口额达 216.66 亿美元，进口伙伴 CR3 为 49.45%；植介入器械（进口额 32.08 亿美元，CR3 为 42.18%）与感染防护与医院配套（进口额 11.33 亿美元，CR3 为 31.37%）来源相对分散[1][6]。",
            "评估供应链韧性时需审慎识别小基数效应：急救与应急专用装备同期进口 CR3 虽达 88.52%，但其进口规模仅 0.02 亿美元，受单笔采购订单影响较大，不宜与数十亿美元量级的诊断与治疗装备同等归类[6]。",
          ],
          pinned_statistics: [
            {
              statistic_id: "STAT-TRD-PARTNER-CR3",
              version: "2026.12.1",
              figure_no: "图 3",
              caption: "2026 年 1–10 月中国医疗装备 11 大海关品类进口伙伴集中度（CR3）排名",
            },
          ],
          source_refs: [
            { label: "11 大海关品类进口集中度（CR3）统计（v2026.12.1）", href: "/statistics/STAT-TRD-PARTNER-CR3?v=2026.12.1" },
            { label: "进出口贸易监测工作台", href: "/trade" },
          ],
          citations: [
            {
              id: "6",
              label: "ITEI 统计成果库：2026 年 1–10 月 11 大海关品类进口伙伴集中度（CR3）排名（v2026.12.1）",
              href: "/statistics/STAT-TRD-PARTNER-CR3?v=2026.12.1",
              kind: "platform",
            },
            {
              id: "1",
              label: "中华人民共和国海关总署：医疗装备 164 项 8 位税号月度进出口统计（平台贸易监测工作台）",
              href: "/trade",
              kind: "platform",
            },
          ],
        },
        {
          chapter_no: "第四章",
          title: "龙头企业梯队、高强度研发与超高场装备准入验证",
          judgment:
            "275 家全球百强及中国上市医疗装备企业构成产业监测主体；联影医疗 2025 年研发投入占营业收入比例达 18.99%，5.0T 超导磁共振 uMR Jupiter 已完成创新获批、公开招标成交与三甲医院开机启用。",
          body: "从供给主体梯队看，平台《全球百强及中国上市医疗装备企业名录》共收录 275 家代表企业，涵盖全球医疗装备百强 100 家、A 股上市医疗装备企业 139 家及港股上市医疗装备企业 36 家（A+H 中国上市医疗装备企业合计 175 家），形成了跨国龙头与本土上市主体同口径对照基础[7]。在研发投入强度方面，依据上海联影医疗科技股份有限公司 2021–2025 年定期报告及 2025 年年度报告正文第 87 页合并报表披露口径[8]，公司研发投入总额占营业收入比例依次为 14.45%、15.87%、16.81%、21.95% 与 18.99%；2025 年研发投入 26.21 亿元、营业收入 138.00 亿元，占比虽较 2024 年回落 2.96 个百分点，但持续处于高位区间。需客观说明，该比例为集团合并报表全产线支出，不可直接等同于单一型号的专项研发成本。高强度研发投入在超高场医学影像领域已形成可公开核验的临床准入与装机实绩。5.0T 全身超导磁共振 uMR Jupiter（注册证号国械注准20223061141，批准日期 2022-08-31，GS1 唯一标识 06971576830336）经国家药监局医疗装备技术审评中心（CMDE）创新特别审查获批，技术审评报告 CQZ2200057 第 4 页载明其采用 8 通道多源并行射频激发架构与 60 cm 孔径设计[9][10]，与 3.0T 超导磁共振 uMR 880（国械注准20213060700，批准日期 2021-09-05，唯一标识 06971576830268，70 cm 孔径）构成清晰规格对照基线。在招采与临床应用侧，uMR Jupiter 已在西安交通大学第二附属医院完成公开招标成交（项目编号 WXZB(2024)-016，成交金额 4980 万元），并于 2024-08-10 在深圳市龙华区中心医院正式开机启用，呈现出由创新审评向临床诊疗落地的可核验轨迹[10]。",
          paragraphs: [
            "从供给主体梯队看，平台《全球百强及中国上市医疗装备企业名录》共收录 275 家代表企业，涵盖全球医疗装备百强 100 家、A 股上市医疗装备企业 139 家及港股上市医疗装备企业 36 家（A+H 中国上市企业合计 175 家），构建起跨国龙头与本土上市主体的对照基线[7]。",
            "在研发投入强度方面，依据上海联影医疗科技股份有限公司历年年报及 2025 年年度报告正文第 87 页合并报表口径[8]，公司 2021–2025 年研发投入占营业收入比例依次为 14.45%、15.87%、16.81%、21.95% 与 18.99%；2025 年研发投入 26.21 亿元、营业收入 138.00 亿元，较 2024 年回落 2.96 个百分点但仍保持高强度投入。需说明，该比例覆盖全产线支出，不宜等同于单一型号专项成本。",
            "在超高场装备准入与临床验证侧，5.0T 全身超导磁共振 uMR Jupiter（国械注准20223061141，批准日期 2022-08-31，GS1 唯一标识 06971576830336）技术审评报告 CQZ2200057 第 4 页载明其配置 8 通道多源并行射频激发与 60 cm 孔径[9][10]，与 3.0T uMR 880（国械注准20213060700，2021-09-05，06971576830268，70 cm 孔径）形成规格对照基线；前者已在西安交通大学第二附属医院公开招标成交（WXZB(2024)-016，4980 万元），并于 2024-08-10 在深圳市龙华区中心医院开机启用[10]。",
          ],
          pinned_statistics: [
            {
              statistic_id: "STAT-ENT-UIH-RD-RATIO",
              version: "2026.12.1",
              figure_no: "图 4",
              caption: "上海联影医疗 2021–2025 年研发投入占营业收入比例变化",
            },
            {
              statistic_id: "STAT-ENT-BENCHMARK-POOL",
              version: "2026.12.2",
              figure_no: "图 5",
              caption: "全球百强及中国上市医疗装备企业名录分组分布（共 275 家）",
            },
            {
              statistic_id: "STAT-PRD-5T-MRI-SPEC",
              version: "2026.12.3",
              figure_no: "图 6",
              caption: "5.0T 超导磁共振 uMR Jupiter 与 3.0T uMR 880 核心规格与准入对照",
            },
          ],
          source_refs: [
            {
              label: "联影医疗 2025 年年度报告正文第 87 页",
              href: "https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=87",
            },
            {
              label: "CMDE 技术审评报告 CQZ2200057 第 4 页",
              href: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
            },
            {
              label: "创新审评档案（uMR Jupiter）",
              href: "/regulation/registrations?tab=innovation&id=innov%3A2022-CQZ2200057",
            },
            {
              label: "275 家企业名录统计详情",
              href: "/statistics/STAT-ENT-BENCHMARK-POOL",
            },
          ],
          citations: [
            {
              id: "7",
              label: "ITEI 统计成果库：全球百强及中国上市医疗装备企业名录（共 275 家）",
              href: "/statistics/STAT-ENT-BENCHMARK-POOL",
              kind: "platform",
            },
            {
              id: "8",
              label: "上海联影医疗科技股份有限公司《2025 年年度报告》正文第 87 页",
              href: "https://www.united-imaging.com/-/media/uih/pdf/investor/20260618cn/summary-of-shanghai-united-imaging-healthcare-co-ltd-2025-annual-report.pdf#page=87",
              kind: "official",
            },
            {
              id: "9",
              label: "国家药监局医疗装备技术审评中心（CMDE）：磁共振成像系统技术审评报告 CQZ2200057 第 4 页",
              href: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf#page=4",
              kind: "official",
            },
            {
              id: "10",
              label: "平台创新特别审查档案：uMR Jupiter（国械注准20223061141 / CQZ2200057）",
              href: "/regulation/registrations?tab=innovation&id=innov%3A2022-CQZ2200057",
              kind: "platform",
            },
          ],
        },
      ],
    },
    source_title: "机械工业仪器仪表综合技术经济研究所（ITEI）医疗装备研究室",
    updated_at: "2026-12-10T08:30:00Z",
  },
  {
    id: "rep-brf-2026q2",
    kind: "report",
    slug: "mdes-2026q2-customs-supply-chain-briefing",
    title: "中国医疗装备关键零部件进口集中度与供应链韧性评估（2026 年第 2 期）",
    subtitle: "MDES 专题研判报告 · 发布日期 2026-08-20 · 覆盖 164 项 8 位海关税号 CR3/HHI 监测",
    code: "MDES-REP-2026Q2",
    region: "全国",
    period: "2026Q2",
    category: "进出口与供应链",
    subkind: "季度专题报告",
    tags: ["研究报告", "进出口贸易", "集中度风险"],
    legacy_aliases: ["rep-brf-02"],
    summary_fields: [
      { label: "出版期次", value: "2026 年第 2 期" },
      { label: "发布日期", value: "2026-08-20" },
      { label: "锁定统计版本", value: "医疗装备进口伙伴集中度（2026.10.1）" },
    ],
    detail: {
      featured_in_catalog: false,
      issue_label: "2026 年第 2 期",
      published_date: "2026-08-20",
      coverage_period: "2022–2026H1",
      core_conclusion: "医用X射线及CT核心部件、内窥镜及微创器械等四大品类进口来源国 CR3 超过 70% 参考线，需持续跟踪伙伴结构与本土替代进展。",
      chapters: [
        {
          chapter_no: "第一章",
          title: "11 大海关品类进口来源国集中度扫描",
          judgment: "4 个重点医疗装备大类进口 CR3 高于 70% 参考线。",
          body: "按伙伴国分组计算的 CR3 与 HHI 指标识别出单一来源依赖度较高的细分税号。",
          pinned_statistics: [{ statistic_id: "STAT-TRD-PARTNER-CR3", version: "2026.10.1" }],
          source_refs: [{ label: "查看进出口贸易数据", href: "/trade" }],
        },
      ],
    },
    source_title: "ITEI 医疗装备产业数据平台（MDES）研究室",
    updated_at: "2026-11-26T00:00:00Z",
  },
  {
    id: "rep-topic-5t-mri",
    kind: "report",
    slug: "mdes-topic-5t-mri-clinical-chain",
    title: "5.0T 超导磁共振技术原理与全流程临床监测专题",
    subtitle: "ITEI 医疗装备深度技术专题 · 发布日期 2026-11-20 · 覆盖期 2022–2026 年 10 月（引用统计版本永久锁定）",
    code: "MDES-TOP-202601",
    region: "全国",
    period: "2026Q4",
    category: "医学影像专题",
    subkind: "深度技术专题",
    tags: ["研究报告", "深度专题", "5.0T磁共振", "超导磁体", "联影医疗", "YY 9706.233-2021"],
    summary_fields: [
      { label: "出版期次", value: "2026 深度专题第 1 期" },
      { label: "发布日期", value: "2026-11-20" },
      {
        label: "锁定统计版本",
        value: "磁共振整机与零件进口（2026.12.1）、联影医疗研发投入占比（2026.12.1）、超导磁共振核心规格对照（2026.12.3）",
      },
    ],
    detail: {
      featured_in_catalog: false,
      issue_label: "2026 深度专题第 1 期",
      published_date: "2026-11-20",
      coverage_period: "2022–2026 年 10 月",
      core_conclusion:
        "5.0T 全身超导磁共振以多源并行射频激发应对高场强下 B1+ 场不均匀性与局部比吸收率（SAR）温升约束，并已通过创新特别审查（国械注准20223061141）进入三甲医院公开招采与临床启用阶段；海关统计显示，2024 年起磁共振专用零件进口额（312.48 百万美元）首次超过成套装置（263.11 百万美元），2025 年与 2026 年 1–10 月零件进口占比进一步走高，关键超导与射频部件的自主供给仍需持续跟踪。",
      chapters: [
        {
          chapter_no: "第一章",
          title: "超高场磁共振技术原理与核心部件进口结构",
          judgment:
            "5.0T 场强下需依托多源并行射频激发平衡体部场均匀性与比吸收率控制；海关统计显示，2022–2023 年整机进口高于零件，自 2024 年起零件进口（312.48 百万美元）反超整机（263.11 百万美元），2025 年零件占比进一步升至 62.42%。",
          body: "当主磁场强度提升至 5.0T 时，氢质子拉莫尔进动频率升至约 213 MHz，组织内射频波长缩短至与人体胸腹横径相当，传统单通道或双通道体积激发易在体部成像中出现驻波暗区与 B1+ 场分布不均匀，同时增加局部比吸收率（SAR）控制难度。工程上需通过 5.0T 超导磁体与 8 通道独立幅相控制的全身体线圈多源并行射频发射（pTx）及实时局部 SAR 监测，在满足现行强制性医药行业标准 YY 9706.233-2021（2023 年 5 月 1 日起实施，全部代替 YY 0319-2008）安全温升与基本性能要求的前提下开展全身成像。从上游供给侧海关贸易统计看，按 8 位税号独立汇总，2022 年和 2023 年我国成套核磁共振成像装置（90181310）进口额（535.31 百万美元、369.54 百万美元）高于专用零件（90181390，311.73 百万美元、341.80 百万美元）；2024 年起结构发生反转，当年成套装置进口 263.11 百万美元、零件进口 312.48 百万美元，合计 575.59 百万美元；2025 年整机与零件进口额分别为 171.46 百万美元与 284.80 百万美元，2026 年 1–10 月（非完整期累计，不宜与全年值直接作同比比较）分别为 73.19 百万美元与 230.21 百万美元。鉴于海关税号 90181310 不区分场强与品牌，结合零件进口持续反超整机的结构特征，高场超导与射频核心部件的国产化配套进程仍值得重点监测。",
          pinned_statistics: [{ statistic_id: "STAT-TRD-MRI-HS8", version: "2026.12.1" }],
          source_refs: [
            { label: "磁共振安全专用标准 YY 9706.233-2021", href: "/standards?q=YY+9706.233-2021" },
            { label: "磁共振整机与零件海关进出口监测（901813）", href: "/trade?q=901813" },
          ],
        },
        {
          chapter_no: "第二章",
          title: "创新特别审查准入与研发投入支撑",
          judgment:
            "uMR Jupiter 经创新医疗装备特别审查获批国械注准20223061141（器审报告 CQZ2200057 第 4 页）；经年报原文核验，联影医疗 2025 年集团合并口径研发投入占营业收入比例为 18.99%，持续保持高位研发投入强度。",
          body: "2022 年 8 月 31 日，国家药品监督管理局批准上海联影医疗科技股份有限公司“磁共振成像系统”创新医疗装备注册申请（注册证号：国械注准20223061141，创新受理号：CQTS2100202），核准覆盖型号 uMR Jupiter（GS1 唯一标识 UDI-DI 06971576830336，2022 年 9 月 20 日在 UDID 发布）。根据国家药监局医疗装备技术审评中心 2022 年 8 月 26 日出具的技术审评报告（受理号 CQZ2200057，共 11 页，摘录第 4 页），该系统由超导磁体（5T）、梯度功率放大器、梯度线圈、射频功率放大器、射频线圈、检查床、谱仪、配电系统、对讲系统及生理信号门控单元组成，配置 60 cm 全身检查孔径与 8 通道全身体线圈多源并行发射架构，适用于体重大于 20 kg 患者的神经、体部、心血管及肌骨等全身各部位临床磁共振成像诊断。在企业研发资源保障方面，依据上海联影医疗科技股份有限公司 2022–2025 年年度报告及招股说明书原文逐年核验（2025 年报正文第 87 页，合并报表口径），2021 至 2025 年公司研发投入总额占营业收入比例依次为 14.45%、15.87%、16.81%、21.95% 与 18.99%，2025 年虽较 2024 年回落 2.96 个百分点，但整体研发强度仍处较高区间。需要说明的是，合并报表研发投入覆盖 MR、CT、MI、XR 及 RT 放疗全产线支出，不宜直接等同于单一型号的专项研发成本。",
          pinned_statistics: [{ statistic_id: "STAT-ENT-UIH-RD-RATIO", version: "2026.12.1" }],
          source_refs: [
            {
              label: "创新医疗装备技术审评档案 CQZ2200057",
              href: "/regulation/registrations?tab=innovation&id=innov%3A2022-CQZ2200057",
            },
            { label: "uMR Jupiter 型号档案与公开参数出处", href: "/products/umr-jupiter" },
          ],
        },
        {
          chapter_no: "第三章",
          title: "公立医院公开招标采购与临床启用核验",
          judgment:
            "西安交通大学第二附属医院以 4980 万元完成 WXZB(2024)-016 公开招标成交，深圳市龙华区中心医院亦由区卫健局公告完成开机启用；5.0T 与 3.0T 超导磁共振已形成完整注册与规格对照基线。",
          body: "为审慎区分采购成交与实际装机投用两个不同阶段，本专题将公开招标中标与院端临床启用两类证据分别列示核验。在公开招标采购侧，2024 年 12 月 13 日西安交通大学第二附属医院发布成交结果公告（项目编号 WXZB(2024)-016），采购 1 套联影 uMR Jupiter 5.0T 磁共振成像系统，成交金额为人民币 4,980 万元；此前 2023 年 11 月河南省政府采购网结果公示（HN-ZFCG-2043880）亦同步载明国械注准20223061141 与 uMR Jupiter 型号（1 套，4650 万元）。在院端临床启用侧，深圳市龙华区卫生健康局于 2024 年 8 月 15 日发布投用公告，明确深圳市龙华区中心医院已于 2024 年 8 月 10 日正式开机启用 5.0T 全身磁共振成像系统并投入临床诊疗服务。结合型号注册与技术规格对照，uMR Jupiter（5.0T）与 uMR 880（3.0T）均已落库 UDI-DI 唯一标识与现行安全标准条款；鉴于全国范围医疗机构招采总额仍处于分省采集建设阶段，本专题仅基于已核验单笔公开中标记录与院端启用公告展开分析，不作未经实采证实的全国市场规模外推。",
          pinned_statistics: [{ statistic_id: "STAT-PRD-5T-MRI-SPEC", version: "2026.12.3" }],
          source_refs: [
            { label: "陕西省磁共振公开招采记录（WXZB(2024)-016）", href: "/markets?category=mri&region=陕西&period=2024" },
            { label: "uMR Jupiter 型号档案与临床启用公告核验", href: "/products/umr-jupiter" },
          ],
        },
      ],
    },
    source_title: "机械工业仪器仪表综合技术经济研究所（ITEI）医疗装备研究室",
    updated_at: "2026-12-09T00:00:00Z",
  },
  {
    id: "rep-topic-equipment-renewal",
    kind: "report",
    slug: "mdes-topic-equipment-renewal-policy",
    title: "医疗卫生装备大规模设备更新与重点攻关任务专题报告（2026年版）",
    subtitle: "ITEI 医疗装备政策与运行专题研究 · 发布日期 2026-12-10 · 数据覆盖 2023–2026 年 10 月",
    code: "MDES-REP-2026-POL",
    region: "全国",
    period: "2026Q4",
    category: "政策与设备更新",
    subkind: "年度政策专题报告",
    tags: ["研究报告", "政策与设备更新", "大规模设备更新", "国发〔2024〕7号", "揭榜挂帅", "三通道审评", "外贸运行"],
    summary_fields: [
      { label: "出版期次", value: "2026 设备更新专题" },
      { label: "发布日期", value: "2026-12-10" },
      {
        label: "内嵌统计成果",
        value: "三通道注册审评审批对照表（2026.12.2）、重点产品官方图鉴（实时联动）、海关出口额年度同比增速（2026.12.1）、月度运行监测简报（实时联动）",
      },
    ],
    detail: {
      featured_in_catalog: false,
      issue_label: "2026 设备更新专题",
      published_date: "2026-12-10",
      coverage_period: "2023–2026 年 10 月",
      author_unit: "机械工业仪器仪表综合技术经济研究所（ITEI）医疗装备研究室",
      core_conclusion:
        "2024 至 2026 年，从国发〔2024〕7号、发改社会〔2024〕737号、发改环资〔2024〕1104号到发改环资〔2025〕13号、发改环资〔2025〕1745号及国卫财务函〔2026〕131号，医疗卫生领域大规模设备更新已形成“超长期特别国债支持 + 财政贴息 + 公立医院集中采购规范”的连续政策体系，并与工信厅联科函〔2023〕218号重点攻关部署形成需求与供给两端协同。供给侧三通道注册审批目录已收录 41 项记录（已批准上市 26 个、涉及 34 家企业）；运行监测显示，我国医疗装备海关出口额在 2024 年（+7.70%）和 2025 年（+2.30%）连续恢复正增长，2026 年 10 月单月进出口额达 104.86 亿美元（同比增长 10.07%）。",
      chapters: [
        {
          chapter_no: "第一章",
          title: "2024–2026 医疗卫生设备更新政策脉络与资金支持机制",
          judgment:
            "国家层面围绕超长期特别国债支持、申报门槛优化与公立医疗机构集中采购规范，连续三年接力推进医疗卫生装备更新落地。",
          body: "2024 年以来，医疗卫生领域大规模设备更新政策沿“顶层行动方案—医疗专项实施—加力降槛扩围—集采规范落地”的脉络持续深化。2024 年 3 月 7 日，国务院印发《推动大规模设备更新和消费品以旧换新行动方案》（国发〔2024〕7号），明确提出到 2027 年工业、农业、建筑、交通、教育、文旅、医疗等领域设备投资规模较 2023 年增长 25% 以上，重点加快医学影像、放射治疗、远程诊疗、手术机器人等医疗装备更新改造[1]。2024 年 5 月，国家发展改革委、国家卫生健康委等部门印发《推动医疗卫生领域设备更新实施方案》（发改社会〔2024〕737号），按乡镇卫生院 CT/DR/彩超基础配置、县域医共体医学影像与检验中心升级、城市高水平医院高端诊疗装备更新三个层级分类推进[2]。在资金保障与申报机制方面，2024 年 7 月 24 日国家发展改革委、财政部联合印发《关于加力支持大规模设备更新和消费品以旧换新的若干措施》（发改环资〔2024〕1104号），统筹安排 3000 亿元左右超长期特别国债资金，取消“项目总投资不低于 1 亿元”申报门槛并提高设备更新贷款财政贴息比例，显著提升了基层及县域医疗卫生机构申报可行性[2]。2025 年 1 月 5 日，《关于 2025 年加力扩围实施大规模设备更新和消费品以旧换新政策的通知》（发改环资〔2025〕13号）接续印发，继续强化超长期特别国债与贴息支持，引导高端化、智能化、绿色化装备加快临床应用[2]。2025 年底，国家发展改革委、财政部印发《关于 2026 年实施大规模设备更新和消费品以旧换新政策的通知》（发改环资〔2025〕1745号），继续将医疗领域纳入超长期特别国债支持范围，并在民生与安全领域新增养老机构与检验检测设备更新[2]；2026 年国家卫生健康委等部门印发《关于进一步做好公立医疗卫生机构医用设备集中采购工作的通知》（国卫财务函〔2026〕131号），进一步规范公立医院设备更新的集中采购流程、预算评估与临床验收落地[3]。",
          paragraphs: [
            "2024 年以来，医疗卫生领域大规模设备更新政策沿“顶层行动方案—医疗专项实施—加力降槛扩围—集采规范落地”的脉络持续深化。2024 年 3 月 7 日，国务院印发《推动大规模设备更新和消费品以旧换新行动方案》（国发〔2024〕7号），明确到 2027 年工业、农业、建筑、交通、教育、文旅、医疗等领域设备投资规模较 2023 年增长 25% 以上，加快医学影像、放射治疗、远程诊疗、手术机器人等医疗装备更新改造[1]。2024 年 5 月，国家发展改革委、国家卫生健康委等印发《推动医疗卫生领域设备更新实施方案》（发改社会〔2024〕737号），按乡镇卫生院 CT/DR/彩超配置、县域医共体影像与检验中心升级、城市高水平医院高端诊疗装备更新三层推进[2]。",
            "在资金保障与项目门槛优化方面，2024 年 7 月 24 日国家发展改革委、财政部印发《关于加力支持大规模设备更新和消费品以旧换新的若干措施》（发改环资〔2024〕1104号），统筹安排 3000 亿元左右超长期特别国债资金，取消“项目总投资不低于 1 亿元”申报门槛并提高贷款财政贴息比例[2]。2025 年 1 月 5 日，《关于 2025 年加力扩围实施大规模设备更新和消费品以旧换新政策的通知》（发改环资〔2025〕13号）延续超长期特别国债与贴息支持，推动高端化、智能化、绿色化设备加快应用[2]。",
            "2025 年底，国家发展改革委、财政部印发《关于 2026 年实施大规模设备更新和消费品以旧换新政策的通知》（发改环资〔2025〕1745号），继续将医疗领域纳入超长期特别国债支持范围，并在民生与安全领域新增养老机构与检验检测设备更新[2]；2026 年国家卫生健康委等印发《关于进一步做好公立医疗卫生机构医用设备集中采购工作的通知》（国卫财务函〔2026〕131号），进一步规范公立医院设备更新集采流程与验收落地[3]。",
          ],
          pinned_statistics: [],
          source_refs: [
            {
              label: "国务院《推动大规模设备更新和消费品以旧换新行动方案》（国发〔2024〕7号）",
              href: "https://www.gov.cn/zhengce/content/202403/content_6939232.htm",
            },
            {
              label: "国家发展改革委政策发布平台（发改环资〔2024〕1104号 / 〔2025〕13号 / 〔2025〕1745号）",
              href: "https://www.ndrc.gov.cn/",
            },
            {
              label: "国家卫生健康委医用设备管理与集采规范（国卫财务函〔2026〕131号）",
              href: "https://www.nhc.gov.cn/",
            },
          ],
          citations: [
            {
              id: "1",
              label: "国务院《推动大规模设备更新和消费品以旧换新行动方案》（国发〔2024〕7号）",
              href: "https://www.gov.cn/zhengce/content/202403/content_6939232.htm",
              kind: "official",
            },
            {
              id: "2",
              label: "国家发展改革委政策发布平台（发改社会〔2024〕737号 / 发改环资〔2024〕1104号 / 〔2025〕13号 / 〔2025〕1745号）",
              href: "https://www.ndrc.gov.cn/",
              kind: "official",
            },
            {
              id: "3",
              label: "国家卫生健康委医用设备管理与集采规范（国卫财务函〔2026〕131号）",
              href: "https://www.nhc.gov.cn/",
              kind: "official",
            },
          ],
        },
        {
          chapter_no: "第二章",
          title: "供给侧准入响应：三通道审评结构与重点攻关配套",
          judgment:
            "平台三通道注册审批目录已收录 41 项记录（涉及 34 家企业、已批准上市 26 个）及 32 款重点产品官方实拍图鉴，医学影像与体外诊断供给响应最为活跃。",
          body: "设备更新需求能否有效转化为本土产业增量，取决于高端装备的注册准入效率与核心技术攻关供给能力。平台三通道注册审批目录共收录 41 项公开记录，涉及 34 家申报与生产企业，其中已批准上市产品 26 个、公示及在审评项目 15 项[4]。分通道观察，常规第三类注册收录 14 项且全部已批准上市；创新特别审查通道收录 15 项（已批准上市 9 个、公示中 2 项、在审评 4 项）；优先审批通道收录 12 项（已批准上市 3 个、公示中 3 项、在审评 6 项）。分产品领域看，医学影像（13 项，11 个获批、涉及 10 家企业）、体外诊断（6 项，2 个获批、涉及 6 家企业）、心血管植介入（4 项，3 个获批、涉及 4 家企业）与生命支持（3 项，1 个获批、涉及 2 家企业）数量居前；分属地分布看，上海（9 项）、广东（8 项）、浙江（5 项）与北京（4 项）位居全国前列。同步建档的 32 款重点医疗装备官方实拍图鉴覆盖常规第三类 13 款、创新特别审查 12 款与优先审批 7 款，为临床与采购选型提供直观对照[4]。在技术攻关与审评规范配套上，工业和信息化部、国家卫生健康委此前联合印发《关于组织开展生物医用材料与医疗装备创新任务揭榜挂帅工作的通知》（工信厅联科函〔2023〕218号），聚焦高精度手术机器人部件、超高场超导磁体及谱仪、光子计数探测器等关键瓶颈方向组织产学研医联合攻关[5]。国家药监局医疗装备技术审评中心（CMDE）同步完善专项技术审评体系，现行实施《磁共振成像系统注册审查指导原则（2024 年修订版）》（国家药监局通告 2024 年第 18 号）与《腹腔内窥镜手术系统注册审查指导原则》（国家药监局通告 2023 年第 32 号），为攻关产品进入临床评价与审评核查提供了清晰技术指引[6][7]。",
          paragraphs: [
            "设备更新需求能否有效转化为本土产业增量，取决于高端装备的注册准入效率与核心技术攻关供给能力。平台三通道注册审批目录共收录 41 项公开记录，涉及 34 家企业，其中已批准上市产品 26 个、公示及在审评项目 15 项[4]。分通道看，常规第三类注册 14 项全部已批准上市；创新特别审查 15 项（已批准 9 个、公示中 2 项、在审评 4 项）；优先审批 12 项（已批准 3 个、公示中 3 项、在审评 6 项）。",
            "分产品领域看，医学影像（13 项，11 个获批、10 家企业）、体外诊断（6 项，2 个获批、6 家企业）、心血管植介入（4 项，3 个获批、4 家企业）与生命支持（3 项，1 个获批、2 家企业）居前；分区域看，上海（9 项）、广东（8 项）、浙江（5 项）与北京（4 项）位居前列。平台同步收录 32 款重点产品官方实拍图鉴（常规第三类 13 款、创新特别审查 12 款、优先审批 7 款）[4]。",
            "在重点攻关与审评规范协同方面，工信厅联科函〔2023〕218号围绕手术机器人核心部件、超导磁体与谱仪、光子计数探测器等方向开展揭榜挂帅[5]；CMDE 现行实施《磁共振成像系统注册审查指导原则（2024 年修订版）》（国家药监局通告 2024 年第 18 号）及《腹腔内窥镜手术系统注册审查指导原则》（国家药监局通告 2023 年第 32 号），强化了注册申报前期的技术审评预期[6][7]。",
          ],
          pinned_statistics: [
            {
              statistic_id: "STAT-REG-CHANNELS-MATRIX",
              version: "2026.12.2",
              figure_no: "图 1",
              caption: "中国医疗装备三通道注册审评审批结构对照（共 41 项）",
            },
            {
              statistic_id: "STAT-REG-INNOV-GALLERY",
              version: "latest",
              figure_no: "图 2",
              caption: "三通道重点医疗装备产品官方实拍图鉴分布（共 32 款）",
            },
          ],
          source_refs: [
            { label: "注册与审批查询工作台", href: "/regulation/registrations" },
            { label: "国家药监局注册审查指导原则通告（NMPA）", href: "https://www.nmpa.gov.cn/" },
            { label: "国家药监局医疗装备技术审评中心（CMDE）", href: "https://www.cmde.org.cn/" },
          ],
          citations: [
            {
              id: "4",
              label: "平台注册与审批查询工作台（三通道 41 项审评审批记录）",
              href: "/regulation/registrations",
              kind: "platform",
            },
            {
              id: "5",
              label: "工业和信息化部：生物医用材料与医疗装备创新任务揭榜挂帅通知（工信厅联科函〔2023〕218号）",
              href: "https://www.miit.gov.cn/",
              kind: "official",
            },
            {
              id: "6",
              label: "国家药品监督管理局：医疗装备注册审查指导原则通告（2024 年第 18 号 / 2023 年第 32 号）",
              href: "https://www.nmpa.gov.cn/",
              kind: "official",
            },
            {
              id: "7",
              label: "国家药监局医疗装备技术审评中心（CMDE）官方公开平台",
              href: "https://www.cmde.org.cn/",
              kind: "official",
            },
          ],
        },
        {
          chapter_no: "第三章",
          title: "政策窗口期外贸走势修复与最新月度运行观测",
          judgment:
            "2024 年（+7.70%）和 2025 年（+2.30%）我国医疗装备海关出口连续恢复正增长；2026 年 10 月单月进出口额达 104.86 亿美元，同比增长 10.07%。",
          body: "在大规模设备更新政策落地与重点攻关同步推进的窗口期内，我国医疗装备对外贸易已走出 2023 年疫后高基数调整阶段[8][9]。按 164 项 8 位医疗装备海关税号同口径核算，2022 至 2025 年年度出口额分别为 762.27 亿美元、611.46 亿美元、658.57 亿美元与 673.74 亿美元；同比增速在 2023 年同比下降 19.79% 后，2024 年同比增长 7.70%，2025 年继续同比增长 2.30%[9]。从最新单月高频监测看，2026 年 10 月当月我国医疗装备进出口总额达 104.86 亿美元（同比增长 10.07%），其中出口 64.64 亿美元（同比增长 23.16%）、进口 40.22 亿美元（同比下降 6.00%），当月实现贸易顺差 24.42 亿美元[10]。分品类观察，IVD 以 30.22 亿美元居首位（其中进口 21.79 亿美元、出口 8.43 亿美元），感染防护与医院配套（17.98 亿美元）与康复医疗装备（15.84 亿美元）紧随其后；当月前三大贸易伙伴合计进口集中度为 45.2%、出口集中度为 32.4%[8][10]。分析行业国际化进展时，需严格区分海关货物报关出口额与上市企业合并报表披露的境外营业收入口径，避免因境外本地化生产与维保服务收入归集差异导致跨口径误判[9]。",
          paragraphs: [
            "在大规模设备更新政策落地与重点攻关同步推进的窗口期内，我国医疗装备对外贸易已走出 2023 年高基数调整阶段[8][9]。按 164 项 8 位医疗装备海关税号同口径核算，2022–2025 年年度出口额分别为 762.27 亿、611.46 亿、658.57 亿与 673.74 亿美元；同比增速在 2023 年同比下降 19.79% 后，于 2024 年（+7.70%）和 2025 年（+2.30%）连续两年恢复正增长[9]。",
            "从最新月度运行观测看，2026 年 10 月单月我国医疗装备进出口总额达 104.86 亿美元（同比增长 10.07%），其中出口 64.64 亿美元（同比增长 23.16%）、进口 40.22 亿美元（同比下降 6.00%），当月贸易顺差 24.42 亿美元[10]。分品类看，IVD（30.22 亿美元，进口 21.79 亿、出口 8.43 亿）、感染防护与医院配套（17.98 亿美元）与康复医疗装备（15.84 亿美元）居前；前三大贸易伙伴合计进口集中度 45.2%、出口集中度 32.4%[8][10]。",
            "需要提醒的是，海关货物报关出口额仅反映跨境实体货物流动，与上市企业合并报表披露的境外营业收入口径（含境外子公司本地组装及售后服务收入）存在边界差异，跨维度分析时应严格区分[9]。",
          ],
          pinned_statistics: [
            {
              statistic_id: "STAT-GROWTH-MEDTECH-YOY",
              version: "2026.12.1",
              figure_no: "图 3",
              caption: "2023–2025 年中国医疗装备海关出口额年度同比增速走势",
            },
            {
              statistic_id: "STAT-TRD-MONTHLY-BRIEFING",
              version: "latest",
              figure_no: "图 4",
              caption: "2026 年 10 月中国医疗装备海关进出口月度运行监测简报",
            },
          ],
          source_refs: [
            { label: "进出口贸易监测工作台", href: "/trade" },
            { label: "出口额年度增速统计详情", href: "/statistics/STAT-GROWTH-MEDTECH-YOY" },
            { label: "最新月度运行监测简报", href: "/statistics/STAT-TRD-MONTHLY-BRIEFING" },
          ],
          citations: [
            {
              id: "8",
              label: "平台进出口贸易监测工作台（164 项 8 位医疗装备海关税号）",
              href: "/trade",
              kind: "platform",
            },
            {
              id: "9",
              label: "ITEI 统计成果库：中国医疗装备海关出口额年度同比增速走势",
              href: "/statistics/STAT-GROWTH-MEDTECH-YOY",
              kind: "platform",
            },
            {
              id: "10",
              label: "ITEI 统计成果库：2026 年 10 月中国医疗装备海关进出口月度运行监测简报",
              href: "/statistics/STAT-TRD-MONTHLY-BRIEFING",
              kind: "platform",
            },
          ],
        },
        {
          chapter_no: "第四章",
          title: "阶段性研判与重点推进建议",
          judgment:
            "围绕关键核心部件国产配套、特别国债与集采临床验收衔接以及审评指导原则前置协同三方面，巩固医疗装备设备更新政策实效。",
          body: "综合 2024–2026 年政策演进、三通道注册审批结构与海关进出口分品类监测事实，下一阶段医疗卫生装备设备更新与产业升级建议重点关注三个方向。第一，强化高端影像与治疗装备关键核心部件的国产配套跟进。海关税号监测表明，2025 年与 2026 年 1–10 月磁共振专用零件进口占比已分别升至 62.42% 与 75.88%[11][13]，且医用诊断装备（64.70%）和治疗装备（60.69%）进口伙伴 CR3 均超过 60%[12]。在设备更新需求向高端影像与基层检验延伸的背景下，应将超导磁体、谱仪、高端探测器与微创执行器等上游部件纳入持续监测与产学研联合验证重点。第二，做好超长期特别国债项目与省级医用设备集中采购的落地衔接。围绕发改环资〔2025〕1745号与国卫财务函〔2026〕131号要求[2][3]，建议在推进城市高水平医院更新与县域医共体配置标准化的同时，进一步细化集采后的临床安装验收、质控校准及全生命周期维保服务约束，提升资金使用与临床产出效率。第三，深化创新特别审查、优先审批与 CMDE 专项指导原则的前置协同。针对工信厅联科函〔2023〕218号揭榜挂帅重点攻关成果[5]，鼓励研发主体在样机定型与临床试验方案设计阶段即对照现行专项指导原则开展前置沟通[6][7]，缩短从技术突破到三类注册获批及临床应用的转化周期。",
          paragraphs: [
            "第一，强化高端影像与治疗装备关键核心部件的国产配套跟进。海关监测显示，2025 年与 2026 年 1–10 月磁共振专用零件进口占比分别达 62.42% 与 75.88%[11][13]，医用诊断装备（64.70%）和治疗装备（60.69%）进口伙伴 CR3 均超过 60%[12]。在设备更新需求向高端影像与基层检验延伸的背景下，需持续推进超导、谱仪、探测器等核心部件的自主验证与规模配套。",
            "第二，做好超长期特别国债项目与省级医用设备集中采购（国卫财务函〔2026〕131号）的落地衔接[2][3]。建议结合县域医共体影像与检验中心配置标准，统筹完善设备更新后的临床验收规范、日常质控与全生命周期运维保障机制，确保财政资金支持转化为稳定的临床诊疗能力。",
            "第三，发挥创新特别审查、优先审批与 CMDE 专项指导原则的前置协同效应[4][6][7]。面向工信厅联科函〔2023〕218号重点攻关方向[5]，建议依托三通道前置审评沟通机制与临床评价指南，加快重点攻关样机向注册获批与公立医院规范应用转化。",
          ],
          pinned_statistics: [],
          source_refs: [
            { label: "磁共振整机与零件进口对比", href: "/statistics/china-mri-system-and-parts-imports" },
            { label: "11 大海关品类进口集中度排名", href: "/statistics/STAT-TRD-PARTNER-CR3" },
            { label: "产业链年度专题报告", href: "/reports/mdes-2026q3-high-end-imaging-report" },
          ],
          citations: [
            {
              id: "11",
              label: "ITEI 统计成果库：中国磁共振成像装置整机与零件年度进口金额对比",
              href: "/statistics/china-mri-system-and-parts-imports",
              kind: "platform",
            },
            {
              id: "12",
              label: "ITEI 统计成果库：11 大海关品类进口伙伴集中度（CR3）排名",
              href: "/statistics/STAT-TRD-PARTNER-CR3",
              kind: "platform",
            },
            {
              id: "13",
              label: "中国医疗装备产业链运行监测与高端医学影像专题报告（2026年版）",
              href: "/reports/mdes-2026q3-high-end-imaging-report",
              kind: "platform",
            },
          ],
        },
      ],
    },
    source_title: "机械工业仪器仪表综合技术经济研究所（ITEI）医疗装备研究室",
    updated_at: "2026-12-10T08:30:00Z",
  },
];

export const PUBLIC_CATALOG_REPORT_SLUGS = [
  "mdes-2025-medical-device-registration-report",
  "mdes-2025-medical-device-trade-report",
] as const;

const PUBLIC_CATALOG_REPORT_SLUG_SET = new Set<string>(PUBLIC_CATALOG_REPORT_SLUGS);

/** 仅允许正式公开的两篇年度旗舰报告出现在统计成果反向引用与公开目录中 */
export function isPublicCatalogReportSlug(slug: string | null | undefined): boolean {
  return typeof slug === "string" && PUBLIC_CATALOG_REPORT_SLUG_SET.has(slug);
}

export const V2_SEED_ENTITY_RELATIONS: readonly EntityRelation[] = [
  { from_id: "reg-cert-20223061141", to_id: "mdl-umr-jupiter", rel_type: "covers_model", note: "注册证覆盖型号" },
  { from_id: "reg-cert-20213060700", to_id: "mdl-umr-880", rel_type: "covers_model", note: "注册证覆盖型号" },
  { from_id: "mdl-umr-jupiter", to_id: "ent-united-imaging", rel_type: "manufactured_by", note: "制造商" },
  { from_id: "mdl-umr-880", to_id: "ent-united-imaging", rel_type: "manufactured_by", note: "制造商" },
  { from_id: "mdl-umr-jupiter", to_id: "deal-xjefy-2024-016", rel_type: "procured_in", note: "西安交大二附院公开采购" },
  { from_id: "mdl-umr-jupiter", to_id: "std-yy-9706-233-2021", rel_type: "complies_with", note: "执行磁共振安全专用行标" },
  { from_id: "mdl-umr-jupiter", to_id: "tech-5t-mri", rel_type: "adopts_technology", note: "采用 5T 全身超导并行射频路线" },
  { from_id: "reg-cert-20223010108", to_id: "mdl-toumai-mt1000", rel_type: "covers_model", note: "注册证覆盖型号" },
  { from_id: "mdl-toumai-mt1000", to_id: "ent-microport", rel_type: "manufactured_by", note: "制造商" },
];
