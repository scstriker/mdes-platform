import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  computeSourceDocSha256,
  REG_SCOPE_NOTICE,
  type ApiErrorBody,
  type GlobalSearchResult,
  type ImportBatch,
  type RegImportResponse,
  type RegSpecialReviewDetail,
  type RegSpecialReviewListResponse,
  type RegSummaryResponse,
  type RegUdiListResponse,
} from "@mdes/shared";
import { startHarness, type Harness } from "./helpers/harness";

describe("TDD Seam 2 · Batch 4: Worker /api/registrations/* 与 /api/search 并发聚合及 EXPLAIN QUERY PLAN 门禁", () => {
  let h: Harness;

  beforeAll(async () => {
    h = await startHarness();
  }, 60_000);

  afterAll(() => h?.dispose());

  it("Slice 1a: 空库冷启动首次 GET /api/registrations/special-reviews 与 /summary 自动自举并严格分离各阶段口径", async () => {
    // 确认迁移后冷启动前 reg_special_review 为空
    const beforeCount = await h.query<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM reg_special_review");
    expect(Number(beforeCount[0]?.cnt)).toBe(0);

    // 首次请求触发 ensureRegSeededOnce 幂等自举
    const listRes = await h.request("/api/registrations/special-reviews?channel=innovation");
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as RegSpecialReviewListResponse;
    expect(listBody.total).toBe(15);
    expect(listBody.items).toHaveLength(15);
    expect(listBody.limit).toBe(50);
    expect(listBody.offset).toBe(0);
    expect(listBody.scope_notice).toBe(REG_SCOPE_NOTICE);

    // D6 核验：冷启动自举不向 catalog_record 双写
    const catalogCount = await h.query<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM catalog_record");
    expect(Number(catalogCount[0]?.cnt)).toBe(0);

    const jupiterItem = listBody.items.find((i) => i.id === "innov:2022-CQZ2200057")!;
    expect(jupiterItem).toBeDefined();
    expect(jupiterItem.reg_no).toBe("国械注准20223061141");
    expect(jupiterItem.review_stage).toBe("approved");
    expect(jupiterItem.approval_year).toBe(2022);
    expect(jupiterItem.primary_doc_summary.doc_id).toBe("doc:nmpa:2022-08-31-umr-jupiter");
    expect(jupiterItem.review_report_summary?.doc_id).toBe("doc:cmde-pdf:CQZ2200057");
    expect(jupiterItem.review_report_summary?.page_count).toBeGreaterThan(0);

    // 非获批项严格保持 approval_year/approval_date 为 null
    const pubRes = await h.request("/api/registrations/special-reviews?channel=innovation&stage=publicized");
    expect(pubRes.status).toBe(200);
    const pubBody = (await pubRes.json()) as RegSpecialReviewListResponse;
    expect(pubBody.total).toBe(2);
    for (const row of pubBody.items) {
      expect(row.review_stage).toBe("publicized");
      expect(row.approval_year).toBeNull();
      expect(row.approval_date).toBeNull();
    }

    // 组合筛选：enterprise_slug / has_review_report / approval_year / q(FTS5 + 精确编号)
    const uihRes = await h.request("/api/registrations/special-reviews?enterprise_slug=united-imaging");
    expect(uihRes.status).toBe(200);
    const uihBody = (await uihRes.json()) as RegSpecialReviewListResponse;
    expect(uihBody.total).toBe(4);
    expect(uihBody.items.some((i) => i.id === "innov:2022-CQZ2200057")).toBe(true);
    expect(uihBody.items.some((i) => i.id === "regular:国械注准20213060700")).toBe(true);

    // 常规通道筛选：25 条跨领域真实第三类注册证均为已获批（含开立医疗及子公司 12 张）
    const regRes = await h.request("/api/registrations/special-reviews?channel=regular");
    expect(regRes.status).toBe(200);
    const regBody = (await regRes.json()) as RegSpecialReviewListResponse;
    expect(regBody.total).toBe(25);
    expect(regBody.items.every((i) => i.channel_type === "regular" && i.review_stage === "approved")).toBe(true);

    // 核验开立医疗及其子公司（上海爱声、武汉开立）通过「开立」与受理号/型号精确召回
    const qKailiRes = await h.request(`/api/registrations/special-reviews?q=${encodeURIComponent("开立")}`);
    expect(qKailiRes.status).toBe(200);
    const qKailiBody = (await qKailiRes.json()) as RegSpecialReviewListResponse;
    expect(qKailiBody.total).toBe(13);
    expect(qKailiBody.items.some((i) => i.reg_no === "国械注准20233060850")).toBe(true);
    expect(qKailiBody.items.some((i) => i.reg_no === "国械注准20253061696")).toBe(true);

    const qAutraRes = await h.request("/api/registrations/special-reviews?q=CQZ2502046");
    expect(qAutraRes.status).toBe(200);
    const qAutraBody = (await qAutraRes.json()) as RegSpecialReviewListResponse;
    expect(qAutraBody.items[0]?.reg_no).toBe("国械注准20263061738");

    const qEbuc5sRes = await h.request("/api/registrations/special-reviews?q=EB-UC5S");
    expect(qEbuc5sRes.status).toBe(200);
    const qEbuc5sBody = (await qEbuc5sRes.json()) as RegSpecialReviewListResponse;
    expect(qEbuc5sBody.items[0]?.reg_no).toBe("国械注准20263062544");

    const pdfRes = await h.request("/api/registrations/special-reviews?has_review_report=true");
    expect(pdfRes.status).toBe(200);
    const pdfBody = (await pdfRes.json()) as RegSpecialReviewListResponse;
    expect(pdfBody.total).toBe(7);
    expect(pdfBody.items.every((i) => i.review_report_summary !== null)).toBe(true);

    const noPdfRes = await h.request("/api/registrations/special-reviews?has_review_report=0");
    expect(noPdfRes.status).toBe(200);
    const noPdfBody = (await noPdfRes.json()) as RegSpecialReviewListResponse;
    expect(noPdfBody.total).toBe(45);
    expect(noPdfBody.items.every((i) => i.review_report_summary === null)).toBe(true);

    const qBciRes = await h.request(`/api/registrations/special-reviews?q=${encodeURIComponent("脑机接口")}`);
    expect(qBciRes.status).toBe(200);
    const qBciBody = (await qBciRes.json()) as RegSpecialReviewListResponse;
    expect(qBciBody.items.some((i) => i.id === "innov:2026-CQZ2600324")).toBe(true);

    const qAccRes = await h.request("/api/registrations/special-reviews?q=CQZ2400150");
    expect(qAccRes.status).toBe(200);
    const qAccBody = (await qAccRes.json()) as RegSpecialReviewListResponse;
    expect(qAccBody.items[0]?.id).toBe("priority:CQZ2400150");
    expect(qAccBody.items[0]?.applicant_name).toContain("鑫高益");

    // 汇总接口：严格分离阶段，仅对 approved 统计 by_approval_year
    const sumRes = await h.request("/api/registrations/summary");
    expect(sumRes.status).toBe(200);
    const summary = (await sumRes.json()) as RegSummaryResponse;
    expect(summary.scope_notice).toBe(REG_SCOPE_NOTICE);
    expect(summary.innovation.total).toBe(15);
    expect(summary.innovation.by_stage).toEqual({
      publicized: 2,
      under_review: 4,
      approved: 9,
      withdrawn: 0,
    });
    expect(summary.innovation.with_review_report).toBe(5);
    const innovApprovalSum = summary.innovation.by_approval_year.reduce((acc, row) => acc + row.count, 0);
    expect(innovApprovalSum).toBe(9);

    expect(summary.priority.total).toBe(12);
    expect(summary.priority.by_stage).toEqual({
      publicized: 3,
      under_review: 6,
      approved: 3,
      withdrawn: 0,
    });
    expect(summary.priority.with_review_report).toBe(2);
    const priorityApprovalSum = summary.priority.by_approval_year.reduce((acc, row) => acc + row.count, 0);
    expect(priorityApprovalSum).toBe(3);

    expect(summary.regular.total).toBe(25);
    expect(summary.regular.by_stage).toEqual({
      publicized: 0,
      under_review: 0,
      approved: 25,
      withdrawn: 0,
    });
    const regularApprovalSum = summary.regular.by_approval_year.reduce((acc, row) => acc + row.count, 0);
    expect(regularApprovalSum).toBe(25);

    expect(summary.review_report_pdf_total).toBe(7);
    expect(summary.udi.total).toBe(5);
    expect(summary.udi.distinct_reg_nos).toBe(5);
    expect(summary.udi.distinct_enterprises).toBe(4);
  });

  it("Slice 1b: GET /api/registrations/special-reviews/:id、GET /api/registrations/udi 与错误契约（REG_QUERY_INVALID / NOT_FOUND）", async () => {
    // 详情接口：解析 parsed_json 为对象，附带 primary_doc、review_report_doc 与按 reg_no 关联的 linked_udi
    const detailRes = await h.request(
      `/api/registrations/special-reviews/${encodeURIComponent("innov:2022-CQZ2200057")}`,
    );
    expect(detailRes.status).toBe(200);
    const detail = (await detailRes.json()) as RegSpecialReviewDetail;
    expect(detail.item.id).toBe("innov:2022-CQZ2200057");
    expect(detail.primary_doc.doc_id).toBe("doc:nmpa:2022-08-31-umr-jupiter");
    expect(typeof detail.primary_doc.parsed_json).toBe("object");
    expect(detail.primary_doc.parsed_json).not.toBeNull();
    expect(detail.review_report_doc?.doc_id).toBe("doc:cmde-pdf:CQZ2200057");
    expect(detail.review_report_doc?.excerpt_page).toBeTruthy();
    expect(detail.linked_udi).toHaveLength(1);
    expect(detail.linked_udi[0]?.udi_di).toBe("06971576830336");
    expect(detail.product_image?.url).toBe("/images/products/innov-umr-jupiter.png");

    // 共用公示文档按条目精确区分有图与无图（霆升有图、创心无图严格返回 null）
    const tingshengRes = await h.request(
      `/api/registrations/special-reviews/${encodeURIComponent("innov:2026-19-tingsheng")}`,
    );
    expect(tingshengRes.status).toBe(200);
    const tingshengDetail = (await tingshengRes.json()) as RegSpecialReviewDetail;
    expect(tingshengDetail.product_image?.url).toBe("/images/products/innov-tingsheng-4d-ice.png");

    const chuangxinRes = await h.request(
      `/api/registrations/special-reviews/${encodeURIComponent("innov:2026-19-chuangxin")}`,
    );
    expect(chuangxinRes.status).toBe(200);
    const chuangxinDetail = (await chuangxinRes.json()) as RegSpecialReviewDetail;
    expect(chuangxinDetail.product_image).toBeNull();

    // 常规通道详情同步返回产品真源图与关联 UDI
    const regularRes = await h.request(
      `/api/registrations/special-reviews/${encodeURIComponent("regular:国械注准20213060700")}`,
    );
    expect(regularRes.status).toBe(200);
    const regularDetail = (await regularRes.json()) as RegSpecialReviewDetail;
    expect(regularDetail.item.channel_type).toBe("regular");
    expect(regularDetail.product_image?.url).toBe("/images/products/reg-umr-880.png");
    expect(regularDetail.linked_udi).toHaveLength(1);
    expect(regularDetail.linked_udi[0]?.udi_di).toBe("06971576830268");

    // 未知 ID -> 404 NOT_FOUND
    const missRes = await h.request("/api/registrations/special-reviews/innov:does-not-exist");
    expect(missRes.status).toBe(404);
    const missBody = (await missRes.json()) as ApiErrorBody;
    expect(missBody.error.code).toBe("NOT_FOUND");
    expect(missBody.error.params).toMatchObject({
      resource: "special_review",
      id: "innov:does-not-exist",
    });

    // 非法查询枚举与年份参数 -> 400 REG_QUERY_INVALID
    for (const [qs, expectedParam] of [
      ["channel=invalid", "channel"],
      ["stage=pending", "stage"],
      ["apply_year=24", "apply_year"],
      ["approval_year=abc", "approval_year"],
      ["has_review_report=yes", "has_review_report"],
    ] as const) {
      const badRes = await h.request(`/api/registrations/special-reviews?${qs}`);
      expect(badRes.status, `GET ?${qs} 应返回 400`).toBe(400);
      const badBody = (await badRes.json()) as ApiErrorBody;
      expect(badBody.error.code).toBe("REG_QUERY_INVALID");
      expect(badBody.error.params.param).toBe(expectedParam);
    }

    const badSummaryRes = await h.request("/api/registrations/summary?channel=unknown");
    expect(badSummaryRes.status).toBe(400);
    expect(((await badSummaryRes.json()) as ApiErrorBody).error.code).toBe("REG_QUERY_INVALID");

    // GET /api/registrations/udi：全部 5 条真实磁共振 UDI-DI 及多维筛选
    const udiAllRes = await h.request("/api/registrations/udi");
    expect(udiAllRes.status).toBe(200);
    const udiAll = (await udiAllRes.json()) as RegUdiListResponse;
    expect(udiAll.total).toBe(5);
    expect(new Set(udiAll.items.map((u) => u.udi_di))).toEqual(
      new Set([
        "06971576830336",
        "06971576830268",
        "06938964322125",
        "06970167442248",
        "04056869039176",
      ]),
    );

    // reg_no 带全角括号/空格自动规范化匹配 uMR 880（国械注准20213060700）
    const udiByRegRes = await h.request(
      `/api/registrations/udi?reg_no=${encodeURIComponent("国械注准（2021）3060700")}`,
    );
    expect(udiByRegRes.status).toBe(200);
    const udiByReg = (await udiByRegRes.json()) as RegUdiListResponse;
    expect(udiByReg.total).toBe(1);
    expect(udiByReg.items[0]?.udi_di).toBe("06971576830268");
    expect(udiByReg.items[0]?.model_slug).toBe("umr-880");

    const udiByEntRes = await h.request("/api/registrations/udi?enterprise_slug=united-imaging");
    expect(udiByEntRes.status).toBe(200);
    expect(((await udiByEntRes.json()) as RegUdiListResponse).total).toBe(2);

    const udiByModelRes = await h.request("/api/registrations/udi?model_slug=umr-jupiter");
    expect(udiByModelRes.status).toBe(200);
    const udiByModel = (await udiByModelRes.json()) as RegUdiListResponse;
    expect(udiByModel.total).toBe(1);
    expect(udiByModel.items[0]?.udi_di).toBe("06971576830336");

    const udiByQRes = await h.request(`/api/registrations/udi?q=${encodeURIComponent("MAGNETOM Vida")}`);
    expect(udiByQRes.status).toBe(200);
    const udiByQ = (await udiByQRes.json()) as RegUdiListResponse;
    expect(udiByQ.items[0]?.udi_di).toBe("04056869039176");
  });

  it("Slice 2: POST /api/registrations/import 支持 dry_run 零写入预检、超限 200 行拒绝、非法负载原子拒绝与合法负载单次 db.batch 原子写入", async () => {
    const importHarness = await startHarness();
    try {
      // 1. 超过 200 条上限 -> 400 ROW_LIMIT_EXCEEDED
      const oversizedUdi = Array.from({ length: 201 }, (_, idx) => ({
        udi_di: `0699000000${String(idx).padStart(4, "0")}`,
      }));
      const overRes = await importHarness.post("/api/registrations/import", {
        target: "udi",
        dry_run: true,
        udi_items: oversizedUdi,
      });
      expect(overRes.status).toBe(400);
      const overBody = (await overRes.json()) as ApiErrorBody;
      expect(overBody.error.code).toBe("ROW_LIMIT_EXCEEDED");
      expect(overBody.error.params).toEqual({ max: 200, actual: 201 });

      // 2. 顶层目标集合为空 -> 400 REG_PAYLOAD_INVALID
      const emptyRes = await importHarness.post("/api/registrations/import", {
        target: "special_reviews",
        dry_run: true,
        special_reviews: [],
      });
      expect(emptyRes.status).toBe(400);
      expect(((await emptyRes.json()) as ApiErrorBody).error.code).toBe("REG_PAYLOAD_INVALID");

      const newDocBase = {
        doc_id: "doc:cmde-pub:innov-2026-test-20",
        doc_type: "cmde_publicity" as const,
        title: "创新医疗器械特别审查申请审查结果公示（2026年第20号测试）",
        source_org: "CMDE" as const,
        source_url: "https://www.cmde.org.cn/xwdt/shpgzgg/cxgz/2026-20.html",
        published_date: "2026-12-01",
        page_count: null,
        excerpt_page: null,
        excerpt_text: "公示期 2026-12-01 至 2026-12-15，拟同意量子磁力心磁图仪进入创新特别审查程序。",
        parsed_json: { batch_no: "2026年第20号" },
        parser_version: "v1",
        fetched_at: "2026-12-01T12:00:00.000Z",
      };
      const newDoc = { ...newDocBase, source_sha256: computeSourceDocSha256(newDocBase) };

      const validNewReview = {
        id: "innov:2026-20-quantum-mcg",
        channel_type: "innovation" as const,
        v3_seq: "02" as const,
        indicator_id: "INN-029" as const,
        acceptance_or_batch_no: "2026年第20号",
        product_name: "量子磁力心磁图仪",
        product_category: "医学影像",
        applicant_name: "杭州量子医疗科技有限公司",
        enterprise_slug: null,
        region: "浙江",
        apply_year: 2026,
        apply_or_publicity_date: "2026-12-01",
        review_stage: "publicized" as const,
        approval_year: null,
        approval_date: null,
        reg_no: null,
        reason_or_highlight: "无液氦光泵原子磁力计心磁成像系统",
        primary_doc_id: newDoc.doc_id,
        review_report_doc_id: null,
        batch_id: null,
        updated_at: "2026-12-01T12:00:00.000Z",
      };

      const validNewUdi = {
        udi_di: "06971576839999",
        issuing_agency: "GS1",
        reg_no: "国械注准（2026）3069999",
        product_name: "超高场磁共振测试样机",
        model_spec: "uMR Test 7T",
        package_level: "最小销售单元（1 套）",
        enterprise_name: "上海联影医疗科技股份有限公司",
        enterprise_slug: "united-imaging",
        model_slug: null,
        category_code: "06-09-03",
        category_label: "磁共振成像系统",
        publish_date: "2026-12-01",
        source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=0697157683999920261201",
        batch_id: null,
        updated_at: "2026-12-01T12:00:00.000Z",
      };

      // 3. dry_run: true（合法负载）-> 200 status=valid，零 DB 写入（不建批次、不写记录）
      const dryValidRes = await importHarness.post("/api/registrations/import", {
        target: "bundle",
        filename: "cmde_test_20.json",
        dry_run: true,
        source_docs: [newDoc],
        special_reviews: [validNewReview],
        udi_items: [validNewUdi],
      });
      expect(dryValidRes.status).toBe(200);
      const dryValid = (await dryValidRes.json()) as RegImportResponse;
      expect(dryValid).toEqual({
        dry_run: true,
        batch_id: null,
        status: "valid",
        counts: { source_docs: 1, special_reviews: 1, udi_items: 1 },
        errors: [],
      });

      const afterDryBatches = await importHarness.query<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM import_batch");
      expect(Number(afterDryBatches[0]?.cnt)).toBe(0);
      const afterDryMiss = await importHarness.request(
        `/api/registrations/special-reviews/${encodeURIComponent(validNewReview.id)}`,
      );
      expect(afterDryMiss.status).toBe(404);

      // 4. dry_run: true（非法负载：非 approved 填 approval_year）-> 200 status=invalid
      const badReview = { ...validNewReview, approval_year: 2026 };
      const dryInvalidRes = await importHarness.post("/api/registrations/import", {
        target: "bundle",
        dry_run: true,
        source_docs: [newDoc],
        special_reviews: [badReview],
      });
      expect(dryInvalidRes.status).toBe(200);
      const dryInvalid = (await dryInvalidRes.json()) as RegImportResponse;
      expect(dryInvalid.status).toBe("invalid");
      expect(dryInvalid.batch_id).toBeNull();
      expect(dryInvalid.errors.some((e) => e.field === "approval_year")).toBe(true);

      // 5. dry_run: false（混合一条合法 source_doc + 一条非法 review）-> 400 REG_PAYLOAD_INVALID 且原子拒绝（newDoc 绝不部分写入）
      const writeInvalidRes = await importHarness.post("/api/registrations/import", {
        target: "bundle",
        filename: "cmde_bad.json",
        dry_run: false,
        source_docs: [newDoc],
        special_reviews: [badReview],
      });
      expect(writeInvalidRes.status).toBe(400);
      const writeInvalidBody = (await writeInvalidRes.json()) as ApiErrorBody & { errors?: unknown[] };
      expect(writeInvalidBody.error.code).toBe("REG_PAYLOAD_INVALID");
      expect(writeInvalidBody.error.params.error_count).toBeGreaterThanOrEqual(1);
      expect(Array.isArray(writeInvalidBody.errors) && writeInvalidBody.errors.length >= 1).toBe(true);

      // 5b. 断裂 primary_doc_id 外键在 dry_run=false 时同样原子拒绝
      const missingFkRes = await importHarness.post("/api/registrations/import", {
        target: "special_reviews",
        dry_run: false,
        special_reviews: [{ ...validNewReview, primary_doc_id: "doc:missing-fk" }],
      });
      expect(missingFkRes.status).toBe(400);
      const missingFkBody = (await missingFkRes.json()) as ApiErrorBody & {
        errors?: Array<{ field: string }>;
      };
      expect(missingFkBody.error.code).toBe("REG_PAYLOAD_INVALID");
      expect(missingFkBody.errors?.some((e) => e.field === "primary_doc_id")).toBe(true);

      const leakedDoc = await importHarness.query<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM reg_source_document WHERE doc_id = '${newDoc.doc_id}'`,
      );
      expect(Number(leakedDoc[0]?.cnt)).toBe(0);
      const leakedBatch = await importHarness.query<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM import_batch");
      expect(Number(leakedBatch[0]?.cnt)).toBe(0);

      // 6. dry_run: false（合法负载）-> 200 status=completed，单次 db.batch 写入 import_batch + 业务表 + FTS5
      const writeOkRes = await importHarness.post("/api/registrations/import", {
        target: "bundle",
        filename: "cmde_test_20.json",
        dry_run: false,
        source_docs: [newDoc],
        special_reviews: [validNewReview],
        udi_items: [validNewUdi],
      });
      expect(writeOkRes.status).toBe(200);
      const writeOk = (await writeOkRes.json()) as RegImportResponse;
      expect(writeOk.dry_run).toBe(false);
      expect(writeOk.status).toBe("completed");
      expect(writeOk.batch_id).toMatch(/^[0-9a-f-]{36}$/i);
      expect(writeOk.counts).toEqual({ source_docs: 1, special_reviews: 1, udi_items: 1 });
      expect(writeOk.errors).toEqual([]);

      // 核验批次记录、新审评详情、新 UDI（reg_no 已规范化）及 FTS5 即时召回
      const batchesRes = await importHarness.request("/api/import/batches");
      const batches = (await batchesRes.json()) as { items: ImportBatch[] };
      expect(batches.items.some((b) => b.id === writeOk.batch_id && b.filename === "cmde_test_20.json" && b.row_ok === 3)).toBe(true);

      const newDetailRes = await importHarness.request(
        `/api/registrations/special-reviews/${encodeURIComponent(validNewReview.id)}`,
      );
      expect(newDetailRes.status).toBe(200);
      const newDetail = (await newDetailRes.json()) as RegSpecialReviewDetail;
      expect(newDetail.item.batch_id).toBe(writeOk.batch_id);
      expect(newDetail.primary_doc.doc_id).toBe(newDoc.doc_id);

      const qNewRes = await importHarness.request(`/api/registrations/special-reviews?q=${encodeURIComponent("量子磁力心磁")}`);
      const qNew = (await qNewRes.json()) as RegSpecialReviewListResponse;
      expect(qNew.items.some((i) => i.id === validNewReview.id)).toBe(true);

      const udiNewRes = await importHarness.request(`/api/registrations/udi?reg_no=${encodeURIComponent("国械注准20263069999")}`);
      const udiNew = (await udiNewRes.json()) as RegUdiListResponse;
      expect(udiNew.total).toBe(1);
      expect(udiNew.items[0]?.udi_di).toBe("06971576839999");
      expect(udiNew.items[0]?.reg_no).toBe("国械注准20263069999");
      expect(udiNew.items[0]?.batch_id).toBe(writeOk.batch_id);

      // 写入后 /api/search 即时可召回新导入记录
      const searchNewRes = await importHarness.request(`/api/search?q=${encodeURIComponent("量子磁力心磁")}`);
      expect(searchNewRes.status).toBe(200);
      const searchNew = (await searchNewRes.json()) as GlobalSearchResult;
      expect(searchNew.reg_hits?.some((hit) => hit.id === validNewReview.id && hit.kind === "innovation")).toBe(true);
    } finally {
      await importHarness.dispose();
    }
  }, 30_000);

  it("Slice 3a: GET /api/search 单次 db.batch 并发聚合 reg_hits（召回 uMR Jupiter、脑机接口、06971576830336、CQZ2400150、鑫高益）", async () => {
    // 空查询返回空 reg_hits 数组
    const emptyRes = await h.request("/api/search?q=");
    expect(emptyRes.status).toBe(200);
    const emptyBody = (await emptyRes.json()) as GlobalSearchResult;
    expect(emptyBody.reg_hits).toEqual([]);

    // 1. uMR Jupiter 同时命中创新审批与真实 UDI-DI
    const jupiterRes = await h.request(`/api/search?q=${encodeURIComponent("uMR Jupiter")}`);
    expect(jupiterRes.status).toBe(200);
    const jupiterBody = (await jupiterRes.json()) as GlobalSearchResult;
    expect(jupiterBody.reg_hits?.some((hit) => hit.id === "innov:2022-CQZ2200057" && hit.kind === "innovation" && hit.stage === "approved")).toBe(true);
    const udiHit = jupiterBody.reg_hits?.find((hit) => hit.id === "06971576830336" && hit.kind === "udi");
    expect(udiHit).toBeDefined();
    expect(udiHit?.href).toBe("/products/umr-jupiter");
    expect(udiHit?.stage).toBeUndefined();
    expect(udiHit?.source_label).toBe("国家药监局 UDID");

    // 2. 脑机接口命中博睿康创新审批
    const bciRes = await h.request(`/api/search?q=${encodeURIComponent("脑机接口")}`);
    const bciBody = (await bciRes.json()) as GlobalSearchResult;
    const bciHit = bciBody.reg_hits?.find((hit) => hit.id === "innov:2026-CQZ2600324");
    expect(bciHit).toBeDefined();
    expect(bciHit?.kind).toBe("innovation");
    expect(bciHit?.stage).toBe("approved");
    expect(bciHit?.href).toBe("/regulation/registrations?tab=innovation&id=innov%3A2026-CQZ2600324");

    // 3. 精确 14 位 UDI-DI 06971576830336 优先首位命中
    const diRes = await h.request("/api/search?q=06971576830336");
    const diBody = (await diRes.json()) as GlobalSearchResult;
    expect(diBody.reg_hits?.[0]?.id).toBe("06971576830336");
    expect(diBody.reg_hits?.[0]?.kind).toBe("udi");

    // 4. 精确受理号 CQZ2400150 与小写 cqz2400150 均优先首位命中鑫高益优先审批
    const accRes = await h.request("/api/search?q=CQZ2400150");
    const accBody = (await accRes.json()) as GlobalSearchResult;
    expect(accBody.reg_hits?.[0]).toMatchObject({
      id: "priority:CQZ2400150",
      kind: "priority",
      stage: "approved",
      href: "/regulation/registrations?tab=priority&id=priority%3ACQZ2400150",
    });

    const accLowerRes = await h.request("/api/search?q=cqz2400150");
    expect(accLowerRes.status).toBe(200);
    const accLowerBody = (await accLowerRes.json()) as GlobalSearchResult;
    expect(accLowerBody.reg_hits?.[0]).toMatchObject({
      id: "priority:CQZ2400150",
      kind: "priority",
      stage: "approved",
      href: "/regulation/registrations?tab=priority&id=priority%3ACQZ2400150",
    });

    const specialLowerRes = await h.request("/api/registrations/special-reviews?q=cqz2400150");
    expect(specialLowerRes.status).toBe(200);
    const specialLowerBody = (await specialLowerRes.json()) as RegSpecialReviewListResponse;
    expect(specialLowerBody.items[0]?.id).toBe("priority:CQZ2400150");
    expect(specialLowerBody.items[0]?.acceptance_or_batch_no).toBe("CQZ2400150");

    // 4b. 隔离库验证：即使存在更高 BM25 文本提及的干扰记录，小写 cqz2400150 仍凭 IN (?, ?) 精确索引命中（exact_rank=0）排第 1 位
    const decoyHarness = await startHarness();
    try {
      // 先触发隔离库自举写入种子（含 priority:CQZ2400150），再写入高 BM25 文本提及的干扰项
      expect((await decoyHarness.request("/api/registrations/special-reviews?channel=priority")).status).toBe(200);
      const decoyDocBase = {
        doc_id: "doc:cmde-pub:decoy-cqz2400150",
        doc_type: "cmde_publicity" as const,
        title: "CQZ2400150 参照提及公示",
        source_org: "CMDE" as const,
        source_url: "https://www.cmde.org.cn/xwdt/shpgzgg/yxsp/decoy-cqz2400150.html",
        published_date: "2026-11-30",
        page_count: null,
        excerpt_page: null,
        excerpt_text: "文本多次提及 CQZ2400150 CQZ2400150 对照条目",
        parsed_json: { batch_no: "CQZ2699999" },
        parser_version: "v1",
        fetched_at: "2026-11-30T12:00:00.000Z",
      };
      const decoyDoc = { ...decoyDocBase, source_sha256: computeSourceDocSha256(decoyDocBase) };
      const decoyRes = await decoyHarness.post("/api/registrations/import", {
        target: "bundle",
        filename: "decoy_cqz2400150.json",
        dry_run: false,
        source_docs: [decoyDoc],
        special_reviews: [
          {
            id: "priority:CQZ2699999",
            channel_type: "priority" as const,
            v3_seq: "03" as const,
            indicator_id: "REG-025" as const,
            acceptance_or_batch_no: "CQZ2699999",
            product_name: "CQZ2400150 参照对比设备 CQZ2400150",
            product_category: "医学影像",
            applicant_name: "对照测试企业",
            enterprise_slug: null,
            region: "北京",
            apply_year: 2026,
            apply_or_publicity_date: "2026-11-30",
            review_stage: "publicized" as const,
            approval_year: null,
            approval_date: null,
            reg_no: null,
            reason_or_highlight: "正文提及 CQZ2400150 用于检验精确索引排序",
            primary_doc_id: decoyDoc.doc_id,
            review_report_doc_id: null,
            batch_id: null,
            updated_at: "2026-11-30T12:00:00.000Z",
          },
        ],
        udi_items: [],
      });
      expect(decoyRes.status).toBe(200);

      const rankedSearchRes = await decoyHarness.request("/api/search?q=cqz2400150");
      expect(rankedSearchRes.status).toBe(200);
      const rankedSearchBody = (await rankedSearchRes.json()) as GlobalSearchResult;
      expect(rankedSearchBody.reg_hits?.[0]?.id).toBe("priority:CQZ2400150");

      const rankedSpecialRes = await decoyHarness.request("/api/registrations/special-reviews?q=cqz2400150");
      expect(rankedSpecialRes.status).toBe(200);
      const rankedSpecialBody = (await rankedSpecialRes.json()) as RegSpecialReviewListResponse;
      expect(rankedSpecialBody.items[0]?.id).toBe("priority:CQZ2400150");
    } finally {
      await decoyHarness.dispose();
    }

    // 5. 中文企业名「鑫高益」经 FTS5 召回 Spin MRI 优先审批
    const xgyRes = await h.request(`/api/search?q=${encodeURIComponent("鑫高益")}`);
    const xgyBody = (await xgyRes.json()) as GlobalSearchResult;
    expect(xgyBody.reg_hits?.some((hit) => hit.id === "priority:CQZ2400150" && hit.kind === "priority")).toBe(true);

    // 6. 无 model_slug 的 UDI（06938964322125 万东 i_Vision 1.5T）href 指向 /products?channel=udi&q=...
    const wandongRes = await h.request("/api/search?q=06938964322125");
    const wandongBody = (await wandongRes.json()) as GlobalSearchResult;
    expect(wandongBody.reg_hits?.[0]).toMatchObject({
      id: "06938964322125",
      kind: "udi",
      href: "/products?channel=udi&q=06938964322125",
    });
  });

  it("Slice 3b: EXPLAIN QUERY PLAN 强门禁——核心筛选命中复合索引、全文检索命中 reg_search_fts，零全表扫描", async () => {
    const explain = async (sql: string) => {
      const rows = await h.query<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`);
      return rows.map((r) => r.detail).join(" | ");
    };

    // 1. 通道 + 阶段 + 日期倒序筛选命中复合索引 reg_special_channel_stage_date_idx
    const planChannelStage = await explain(
      `SELECT id FROM reg_special_review
       WHERE channel_type = 'innovation' AND review_stage = 'approved'
       ORDER BY apply_or_publicity_date DESC LIMIT 50`,
    );
    expect(planChannelStage).toContain("SEARCH reg_special_review USING");
    expect(planChannelStage).toContain("reg_special_channel_stage_date_idx");
    expect(planChannelStage).not.toMatch(/SCAN reg_special_review\b/);

    // 2. 企业 slug 筛选命中 reg_special_enterprise_idx
    const planEnterprise = await explain(
      `SELECT id FROM reg_special_review WHERE enterprise_slug = 'united-imaging' AND channel_type = 'innovation'`,
    );
    expect(planEnterprise).toContain("SEARCH reg_special_review USING");
    expect(planEnterprise).toContain("reg_special_enterprise_idx");
    expect(planEnterprise).not.toMatch(/SCAN reg_special_review\b/);

    // 3. 通道 + 类别 + 申请年度命中 reg_special_category_year_idx
    const planCatYear = await explain(
      `SELECT id FROM reg_special_review WHERE channel_type = 'innovation' AND product_category = '医学影像' AND apply_year = 2022`,
    );
    expect(planCatYear).toContain("SEARCH reg_special_review USING");
    expect(planCatYear).toContain("reg_special_category_year_idx");
    expect(planCatYear).not.toMatch(/SCAN reg_special_review\b/);

    // 4. 精确注册证号 / 大小写无关受理号查询（IN (?, ?)）命中双索引 MULTI-INDEX OR，严禁全表扫描
    const planExactReview = await explain(
      `SELECT id FROM reg_special_review
       WHERE reg_no = 'cqz2400150' OR acceptance_or_batch_no IN ('cqz2400150', 'CQZ2400150')`,
    );
    expect(planExactReview).toContain("MULTI-INDEX OR");
    expect(planExactReview).toContain("reg_special_reg_no_idx");
    expect(planExactReview).toContain("reg_special_acceptance_idx");
    expect(planExactReview).not.toMatch(/SCAN reg_special_review\b/);

    // 5. UDI 按 reg_no / enterprise_slug / model_slug / category_code / exact lookup 全部命中索引
    for (const [label, sql, expectedIdx] of [
      ["udi by reg_no", "SELECT udi_di FROM reg_udi_item WHERE reg_no = '国械注准20223061141'", "reg_udi_reg_no_idx"],
      ["udi by enterprise_slug", "SELECT udi_di FROM reg_udi_item WHERE enterprise_slug = 'united-imaging'", "reg_udi_enterprise_idx"],
      ["udi by model_slug", "SELECT udi_di FROM reg_udi_item WHERE model_slug = 'umr-jupiter'", "reg_udi_model_idx"],
      ["udi by category_code", "SELECT udi_di FROM reg_udi_item WHERE category_code = '06-09-03'", "reg_udi_category_idx"],
      ["udi exact OR", "SELECT udi_di FROM reg_udi_item WHERE udi_di = '06971576830336' OR reg_no = '国械注准20223061141'", "reg_udi_reg_no_idx"],
    ] as const) {
      const plan = await explain(sql);
      expect(plan, label).toContain("SEARCH reg_udi_item USING");
      expect(plan, label).toContain(expectedIdx);
      expect(plan, label).not.toMatch(/SCAN reg_udi_item\b/);
    }

    // 6. reg_search_fts 全文检索走 FTS5 虚表索引 + 主键回表，绝不扫描 reg_special_review 或 reg_udi_item
    const planFts = await explain(
      `SELECT f.entry_id, r.product_name, u.model_spec
       FROM reg_search_fts f
       LEFT JOIN reg_special_review r ON f.entry_kind IN ('innovation', 'priority') AND r.id = f.entry_id
       LEFT JOIN reg_udi_item u ON f.entry_kind = 'udi' AND u.udi_di = f.entry_id
       WHERE reg_search_fts MATCH '("脑机" AND "机接" AND "接口")'
       LIMIT 12`,
    );
    expect(planFts).toContain("VIRTUAL TABLE INDEX");
    expect(planFts).toContain("SEARCH r USING");
    expect(planFts).toContain("SEARCH u USING");
    expect(planFts).not.toMatch(/SCAN reg_special_review\b/);
    expect(planFts).not.toMatch(/SCAN reg_udi_item\b/);
    expect(planFts).not.toMatch(/SCAN r\b/);
    expect(planFts).not.toMatch(/SCAN u\b/);

    // 7. 核验 /api/registrations/special-reviews?q=... 实际 CTE 查询计划：IN (?, ?) 双索引精确匹配 + FTS5 虚表索引 + 主键回表，零全表扫描
    const planSpecialReviewQ = await explain(
      `WITH matched AS (
         SELECT id AS entry_id, 0 AS exact_rank, 0.0 AS bm25_score
         FROM reg_special_review
         WHERE reg_no = 'cqz2400150' OR acceptance_or_batch_no IN ('cqz2400150', 'CQZ2400150')
         UNION ALL
         SELECT entry_id, 1 AS exact_rank,
                bm25(reg_search_fts, 0.0, 0.0, 0.0, 10.0, 15.0, 6.0, 4.0, 2.0, 5.0) AS bm25_score
         FROM reg_search_fts
         WHERE reg_search_fts MATCH '"cqz2400150"*'
           AND entry_kind IN ('innovation', 'priority')
       ),
       dedup AS (
         SELECT entry_id, MIN(exact_rank) AS best_rank, MIN(bm25_score) AS best_score
         FROM matched
         GROUP BY entry_id
       )
       SELECT r.id, p.doc_id
       FROM dedup m
       JOIN reg_special_review r ON r.id = m.entry_id
       JOIN reg_source_document p ON p.doc_id = r.primary_doc_id
       ORDER BY m.best_rank ASC, m.best_score ASC, r.apply_or_publicity_date DESC, r.id ASC
       LIMIT 50 OFFSET 0`,
    );
    expect(planSpecialReviewQ).toContain("MULTI-INDEX OR");
    expect(planSpecialReviewQ).toContain("VIRTUAL TABLE INDEX");
    expect(planSpecialReviewQ).toContain("reg_special_reg_no_idx");
    expect(planSpecialReviewQ).toContain("reg_special_acceptance_idx");
    expect(planSpecialReviewQ).not.toMatch(/SCAN reg_special_review\b/);
    expect(planSpecialReviewQ).not.toMatch(/SCAN r\b/);
  });
});

describe("PR8 Hardening · 注册准入写门禁、只读 dry_run、非破坏性补种、报告类型校验与 FTS 对齐", () => {
  it("Goal B1: POST /api/registrations/import 接入 requireTradeWriteAccess 写门禁（默认拒绝 / 非回环拒绝 / X-Admin-Token 放行）", async () => {
    const samplePayload = {
      target: "udi",
      dry_run: true,
      udi_items: [
        {
          udi_di: "06971576838881",
          issuing_agency: "GS1",
          reg_no: "国械注准20263068881",
          product_name: "磁共振成像系统",
          model_spec: "uMR Guard Test",
          package_level: "最小销售单元（1 套）",
          enterprise_name: "上海联影医疗科技股份有限公司",
          enterprise_slug: "united-imaging",
          model_slug: null,
          category_code: "06-09-03",
          category_label: "磁共振成像系统",
          publish_date: "2026-12-01",
          source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=06971576838881",
          batch_id: null,
          updated_at: "2026-12-01T12:00:00.000Z",
        },
      ],
    };

    // 1. 默认关闭写入（ENABLE_TRADE_WRITE 未开启且无 TRADE_WRITE_TOKEN）-> 403 TRADE_WRITE_DISABLED
    const disabledH = await startHarness({ enableTradeWrite: false });
    try {
      const res = await disabledH.post("/api/registrations/import", samplePayload);
      expect(res.status).toBe(403);
      const body = (await res.json()) as ApiErrorBody;
      expect(body.error.code).toBe("TRADE_WRITE_DISABLED");
    } finally {
      await disabledH.dispose();
    }

    // 2. 开启 ENABLE_TRADE_WRITE=1（无 token）：非回环来源 -> 403；本机回环 -> 200
    const loopbackOnlyH = await startHarness({ enableTradeWrite: true });
    try {
      const remoteRes = await loopbackOnlyH.request("https://mdes.example.com/api/registrations/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(samplePayload),
      });
      expect(remoteRes.status).toBe(403);
      expect(((await remoteRes.json()) as ApiErrorBody).error.code).toBe("TRADE_WRITE_DISABLED");

      const localRes = await loopbackOnlyH.post("/api/registrations/import", samplePayload);
      expect(localRes.status).toBe(200);
      expect(((await localRes.json()) as RegImportResponse).status).toBe("valid");
    } finally {
      await loopbackOnlyH.dispose();
    }

    // 3. 配置 TRADE_WRITE_TOKEN：无令牌或错误令牌 -> 403；正确 X-Admin-Token（含非回环来源）-> 200
    const tokenH = await startHarness({ enableTradeWrite: false, tradeWriteToken: "reg-secret-token-2026" });
    try {
      const noTokenRes = await tokenH.post("/api/registrations/import", samplePayload);
      expect(noTokenRes.status).toBe(403);
      expect(((await noTokenRes.json()) as ApiErrorBody).error.code).toBe("TRADE_WRITE_DISABLED");

      const wrongTokenRes = await tokenH.request("https://mdes.example.com/api/registrations/import", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-admin-token": "wrong-token",
        },
        body: JSON.stringify(samplePayload),
      });
      expect(wrongTokenRes.status).toBe(403);
      expect(((await wrongTokenRes.json()) as ApiErrorBody).error.code).toBe("TRADE_WRITE_DISABLED");

      const okTokenRes = await tokenH.request("https://mdes.example.com/api/registrations/import", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-admin-token": "reg-secret-token-2026",
        },
        body: JSON.stringify(samplePayload),
      });
      expect(okTokenRes.status).toBe(200);
      expect(((await okTokenRes.json()) as RegImportResponse).status).toBe("valid");
    } finally {
      await tokenH.dispose();
    }
  }, 30_000);

  it("Goal B2: 空库 POST /api/registrations/import dry_run=true 严格只读（绝不触发冷启动自举或任何表写入）", async () => {
    const emptyH = await startHarness({ migrate: true, seed: false });
    try {
      const readCounts = async () => {
        const rows = await emptyH.query<{
          docs: number;
          reviews: number;
          udi: number;
          fts: number;
          batches: number;
        }>(
          `SELECT
             (SELECT COUNT(*) FROM reg_source_document) AS docs,
             (SELECT COUNT(*) FROM reg_special_review) AS reviews,
             (SELECT COUNT(*) FROM reg_udi_item) AS udi,
             (SELECT COUNT(*) FROM reg_search_fts) AS fts,
             (SELECT COUNT(*) FROM import_batch) AS batches`,
        );
        return {
          docs: Number(rows[0]?.docs ?? -1),
          reviews: Number(rows[0]?.reviews ?? -1),
          udi: Number(rows[0]?.udi ?? -1),
          fts: Number(rows[0]?.fts ?? -1),
          batches: Number(rows[0]?.batches ?? -1),
        };
      };

      expect(await readCounts()).toEqual({ docs: 0, reviews: 0, udi: 0, fts: 0, batches: 0 });

      const docBase = {
        doc_id: "doc:cmde-pub:dry-run-readonly-test",
        doc_type: "cmde_publicity" as const,
        title: "创新医疗器械特别审查公示（只读预检测试）",
        source_org: "CMDE" as const,
        source_url: "https://www.cmde.org.cn/xwdt/shpgzgg/cxgz/dry-run-test.html",
        published_date: "2026-12-02",
        page_count: null,
        excerpt_page: null,
        excerpt_text: "验证空库 dry_run=true 不发生任何写入。",
        parsed_json: { batch_no: "2026年第21号" },
        parser_version: "v1",
        fetched_at: "2026-12-02T08:00:00.000Z",
      };
      const doc = { ...docBase, source_sha256: computeSourceDocSha256(docBase) };

      const review = {
        id: "innov:2026-dry-run-readonly",
        channel_type: "innovation" as const,
        v3_seq: "02" as const,
        indicator_id: "INN-029" as const,
        acceptance_or_batch_no: "2026年第21号",
        product_name: "只读预检测试影像系统",
        product_category: "医学影像",
        applicant_name: "测试医疗科技有限公司",
        enterprise_slug: null,
        region: "上海",
        apply_year: 2026,
        apply_or_publicity_date: "2026-12-02",
        review_stage: "publicized" as const,
        approval_year: null,
        approval_date: null,
        reg_no: null,
        reason_or_highlight: "空库 dry_run 只读校验样例",
        primary_doc_id: doc.doc_id,
        review_report_doc_id: null,
        batch_id: null,
        updated_at: "2026-12-02T08:00:00.000Z",
      };

      const udi = {
        udi_di: "06971576837771",
        issuing_agency: "GS1",
        reg_no: "国械注准20263067771",
        product_name: "磁共振成像系统",
        model_spec: "uMR DryRun 3T",
        package_level: "最小销售单元（1 套）",
        enterprise_name: "测试医疗科技有限公司",
        enterprise_slug: null,
        model_slug: null,
        category_code: "06-09-03",
        category_label: "磁共振成像系统",
        publish_date: "2026-12-02",
        source_url: "https://udi.nmpa.gov.cn/showDetailCX.html?deviceRecordKey=06971576837771",
        batch_id: null,
        updated_at: "2026-12-02T08:00:00.000Z",
      };

      const res = await emptyH.post("/api/registrations/import", {
        target: "bundle",
        filename: "dry_run_readonly.json",
        dry_run: true,
        source_docs: [doc],
        special_reviews: [review],
        udi_items: [udi],
      });
      expect(res.status).toBe(200);
      expect(res.ok).toBe(true);
      const body = (await res.json()) as RegImportResponse;
      expect(body).toEqual({
        dry_run: true,
        batch_id: null,
        status: "valid",
        counts: { source_docs: 1, special_reviews: 1, udi_items: 1 },
        errors: [],
      });

      // 所有 5 张表必须依然严格为 0 行
      expect(await readCounts()).toEqual({ docs: 0, reviews: 0, udi: 0, fts: 0, batches: 0 });
    } finally {
      await emptyH.dispose();
    }
  }, 30_000);

  it("Goal B3: 冷启动补种仅补缺行并按 D1 现存行修复缺失 FTS，绝不覆盖已修订记录或清空 batch_id", async () => {
    const h3 = await startHarness();
    try {
      // 1. 首次读取触发冷启动自举
      const initRes = await h3.request("/api/registrations/special-reviews");
      expect(initRes.status).toBe(200);

      // 2. 读取已有种子记录 innov:2022-CQZ2200057 并通过导入接口修订其 reason_or_highlight
      const beforeDetailRes = await h3.request(
        `/api/registrations/special-reviews/${encodeURIComponent("innov:2022-CQZ2200057")}`,
      );
      expect(beforeDetailRes.status).toBe(200);
      const beforeDetail = (await beforeDetailRes.json()) as RegSpecialReviewDetail;
      const revisedHighlight = "管理员修订亮点：冷启动补种保真标记B3XYZ";

      const reviseRes = await h3.post("/api/registrations/import", {
        target: "special_reviews",
        filename: "revise_jupiter_b3.json",
        dry_run: false,
        special_reviews: [
          {
            ...beforeDetail.item,
            reason_or_highlight: revisedHighlight,
            updated_at: "2026-12-03T10:00:00.000Z",
          },
        ],
      });
      expect(reviseRes.status).toBe(200);
      const reviseBody = (await reviseRes.json()) as RegImportResponse;
      expect(reviseBody.status).toBe("completed");
      expect(reviseBody.batch_id).toMatch(/^[0-9a-f-]{36}$/i);
      const revisedBatchId = reviseBody.batch_id!;

      // 3. 模拟缺失一条无关种子记录 + 缺失被修订记录的 FTS 索引行
      await h3.sql([
        "DELETE FROM reg_special_review WHERE id = 'priority:CQZ2400150'",
        "DELETE FROM reg_search_fts WHERE entry_id IN ('priority:CQZ2400150', 'innov:2022-CQZ2200057')",
      ]);

      // 4. 模拟全新 Worker 冷启动读取（重置进程内 seededRegDbs 缓存）
      const coldReadRes = await h3.request("/api/registrations/special-reviews", {
        headers: { "x-test-reset-reg-seed-cache": "1" },
      });
      expect(coldReadRes.status).toBe(200);

      // 5. 被删种子记录与 FTS 应自动补回
      const restoredRes = await h3.request(
        `/api/registrations/special-reviews/${encodeURIComponent("priority:CQZ2400150")}`,
      );
      expect(restoredRes.status).toBe(200);
      const restoredFtsRes = await h3.request(`/api/registrations/special-reviews?q=${encodeURIComponent("鑫高益")}`);
      const restoredFtsBody = (await restoredFtsRes.json()) as RegSpecialReviewListResponse;
      expect(restoredFtsBody.items.some((i) => i.id === "priority:CQZ2400150")).toBe(true);

      // 6. 已修订记录必须保留修订后的 reason_or_highlight 与非空 batch_id
      const afterDetailRes = await h3.request(
        `/api/registrations/special-reviews/${encodeURIComponent("innov:2022-CQZ2200057")}`,
      );
      expect(afterDetailRes.status).toBe(200);
      const afterDetail = (await afterDetailRes.json()) as RegSpecialReviewDetail;
      expect(afterDetail.item.reason_or_highlight).toBe(revisedHighlight);
      expect(afterDetail.item.batch_id).toBe(revisedBatchId);

      // 7. 被删除后重建的 FTS 必须基于 D1 现存修订行，而非静态种子覆盖
      const ftsRevisedRes = await h3.request("/api/registrations/special-reviews?q=B3XYZ");
      expect(ftsRevisedRes.status).toBe(200);
      const ftsRevisedBody = (await ftsRevisedRes.json()) as RegSpecialReviewListResponse;
      expect(ftsRevisedBody.items.some((i) => i.id === "innov:2022-CQZ2200057")).toBe(true);
    } finally {
      await h3.dispose();
    }
  }, 30_000);

  it("Goal B4: POST /api/registrations/import 强制 review_report_doc_id 仅允许引用 cmde_review_report_pdf（同批次与已存 DB 均拦截）", async () => {
    const h4 = await startHarness();
    try {
      const beforeSummaryRes = await h4.request("/api/registrations/summary");
      expect(beforeSummaryRes.status).toBe(200);
      const beforeSummary = (await beforeSummaryRes.json()) as RegSummaryResponse;

      // 从已自举库中取一条真实的 cmde_publicity 文档 ID
      const existingPubRows = await h4.query<{ doc_id: string }>(
        "SELECT doc_id FROM reg_source_document WHERE doc_type = 'cmde_publicity' ORDER BY doc_id ASC LIMIT 1",
      );
      const existingPublicityDocId = existingPubRows[0]?.doc_id;
      expect(existingPublicityDocId).toBeTruthy();

      const payloadPubDocBase = {
        doc_id: "doc:cmde-pub:b4-wrong-report-type",
        doc_type: "cmde_publicity" as const,
        title: "创新医疗器械公示原件（非审评报告 PDF）",
        source_org: "CMDE" as const,
        source_url: "https://www.cmde.org.cn/xwdt/shpgzgg/cxgz/b4-wrong-type.html",
        published_date: "2026-12-03",
        page_count: null,
        excerpt_page: null,
        excerpt_text: "该原件类型为 cmde_publicity，不能充当 review_report_doc_id。",
        parsed_json: { batch_no: "2026年第22号" },
        parser_version: "v1",
        fetched_at: "2026-12-03T12:00:00.000Z",
      };
      const payloadPubDoc = {
        ...payloadPubDocBase,
        source_sha256: computeSourceDocSha256(payloadPubDocBase),
      };

      const baseReview = {
        id: "innov:2026-b4-wrong-report",
        channel_type: "innovation" as const,
        v3_seq: "02" as const,
        indicator_id: "INN-030" as const,
        acceptance_or_batch_no: "CQZ2699901",
        product_name: "报告类型强校验测试设备",
        product_category: "医学影像",
        applicant_name: "上海校验医疗科技有限公司",
        enterprise_slug: null,
        region: "上海",
        apply_year: 2026,
        apply_or_publicity_date: "2026-12-03",
        review_stage: "approved" as const,
        approval_year: 2026,
        approval_date: "2026-12-03",
        reg_no: "国械注准20263069901",
        reason_or_highlight: "验证 review_report_doc_id 禁止指向 cmde_publicity",
        primary_doc_id: payloadPubDoc.doc_id,
        review_report_doc_id: payloadPubDoc.doc_id,
        batch_id: null,
        updated_at: "2026-12-03T12:00:00.000Z",
      };

      // Case A: 同批次 payload 中的 cmde_publicity 被当作 review_report_doc_id -> 400
      const samePayloadRes = await h4.post("/api/registrations/import", {
        target: "bundle",
        dry_run: false,
        source_docs: [payloadPubDoc],
        special_reviews: [baseReview],
      });
      expect(samePayloadRes.status).toBe(400);
      const samePayloadBody = (await samePayloadRes.json()) as ApiErrorBody & {
        errors?: Array<{ field: string; reason: string }>;
      };
      expect(samePayloadBody.error.code).toBe("REG_PAYLOAD_INVALID");
      expect(samePayloadBody.errors?.some((e) => e.field === "review_report_doc_id")).toBe(true);

      // Case B: 引用 DB 中已存在的 cmde_publicity 原件作为 review_report_doc_id -> 400
      const dbDocRes = await h4.post("/api/registrations/import", {
        target: "special_reviews",
        dry_run: false,
        special_reviews: [
          {
            ...baseReview,
            id: "innov:2026-b4-wrong-report-db",
            primary_doc_id: existingPublicityDocId!,
            review_report_doc_id: existingPublicityDocId!,
          },
        ],
      });
      expect(dbDocRes.status).toBe(400);
      const dbDocBody = (await dbDocRes.json()) as ApiErrorBody & {
        errors?: Array<{ field: string; reason: string }>;
      };
      expect(dbDocBody.error.code).toBe("REG_PAYLOAD_INVALID");
      expect(dbDocBody.errors?.some((e) => e.field === "review_report_doc_id")).toBe(true);

      // Case C: summary 的 with_review_report / review_report_pdf_total 均未增长
      const afterSummaryRes = await h4.request("/api/registrations/summary");
      expect(afterSummaryRes.status).toBe(200);
      const afterSummary = (await afterSummaryRes.json()) as RegSummaryResponse;
      expect(afterSummary.innovation.with_review_report).toBe(beforeSummary.innovation.with_review_report);
      expect(afterSummary.review_report_pdf_total).toBe(beforeSummary.review_report_pdf_total);
    } finally {
      await h4.dispose();
    }
  }, 30_000);

  it("Goal B5: Worker FTS5 索引纳入原件与审评报告标题及摘录（sSPRT 命中 priority:CQZ2502370，更新原件时同步刷新关联 FTS）", async () => {
    const h5 = await startHarness();
    try {
      // 1. 列表接口查询仅出现在审评报告 PDF 摘录中的型号关键词 sSPRT -> 命中 priority:CQZ2502370
      const listRes = await h5.request("/api/registrations/special-reviews?q=sSPRT");
      expect(listRes.status).toBe(200);
      const listBody = (await listRes.json()) as RegSpecialReviewListResponse;
      expect(listBody.items.some((i) => i.id === "priority:CQZ2502370")).toBe(true);

      // 2. 全站检索接口 /api/search?q=sSPRT -> reg_hits 命中 priority:CQZ2502370
      const searchRes = await h5.request("/api/search?q=sSPRT");
      expect(searchRes.status).toBe(200);
      const searchBody = (await searchRes.json()) as GlobalSearchResult;
      expect(searchBody.reg_hits?.some((hit) => hit.id === "priority:CQZ2502370" && hit.kind === "priority")).toBe(
        true,
      );

      // 3. 仅更新审评报告原件 excerpt_text（未重复提交 special_reviews）-> 关联审评 FTS 即时刷新可检索
      const detailRes = await h5.request(
        `/api/registrations/special-reviews/${encodeURIComponent("priority:CQZ2502370")}`,
      );
      expect(detailRes.status).toBe(200);
      const detail = (await detailRes.json()) as RegSpecialReviewDetail;
      expect(detail.review_report_doc).not.toBeNull();

      const updatedReportBase = {
        ...detail.review_report_doc!,
        excerpt_text: `${detail.review_report_doc!.excerpt_text} 补充技术特征词 FlashDxDocRefreshB5Q`,
        fetched_at: "2026-12-04T09:00:00.000Z",
      };
      const updatedReportDoc = {
        ...updatedReportBase,
        source_sha256: computeSourceDocSha256(updatedReportBase),
      };

      const docOnlyImportRes = await h5.post("/api/registrations/import", {
        target: "bundle",
        filename: "update_report_doc_only_b5.json",
        dry_run: false,
        source_docs: [updatedReportDoc],
      });
      expect(docOnlyImportRes.status).toBe(200);
      const docOnlyImport = (await docOnlyImportRes.json()) as RegImportResponse;
      expect(docOnlyImport.status).toBe("completed");

      const refreshedListRes = await h5.request("/api/registrations/special-reviews?q=FlashDxDocRefreshB5Q");
      expect(refreshedListRes.status).toBe(200);
      const refreshedList = (await refreshedListRes.json()) as RegSpecialReviewListResponse;
      expect(refreshedList.items.some((i) => i.id === "priority:CQZ2502370")).toBe(true);

      const refreshedSearchRes = await h5.request("/api/search?q=FlashDxDocRefreshB5Q");
      expect(refreshedSearchRes.status).toBe(200);
      const refreshedSearch = (await refreshedSearchRes.json()) as GlobalSearchResult;
      expect(
        refreshedSearch.reg_hits?.some((hit) => hit.id === "priority:CQZ2502370" && hit.kind === "priority"),
      ).toBe(true);
    } finally {
      await h5.dispose();
    }
  }, 30_000);

  it("PR #9 任务3: 旧库种子原件缺失 product_image / product_images 时自动安全补齐，绝不覆盖自定义图或已导入修订记录", async () => {
    const hImg = await startHarness();
    try {
      // 1. 先自举全量种子
      const initRes = await hImg.request("/api/registrations/special-reviews?limit=5");
      expect(initRes.status).toBe(200);

      // 读取三条种子原件用于对照
      const [jupiterBefore, tingshengBefore, regularBefore] = await Promise.all([
        hImg.request(`/api/registrations/special-reviews/${encodeURIComponent("innov:2022-CQZ2200057")}`),
        hImg.request(`/api/registrations/special-reviews/${encodeURIComponent("innov:2026-19-tingsheng")}`),
        hImg.request(`/api/registrations/special-reviews/${encodeURIComponent("regular:国械注准20213060700")}`),
      ]);
      const jupiterDetail = (await jupiterBefore.json()) as RegSpecialReviewDetail;
      const tingshengDetail = (await tingshengBefore.json()) as RegSpecialReviewDetail;
      const regularDetail = (await regularBefore.json()) as RegSpecialReviewDetail;
      expect(jupiterDetail.product_image?.url).toBe("/images/products/innov-umr-jupiter.png");
      expect(tingshengDetail.product_image?.url).toBe("/images/products/innov-tingsheng-4d-ice.png");
      expect(regularDetail.product_image?.url).toBe("/images/products/reg-umr-880.png");

      // 2. 构造三类旧库/人工修订场景：
      // (a) 旧库未修订种子（batch_id IS NULL）：移除 doc:nmpa:2022-08-31-umr-jupiter 的 product_image 与 doc:cmde:2026-04-innov-19 的 product_images，保留其余业务字段
      await hImg.sql([
        `UPDATE reg_source_document SET parsed_json = json_remove(parsed_json, '$.product_image') WHERE doc_id = 'doc:nmpa:2022-08-31-umr-jupiter'`,
        `UPDATE reg_source_document SET parsed_json = json_remove(parsed_json, '$.product_images') WHERE doc_id = 'doc:cmde:2026-04-innov-19'`,
      ]);

      // (b) 管理员修订过图片 URL 的文档：应完整保留管理员自定义图片，绝不被种子覆盖
      const customImageUrl = "/images/products/custom-admin-umr-880.png";
      await hImg.sql([
        `UPDATE reg_source_document SET parsed_json = json_set(parsed_json, '$.product_image.url', '${customImageUrl}') WHERE doc_id = '${regularDetail.primary_doc.doc_id}'`,
      ]);

      // (c) 管理员通过导入接口（写 batch_id IS NOT NULL）修订并主动移除了某条记录原件的 product_image：绝不被回填
      const prioBeforeRes = await hImg.request(
        `/api/registrations/special-reviews/${encodeURIComponent("priority:CQZ2400150")}`,
      );
      const prioBefore = (await prioBeforeRes.json()) as RegSpecialReviewDetail;
      const strippedDocBase = {
        ...prioBefore.primary_doc,
        parsed_json: Object.fromEntries(
          Object.entries(prioBefore.primary_doc.parsed_json).filter(
            ([k]) => k !== "product_image" && k !== "product_images",
          ),
        ),
        fetched_at: "2026-12-08T10:00:00.000Z",
      };
      const importStripRes = await hImg.post("/api/registrations/import", {
        target: "bundle",
        filename: "admin_strip_image.json",
        dry_run: false,
        source_docs: [
          {
            ...strippedDocBase,
            source_sha256: computeSourceDocSha256(strippedDocBase),
          },
        ],
        special_reviews: [
          {
            ...prioBefore.item,
            updated_at: "2026-12-08T10:00:00.000Z",
          },
        ],
      });
      expect(importStripRes.status).toBe(200);

      // 3. 重置进程内冷启动缓存并重新请求，触发 ensureRegSeededOnce 定向补缺
      const coldRes = await hImg.request("/api/registrations/special-reviews?limit=5", {
        headers: { "x-test-reset-reg-seed-cache": "1" },
      });
      expect(coldRes.status).toBe(200);

      // 验证 (a)：旧库未修订种子的 product_image 与 product_images 均已自动补齐
      const jupiterAfter = (await (
        await hImg.request(`/api/registrations/special-reviews/${encodeURIComponent("innov:2022-CQZ2200057")}`)
      ).json()) as RegSpecialReviewDetail;
      expect(jupiterAfter.product_image?.url).toBe("/images/products/innov-umr-jupiter.png");

      const tingshengAfter = (await (
        await hImg.request(`/api/registrations/special-reviews/${encodeURIComponent("innov:2026-19-tingsheng")}`)
      ).json()) as RegSpecialReviewDetail;
      expect(tingshengAfter.product_image?.url).toBe("/images/products/innov-tingsheng-4d-ice.png");

      // 验证 (b)：自定义图片原样保留
      const regularAfter = (await (
        await hImg.request(`/api/registrations/special-reviews/${encodeURIComponent("regular:国械注准20213060700")}`)
      ).json()) as RegSpecialReviewDetail;
      expect(regularAfter.product_image?.url).toBe(customImageUrl);

      // 验证 (c)：带 batch_id 的管理员修订文档未被回填旧种子图片
      const prioAfter = (await (
        await hImg.request(`/api/registrations/special-reviews/${encodeURIComponent("priority:CQZ2400150")}`)
      ).json()) as RegSpecialReviewDetail;
      expect(prioAfter.item.batch_id).not.toBeNull();
      expect(prioAfter.product_image).toBeNull();
    } finally {
      await hImg.dispose();
    }
  }, 30_000);
});
