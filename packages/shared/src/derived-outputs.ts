import { ENTERPRISE_POOL_ITEMS } from "./enterprise-pool-seed";
import {
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  type RegProductImage,
  type RegSpecialReview,
  type RegSummaryResponse,
} from "./registration";

function buildSeedProductImageMaps(): {
  byReviewId: Map<string, RegProductImage>;
  byDocId: Map<string, RegProductImage>;
} {
  const byReviewId = new Map<string, RegProductImage>();
  const byDocId = new Map<string, RegProductImage>();
  for (const doc of REG_SEED_SOURCE_DOCS) {
    const parsed = doc.parsed_json as
      | {
          product_images?: Record<string, RegProductImage>;
          product_image?: RegProductImage;
        }
      | undefined;
    if (!parsed || typeof parsed !== "object") continue;
    if (parsed.product_image && typeof parsed.product_image.url === "string" && parsed.product_image.url) {
      byDocId.set(doc.doc_id, parsed.product_image);
    }
    if (parsed.product_images && typeof parsed.product_images === "object") {
      for (const [reviewId, img] of Object.entries(parsed.product_images)) {
        if (img && typeof img.url === "string" && img.url) {
          byReviewId.set(reviewId, img);
        }
      }
    }
  }
  return { byReviewId, byDocId };
}

const SEED_PRODUCT_IMAGES = buildSeedProductImageMaps();
import {
  computeStatisticContentHash,
  type Statistic,
  type StatisticProductGalleryItem,
} from "./statistics";

/**
 * V3.0 六大一级指标簇与其覆盖的三级指标编码映射（前后端共用筛选基线）。
 */
export const V3_CLUSTER_SEQ_MAP: Record<string, readonly string[]> = {
  "l1-reg": ["01", "02", "03", "04"],
  "l1-prd": ["05", "06", "07", "08"],
  "l1-ent": ["09", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22"],
  "l1-pol": ["23", "24", "25", "26", "27", "28", "29", "30", "31", "32", "34"],
  "l1-ip": ["35", "36", "37"],
  "l1-trd": ["38"],
};

const ALWAYS_PREFER_LIVE_DERIVED_IDS = new Set<string>([
  "STAT-TRD-OVERALL-ANNUAL",
  "STAT-TRD-MONTHLY-BRIEFING",
]);

/**
 * 判定运行时实时派生统计对象是否优先于持久化存储中的最新版本：
 * - 海关年度总览与月度监测简报始终以已发布海关快照实时派生为准；
 * - 若持久化行仅是内置静态兜底种子（非管理员人工发布的新修订），实时业务库派生始终胜出，
 *   避免种子固定时间戳晚于实际发布批次时间戳时压过实时数据；
 * - 其余人工发布的自定义版本仅当其发布时间晚于实时派生项时胜出，
 *   确保管理员发布更新版本时列表、详情与版本清单统一选择人工新版。
 */
export function shouldPreferLiveDerivedStatistic(
  existing: { published_at: string; version: string; is_seed_baseline?: boolean },
  live: { statistic_id: string; published_at: string; version: string },
): boolean {
  if (ALWAYS_PREFER_LIVE_DERIVED_IDS.has(live.statistic_id)) {
    return true;
  }
  if (existing.is_seed_baseline) {
    return true;
  }
  return !(existing.published_at > live.published_at);
}

export function statMatchesCluster(v3Seqs: readonly string[], clusterId: string): boolean {
  const allowed = V3_CLUSTER_SEQ_MAP[clusterId];
  if (!allowed) return true;
  return v3Seqs.some((seq) => allowed.includes(seq));
}

type RegReviewLike = Pick<
  RegSpecialReview,
  | "id"
  | "channel_type"
  | "product_name"
  | "product_category"
  | "applicant_name"
  | "region"
  | "review_stage"
  | "reg_no"
  | "apply_or_publicity_date"
  | "approval_date"
> & {
  primary_doc_id?: string | null;
  review_report_doc_id?: string | null;
  product_image?: RegProductImage | null;
};

const CHANNEL_LABEL: Record<"regular" | "innovation" | "priority", string> = {
  regular: "常规第三类注册",
  innovation: "创新特别审查",
  priority: "优先审批",
};

const STAGE_LABEL: Record<string, string> = {
  approved: "已批准上市",
  publicized: "公示中",
  under_review: "在审评",
  withdrawn: "已撤回",
};

/**
 * 1. 注册准入指标簇（01/02/03）→ 三通道注册审评审批情况对照表（STAT-REG-CHANNELS-MATRIX）
 * 严格区分法定官方量词：已批准上市用「个」，公示中/审评中与三通道汇总样本用「项」。
 */
export function buildRegChannelsMatrixOutput(
  summary?: RegSummaryResponse,
  items: readonly RegReviewLike[] = REG_SEED_SPECIAL_REVIEWS,
  publishedAt = "2026-12-09T12:00:00Z",
): Statistic {
  const regRegular = summary?.regular
    ? {
        total: summary.regular.total,
        approved: summary.regular.by_stage.approved,
        publicized: summary.regular.by_stage.publicized,
        under_review: summary.regular.by_stage.under_review,
      }
    : {
        total: items.filter((i) => i.channel_type === "regular").length,
        approved: items.filter((i) => i.channel_type === "regular" && i.review_stage === "approved").length,
        publicized: 0,
        under_review: 0,
      };
  const regInnov = summary?.innovation
    ? {
        total: summary.innovation.total,
        approved: summary.innovation.by_stage.approved,
        publicized: summary.innovation.by_stage.publicized,
        under_review: summary.innovation.by_stage.under_review,
      }
    : {
        total: items.filter((i) => i.channel_type === "innovation").length,
        approved: items.filter((i) => i.channel_type === "innovation" && i.review_stage === "approved").length,
        publicized: items.filter((i) => i.channel_type === "innovation" && i.review_stage === "publicized").length,
        under_review: items.filter((i) => i.channel_type === "innovation" && i.review_stage === "under_review").length,
      };
  const regPrio = summary?.priority
    ? {
        total: summary.priority.total,
        approved: summary.priority.by_stage.approved,
        publicized: summary.priority.by_stage.publicized,
        under_review: summary.priority.by_stage.under_review,
      }
    : {
        total: items.filter((i) => i.channel_type === "priority").length,
        approved: items.filter((i) => i.channel_type === "priority" && i.review_stage === "approved").length,
        publicized: items.filter((i) => i.channel_type === "priority" && i.review_stage === "publicized").length,
        under_review: items.filter((i) => i.channel_type === "priority" && i.review_stage === "under_review").length,
      };

  const totalItems = regRegular.total + regInnov.total + regPrio.total;
  const totalApproved = regRegular.approved + regInnov.approved + regPrio.approved;
  const totalInProgress =
    regInnov.publicized + regInnov.under_review + regPrio.publicized + regPrio.under_review;
  const firmCount = new Set(items.map((i) => i.applicant_name.trim()).filter(Boolean)).size;

  const catCounts = new Map<string, { total: number; approved: number; firms: Set<string> }>();
  const regionCounts = new Map<string, { total: number; approved: number; firms: Set<string> }>();
  for (const it of items) {
    const c = catCounts.get(it.product_category) ?? { total: 0, approved: 0, firms: new Set<string>() };
    c.total += 1;
    if (it.review_stage === "approved") c.approved += 1;
    if (it.applicant_name.trim()) c.firms.add(it.applicant_name.trim());
    catCounts.set(it.product_category, c);

    const rKey = it.region.trim() || "其他地区";
    const r = regionCounts.get(rKey) ?? { total: 0, approved: 0, firms: new Set<string>() };
    r.total += 1;
    if (it.review_stage === "approved") r.approved += 1;
    if (it.applicant_name.trim()) r.firms.add(it.applicant_name.trim());
    regionCounts.set(rKey, r);
  }

  const topCategories = [...catCounts.entries()]
    .sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0], "zh-CN"))
    .slice(0, 8);
  const topRegions = [...regionCounts.entries()]
    .sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0], "zh-CN"))
    .slice(0, 8);

  const topCatText =
    topCategories.length >= 2
      ? `${topCategories[0]![0]}（${topCategories[0]![1].total} 项）与${topCategories[1]![0]}（${topCategories[1]![1].total} 项）数量居前`
      : "覆盖多类高风险第三类器械";

  const insight = `常规第三类注册、创新特别审查及优先审批三通道共收录 ${totalItems} 项公开记录（涉及 ${firmCount} 家企业），其中已批准上市产品 ${totalApproved} 个，公示及在审评项目 ${totalInProgress} 项；${topCatText}。`;

  const draft: Omit<Statistic, "content_hash"> = {
    statistic_id: "STAT-REG-CHANNELS-MATRIX",
    slug: "nmpa-three-channel-review-matrix",
    version: "2026.12.2",
    published_at: publishedAt,
    indicator_refs: { v3_seqs: ["01", "02", "03"], v12_codes: ["REG-012", "INN-029", "REG-025"] },
    entity_refs: { regions: ["CN"] },
    topic_tags: ["registration", "overview"],
    title: "中国医疗器械三通道注册审评审批情况对照表",
    subtitle: "常规第三类注册、创新特别审查与优先审批三通道汇总 · 区分已批准上市（个）与在审评项目（项）",
    insight,
    summary_kpi: {
      headline_value: String(totalItems),
      unit: "项",
      period: "三通道公开记录",
      delta_label: `已批准上市 ${totalApproved} 个 · 公示及在审评 ${totalInProgress} 项`,
    },
    template_type: "grouped_comparison",
    output_form: "matrix_table",
    provenance_tier: "live_derived",
    workbench_drill: [
      {
        label: "查看三通道注册明细",
        href: "/regulation/registrations",
        cluster_label: "一、审评注册与上市准入",
      },
      {
        label: "仅看创新特别审查通道",
        href: "/regulation/registrations?tab=innovation",
        cluster_label: "一、审评注册与上市准入",
      },
    ],
    dimensions: [],
    dataset: {
      periods: ["常规第三类注册", "创新特别审查", "优先审批"],
      period_label: "审评审批通道",
      series: [
        {
          key: "approved_count",
          label: "已批准上市（个）",
          unit: "个",
          drill_href: "/regulation/registrations",
          values: [regRegular.approved, regInnov.approved, regPrio.approved],
        },
        {
          key: "publicized_count",
          label: "公示中（项）",
          unit: "项",
          drill_href: "/regulation/registrations?tab=innovation",
          values: [null, regInnov.publicized, regPrio.publicized],
        },
        {
          key: "under_review_count",
          label: "在审评（项）",
          unit: "项",
          drill_href: "/regulation/registrations?tab=priority",
          values: [null, regInnov.under_review, regPrio.under_review],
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
        { label: "三通道记录合计", value: String(totalItems), unit: "项", note: `涉及 ${firmCount} 家企业` },
        { label: "已批准上市产品", value: String(totalApproved), unit: "个" },
        { label: "创新特别审查通道", value: String(regInnov.total), unit: "项", note: `获批 ${regInnov.approved} 个` },
        { label: "优先审批通道", value: String(regPrio.total), unit: "项", note: `获批 ${regPrio.approved} 个` },
      ],
      tables: [
        {
          id: "channels-overview",
          title: "表 1：三通道适用范围与审评阶段分布",
          caption: "常规第三类注册仅统计已获批上市产品，不设公示及在审评环节，以“—”表示。",
          columns: [
            { key: "channel", label: "审批通道" },
            { key: "scope", label: "法定适用范围" },
            { key: "approved", label: "已批准上市（个）", align: "right" },
            { key: "publicized", label: "公示中（项）", align: "right" },
            { key: "under_review", label: "在审评（项）", align: "right" },
            { key: "total", label: "合计（项）", align: "right" },
          ],
          rows: [
            {
              channel: "常规第三类注册",
              scope: "高风险第三类医疗器械一般注册程序（含境内与进口）",
              approved: regRegular.approved,
              publicized: "—",
              under_review: "—",
              total: regRegular.total,
              _drill_href: "/regulation/registrations?tab=regular",
            },
            {
              channel: "创新特别审查",
              scope: "拥有核心技术发明专利且技术国内首创、具显著临床价值",
              approved: regInnov.approved,
              publicized: regInnov.publicized,
              under_review: regInnov.under_review,
              total: regInnov.total,
              _drill_href: "/regulation/registrations?tab=innovation",
            },
            {
              channel: "优先审批",
              scope: "临床急需、罕见病/恶性肿瘤/儿童/老年人专用及国家科技专项",
              approved: regPrio.approved,
              publicized: regPrio.publicized,
              under_review: regPrio.under_review,
              total: regPrio.total,
              _drill_href: "/regulation/registrations?tab=priority",
            },
          ],
        },
        {
          id: "by-category",
          title: "表 2：按产品领域分布",
          columns: [
            { key: "category", label: "产品领域" },
            { key: "total", label: "合计（项）", align: "right" },
            { key: "approved", label: "已批准上市（个）", align: "right" },
            { key: "firms", label: "涉及企业（家）", align: "right" },
          ],
          rows: topCategories.map(([cat, stat]) => ({
            category: cat,
            total: stat.total,
            approved: stat.approved,
            firms: stat.firms.size,
            _drill_href: `/regulation/registrations?q=${encodeURIComponent(cat)}`,
          })),
        },
        {
          id: "by-region",
          title: "表 3：按注册人/申请人属地分布",
          columns: [
            { key: "region", label: "所属地区" },
            { key: "total", label: "合计（项）", align: "right" },
            { key: "approved", label: "已批准上市（个）", align: "right" },
            { key: "firms", label: "涉及企业（家）", align: "right" },
          ],
          rows: topRegions.map(([region, stat]) => ({
            region,
            total: stat.total,
            approved: stat.approved,
            firms: stat.firms.size,
            _drill_href: `/regulation/registrations?q=${encodeURIComponent(region)}`,
          })),
        },
      ],
    },
    methodology: {
      definition: "依据国家药监局及医疗器械技术审评中心公开公示与批准公告，按法定审批通道及审评阶段汇总整理。",
      methodology_breaks: [],
      prohibited_inferences: [
        "本表基于已核验公开公告汇总，不宜据此直接推算全国历年审批通过率。",
        "公示中与在审评项目属跨年度动态过程，不宜将已批准上市个数直接除以当期在审评项数计算转化率。",
      ],
    },
    sources: [
      {
        organization: "国家药品监督管理局、医疗器械技术审评中心",
        document_title: "医疗器械注册审批公示公告与批准注册信息",
        page_or_section: `当前收录 ${totalItems} 项`,
        source_url: "https://www.cmde.org.cn/",
      },
    ],
    coverage: {
      time_span: "2019—2026 年",
      geographic_scope: "中国境内及进口获批注册人",
      sample_scope: `三通道公开记录 ${totalItems} 项（涉及 ${firmCount} 家企业）`,
    },
    related_statistic_ids: ["STAT-REG-INNOV-GALLERY", "STAT-PRD-5T-MRI-SPEC"],
  };

  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
}

/**
 * 2. 注册准入与产品指标簇（01/02/03/05）→ 产品实拍图鉴成果（STAT-REG-INNOV-GALLERY）
 */
export function buildRegProductGalleryOutput(
  items: readonly RegReviewLike[] = REG_SEED_SPECIAL_REVIEWS,
  publishedAt = "2026-12-09T12:00:00Z",
): Statistic {
  const galleryItems: StatisticProductGalleryItem[] = items
    .map((it) => {
      const img =
        it.product_image ??
        SEED_PRODUCT_IMAGES.byReviewId.get(it.id) ??
        (it.primary_doc_id ? SEED_PRODUCT_IMAGES.byDocId.get(it.primary_doc_id) : undefined) ??
        (it.review_report_doc_id ? SEED_PRODUCT_IMAGES.byDocId.get(it.review_report_doc_id) : undefined) ??
        null;
      return { it, img };
    })
    .filter((pair): pair is { it: RegReviewLike; img: RegProductImage } => Boolean(pair.img?.url))
    .map(({ it, img }) => ({
      id: it.id,
      product_name: it.product_name,
      model_spec: img.model_spec,
      enterprise_name: it.applicant_name,
      channel_type: it.channel_type,
      channel_label: CHANNEL_LABEL[it.channel_type],
      stage_label: STAGE_LABEL[it.review_stage] ?? it.review_stage,
      product_category: it.product_category,
      region: it.region,
      reg_no: it.reg_no,
      image_url: img.url,
      image_caption: img.caption,
      source_label: img.source_label,
      drill_href: `/regulation/registrations?tab=${it.channel_type}&q=${encodeURIComponent(it.product_name)}`,
    }));

  const innovCount = galleryItems.filter((i) => i.channel_type === "innovation").length;
  const prioCount = galleryItems.filter((i) => i.channel_type === "priority").length;
  const regCount = galleryItems.filter((i) => i.channel_type === "regular").length;

  const insight = `汇总三通道重点医疗器械产品官方实拍图共 ${galleryItems.length} 款，涵盖常规第三类注册 ${regCount} 款、创新特别审查 ${innovCount} 款与优先审批 ${prioCount} 款。`;

  const draft: Omit<Statistic, "content_hash"> = {
    statistic_id: "STAT-REG-INNOV-GALLERY",
    slug: "nmpa-verified-medical-devices-product-gallery",
    version: "2026.12.2",
    published_at: publishedAt,
    indicator_refs: { v3_seqs: ["01", "02", "03", "05"] },
    entity_refs: { regions: ["CN"] },
    topic_tags: ["registration", "imaging", "product"],
    title: "三通道重点医疗器械产品官方实拍图鉴",
    subtitle: `收录 ${galleryItems.length} 款具官方实拍图的三通道代表医疗器械，均标注注册证号与图片来源`,
    insight,
    summary_kpi: {
      headline_value: String(galleryItems.length),
      unit: "款",
      period: "2019—2026 年",
      delta_label: `创新 ${innovCount} · 优先 ${prioCount} · 常规 ${regCount}`,
    },
    template_type: "entity_ranking",
    output_form: "product_gallery",
    provenance_tier: "live_derived",
    workbench_drill: [
      {
        label: "查看三通道注册审评档案",
        href: "/regulation/registrations",
        cluster_label: "一、审评注册与上市准入",
      },
      {
        label: "查看产品与型号目录",
        href: "/products",
        cluster_label: "二、产品",
      },
    ],
    dimensions: [],
    dataset: {
      periods: ["常规第三类注册", "创新特别审查", "优先审批"],
      period_label: "通道",
      series: [
        {
          key: "verified_product_images",
          label: "已收录产品实拍图数",
          unit: "款",
          values: [regCount, innovCount, prioCount],
        },
      ],
    },
    visualization: {
      default_chart_type: "bar",
      allowed_chart_types: ["bar"],
      zero_baseline: true,
      default_show_labels: true,
    },
    artifact_payload: {
      kind: "product_gallery",
      total_count: galleryItems.length,
      channel_counts: { innovation: innovCount, priority: prioCount, regular: regCount },
      items: galleryItems,
    },
    methodology: {
      definition: "依据监管部门公开审评材料及注册人官网产品披露信息收录产品实拍图，均标注注册证号与来源出处；暂无公开实拍图的机型不作占位展示。",
      methodology_breaks: [],
      prohibited_inferences: [
        "图鉴仅收录已公开实拍图的代表产品，未配图产品可在注册审批目录中查阅。",
      ],
    },
    sources: [
      {
        organization: "国家药品监督管理局、医疗器械技术审评中心及各注册人官网",
        document_title: "三通道重点医疗器械产品官方公开信息与实拍图资料",
        page_or_section: `共 ${galleryItems.length} 款产品`,
      },
    ],
    coverage: {
      time_span: "2019—2026 年",
      geographic_scope: "境内及进口代表型号",
      sample_scope: `${galleryItems.length} 款具官方实拍图的三通道医疗器械`,
    },
    related_statistic_ids: ["STAT-REG-CHANNELS-MATRIX", "STAT-PRD-5T-MRI-SPEC"],
  };

  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
}

const MRI_PRIMARY_REG_NO = "国械注准20223061141";
const MRI_COMPARE_REG_NO = "国械注准20213060700";

function resolveRegApprovalDate(
  items: readonly Pick<RegSpecialReview, "reg_no" | "approval_date">[],
  regNo: string,
  fallback: string,
): string {
  const matched = items.find(
    (item) => item.reg_no === regNo && typeof item.approval_date === "string" && item.approval_date.trim().length > 0,
  );
  return matched?.approval_date?.trim() || fallback;
}

/**
 * 3. 产品与注册/标准指标簇（02/04/05/37）→ 技术规格对照（STAT-PRD-5T-MRI-SPEC）
 */
export function buildMriSpecificationOutput(
  publishedAt = "2026-12-10T00:00:00Z",
  items: readonly Pick<RegSpecialReview, "reg_no" | "approval_date">[] = REG_SEED_SPECIAL_REVIEWS,
): Statistic {
  const primaryApprovalDate = resolveRegApprovalDate(items, MRI_PRIMARY_REG_NO, "2022-08-31");
  const compareApprovalDate = resolveRegApprovalDate(items, MRI_COMPARE_REG_NO, "2021-09-05");

  const insight =
    "依据国家药监局 UDI 数据库、医疗器械技术审评中心公开技术审评报告及现行强制性行业标准 YY 9706.233-2021，对 5.0T 超导磁共振 uMR Jupiter（国械注准20223061141）与 3.0T 机型 uMR 880（国械注准20213060700）的核心注册信息、技术参数及临床应用情况作逐项对照。";

  const draft: Omit<Statistic, "content_hash"> = {
    statistic_id: "STAT-PRD-5T-MRI-SPEC",
    slug: "superconducting-mri-5t-vs-3t-specification",
    version: "2026.12.3",
    published_at: publishedAt,
    indicator_refs: { v3_seqs: ["02", "04", "05", "37"] },
    entity_refs: {
      enterprises: ["united-imaging"],
      product_categories: ["mri"],
      product_models: ["umr-jupiter", "umr-880"],
      standards: ["gb-9706-1-2020", "yy-9706-233-2021"],
    },
    topic_tags: ["imaging", "product", "registration"],
    title: "5.0T 超导磁共振 uMR Jupiter 与 3.0T uMR 880 核心规格对照",
    subtitle: "依据国家药监局 UDI 数据库、技术审评报告与现行强制性标准汇编",
    insight,
    summary_kpi: {
      headline_value: "5.0",
      unit: "T",
      period: "uMR Jupiter 主磁场强度",
      delta_label: "创新特别审查获批 · 国械注准20223061141",
    },
    template_type: "grouped_comparison",
    output_form: "specification",
    provenance_tier: "live_derived",
    workbench_drill: [
      {
        label: "查看 uMR Jupiter 型号档案",
        href: "/products/umr-jupiter",
        cluster_label: "二、产品",
      },
      {
        label: "查看创新特别审查记录",
        href: "/regulation/registrations?tab=innovation&q=%E7%A3%81%E5%85%B1%E6%8C%AF",
        cluster_label: "一、审评注册与上市准入",
      },
      {
        label: "查看 YY 9706.233-2021 专用标准",
        href: "/standards",
        cluster_label: "五、知识产权与标准",
      },
    ],
    dimensions: [],
    dataset: {
      periods: ["主磁场强度（T）"],
      period_label: "核心参数",
      series: [
        { key: "umr_jupiter", label: "uMR Jupiter", unit: "T", values: [5.0] },
        { key: "umr_880", label: "uMR 880", unit: "T", values: [3.0] },
      ],
    },
    visualization: {
      default_chart_type: "grouped_bar",
      allowed_chart_types: ["grouped_bar"],
      zero_baseline: true,
      default_show_labels: true,
    },
    artifact_payload: {
      kind: "specification",
      primary_model: {
        name: "磁共振成像系统（超高场全身临床型）",
        code: "uMR Jupiter",
        enterprise_name: "上海联影医疗科技股份有限公司",
        reg_no: MRI_PRIMARY_REG_NO,
        channel_label: "创新医疗器械特别审查程序（CQZ2200057）",
        approval_date: primaryApprovalDate,
        image_url: "/images/products/umr-jupiter-5t.png",
        drill_href: "/products/umr-jupiter",
      },
      compare_model: {
        name: "磁共振成像系统（3.0T 科研与临床型）",
        code: "uMR 880",
        enterprise_name: "上海联影医疗科技股份有限公司",
        reg_no: MRI_COMPARE_REG_NO,
        channel_label: "常规第三类医疗器械注册",
        approval_date: compareApprovalDate,
        image_url: "/images/products/umr-880-3t.png",
        drill_href: "/products/umr-880",
      },
      spec_groups: [
        {
          group_title: "一、注册准入与唯一标识（UDI）",
          rows: [
            {
              param: "注册证编号",
              primary_value: "国械注准20223061141",
              compare_value: "国械注准20213060700",
              standard_ref: "国家药监局注册公告",
            },
            {
              param: "审批通道",
              primary_value: "创新特别审查程序（审评编号 CQZ2200057）",
              compare_value: "常规第三类注册",
              standard_ref: "器审中心技术审评报告",
            },
            {
              param: "最小销售单元 UDI-DI",
              primary_value: "06971576830336（GS1）",
              compare_value: "06971576830268（GS1）",
              standard_ref: "国家药监局 UDI 数据库",
            },
            {
              param: "分类编码与管理类别",
              primary_value: "06-09-03 · 第三类医疗器械",
              compare_value: "06-09-03 · 第三类医疗器械",
              standard_ref: "《医疗器械分类目录》",
            },
          ],
        },
        {
          group_title: "二、核心技术参数与执行标准",
          rows: [
            {
              param: "主磁场强度",
              primary_value: "5.0T 超导磁体（全身临床应用）",
              compare_value: "3.0T 超导磁体",
              standard_ref: "器审中心技术审评报告",
            },
            {
              param: "射频激发与均匀性控制",
              primary_value: "多源并行射频激发，应对高场强 B1+ 场不均匀性与局部 SAR 温升约束",
              compare_value: "3.0T 临床常规多通道射频架构",
              standard_ref: "YY 9706.233-2021",
            },
            {
              param: "适用基础安全与专用标准",
              primary_value: "GB 9706.1-2020、YY 9706.233-2021",
              compare_value: "GB 9706.1-2020、YY 9706.233-2021",
              standard_ref: "全国标准信息公共服务平台",
            },
          ],
        },
        {
          group_title: "三、公开招采与临床应用情况",
          rows: [
            {
              param: "公开招采案例",
              primary_value: "西安交通大学第二附属医院 5.0T 磁共振采购（WXZB(2024)-016，4980 万元）",
              compare_value: "已在全国多地三级医院常规配置",
              standard_ref: "公开政府采购公告",
            },
            {
              param: "临床启用记录",
              primary_value: "深圳市龙华区中心医院（2024-08-10 启用）",
              compare_value: "已在全国多地三级医院临床装机应用",
              standard_ref: "卫健部门投用公告",
            },
          ],
        },
      ],
      standards: [
        {
          code: "GB 9706.1-2020",
          title: "医用电气设备 第1部分：基本安全和基本性能的通用要求",
          href: "/standards",
        },
        {
          code: "YY 9706.233-2021",
          title: "医用电气设备 第2-33部分：医疗诊断用磁共振设备的基本安全和基本性能专用要求",
          href: "/standards",
        },
      ],
    },
    methodology: {
      definition: "综合国家药品监督管理局 UDI 数据库、医疗器械技术审评中心公开审评报告、现行强制性国家与行业标准及公立医院公开招标公告汇编整理。",
      methodology_breaks: [],
      prohibited_inferences: [
        "单笔公立医院公开中标价包含场地配套、维保及线圈选配差异，不宜直接作为全国平均成交单价推算市场总额。",
      ],
    },
    sources: [
      {
        organization: "国家药品监督管理局、医疗器械技术审评中心",
        document_title: "uMR Jupiter（CQZ2200057）与 uMR 880 注册证、UDI 及公开审评信息",
        page_or_section: "国械注准20223061141 / 国械注准20213060700",
        source_url: "https://udi.nmpa.gov.cn/",
      },
    ],
    coverage: {
      time_span: "2021—2026 年",
      geographic_scope: "中国境内获批临床机型",
      sample_scope: "5.0T 与 3.0T 代表超导磁共振机型对照",
    },
    related_statistic_ids: ["STAT-TRD-MRI-HS8", "STAT-REG-INNOV-GALLERY", "STAT-ENT-UIH-RD-RATIO"],
  };

  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
}

/**
 * 4. 企业与机构指标簇（09/13/16）→ 全球百强及中国上市医疗器械企业名录（STAT-ENT-BENCHMARK-POOL）
 */
export function buildEnterprisePoolOutput(publishedAt = "2026-12-09T12:00:00Z"): Statistic {
  const big100Count = ENTERPRISE_POOL_ITEMS.filter((i) => i.group === "big100").length;
  const aShareCount = ENTERPRISE_POOL_ITEMS.filter((i) => i.group === "a_share").length;
  const hkShareCount = ENTERPRISE_POOL_ITEMS.filter((i) => i.group === "hk_share").length;
  const totalCount = ENTERPRISE_POOL_ITEMS.length;

  const insight = `收录 2025 年全球医疗器械百强企业（${big100Count} 家）及中国 A 股（${aShareCount} 家）、港股（${hkShareCount} 家）上市医疗器械企业共 ${totalCount} 家，按市场板块与所属国家（地区）分类编排，关联企业官网及重点企业档案。`;

  const draft: Omit<Statistic, "content_hash"> = {
    statistic_id: "STAT-ENT-BENCHMARK-POOL",
    slug: "medtech-global-big100-and-cn-listed-enterprise-pool",
    version: "2026.12.2",
    published_at: publishedAt,
    indicator_refs: { v3_seqs: ["09", "13", "16"] },
    entity_refs: {
      enterprises: ["mindray", "united-imaging", "microport", "sonoscape", "iray", "wandong"],
      regions: ["CN", "GLOBAL"],
    },
    topic_tags: ["enterprise", "overview"],
    title: "全球百强及中国上市医疗器械企业名录（275 家）",
    subtitle: "涵盖全球医疗器械百强 100 家与沪深北、港交所上市医疗器械企业 175 家",
    insight,
    summary_kpi: {
      headline_value: String(totalCount),
      unit: "家",
      period: "2025—2026 年",
      delta_label: `全球百强 ${big100Count} 家 · A 股 ${aShareCount} 家 · 港股 ${hkShareCount} 家`,
    },
    template_type: "entity_ranking",
    output_form: "enterprise_pool",
    provenance_tier: "verified_filing",
    workbench_drill: [
      {
        label: "查看重点企业档案",
        href: "/enterprises",
        cluster_label: "三、企业与机构",
      },
    ],
    dimensions: [],
    dataset: {
      periods: ["全球医疗器械百强企业", "A 股上市医疗器械企业", "港股上市医疗器械企业"],
      period_label: "企业板块",
      series: [
        {
          key: "enterprise_pool_count",
          label: "收录企业数量",
          unit: "家",
          drill_href: "/enterprises",
          values: [big100Count, aShareCount, hkShareCount],
        },
      ],
    },
    visualization: {
      default_chart_type: "bar",
      allowed_chart_types: ["bar"],
      zero_baseline: true,
      default_show_labels: true,
    },
    artifact_payload: {
      kind: "enterprise_pool",
      total_count: totalCount,
      groups: [
        {
          key: "big100",
          title: "全球医疗器械百强企业",
          subtitle: "按 2025 年全球医疗器械年度营收排名整理",
          count: big100Count,
        },
        {
          key: "a_share",
          title: "A 股上市医疗器械企业",
          subtitle: "沪深北交易所公开披露医疗器械上市主体",
          count: aShareCount,
        },
        {
          key: "hk_share",
          title: "港股上市医疗器械企业",
          subtitle: "香港联交所主板及 18A 医疗器械上市主体",
          count: hkShareCount,
        },
      ],
      items: ENTERPRISE_POOL_ITEMS.map((it) => ({
        id: it.id,
        group: it.group,
        rank_or_ticker: it.rank_or_ticker,
        name: it.name,
        sub_name: it.sub_name ?? undefined,
        region: it.region,
        market_label: it.market_label,
        exchange: it.exchange ?? undefined,
        domain: it.domain,
        revenue_usd_100m: it.revenue_usd_100m,
        website_url: it.website_url,
        logo_url: it.logo_url,
        enterprise_slug: it.enterprise_slug,
      })),
    },
    methodology: {
      definition: "全球百强依据 2025 年全球医疗器械百强公开榜单整理；中国上市医疗器械企业按沪深北及香港交易所公开证券名录整理（按独立上市主体计，A+H 两地上市分别列示）。",
      methodology_breaks: [],
      prohibited_inferences: [
        "跨市场交叉上市企业（如 A+H 或同时入选全球百强的迈瑞医疗、微创医疗）在不同市场板块中各自保留对应条目，汇总去重分析时应按统一社会信用代码或集团口径合并。",
      ],
    },
    sources: [
      {
        organization: "公开榜单及交易所上市企业名录",
        document_title: "2025 年全球医疗器械百强及 A 股、港股上市医疗器械企业名录",
        page_or_section: "2025—2026 年",
      },
    ],
    coverage: {
      time_span: "2025—2026 年",
      geographic_scope: "全球重点市场及中国大陆、香港资本市场",
      sample_scope: `全球百强 ${big100Count} 家、A 股 ${aShareCount} 家、港股 ${hkShareCount} 家（共 ${totalCount} 家）`,
    },
    related_statistic_ids: ["STAT-ENT-UIH-RD-RATIO", "STAT-TRD-OVERALL-ANNUAL"],
  };

  return {
    ...draft,
    content_hash: computeStatisticContentHash(draft),
  };
}
