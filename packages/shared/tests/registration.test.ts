import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  computeReviewStageStats,
  computeSourceDocSha256,
  developerMessage,
  ERROR_CODES,
  errorBody,
  extractProductImageFromDocs,
  isRegListOrColumnUrl,
  normalizeRegNo,
  REG_ERROR_CODES,
  REG_SEED_MRI_UDI,
  REG_SEED_SOURCE_DOCS,
  REG_SEED_SPECIAL_REVIEWS,
  validateSourceDocPayload,
  validateSpecialReviewPayload,
  validateUdiPayload,
  type GlobalSearchResult,
  type RegSourceDocument,
  type RegSpecialReview,
  type RegUdiItem,
} from "../src";
import {
  V2_SEED_CATALOG_RECORDS,
  V2_SEED_ENTITY_RELATIONS,
} from "../src/v2-seed";

describe("TDD Seam 1 · Slice 1: normalizeRegNo 注册证号规范化与元数据拆解", () => {
  it("解析标准境内第三类与进口第三类磁共振注册证号（Appendix A 真值）", () => {
    const jupiter = normalizeRegNo("国械注准20223061141");
    expect(jupiter).toEqual({
      ok: true,
      normalized: "国械注准20223061141",
      authorityScope: "NATIONAL",
      provincePrefix: "国",
      originType: "DOMESTIC",
      approvalYear: 2022,
      riskClass: "III",
      categoryPrefix: "06",
      serialNo: "1141",
    });

    const vida = normalizeRegNo("国械注进20193060345");
    expect(vida).toEqual({
      ok: true,
      normalized: "国械注进20193060345",
      authorityScope: "NATIONAL",
      provincePrefix: "国",
      originType: "IMPORT",
      approvalYear: 2019,
      riskClass: "III",
      categoryPrefix: "06",
      serialNo: "0345",
    });
  });

  it("清理首尾空白、全角空格、全角括号/标点与全角数字，并解析港澳台与省级第二类证号", () => {
    const dirty = normalizeRegNo("　国械注准（２０２１）３０６０７００　");
    expect(dirty).toEqual({
      ok: true,
      normalized: "国械注准20213060700",
      authorityScope: "NATIONAL",
      provincePrefix: "国",
      originType: "DOMESTIC",
      approvalYear: 2021,
      riskClass: "III",
      categoryPrefix: "06",
      serialNo: "0700",
    });

    const provincial = normalizeRegNo(" 粤械注准 20252140892 ");
    expect(provincial).toEqual({
      ok: true,
      normalized: "粤械注准20252140892",
      authorityScope: "PROVINCIAL",
      provincePrefix: "粤",
      originType: "DOMESTIC",
      approvalYear: 2025,
      riskClass: "II",
      categoryPrefix: "14",
      serialNo: "0892",
    });

    const hkmt = normalizeRegNo("国械注许20242070045");
    expect(hkmt).toEqual({
      ok: true,
      normalized: "国械注许20242070045",
      authorityScope: "NATIONAL",
      provincePrefix: "国",
      originType: "HKMT",
      approvalYear: 2024,
      riskClass: "II",
      categoryPrefix: "07",
      serialNo: "0045",
    });
  });

  it("拒绝非法注册证号格式、越权审批级别与无效管理类别", () => {
    // 空字符串与位数不足
    expect(normalizeRegNo("").ok).toBe(false);
    expect(normalizeRegNo("国械注准2022306").ok).toBe(false);
    // 第一类为备案凭证，不属于注册证
    expect(normalizeRegNo("国械注准20221061141").ok).toBe(false);
    // 省局无权核发境内第三类或进口注册证
    expect(normalizeRegNo("粤械注准20253060001").ok).toBe(false);
    expect(normalizeRegNo("沪械注进20252060001").ok).toBe(false);
    // 国家局境内注册（国械注准）不核发第二类（境内二类归省局）
    expect(normalizeRegNo("国械注准20252060001").ok).toBe(false);
    // 2014 年新规编码规则之前的年份无效
    expect(normalizeRegNo("国械注准20133060001").ok).toBe(false);
  });
});

describe("TDD Seam 1 · Slice 2: validateSpecialReviewPayload / validateSourceDocPayload / computeSourceDocSha256", () => {
  const validApprovedInnovation = {
    id: "innov:2022-CQZ2200057",
    channel_type: "innovation",
    v3_seq: "02",
    indicator_id: "INN-030",
    acceptance_or_batch_no: "CQZ2200057",
    product_name: "磁共振成像系统",
    product_category: "医学影像",
    applicant_name: "上海联影医疗科技股份有限公司",
    enterprise_slug: "united-imaging",
    region: "上海",
    apply_year: 2022,
    apply_or_publicity_date: "2022-03-15",
    review_stage: "approved",
    approval_year: 2022,
    approval_date: "2022-08-31",
    reg_no: "国械注准 20223061141",
    reason_or_highlight: "采用全身临床 5.0T 超导磁体与多通道射频并行发射技术",
    primary_doc_id: "doc:cmde-pdf:CQZ2200057",
    review_report_doc_id: "doc:cmde-pdf:CQZ2200057",
    batch_id: null,
    updated_at: "2026-12-01T00:00:00.000Z",
  };

  const validPublicizedPriority = {
    id: "priority:CSZ2600358",
    channel_type: "priority",
    v3_seq: "03",
    indicator_id: "REG-025",
    acceptance_or_batch_no: "CSZ2600358",
    product_name: "登革病毒NS1/基孔肯雅病毒抗原检测试剂盒（胶体金法）",
    product_category: "体外诊断",
    applicant_name: "江苏美克医学技术有限公司",
    enterprise_slug: null,
    region: "江苏",
    apply_year: 2026,
    apply_or_publicity_date: "2026-11-20",
    review_stage: "publicized",
    approval_year: null,
    approval_date: null,
    reg_no: null,
    reason_or_highlight: "列入国家重点研发计划的医疗器械",
    primary_doc_id: "doc:cmde-pub:priority-2026-26",
    review_report_doc_id: null,
    batch_id: null,
    updated_at: "2026-12-01T00:00:00.000Z",
  };

  it("接受合法的已获批创新记录（自动规范化 reg_no）与公示中优先审批记录", () => {
    const res1 = validateSpecialReviewPayload(validApprovedInnovation);
    expect(res1.ok).toBe(true);
    if (res1.ok) {
      expect(res1.value.reg_no).toBe("国械注准20223061141");
      expect(res1.value.approval_year).toBe(2022);
    }

    const res2 = validateSpecialReviewPayload(validPublicizedPriority);
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      expect(res2.value.approval_year).toBeNull();
      expect(res2.value.approval_date).toBeNull();
    }

    // 导入场景缺省 updated_at 时自动补齐 ISO 时间戳，传入空串则拒绝
    const { updated_at: _omitReviewTs, ...withoutUpdatedAt } = validPublicizedPriority;
    const res3 = validateSpecialReviewPayload(withoutUpdatedAt);
    expect(res3.ok).toBe(true);
    if (res3.ok) {
      expect(res3.value.updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
    const badEmptyTs = validateSpecialReviewPayload({ ...validPublicizedPriority, updated_at: "" });
    expect(badEmptyTs.ok).toBe(false);
  });

  it("严格隔离阶段口径（D4）：非 approved 记录携带 approval_year 或 approval_date 时必须拦截", () => {
    const badPublicizedYear = validateSpecialReviewPayload({
      ...validPublicizedPriority,
      approval_year: 2026,
    });
    expect(badPublicizedYear.ok).toBe(false);
    if (!badPublicizedYear.ok) {
      expect(badPublicizedYear.errors.some((e) => e.field === "approval_year")).toBe(true);
    }

    const badUnderReviewDate = validateSpecialReviewPayload({
      ...validPublicizedPriority,
      review_stage: "under_review",
      approval_date: "2026-11-25",
    });
    expect(badUnderReviewDate.ok).toBe(false);
    if (!badUnderReviewDate.ok) {
      expect(badUnderReviewDate.errors.some((e) => e.field === "approval_date")).toBe(true);
    }

    const missingApprovedDate = validateSpecialReviewPayload({
      ...validApprovedInnovation,
      approval_year: null,
      approval_date: null,
    });
    expect(missingApprovedDate.ok).toBe(false);
    if (!missingApprovedDate.ok) {
      expect(missingApprovedDate.errors.some((e) => e.field === "approval_year")).toBe(true);
      expect(missingApprovedDate.errors.some((e) => e.field === "approval_date")).toBe(true);
    }
  });

  it("拦截缺失必填字段、channel_type 与 v3_seq / indicator_id 错配及非法 reg_no", () => {
    const wrongSeq = validateSpecialReviewPayload({
      ...validApprovedInnovation,
      v3_seq: "03",
    });
    expect(wrongSeq.ok).toBe(false);
    if (!wrongSeq.ok) {
      expect(wrongSeq.errors.some((e) => e.field === "v3_seq")).toBe(true);
    }

    const wrongIndicator = validateSpecialReviewPayload({
      ...validPublicizedPriority,
      indicator_id: "INN-029",
    });
    expect(wrongIndicator.ok).toBe(false);
    if (!wrongIndicator.ok) {
      expect(wrongIndicator.errors.some((e) => e.field === "indicator_id")).toBe(true);
    }

    const badRegNo = validateSpecialReviewPayload({
      ...validApprovedInnovation,
      reg_no: "粤械注准20223061141",
    });
    expect(badRegNo.ok).toBe(false);
    if (!badRegNo.ok) {
      expect(badRegNo.errors.some((e) => e.field === "reg_no")).toBe(true);
    }

    const missingProduct = validateSpecialReviewPayload({
      ...validPublicizedPriority,
      product_name: "   ",
      primary_doc_id: "",
    });
    expect(missingProduct.ok).toBe(false);
    if (!missingProduct.ok) {
      expect(missingProduct.errors.some((e) => e.field === "product_name")).toBe(true);
      expect(missingProduct.errors.some((e) => e.field === "primary_doc_id")).toBe(true);
    }
  });

  it("computeSourceDocSha256 生成与 Node crypto 逐位一致的 64 位 SHA-256，validateSourceDocPayload 校验原件溯源字段", () => {
    const docBase = {
      doc_id: "doc:cmde-pdf:CQZ2200057",
      doc_type: "cmde_review_report_pdf" as const,
      title: "磁共振成像系统（CQZ2200057）产品注册技术审评报告",
      source_org: "CMDE" as const,
      source_url: "https://www.cmde.org.cn/directory/web/cmde/images/1663555209371083806.pdf",
      published_date: "2022-08-26",
      page_count: 11,
      excerpt_page: "第 4 页",
      excerpt_text: "产品由超导磁体（5T）、梯度功率放大器、梯度线圈、射频功率放大器等组成，型号规格 uMR Jupiter。",
      parsed_json: { acceptance_no: "CQZ2200057", innovation_no: "CQTS2100202", model_spec: "uMR Jupiter" },
      parser_version: "v1",
      fetched_at: "2026-12-01T00:00:00.000Z",
    };

    const digest = computeSourceDocSha256(docBase);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    const expectedCanonical = JSON.stringify({
      doc_id: docBase.doc_id,
      doc_type: docBase.doc_type,
      title: docBase.title,
      source_org: docBase.source_org,
      source_url: docBase.source_url,
      published_date: docBase.published_date,
      page_count: docBase.page_count,
      excerpt_page: docBase.excerpt_page,
      excerpt_text: docBase.excerpt_text,
      parsed_json: docBase.parsed_json,
      parser_version: docBase.parser_version,
    });
    expect(digest).toBe(createHash("sha256").update(expectedCanonical).digest("hex"));

    const okDoc = validateSourceDocPayload({ ...docBase, source_sha256: digest });
    expect(okDoc.ok).toBe(true);

    const { fetched_at: _omitDocTs, ...docWithoutFetchedAt } = docBase;
    const okDocDefaultTs = validateSourceDocPayload({ ...docWithoutFetchedAt, source_sha256: digest });
    expect(okDocDefaultTs.ok).toBe(true);
    if (okDocDefaultTs.ok) {
      expect(okDocDefaultTs.value.fetched_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }

    const badDoc = validateSourceDocPayload({
      ...docBase,
      source_url: "http://example.invalid/fake.pdf",
      source_sha256: "not-a-sha256",
    });
    expect(badDoc.ok).toBe(false);
    if (!badDoc.ok) {
      expect(badDoc.errors.some((e) => e.field === "source_url")).toBe(true);
      expect(badDoc.errors.some((e) => e.field === "source_sha256")).toBe(true);
    }
  });
});

describe("TDD Seam 1 · Slice 3: validateUdiPayload 最小字段 UDI-DI 校验", () => {
  const validJupiterUdi = {
    udi_di: "06971576830336",
    issuing_agency: "GS1",
    reg_no: "国械注准20223061141",
    product_name: "磁共振成像系统",
    model_spec: "uMR Jupiter",
    package_level: "最小销售单元（1 套）",
    enterprise_name: "上海联影医疗科技股份有限公司",
    enterprise_slug: "united-imaging",
    model_slug: "umr-jupiter",
    category_code: "06-09-03",
    category_label: "磁共振成像系统",
    publish_date: "2022-09-20",
    source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928",
    batch_id: null,
    updated_at: "2026-12-01T00:00:00.000Z",
  };

  it("接受真实 14 位 GS1 UDI-DI 并规范化关联注册证号", () => {
    const res = validateUdiPayload({
      ...validJupiterUdi,
      reg_no: "国械注准（2022）3061141",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.udi_di).toBe("06971576830336");
      expect(res.value.reg_no).toBe("国械注准20223061141");
      expect(res.value.category_code).toBe("06-09-03");
    }

    const vida = validateUdiPayload({
      ...validJupiterUdi,
      udi_di: "04056869039176",
      reg_no: "国械注进20193060345",
      model_spec: "MAGNETOM Vida",
      enterprise_name: "西门子医疗有限公司 Siemens Healthcare GmbH",
      enterprise_slug: null,
      model_slug: null,
      publish_date: "2022-05-27",
      source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=04056869039176202108241010505",
    });
    expect(vida.ok).toBe(true);

    const { updated_at: _omitUdiTs, ...udiWithoutUpdatedAt } = validJupiterUdi;
    const udiDefaultTs = validateUdiPayload(udiWithoutUpdatedAt);
    expect(udiDefaultTs.ok).toBe(true);
    if (udiDefaultTs.ok) {
      expect(udiDefaultTs.value.updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
  });

  it("拦截非 14 位数字 UDI-DI、非法 reg_no、缺省最小字段与非 https 链接", () => {
    const bad = validateUdiPayload({
      ...validJupiterUdi,
      udi_di: "6971576830336", // 13 位非法
      reg_no: "国械注准1999",
      model_spec: "",
      package_level: "",
      category_code: "060903",
      source_url: "http://udi.nmpa.gov.cn/showDetailCX.html",
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      const fields = new Set(bad.errors.map((e) => e.field));
      expect(fields.has("udi_di")).toBe(true);
      expect(fields.has("reg_no")).toBe(true);
      expect(fields.has("model_spec")).toBe(true);
      expect(fields.has("package_level")).toBe(true);
      expect(fields.has("category_code")).toBe(true);
      expect(fields.has("source_url")).toBe(true);
    }
  });

  it("严格校验 UDI source_url 为官方 NMPA UDID 详情页（https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=...）", () => {
    const valid = validateUdiPayload(validJupiterUdi);
    expect(valid.ok).toBe(true);

    const invalidUrls = [
      "https://example.com/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928",
      "https://fake.udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928",
      "https://udi.nmpa.gov.cn/",
      "https://udi.nmpa.gov.cn/index.html?deviceRecordKey=0697157683033620220902011300928",
      "https://udi.nmpa.gov.cn/showDetailCX.html",
      "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=",
      "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=%20%20",
      "http://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928",
      "https://udi.nmpa.gov.cn:8443/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928",
    ];

    for (const url of invalidUrls) {
      const res = validateUdiPayload({
        ...validJupiterUdi,
        source_url: url,
      });
      expect(res.ok, `expected invalid UDI source_url to be rejected: ${url}`).toBe(false);
      if (!res.ok) {
        expect(res.errors.some((e) => e.field === "source_url")).toBe(true);
      }
    }
  });
});

describe("TDD Seam 1 · Slice 4: computeReviewStageStats 严格分阶段聚合统计", () => {
  const sampleReviews: RegSpecialReview[] = [
    {
      id: "innov:2026-19-tingsheng",
      channel_type: "innovation",
      v3_seq: "02",
      indicator_id: "INN-029",
      acceptance_or_batch_no: "2026年第19号",
      product_name: "心脏内超声成像系统",
      product_category: "医学影像",
      applicant_name: "江苏霆升科技有限公司",
      enterprise_slug: null,
      region: "江苏",
      apply_year: 2026,
      apply_or_publicity_date: "2026-11-20",
      review_stage: "publicized",
      approval_year: null,
      approval_date: null,
      reg_no: null,
      reason_or_highlight: "实时三维心腔内超声成像",
      primary_doc_id: "doc:pub:2026-19",
      review_report_doc_id: null,
      batch_id: null,
      updated_at: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "innov:2025-08-mindray",
      channel_type: "innovation",
      v3_seq: "02",
      indicator_id: "INN-029",
      acceptance_or_batch_no: "2025年第8号",
      product_name: "麻醉系统",
      product_category: "生命支持",
      applicant_name: "深圳迈瑞生物医疗电子股份有限公司",
      enterprise_slug: "mindray",
      region: "广东",
      apply_year: 2025,
      apply_or_publicity_date: "2025-09-05",
      review_stage: "under_review",
      approval_year: null,
      approval_date: null,
      reg_no: null,
      reason_or_highlight: "实时反馈靶控麻醉",
      primary_doc_id: "doc:pub:2025-08",
      review_report_doc_id: null,
      batch_id: null,
      updated_at: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "innov:2022-CQZ2200057",
      channel_type: "innovation",
      v3_seq: "02",
      indicator_id: "INN-030",
      acceptance_or_batch_no: "CQZ2200057",
      product_name: "磁共振成像系统",
      product_category: "医学影像",
      applicant_name: "上海联影医疗科技股份有限公司",
      enterprise_slug: "united-imaging",
      region: "上海",
      apply_year: 2022,
      apply_or_publicity_date: "2022-03-15",
      review_stage: "approved",
      approval_year: 2022,
      approval_date: "2022-08-31",
      reg_no: "国械注准20223061141",
      reason_or_highlight: "5.0T 全身超导磁共振",
      primary_doc_id: "doc:cmde-pdf:CQZ2200057",
      review_report_doc_id: "doc:cmde-pdf:CQZ2200057",
      batch_id: null,
      updated_at: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "innov:2026-CQZ2600324",
      channel_type: "innovation",
      v3_seq: "02",
      indicator_id: "INN-030",
      acceptance_or_batch_no: "CQZ2600324",
      product_name: "植入式脑机接口手部运动功能代偿系统",
      product_category: "脑机接口与神经调控",
      applicant_name: "博睿康医疗科技（上海）有限公司",
      enterprise_slug: null,
      region: "上海",
      apply_year: 2024,
      apply_or_publicity_date: "2024-08-12",
      review_stage: "approved",
      approval_year: 2026,
      approval_date: "2026-03-13",
      reg_no: "国械注准20263120537",
      reason_or_highlight: "硬脑膜外微创无线脑机接口",
      primary_doc_id: "doc:nmpa:2026-03-13-neo",
      review_report_doc_id: "doc:cmde-pdf:CQZ2600324",
      batch_id: null,
      updated_at: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "priority:CSZ2600358",
      channel_type: "priority",
      v3_seq: "03",
      indicator_id: "REG-025",
      acceptance_or_batch_no: "CSZ2600358",
      product_name: "登革病毒NS1/基孔肯雅病毒抗原检测试剂盒（胶体金法）",
      product_category: "体外诊断",
      applicant_name: "江苏美克医学技术有限公司",
      enterprise_slug: null,
      region: "江苏",
      apply_year: 2026,
      apply_or_publicity_date: "2026-11-20",
      review_stage: "publicized",
      approval_year: null,
      approval_date: null,
      reg_no: null,
      reason_or_highlight: "列入国家重点研发计划",
      primary_doc_id: "doc:pub:priority-26",
      review_report_doc_id: null,
      batch_id: null,
      updated_at: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "priority:CQZ2301813",
      channel_type: "priority",
      v3_seq: "03",
      indicator_id: "REG-025",
      acceptance_or_batch_no: "CQZ2301813",
      product_name: "经导管人工主动脉瓣膜系统",
      product_category: "心血管植介入",
      applicant_name: "宁波健世科技股份有限公司",
      enterprise_slug: null,
      region: "浙江",
      apply_year: 2023,
      apply_or_publicity_date: "2023-10-20",
      review_stage: "approved",
      approval_year: 2025,
      approval_date: "2025-01-26",
      reg_no: "国械注准20253130269",
      reason_or_highlight: "临床急需，且在我国尚无同品种产品获准注册",
      primary_doc_id: "doc:nmpa:2025-01-26-kenvalve",
      review_report_doc_id: "doc:cmde-pdf:CQZ2301813",
      batch_id: null,
      updated_at: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "priority:synthetic-withdrawn",
      channel_type: "priority",
      v3_seq: "03",
      indicator_id: "REG-025",
      acceptance_or_batch_no: "CQZ2500001",
      product_name: "测试撤回样本",
      product_category: "体外诊断",
      applicant_name: "测试申报主体",
      enterprise_slug: null,
      region: "北京",
      apply_year: 2025,
      apply_or_publicity_date: "2025-06-01",
      review_stage: "withdrawn",
      // 故意传入脏值验证统计函数二次兜底不将非 approved 计入 by_approval_year
      approval_year: 2025,
      approval_date: null,
      reg_no: null,
      reason_or_highlight: "国家重点研发计划",
      primary_doc_id: "doc:pub:priority-test",
      review_report_doc_id: null,
      batch_id: null,
      updated_at: "2026-12-01T00:00:00.000Z",
    },
  ];

  const sampleUdi: RegUdiItem[] = [
    {
      udi_di: "06971576830336",
      issuing_agency: "GS1",
      reg_no: "国械注准20223061141",
      product_name: "磁共振成像系统",
      model_spec: "uMR Jupiter",
      package_level: "最小销售单元（1 套）",
      enterprise_name: "上海联影医疗科技股份有限公司",
      enterprise_slug: "united-imaging",
      model_slug: "umr-jupiter",
      category_code: "06-09-03",
      category_label: "磁共振成像系统",
      publish_date: "2022-09-20",
      source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683033620220902011300928",
      batch_id: null,
      updated_at: "2026-12-01T00:00:00.000Z",
    },
    {
      udi_di: "06971576830268",
      issuing_agency: "GS1",
      reg_no: "国械注准20213060700",
      product_name: "磁共振成像系统",
      model_spec: "uMR 880",
      package_level: "最小销售单元（1 套）",
      enterprise_name: "上海联影医疗科技股份有限公司",
      enterprise_slug: "united-imaging",
      model_slug: "umr-880",
      category_code: "06-09-03",
      category_label: "磁共振成像系统",
      publish_date: "2022-04-15",
      source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683026820220404072036351",
      batch_id: null,
      updated_at: "2026-12-01T00:00:00.000Z",
    },
    {
      udi_di: "06938964322125",
      issuing_agency: "GS1",
      reg_no: "国械注准20223060064",
      product_name: "磁共振成像系统",
      model_spec: "i_Vision 1.5T",
      package_level: "最小销售单元（1 套）",
      enterprise_name: "北京万东医疗科技股份有限公司",
      enterprise_slug: "wandong",
      model_slug: null,
      category_code: "06-09-03",
      category_label: "磁共振成像系统",
      publish_date: "2022-04-06",
      source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0693896432212520220406041817371",
      batch_id: null,
      updated_at: "2026-12-01T00:00:00.000Z",
    },
  ];

  it("严格分离创新/优先四阶段计数、仅对 approved 统计获批年度，并输出类别/省份/PDF 与 UDI 汇总", () => {
    const summary = computeReviewStageStats(sampleReviews, sampleUdi);

    // 创新通道独立真值：4 条 = 1 publicized + 1 under_review + 2 approved + 0 withdrawn
    expect(summary.innovation.total).toBe(4);
    expect(summary.innovation.by_stage).toEqual({
      publicized: 1,
      under_review: 1,
      approved: 2,
      withdrawn: 0,
    });
    expect(summary.innovation.with_review_report).toBe(2);
    expect(summary.innovation.unique_applicants).toBe(4);
    expect(summary.innovation.domestic_count).toBe(4);
    expect(summary.innovation.import_count).toBe(0);
    expect(summary.innovation.by_apply_year).toEqual([
      { year: 2022, count: 1, publicized: 0, under_review: 0, approved: 1, withdrawn: 0 },
      { year: 2024, count: 1, publicized: 0, under_review: 0, approved: 1, withdrawn: 0 },
      { year: 2025, count: 1, publicized: 0, under_review: 1, approved: 0, withdrawn: 0 },
      { year: 2026, count: 1, publicized: 1, under_review: 0, approved: 0, withdrawn: 0 },
    ]);
    // 获批年度只含 2022(1) 与 2026(1)，不含 2025/2026 未获批项
    expect(summary.innovation.by_approval_year).toEqual([
      { year: 2022, count: 1, publicized: 0, under_review: 0, approved: 1, withdrawn: 0 },
      { year: 2026, count: 1, publicized: 0, under_review: 0, approved: 1, withdrawn: 0 },
    ]);
    expect(summary.innovation.by_category[0]).toEqual({
      category: "医学影像",
      total: 2,
      publicized: 1,
      under_review: 0,
      approved: 1,
      withdrawn: 0,
    });
    expect(summary.innovation.by_region[0]).toEqual({
      region: "上海",
      total: 2,
      approved: 2,
      publicized: 0,
      under_review: 0,
      withdrawn: 0,
    });

    // 优先通道独立真值：3 条 = 1 publicized + 0 under_review + 1 approved + 1 withdrawn
    expect(summary.priority.total).toBe(3);
    expect(summary.priority.by_stage).toEqual({
      publicized: 1,
      under_review: 0,
      approved: 1,
      withdrawn: 1,
    });
    expect(summary.priority.with_review_report).toBe(1);
    expect(summary.priority.unique_applicants).toBe(3);
    expect(summary.priority.domestic_count).toBe(3);
    expect(summary.priority.import_count).toBe(0);
    // withdrawn 即使带了脏 approval_year 也绝不能计入 by_approval_year
    expect(summary.priority.by_approval_year).toEqual([
      { year: 2025, count: 1, publicized: 0, under_review: 0, approved: 1, withdrawn: 0 },
    ]);

    // 全量汇总 all：跨通道精确聚合分面与去重申报企业数
    expect(summary.all.total).toBe(7);
    expect(summary.all.by_stage).toEqual({
      publicized: 2,
      under_review: 1,
      approved: 3,
      withdrawn: 1,
    });
    expect(summary.all.unique_applicants).toBe(7);
    expect(summary.all.domestic_count).toBe(7);
    expect(summary.all.import_count).toBe(0);
    expect(summary.all.by_region.find((r) => r.region === "江苏")).toEqual({
      region: "江苏",
      total: 2,
      approved: 0,
      publicized: 2,
      under_review: 0,
      withdrawn: 0,
    });

    // 关联审评报告 PDF 总计 3 份
    expect(summary.review_report_pdf_total).toBe(3);

    // UDI 汇总：3 条、3 张独立注册证、2 家独立企业
    expect(summary.udi).toEqual({
      total: 3,
      distinct_reg_nos: 3,
      distinct_enterprises: 2,
      by_category: [{ category_code: "06-09-03", category_label: "磁共振成像系统", count: 3 }],
      by_enterprise: [
        { enterprise_name: "上海联影医疗科技股份有限公司", enterprise_slug: "united-imaging", count: 2 },
        { enterprise_name: "北京万东医疗科技股份有限公司", enterprise_slug: "wandong", count: 1 },
      ],
    });
  });
});

describe("TDD Seam 1 · Slice 5: 权威真实种子数据基线与磁盘 JSON 一致性、外键及 SHA-256 核验", () => {
  const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
  const regDir = resolve(repoRoot, "data", "registrations");
  const sourceDocsPath = resolve(regDir, "source_docs.json");
  const specialReviewsPath = resolve(regDir, "special_reviews.json");
  const mriUdiPath = resolve(regDir, "mri_udi.json");

  it("磁盘 data/registrations/*.json 与 @mdes/shared 导出常量 100% 深度一致且总体积 < 2 MB（D7）", () => {
    const diskSourceDocs = JSON.parse(readFileSync(sourceDocsPath, "utf8")) as RegSourceDocument[];
    const diskSpecialReviews = JSON.parse(readFileSync(specialReviewsPath, "utf8")) as RegSpecialReview[];
    const diskMriUdi = JSON.parse(readFileSync(mriUdiPath, "utf8")) as RegUdiItem[];

    expect(REG_SEED_SOURCE_DOCS).toEqual(diskSourceDocs);
    expect(REG_SEED_SPECIAL_REVIEWS).toEqual(diskSpecialReviews);
    expect(REG_SEED_MRI_UDI).toEqual(diskMriUdi);

    const totalBytes =
      statSync(sourceDocsPath).size +
      statSync(specialReviewsPath).size +
      statSync(mriUdiPath).size;
    expect(totalBytes).toBeGreaterThan(1024);
    expect(totalBytes).toBeLessThan(2 * 1024 * 1024);
  });

  it("精确满足 D4/D5 样本规模（15 创新 + 12 优先 + 5 磁共振 UDI + 至少 6 份 CMDE 审评报告 PDF）", () => {
    const summary = computeReviewStageStats(REG_SEED_SPECIAL_REVIEWS, REG_SEED_MRI_UDI);

    expect(summary.innovation.total).toBe(15);
    expect(summary.innovation.by_stage).toEqual({
      publicized: 2,
      under_review: 4,
      approved: 9,
      withdrawn: 0,
    });
    expect(summary.innovation.with_review_report).toBeGreaterThanOrEqual(5);

    expect(summary.priority.total).toBe(12);
    expect(summary.priority.by_stage).toEqual({
      publicized: 3,
      under_review: 6,
      approved: 3,
      withdrawn: 0,
    });
    expect(summary.priority.with_review_report).toBeGreaterThanOrEqual(1);
    expect(summary.regular.total).toBe(25);
    expect(summary.regular.by_stage).toEqual({
      publicized: 0,
      under_review: 0,
      approved: 25,
      withdrawn: 0,
    });
    expect(summary.all.total).toBe(52);
    expect(summary.all.domestic_count + summary.all.import_count).toBe(52);
    expect(summary.all.import_count).toBe(5);
    expect(summary.all.domestic_count).toBe(47);
    expect(summary.priority.import_count).toBe(3);
    expect(summary.regular.import_count).toBe(2);
    expect(summary.innovation.import_count).toBe(0);
    // 跨通道同一申报主体（如联影医疗、迈瑞医疗、开立医疗）在 summary.all.unique_applicants 中精确去重
    const channelSumApplicants =
      summary.innovation.unique_applicants +
      summary.priority.unique_applicants +
      summary.regular.unique_applicants;
    expect(summary.all.unique_applicants).toBeLessThan(channelSumApplicants);
    expect(summary.all.unique_applicants).toBe(
      new Set(REG_SEED_SPECIAL_REVIEWS.map((r) => r.applicant_name.trim())).size,
    );
    expect(summary.review_report_pdf_total).toBeGreaterThanOrEqual(6);

    // 核验列表页 URL 判定与产品真源图片提取
    expect(isRegListOrColumnUrl("https://www.cmde.org.cn/xwdt/shpgzgg/cxyxgsh/index.html")).toBe(true);
    expect(isRegListOrColumnUrl("https://www.cmde.org.cn/xwdt/shpgzgg/yxsp/index.html")).toBe(true);
    expect(isRegListOrColumnUrl("https://www.nmpa.gov.cn/zhuanti/cxylqx/cxylqxlm/20260313134742156.html")).toBe(false);
    expect(isRegListOrColumnUrl("https://www.cmde.org.cn/directory/web/cmde/images/1775031381651060289.pdf")).toBe(false);

    const docById = new Map(REG_SEED_SOURCE_DOCS.map((d) => [d.doc_id, d]));
    expect(extractProductImageFromDocs("innov:2022-CQZ2200057", docById.get("doc:nmpa:2022-08-31-umr-jupiter"))?.url).toBe(
      "/images/products/innov-umr-jupiter.png",
    );
    expect(extractProductImageFromDocs("innov:2026-19-tingsheng", docById.get("doc:cmde-pub:innov-2026-19"))?.url).toBe(
      "/images/products/innov-tingsheng-4d-ice.png",
    );
    expect(extractProductImageFromDocs("innov:2026-19-chuangxin", docById.get("doc:cmde-pub:innov-2026-19"))).toBeNull();
    // 核验开立医疗 12 张三类注册证（含子公司上海爱声 2 张、开立武汉 1 张）及官方真源实拍图提取
    const sonoscapeRegular = REG_SEED_SPECIAL_REVIEWS.filter(
      (r) => r.channel_type === "regular" && r.enterprise_slug === "sonoscape",
    );
    expect(sonoscapeRegular).toHaveLength(12);
    expect(extractProductImageFromDocs("regular:国械注准20263061168", docById.get("doc:nmpa-reg:国械注准20263061168"))?.url).toBe(
      "/images/products/reg-sonoscape-eb-uc5.png",
    );
    expect(extractProductImageFromDocs("regular:国械注准20263060417", docById.get("doc:nmpa-reg:国械注准20263060417"))?.url).toBe(
      "/images/products/reg-sonoscape-u8-exp.png",
    );
    expect(extractProductImageFromDocs("regular:国械注准20263061738", docById.get("doc:nmpa-reg:国械注准20263061738"))?.url).toBe(
      "/images/products/reg-sonoscape-autra.png",
    );
    expect(extractProductImageFromDocs("regular:国械注准20263062544", docById.get("doc:nmpa-reg:国械注准20263062544"))).toBeNull();

    expect(summary.udi.total).toBe(5);
    expect(summary.udi.distinct_reg_nos).toBe(5);
    expect(summary.udi.distinct_enterprises).toBe(4);
    expect(REG_SEED_MRI_UDI.map((u) => u.udi_di)).toEqual([
      "06971576830336",
      "06971576830268",
      "06938964322125",
      "06970167442248",
      "04056869039176",
    ]);
  });

  it("全部记录通过强校验、外键完整、SHA-256 真实一致、slug 零死链且不含占位/禁用词", () => {
    const docMap = new Map<string, RegSourceDocument>();
    for (const doc of REG_SEED_SOURCE_DOCS) {
      const checked = validateSourceDocPayload(doc);
      expect(checked.ok, `source_doc ${doc.doc_id} 校验失败`).toBe(true);
      expect(docMap.has(doc.doc_id), `重复 doc_id ${doc.doc_id}`).toBe(false);
      docMap.set(doc.doc_id, doc);

      // 独立通过 Node crypto 重新验证 SHA-256，杜绝伪造或占位哈希
      const canonical = JSON.stringify({
        doc_id: doc.doc_id,
        doc_type: doc.doc_type,
        title: doc.title,
        source_org: doc.source_org,
        source_url: doc.source_url,
        published_date: doc.published_date,
        page_count: doc.page_count,
        excerpt_page: doc.excerpt_page,
        excerpt_text: doc.excerpt_text,
        parsed_json: doc.parsed_json,
        parser_version: doc.parser_version,
      });
      const expectedSha = createHash("sha256").update(canonical).digest("hex");
      expect(doc.source_sha256, `doc ${doc.doc_id} SHA-256 不一致`).toBe(expectedSha);
      expect(doc.source_url).not.toMatch(/example\.(com|org|invalid)|placeholder|dummy|todo/i);
    }

    const enterpriseSlugs = new Set(
      V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "enterprise").map((r) => r.slug),
    );
    const modelSlugs = new Set(
      V2_SEED_CATALOG_RECORDS.filter((r) => r.kind === "model").map((r) => r.slug),
    );

    const reviewIds = new Set<string>();
    for (const r of REG_SEED_SPECIAL_REVIEWS) {
      const checked = validateSpecialReviewPayload(r);
      expect(checked.ok, `special_review ${r.id} 校验失败`).toBe(true);
      expect(reviewIds.has(r.id), `重复 review id ${r.id}`).toBe(false);
      reviewIds.add(r.id);

      if (r.review_stage !== "approved") {
        expect(r.approval_year, `${r.id} 非获批项不得有 approval_year`).toBeNull();
        expect(r.approval_date, `${r.id} 非获批项不得有 approval_date`).toBeNull();
      }
      expect(docMap.has(r.primary_doc_id), `${r.id} 缺失 primary_doc_id ${r.primary_doc_id}`).toBe(true);
      if (r.review_report_doc_id !== null) {
        const pdfDoc = docMap.get(r.review_report_doc_id);
        expect(pdfDoc, `${r.id} 缺失 review_report_doc_id ${r.review_report_doc_id}`).toBeDefined();
        expect(pdfDoc?.doc_type).toBe("cmde_review_report_pdf");
        expect(pdfDoc?.page_count).toBeGreaterThan(0);
        expect(pdfDoc?.excerpt_page).toBeTruthy();
        expect(pdfDoc?.excerpt_text.length).toBeGreaterThan(20);
        expect(pdfDoc?.source_url).toMatch(/^https:\/\/www\.cmde\.org\.cn\/directory\/web\/cmde\/images\/.+\.pdf$/);
      }
      if (r.enterprise_slug !== null) {
        expect(enterpriseSlugs.has(r.enterprise_slug), `${r.id} enterprise_slug ${r.enterprise_slug} 不存在于 v2-seed`).toBe(true);
      }
    }

    for (const u of REG_SEED_MRI_UDI) {
      const checked = validateUdiPayload(u);
      expect(checked.ok, `udi ${u.udi_di} 校验失败`).toBe(true);
      if (u.enterprise_slug !== null) {
        expect(enterpriseSlugs.has(u.enterprise_slug), `udi ${u.udi_di} enterprise_slug 不存在于 v2-seed`).toBe(true);
      }
      if (u.model_slug !== null) {
        expect(modelSlugs.has(u.model_slug), `udi ${u.udi_di} model_slug 不存在于 v2-seed`).toBe(true);
      }
      expect(u.source_url).toMatch(/^https:\/\/udi\.nmpa\.gov\.cn\/showDetailCX\.html\?deviceRecordKey=/);
    }

    // D5：确认 v2-seed.ts 彻底移除占位 UDI-DI 并修正 uMR 880 注册证号
    const v2Json = JSON.stringify(V2_SEED_CATALOG_RECORDS);
    expect(v2Json).not.toContain("06971928370016");
    expect(v2Json).not.toContain("06971928370023");
    expect(v2Json).not.toContain("06971928370108");

    const jupiter = V2_SEED_CATALOG_RECORDS.find((r) => r.slug === "umr-jupiter")!;
    const umr880 = V2_SEED_CATALOG_RECORDS.find((r) => r.slug === "umr-880")!;
    const cert2021 = V2_SEED_CATALOG_RECORDS.find((r) => r.id === "reg-cert-20213060700");
    expect(cert2021).toBeDefined();
    expect(JSON.stringify(jupiter.detail.udi_packages)).toContain("06971576830336");
    expect(umr880.detail.cert_no).toBe("国械注准20213060700");
    expect(JSON.stringify(umr880.detail.udi_packages)).toContain("06971576830268");
    expect(
      V2_SEED_ENTITY_RELATIONS.some(
        (rel) => rel.from_id === "reg-cert-20213060700" && rel.to_id === "mdl-umr-880",
      ),
    ).toBe(true);
    expect(
      V2_SEED_ENTITY_RELATIONS.some(
        (rel) => rel.from_id === "reg-cert-20223061141" && rel.to_id === "mdl-umr-880",
      ),
    ).toBe(false);

    // 独立核验 V12 indicator_id 存在于 data/indicators_seed.json
    const indicatorsPath = resolve(repoRoot, "data", "indicators_seed.json");
    const indicatorsSeed = JSON.parse(readFileSync(indicatorsPath, "utf8")) as {
      indicators: Array<{ id: string }>;
    };
    const validIndicatorIds = new Set(indicatorsSeed.indicators.map((ind) => ind.id));
    for (const r of REG_SEED_SPECIAL_REVIEWS) {
      expect(validIndicatorIds.has(r.indicator_id), `${r.id} indicator_id ${r.indicator_id} 不存在于 indicators_seed.json`).toBe(true);
      expect(r.updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
    for (const d of REG_SEED_SOURCE_DOCS) {
      expect(d.fetched_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
    for (const u of REG_SEED_MRI_UDI) {
      expect(u.updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }

    // 核验优先审批 12 项覆盖全部 5 类法定优先理由
    const priorityReasons = REG_SEED_SPECIAL_REVIEWS.filter((r) => r.channel_type === "priority")
      .map((r) => r.reason_or_highlight)
      .join("\n");
    for (const statutoryGround of [
      "国家重点研发计划",
      "国家科技重大专项",
      "临床急需",
      "恶性肿瘤",
      "优先审批高端医疗器械目录",
    ]) {
      expect(priorityReasons).toContain(statutoryGround);
    }

    // 核验全部注册种子不含禁用行话与贸易残留词
    const allSeedText = JSON.stringify([REG_SEED_SOURCE_DOCS, REG_SEED_SPECIAL_REVIEWS, REG_SEED_MRI_UDI]);
    const forbiddenTerms = [
      "原前端静态示例误写为",
      "金标准",
      "核验样本",
      "独立列示",
      "手术机器人关联检索",
      "一等公民",
      "闭环",
      "穿透",
      "链路",
      "跃迁",
      "兑现期",
      "全景",
      "Top 8",
      "Top 10",
      "release 20bd2985",
      "/markets 招采明细表",
      "Copy for AI",
      "4-Sheet Excel",
      "R&D",
      "HS8",
      "USD",
    ];
    for (const term of forbiddenTerms) {
      expect(allSeedText, `注册种子不得包含禁用词「${term}」`).not.toContain(term);
    }
  });

  it("共享错误码（errors.ts）与全站检索返回体（GlobalSearchResult.reg_hits）对齐 docs/API.md 契约", () => {
    expect(REG_ERROR_CODES).toEqual(["REG_QUERY_INVALID", "REG_PAYLOAD_INVALID"]);
    expect(ERROR_CODES).toContain("REG_QUERY_INVALID");
    expect(ERROR_CODES).toContain("REG_PAYLOAD_INVALID");

    const queryErr = errorBody("REG_QUERY_INVALID", { param: "channel", value: "invalid" });
    expect(queryErr.error.code).toBe("REG_QUERY_INVALID");
    expect(queryErr.error.message).toContain("channel");
    expect(queryErr.error.message).toMatch(/^[\x20-\x7e]+$/);

    const payloadErr = developerMessage("REG_PAYLOAD_INVALID", {
      field: "special_reviews[0].approval_year",
      reason: "non-approved review must have null approval_year",
      error_count: 1,
    });
    expect(payloadErr).toContain("1 error");
    expect(payloadErr).toMatch(/^[\x20-\x7e]+$/);

    // 兼容既有不含 reg_hits 的调用方与含 reg_hits 的 Wave 2 检索响应
    const legacySearch: GlobalSearchResult = {
      query: "MRI",
      observations: { items: [], total: 0 },
      indicators: { items: [], total: 0 },
    };
    const withRegHits: GlobalSearchResult = {
      ...legacySearch,
      reg_hits: [
        {
          id: "innov:2022-CQZ2200057",
          kind: "innovation",
          title: "磁共振成像系统",
          subtitle: "上海联影医疗科技股份有限公司 · 已获批",
          code: "国械注准20223061141",
          region: "上海",
          stage: "approved",
          href: "/regulation/registrations?tab=innovation&id=innov%3A2022-CQZ2200057",
          source_label: "国家药监局（NMPA）",
        },
      ],
    };
    expect(legacySearch.reg_hits).toBeUndefined();
    expect(withRegHits.reg_hits).toHaveLength(1);
  });

  it("PR #9 P2-2：所有标注为 NMPA/CMDE/NMPA-UDID 的官方原件 URL 必须指向监管官网域名，严禁误标厂商官网", () => {
    const officialHostSuffixes = ["nmpa.gov.cn", "cmde.org.cn", "ccfdie.org"];
    for (const doc of REG_SEED_SOURCE_DOCS) {
      if (doc.source_org === "NMPA" || doc.source_org === "CMDE" || doc.source_org === "NMPA-UDID") {
        const host = new URL(doc.source_url).hostname.toLowerCase();
        const isOfficial = officialHostSuffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
        expect(isOfficial, `${doc.doc_id} 标注为 ${doc.source_org} 但指向非监管域名 ${doc.source_url}`).toBe(true);
      }
    }
  });
});
