import { describe, expect, it } from "vitest";
import type { ImportBatch, IndicatorListItem, RegSearchHit, UnifiedSearchHit } from "@mdes/shared";
import {
  buildPublicSearchUrl,
  mapObservationHitToSuggestion,
  paramToPublicScope,
  parseScopeParam,
  PUBLIC_SCOPES,
  queryAdminSuggestions,
  queryAllPublicGrouped,
  queryPublicSuggestions,
  resolveDefaultAdminScope,
  resolveDefaultPublicScope,
  scopeToParam,
} from "../src/lib/search/search-index";

describe("V3.0 全站六域搜索契约、旧参数兼容与后台范围索引", () => {
  it("前台默认进入 /search，parseScopeParam 与 paramToPublicScope 兼容历史 ?scope=markets/standards/statistics/reports/system/observations", () => {
    expect(resolveDefaultPublicScope("/")).toBe("/search");
    expect(resolveDefaultPublicScope("/search")).toBe("/search");
    expect(resolveDefaultPublicScope("/regulation/registrations")).toBe("/search");
    expect(resolveDefaultPublicScope("/products")).toBe("/search");
    expect(resolveDefaultPublicScope("/enterprises")).toBe("/search");
    expect(resolveDefaultPublicScope("/policies")).toBe("/search");
    expect(resolveDefaultPublicScope("/standards")).toBe("/search");
    expect(resolveDefaultPublicScope("/papers")).toBe("/search");
    expect(resolveDefaultPublicScope("/patents")).toBe("/search");
    expect(resolveDefaultPublicScope("/trade")).toBe("/search");
    expect(resolveDefaultPublicScope("/reports")).toBe("/search");
    expect(resolveDefaultPublicScope("/system")).toBe("/search");
    expect(resolveDefaultPublicScope("/swg26")).toBe("/search");

    expect(resolveDefaultPublicScope("/search", "reports-stats")).toBe("/reports");
    expect(resolveDefaultPublicScope("/search", "registrations")).toBe("/regulation/registrations");
    expect(resolveDefaultPublicScope("/search", "products")).toBe("/products");
    expect(resolveDefaultPublicScope("/search", "markets")).toBe("/products");
    expect(resolveDefaultPublicScope("/search", "policies")).toBe("/policies");
    expect(resolveDefaultPublicScope("/search", "ip")).toBe("/standards");
    expect(resolveDefaultPublicScope("/search", "standards")).toBe("/standards");
    expect(resolveDefaultPublicScope("/search", "trade")).toBe("/trade");
    expect(resolveDefaultPublicScope("/search", "swg26")).toBe("/swg26");

    expect(parseScopeParam("markets")).toBe("products");
    expect(parseScopeParam("/markets")).toBe("products");
    expect(parseScopeParam("registrations")).toBe("registrations");
    expect(parseScopeParam("policies")).toBe("policies");
    expect(parseScopeParam("ip")).toBe("ip");
    expect(parseScopeParam("standards")).toBe("ip");
    expect(parseScopeParam("papers")).toBe("ip");
    expect(parseScopeParam("patents")).toBe("ip");
    expect(parseScopeParam("reports-stats")).toBe("reports-stats");
    expect(parseScopeParam("statistics")).toBe("reports-stats");
    expect(parseScopeParam("reports")).toBe("reports-stats");
    expect(parseScopeParam("system")).toBe("reports-stats");
    expect(parseScopeParam("swg26")).toBe("swg26");
    // 公开搜索不再开放内部 observations 范围，兼容回落到 all
    expect(parseScopeParam("observations")).toBe("all");
    expect(parseScopeParam("unknown")).toBe("all");
    expect(parseScopeParam(null)).toBe("all");

    expect(paramToPublicScope("markets")).toBe("/products");
    expect(paramToPublicScope("/markets")).toBe("/products");
    expect(paramToPublicScope("registrations")).toBe("/regulation/registrations");
    expect(paramToPublicScope("ip")).toBe("/standards");
    expect(paramToPublicScope("swg26")).toBe("/swg26");
    expect(scopeToParam("/regulation/registrations")).toBe("registrations");
    expect(scopeToParam("/policies")).toBe("policies");
    expect(scopeToParam("/standards")).toBe("ip");
    expect(scopeToParam("/reports")).toBe("reports-stats");
    expect(scopeToParam("/statistics")).toBe("reports-stats");
    expect(scopeToParam("/system")).toBe("reports-stats");
    expect(scopeToParam("/swg26")).toBe("swg26");

    expect(buildPublicSearchUrl({ q: "磁共振" })).toBe("/search?q=%E7%A3%81%E5%85%B1%E6%8C%AF");
    expect(buildPublicSearchUrl({ q: "磁共振", scope: "/regulation/registrations" })).toBe(
      "/search?q=%E7%A3%81%E5%85%B1%E6%8C%AF&scope=registrations",
    );
    expect(buildPublicSearchUrl({ q: "磁共振", scope: "/products" })).toBe(
      "/search?q=%E7%A3%81%E5%85%B1%E6%8C%AF&scope=products",
    );
    expect(buildPublicSearchUrl({ q: "YY 9706", scope: "/standards" })).toBe(
      "/search?q=YY+9706&scope=ip",
    );

    expect(resolveDefaultAdminScope("/admin")).toBe("/admin");
    expect(resolveDefaultAdminScope("/admin/import")).toBe("/admin/import");
    expect(resolveDefaultAdminScope("/admin/batches")).toBe("/admin/batches");
    expect(resolveDefaultAdminScope("/admin/indicators")).toBe("/admin/indicators");
    expect(resolveDefaultAdminScope("/admin/indicators/TRD-001")).toBe("/admin/indicators");
    expect(resolveDefaultAdminScope("/admin/observations")).toBe("/admin/observations");
  });

  it("PUBLIC_SCOPES 完整覆盖全站 + 阶段 5 八大公开业务域，统一提示语为「输入名称、主题或编号」", () => {
    expect(PUBLIC_SCOPES.map((s) => s.scope)).toEqual([
      "/search",
      "/reports",
      "/regulation/registrations",
      "/products",
      "/enterprises",
      "/policies",
      "/standards",
      "/trade",
      "/swg26",
      "/statistics",
      "/system",
    ]);
    expect(PUBLIC_SCOPES[0]?.label).toBe("全站搜索");
    expect(PUBLIC_SCOPES[0]?.placeholder).toBe("输入名称、主题或编号");
  });

  it("企业与机构范围同时覆盖上市/冠军企业与研发检验临床机构", () => {
    const firmRes = queryPublicSuggestions("迈瑞", "/enterprises");
    expect(firmRes.scopedMatches.length).toBeGreaterThan(0);
    expect(firmRes.scopedMatches[0]?.scope).toBe("/enterprises");

    const hospitalRes = queryPublicSuggestions("协和医院", "/enterprises");
    expect(hospitalRes.scopedMatches.length).toBeGreaterThan(0);
    expect(hospitalRes.scopedMatches[0]?.title).toContain("北京协和医院");
  });

  it("在子页面检索跨领域词条时仍能统计全站跨库命中数供兜底跳转", () => {
    const cross = queryPublicSuggestions("联影", "/trade");
    expect(cross.scopedMatches.length).toBe(0);
    expect(cross.globalTotal).toBeGreaterThan(0);
  });

  it("全站跨库分组检索按 V3.0 六域与横向产出聚合，支持非连续多词项匹配并指向 #trade-query", () => {
    const grouped = queryAllPublicGrouped("手术");
    expect(grouped.total).toBeGreaterThan(2);
    const scopes = grouped.groups.map((g) => g.scope);
    expect(scopes).toContain("/products");
    expect(scopes).toContain("/regulation/registrations");
    expect(scopes).toContain("/policies");

    const multiTokenTrade = queryAllPublicGrouped("CT 9022.3000");
    const tradeGroup = multiTokenTrade.groups.find((g) => g.scope === "/trade");
    expect(tradeGroup?.items.length).toBeGreaterThan(0);
    expect(tradeGroup?.items[0]?.href).toContain("/search?");
    expect(tradeGroup?.items[0]?.subpageHref).toContain("/trade?tab=hs");
    expect(tradeGroup?.items[0]?.subpageHref).toContain("#trade-query");
    expect(tradeGroup?.items[0]?.fields?.length).toBeGreaterThan(0);
  });

  it("后台建议严格按所选 scope 过滤本栏结果，其他模块命中归入跨后台检索并使用真实批次数据", () => {
    const mockInds: IndicatorListItem[] = [
      {
        id: "TRD-001",
        cluster_code: "TRD",
        name: "医疗装备进口金额",
        phase: "phase1",
        update_freq: "月",
        source_kind: "pub",
        phase_scope: "",
        obs_count: 10,
        latest_period: "2026-09",
        automation: "全自动",
      },
    ];
    const mockBatches: ImportBatch[] = [
      {
        id: "8906a7d3-1111-2222-3333-444455556666",
        filename: "trd_sample_q3.csv",
        status: "completed",
        row_ok: 10,
        row_err: 0,
        errors_json: [],
        created_at: "2026-10-20T08:00:00Z",
      },
    ];

    const onBatchesSearchCode = queryAdminSuggestions("TRD-001", "/admin/batches", {
      indicators: mockInds,
      batches: mockBatches,
    });
    expect(onBatchesSearchCode.scopedMatches).toHaveLength(0);
    expect(onBatchesSearchCode.crossMatches.length).toBeGreaterThan(0);
    expect(onBatchesSearchCode.crossMatches.every((m) => m.scope !== "/admin/batches")).toBe(true);

    const onBatchesSearchFile = queryAdminSuggestions("trd_sample_q3", "/admin/batches", {
      indicators: mockInds,
      batches: mockBatches,
    });
    expect(onBatchesSearchFile.scopedMatches).toHaveLength(1);
    expect(onBatchesSearchFile.scopedMatches[0]?.scope).toBe("/admin/batches");
    expect(onBatchesSearchFile.scopedMatches[0]?.title).toContain("trd_sample_q3.csv");
  });

  it("动态入库观测值映射指向后台观测值查询页面（仅后台使用，公开搜索不展示）", () => {
    const item = mapObservationHitToSuggestion(
      {
        id: "42",
        indicator_id: "TRD-001",
        indicator_name: "医疗装备进口金额",
        cluster_code: "TRD",
        period: "2026-10",
        geo: "440000",
        dims: { partner: "DE" },
        value_num: 19.6,
        value_text: null,
        unit: "亿美元",
        batch_id: "b1",
        created_at: "2026-11-01T00:00:00Z",
      },
      "广东 德国",
    );
    expect(item.title).toContain("医疗装备进口金额");
    expect(item.title).toContain("广东");
    expect(item.badge).toContain("TRD-001");
    expect(item.href).toContain("/admin/observations");
    expect(item.subpageHref).toBe("/system/38");
  });

  it("阶段 5 八域全映射：注册证与指导原则归注册准入、型号与技术路线及招采归产品与采购、标准归知识产权、统计/报告/指标归报告与统计、SWG26 归工作组", () => {
    // 1. 产品型号 uMR Jupiter -> /products
    const modelRes = queryAllPublicGrouped("uMR Jupiter");
    const prodItems = modelRes.groups.find((g) => g.param === "products")?.items ?? [];
    expect(prodItems.some((i) => i.subpageHref === "/products/umr-jupiter")).toBe(true);

    // 2. 公开招采 WXZB(2024)-016 -> /products（采购与型号同归产品与采购）
    const dealRes = queryAllPublicGrouped("WXZB(2024)-016");
    const dealProdItems = dealRes.groups.find((g) => g.param === "products")?.items ?? [];
    expect(dealProdItems.some((i) => i.id === "deal-xjefy-2024-016" && i.subpageHref?.startsWith("/markets?q="))).toBe(
      true,
    );

    // 3. 注册证 国械注准20223061141 -> registrations 且使用规范 tab=innovation&q=
    const certRes = queryAllPublicGrouped("国械注准20223061141");
    const regItems = certRes.groups.find((g) => g.param === "registrations")?.items ?? [];
    expect(
      regItems.some(
        (i) =>
          i.id === "reg-cert-20223061141" &&
          i.subpageHref === "/regulation/registrations?tab=innovation&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620223061141",
      ),
    ).toBe(true);

    // 3b. 常规注册证 国械注准20213060700 -> tab=cert&q=
    const regularCertRes = queryAllPublicGrouped("国械注准20213060700");
    const regularRegItems = regularCertRes.groups.find((g) => g.param === "registrations")?.items ?? [];
    expect(
      regularRegItems.some(
        (i) =>
          i.id === "reg-cert-20213060700" &&
          i.subpageHref === "/regulation/registrations?tab=cert&q=%E5%9B%BD%E6%A2%B0%E6%B3%A8%E5%87%8620213060700",
      ),
    ).toBe(true);

    // 3c. 优先审批 reg-priority-2024-01 -> tab=priority&q=
    const priorityCertRes = queryAllPublicGrouped("优先审批公示2024-09号");
    const priorityRegItems = priorityCertRes.groups.find((g) => g.param === "registrations")?.items ?? [];
    expect(
      priorityRegItems.some(
        (i) => i.id === "reg-priority-2024-01" && i.subpageHref?.startsWith("/regulation/registrations?tab=priority&q="),
      ),
    ).toBe(true);

    // 4. 指导原则统一归 registrations（与顶部「注册准入 → 注册审查指导原则」保持一致）
    const gdRes = queryAllPublicGrouped("注册审查指导原则");
    const regGdItems = gdRes.groups.find((g) => g.param === "registrations")?.items ?? [];
    expect(
      regGdItems.some(
        (i) => i.id === "reg-gd-mri-2024" && i.subpageHref?.startsWith("/regulation/registrations?tab=guideline&q="),
      ),
    ).toBe(true);
    expect(
      regGdItems.some(
        (i) => i.id.startsWith("rep-gd-") && i.subpageHref?.startsWith("/regulation/registrations?tab=guideline&q="),
      ),
    ).toBe(true);
    const policyGdLeak = gdRes.groups.find((g) => g.param === "policies")?.items ?? [];
    expect(policyGdLeak.some((i) => i.id === "reg-gd-mri-2024" || i.id.startsWith("rep-gd-"))).toBe(false);

    // 5. 检验机构 -> enterprises
    const instRes = queryAllPublicGrouped("湖北省医疗器械质量监督检验研究院");
    const instItems = instRes.groups.find((g) => g.param === "enterprises")?.items ?? [];
    expect(instItems.some((i) => i.subpageHref?.startsWith("/institutions?q="))).toBe(true);

    // 6. 标准归 ip（知识产权），技术路线归 products 并直达具体型号档案技术路线区
    for (const stdQuery of ["YY 9706.233-2021", "磁共振 标准", "GB 9706.233-2020"]) {
      const stdRes = queryAllPublicGrouped(stdQuery);
      const stdItems = stdRes.groups.find((g) => g.param === "ip")?.items ?? [];
      expect(stdItems.some((i) => i.subpageHref === "/standards?q=YY%209706.233-2021")).toBe(true);
    }
    const techRes = queryAllPublicGrouped("5 T 多源并行射频发射");
    const techProdItems = techRes.groups.find((g) => g.param === "products")?.items ?? [];
    expect(techProdItems.some((i) => i.subpageHref === "/products/umr-jupiter?section=technology")).toBe(true);

    // 7. 官方来源 rep-ann-28 -> policies，且直达 /sources?id=rep-ann-28
    const srcRes = queryAllPublicGrouped("rep-ann-28");
    const srcPolicyItems = srcRes.groups.find((g) => g.param === "policies")?.items ?? [];
    expect(srcPolicyItems.some((i) => i.id === "rep-ann-28" && i.subpageHref === "/sources?id=rep-ann-28")).toBe(true);

    // 8. 统计成果 -> reports-stats
    const statRes = queryAllPublicGrouped("联影医疗研发投入");
    const statItems = statRes.groups.find((g) => g.param === "reports-stats")?.items ?? [];
    expect(statItems.some((i) => i.subpageHref === "/statistics/STAT-ENT-UIH-RD-RATIO")).toBe(true);

    // 9. SWG26 工作组 -> swg26 且搜 SWG26 时置顶首位
    const swgRes = queryAllPublicGrouped("SWG26");
    expect(swgRes.groups[0]?.param).toBe("swg26");
    expect(swgRes.groups[0]?.items.some((i) => i.subpageHref === "/swg26")).toBe(true);
  });

  it("服务端已召回的 v2_hits（含旧标准别名与带 subkind=guideline）不被客户端 matchesQuery 误杀且按 id 去重", () => {
    const serverV2Hits: UnifiedSearchHit[] = [
      {
        id: "std-custom-alias-server",
        group: "standard",
        title: "YY 9706.299-2025 专用安全要求",
        subtitle: "强制性行业标准",
        code: "YY 9706.299-2025",
        href: "/standards?q=YY%209706.299-2025",
        source_label: "全国标准信息公共服务平台",
        alias_note: "旧别名 GB 9706.299-2019 已纠偏",
      },
      {
        id: "reg-gd-server-only",
        group: "registration",
        subkind: "guideline",
        title: "数字疗法注册审查指导原则",
        subtitle: "CMDE 指导原则",
        code: "CMDE-GD-DTX-2026",
        href: "/regulation/registrations?tab=guideline&q=CMDE-GD-DTX-2026",
        source_label: "国家药监局器审中心",
      },
      // 与本地重复的 std-yy-9706-233-2021：按 id 去重并透传 alias_note
      {
        id: "std-yy-9706-233-2021",
        group: "standard",
        title: "YY 9706.233-2021 医用电气设备 第2-33部分：医疗诊断用磁共振设备的基本安全和基本性能专用要求",
        subtitle: "强制性行业标准",
        code: "YY 9706.233-2021",
        href: "/standards?q=YY%209706.233-2021",
        source_label: "全国标准信息公共服务平台",
        alias_note: "由服务端返回的旧别名纠偏提示",
      },
    ];

    // 查询词「GB 9706.299-2019」不在服务端返回 title/code 中，不得被客户端 matchesQuery 误滤
    const res = queryAllPublicGrouped("GB 9706.299-2019", null, serverV2Hits);
    const stdItems = res.groups.find((g) => g.param === "ip")?.items ?? [];
    expect(stdItems.some((i) => i.id === "std-custom-alias-server")).toBe(true);
    expect(stdItems.filter((i) => i.id === "std-yy-9706-233-2021")).toHaveLength(1);
    expect(stdItems.find((i) => i.id === "std-yy-9706-233-2021")?.aliasNote).toBe("由服务端返回的旧别名纠偏提示");

    // 服务端 registration(subkind="guideline") 归入 registrations（注册准入）
    const regItems = res.groups.find((g) => g.param === "registrations")?.items ?? [];
    expect(regItems.some((i) => i.id === "reg-gd-server-only")).toBe(true);

    // 与本地重复命中时同样不产生重复 id
    const dedupRes = queryAllPublicGrouped("GB 9706.233-2020", null, [serverV2Hits[2]!]);
    const dedupStd = dedupRes.groups.find((g) => g.param === "ip")?.items ?? [];
    expect(dedupStd.filter((i) => i.id === "std-yy-9706-233-2021")).toHaveLength(1);
    expect(dedupStd.find((i) => i.id === "std-yy-9706-233-2021")?.aliasNote).toBe("由服务端返回的旧别名纠偏提示");
  });

  it("queryAllPublicGrouped 确定性 V3.0 组顺序与 reg_hits 拆域：搜「磁共振」时权威型号居全页索引 0 与 1", () => {
    const mriRegHits: RegSearchHit[] = [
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
      {
        id: "priority:CQZ2400150",
        kind: "priority",
        title: "磁共振成像系统（Spin MRI）",
        subtitle: "鑫高益医疗设备股份有限公司 · 已获批",
        code: "国械注准20253060346",
        region: "浙江",
        stage: "approved",
        href: "/regulation/registrations?tab=priority&id=priority%3ACQZ2400150",
        source_label: "国家药监局器审中心（CMDE）",
      },
      {
        id: "innov:2025-mri-sample-3",
        kind: "innovation",
        title: "超高场磁共振成像系统",
        subtitle: "示例医疗 · 审评中",
        code: "CQZ2500001",
        region: "上海",
        stage: "under_review",
        href: "/regulation/registrations?tab=innovation&id=innov%3A2025-mri-sample-3",
        source_label: "国家药监局器审中心（CMDE）",
      },
      {
        id: "06971576830336",
        kind: "udi",
        title: "磁共振成像系统（uMR Jupiter）",
        subtitle: "上海联影医疗科技股份有限公司 · 国械注准20223061141",
        code: "06971576830336",
        href: "/products/umr-jupiter",
        source_label: "国家药监局 UDID",
      },
      {
        id: "06971576830268",
        kind: "udi",
        title: "磁共振成像系统（uMR 880）",
        subtitle: "上海联影医疗科技股份有限公司 · 国械注准20213060700",
        code: "06971576830268",
        href: "/products/umr-880",
        source_label: "国家药监局 UDID",
      },
      {
        id: "06938964322125",
        kind: "udi",
        title: "超导磁共振成像系统（i_Vision 1.5T）",
        subtitle: "北京万东医疗科技股份有限公司 · 国械注准20223060064",
        code: "06938964322125",
        href: "/products?channel=udi&q=06938964322125",
        source_label: "国家药监局 UDID",
      },
      {
        id: "06970167442248",
        kind: "udi",
        title: "磁共振成像系统（NeuMR Luna）",
        subtitle: "东软医疗系统股份有限公司 · 国械注准20253062737",
        code: "06970167442248",
        href: "/products?channel=udi&q=06970167442248",
        source_label: "国家药监局 UDID",
      },
      {
        id: "04056869039176",
        kind: "udi",
        title: "磁共振成像系统（MAGNETOM Vida）",
        subtitle: "西门子医疗 · 国械注进20193060345",
        code: "04056869039176",
        href: "/products?channel=udi&q=04056869039176",
        source_label: "国家药监局 UDID",
      },
    ];

    const mriGrouped = queryAllPublicGrouped("磁共振", null, null, mriRegHits);

    // 确定性组顺序：products -> registrations -> reports-stats -> trade -> enterprises -> policies -> ip -> swg26
    expect(mriGrouped.allGroups.map((g) => g.param)).toEqual([
      "products",
      "registrations",
      "reports-stats",
      "trade",
      "enterprises",
      "policies",
      "ip",
      "swg26",
    ]);

    // 全页扁平顺序：前 2 位必须是 mdl-umr-jupiter 与 mdl-umr-880
    const flatAllIds = mriGrouped.groups.flatMap((g) => g.items.slice(0, 8).map((i) => i.id));
    expect(flatAllIds[0]).toBe("mdl-umr-jupiter");
    expect(flatAllIds[1]).toBe("mdl-umr-880");

    // /products 仅包含权威型号 + UDI reg_hits + 招采等，不包含 innovation/priority 审评记录
    const mriProducts = mriGrouped.groups.find((g) => g.scope === "/products")?.items ?? [];
    expect(mriProducts[0]?.id).toBe("mdl-umr-jupiter");
    expect(mriProducts[1]?.id).toBe("mdl-umr-880");
    expect(mriProducts.slice(2, 7).map((i) => i.id)).toEqual([
      "reg-hit-06971576830336",
      "reg-hit-06971576830268",
      "reg-hit-06938964322125",
      "reg-hit-06970167442248",
      "reg-hit-04056869039176",
    ]);
    expect(mriProducts.some((i) => i.id === "reg-hit-innov:2022-CQZ2200057")).toBe(false);

    // /regulation/registrations 承接 innovation / priority reg_hits 且置顶于本地注册证兜底行之前
    const mriRegs = mriGrouped.groups.find((g) => g.scope === "/regulation/registrations")?.items ?? [];
    expect(mriRegs.slice(0, 3).map((i) => i.id)).toEqual([
      "reg-hit-innov:2022-CQZ2200057",
      "reg-hit-priority:CQZ2400150",
      "reg-hit-innov:2025-mri-sample-3",
    ]);
    expect(mriGrouped.total).toBe(mriGrouped.allGroups.reduce((sum, g) => sum + g.items.length, 0));

    // 无对应产品型号的创新/优先查询直接落在 /regulation/registrations 第 1 位
    const bciHit: RegSearchHit = {
      id: "innov:2026-CQZ2600324",
      kind: "innovation",
      title: "植入式脑机接口手部运动功能代偿系统",
      subtitle: "博睿康医疗科技（上海）有限公司 · 已获批",
      code: "国械注准20263120537",
      region: "上海",
      stage: "approved",
      href: "/regulation/registrations?tab=innovation&id=innov%3A2026-CQZ2600324",
      source_label: "国家药监局（NMPA）",
    };
    const bciRegs =
      queryAllPublicGrouped("脑机接口", null, null, [bciHit]).groups.find(
        (g) => g.scope === "/regulation/registrations",
      )?.items ?? [];
    expect(bciRegs[0]?.id).toBe("reg-hit-innov:2026-CQZ2600324");

    const priorityRegs =
      queryAllPublicGrouped("CQZ2400150", null, null, [mriRegHits[1]!]).groups.find(
        (g) => g.scope === "/regulation/registrations",
      )?.items ?? [];
    expect(priorityRegs[0]?.id).toBe("reg-hit-priority:CQZ2400150");
  });
});
