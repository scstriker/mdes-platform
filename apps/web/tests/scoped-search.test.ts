import { describe, expect, it } from "vitest";
import type { ImportBatch, IndicatorListItem, RegSearchHit } from "@mdes/shared";
import {
  buildPublicSearchUrl,
  mapObservationHitToSuggestion,
  PUBLIC_SCOPES,
  queryAdminSuggestions,
  queryAllPublicGrouped,
  queryPublicSuggestions,
  resolveDefaultAdminScope,
  resolveDefaultPublicScope,
  VISIBLE_PUBLIC_SCOPES,
} from "../src/lib/search/search-index";

describe("全站搜索结果页路由契约与后台范围索引", () => {
  it("前台顶部全局搜索栏始终默认进入独立搜索结果页 /search，后台默认锁定当前模块", () => {
    expect(resolveDefaultPublicScope("/")).toBe("/search");
    expect(resolveDefaultPublicScope("/search")).toBe("/search");
    expect(resolveDefaultPublicScope("/products")).toBe("/search");
    expect(resolveDefaultPublicScope("/enterprises")).toBe("/search");
    expect(resolveDefaultPublicScope("/trade")).toBe("/search");
    expect(resolveDefaultPublicScope("/reports")).toBe("/search");
    expect(resolveDefaultPublicScope("/system")).toBe("/search");
    expect(resolveDefaultPublicScope("/search", "products")).toBe("/products");
    expect(resolveDefaultPublicScope("/search", "trade")).toBe("/trade");

    expect(buildPublicSearchUrl({ q: "磁共振" })).toBe("/search?q=%E7%A3%81%E5%85%B1%E6%8C%AF");
    expect(buildPublicSearchUrl({ q: "磁共振", scope: "/products" })).toBe(
      "/search?q=%E7%A3%81%E5%85%B1%E6%8C%AF&scope=products",
    );

    expect(resolveDefaultAdminScope("/admin")).toBe("/admin");
    expect(resolveDefaultAdminScope("/admin/import")).toBe("/admin/import");
    expect(resolveDefaultAdminScope("/admin/batches")).toBe("/admin/batches");
    expect(resolveDefaultAdminScope("/admin/indicators")).toBe("/admin/indicators");
    expect(resolveDefaultAdminScope("/admin/indicators/TRD-001")).toBe("/admin/indicators");
    expect(resolveDefaultAdminScope("/admin/observations")).toBe("/admin/observations");
  });

  it("VISIBLE_PUBLIC_SCOPES 仅开放「全站搜索」与「进出口贸易」，PUBLIC_SCOPES 保留完整 8 域元数据", () => {
    expect(PUBLIC_SCOPES).toHaveLength(8);
    expect(PUBLIC_SCOPES[0]?.scope).toBe("/search");
    expect(PUBLIC_SCOPES[0]?.label).toBe("全站搜索");
    expect(VISIBLE_PUBLIC_SCOPES.map((s) => [s.scope, s.label])).toEqual([
      ["/search", "全站搜索"],
      ["/trade", "进出口贸易"],
    ]);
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

  it("全站跨库分组检索按五大业务域聚合结果，支持非连续多词项匹配", () => {
    const grouped = queryAllPublicGrouped("手术");
    expect(grouped.total).toBeGreaterThan(2);
    const scopes = grouped.groups.map((g) => g.scope);
    expect(scopes).toContain("/products");
    expect(scopes).toContain("/reports");

    const multiTokenTrade = queryAllPublicGrouped("CT 9022.3000");
    const tradeGroup = multiTokenTrade.groups.find((g) => g.scope === "/trade");
    expect(tradeGroup?.items.length).toBeGreaterThan(0);
    expect(tradeGroup?.items[0]?.href).toContain("/search?");
    expect(tradeGroup?.items[0]?.subpageHref).toContain("/trade?tab=hs");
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

    // 在「导入记录」（/admin/batches）范围搜工程编码 TRD-001：本栏应为 0，跨后台组命中工程指标与观测值核查
    const onBatchesSearchCode = queryAdminSuggestions("TRD-001", "/admin/batches", {
      indicators: mockInds,
      batches: mockBatches,
    });
    expect(onBatchesSearchCode.scopedMatches).toHaveLength(0);
    expect(onBatchesSearchCode.crossMatches.length).toBeGreaterThan(0);
    expect(onBatchesSearchCode.crossMatches.every((m) => m.scope !== "/admin/batches")).toBe(true);

    // 在「导入记录」（/admin/batches）范围搜真实批次文件名：本栏直接命中该批次记录
    const onBatchesSearchFile = queryAdminSuggestions("trd_sample_q3", "/admin/batches", {
      indicators: mockInds,
      batches: mockBatches,
    });
    expect(onBatchesSearchFile.scopedMatches).toHaveLength(1);
    expect(onBatchesSearchFile.scopedMatches[0]?.scope).toBe("/admin/batches");
    expect(onBatchesSearchFile.scopedMatches[0]?.title).toContain("trd_sample_q3.csv");
  });

  it("动态入库观测值可映射为全站搜索建议项", () => {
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
    expect(item.href).toContain("/search?");
    expect(item.subpageHref).toBe("/system/38");
  });

  it("V2 一等公民统计成果与目录实体支持全站检索直达对应独立详情/查询页", () => {
    // 1. 产品型号 uMR Jupiter -> /products/umr-jupiter
    const modelRes = queryAllPublicGrouped("uMR Jupiter");
    const prodItems = modelRes.groups.find((g) => g.scope === "/products")?.items ?? [];
    expect(prodItems.some((i) => i.subpageHref === "/products/umr-jupiter")).toBe(true);

    // 2. 注册证 国械注准20223061141 -> /regulation/registrations?q=...
    const certRes = queryAllPublicGrouped("国械注准20223061141");
    const certItems = certRes.groups.find((g) => g.scope === "/products")?.items ?? [];
    expect(certItems.some((i) => i.subpageHref?.startsWith("/regulation/registrations?q="))).toBe(true);

    // 3. 检验机构 湖北省医疗器械质量监督检验研究院 -> /institutions?q=...
    const instRes = queryAllPublicGrouped("湖北省医疗器械质量监督检验研究院");
    const instItems = instRes.groups.find((g) => g.scope === "/enterprises")?.items ?? [];
    expect(instItems.some((i) => i.subpageHref?.startsWith("/institutions?q="))).toBe(true);

    // 4. 技术标准 YY 9706.233-2021 / 磁共振 标准 / 误写别名 GB 9706.233-2020 -> /standards?q=YY%209706.233-2021
    for (const stdQuery of ["YY 9706.233-2021", "磁共振 标准", "GB 9706.233-2020"]) {
      const stdRes = queryAllPublicGrouped(stdQuery);
      const repItems = stdRes.groups.find((g) => g.scope === "/reports")?.items ?? [];
      expect(repItems.some((i) => i.subpageHref === "/standards?q=YY%209706.233-2021")).toBe(true);
    }

    // 5. 官方来源 rep-ann-28 -> /sources?id=rep-ann-28
    const srcRes = queryAllPublicGrouped("rep-ann-28");
    const srcItems = srcRes.groups.find((g) => g.scope === "/reports")?.items ?? [];
    expect(srcItems.some((i) => i.id === "rep-ann-28" && i.subpageHref === "/sources?id=rep-ann-28")).toBe(true);

    // 6. 标准统计成果 -> /statistics/:id
    const statRes = queryAllPublicGrouped("联影医疗研发投入");
    const statItems = statRes.groups.find((g) => g.scope === "/statistics")?.items ?? [];
    expect(statItems.some((i) => i.subpageHref === "/statistics/STAT-ENT-UIH-RD-RATIO")).toBe(true);
  });

  it("queryAllPublicGrouped 在合并服务端 reg_hits 时保持权威产品型号置顶，紧随其后展示 reg_hits 再展示静态注册兜底行", () => {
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

    // 1) 搜索「磁共振」合并 8 条 reg_hits 后：权威产品型号 uMR Jupiter & uMR 880 保持前 2 位（留在全部结果前 8 条内），
    //    随后第 3..8 位紧接展示 reg_hits，静态注册兜底行排在 reg_hits 之后
    const mriGrouped = queryAllPublicGrouped("磁共振", null, null, mriRegHits);
    const mriProducts = mriGrouped.groups.find((g) => g.scope === "/products")?.items ?? [];
    expect(mriProducts[0]?.id).toBe("mdl-umr-jupiter");
    expect(mriProducts[0]?.title).toContain("磁共振成像系统 · uMR Jupiter");
    expect(mriProducts[1]?.id).toBe("mdl-umr-880");
    expect(mriProducts[1]?.title).toContain("磁共振成像系统 · uMR 880");
    expect(mriProducts.slice(0, 8).some((i) => i.title.includes("磁共振成像系统 · uMR Jupiter"))).toBe(true);
    expect(mriProducts.slice(2, 8).every((i) => i.id.startsWith("reg-hit-"))).toBe(true);

    const lastRegIdx = mriProducts.reduce((acc, item, idx) => (item.id.startsWith("reg-hit-") ? idx : acc), -1);
    const firstStaticFallbackIdx = mriProducts.findIndex(
      (item) => item.scopeLabel !== "产品型号" && !item.id.startsWith("reg-hit-"),
    );
    expect(lastRegIdx).toBe(9);
    if (firstStaticFallbackIdx !== -1) {
      expect(firstStaticFallbackIdx).toBeGreaterThan(lastRegIdx);
    }
    expect(mriGrouped.total).toBe(mriGrouped.allGroups.reduce((sum, g) => sum + g.items.length, 0));

    // 2) 搜索「uMR Jupiter」与精确 UDI「06971576830336」：权威型号置顶且 reg_hits 紧随其后（均在前 8 条内）
    const jupiterGrouped = queryAllPublicGrouped("uMR Jupiter", null, null, [mriRegHits[0]!, mriRegHits[3]!]);
    const jupiterProducts = jupiterGrouped.groups.find((g) => g.scope === "/products")?.items ?? [];
    const jupiterModelCount = jupiterProducts.filter((i) => i.scopeLabel === "产品型号").length;
    expect(jupiterModelCount).toBeGreaterThanOrEqual(1);
    expect(jupiterProducts[0]?.id).toBe("mdl-umr-jupiter");
    expect(jupiterProducts.slice(jupiterModelCount, jupiterModelCount + 2).map((i) => i.id)).toEqual([
      "reg-hit-innov:2022-CQZ2200057",
      "reg-hit-06971576830336",
    ]);
    expect(jupiterProducts.slice(0, 8).map((i) => i.id)).toEqual(
      expect.arrayContaining(["mdl-umr-jupiter", "reg-hit-innov:2022-CQZ2200057", "reg-hit-06971576830336"]),
    );

    const udiGrouped = queryAllPublicGrouped("06971576830336", null, null, [mriRegHits[3]!]);
    const udiProducts = udiGrouped.groups.find((g) => g.scope === "/products")?.items ?? [];
    expect(udiProducts.slice(0, 2).map((i) => i.id)).toEqual(["mdl-umr-jupiter", "reg-hit-06971576830336"]);

    // 3) 无对应产品型号的查询（如「脑机接口」「CQZ2400150」）：reg_hits 直接排在第 1 位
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
    const bciProducts =
      queryAllPublicGrouped("脑机接口", null, null, [bciHit]).groups.find((g) => g.scope === "/products")?.items ?? [];
    expect(bciProducts[0]?.id).toBe("reg-hit-innov:2026-CQZ2600324");

    const priorityProducts =
      queryAllPublicGrouped("CQZ2400150", null, null, [mriRegHits[1]!]).groups.find((g) => g.scope === "/products")
        ?.items ?? [];
    expect(priorityProducts[0]?.id).toBe("reg-hit-priority:CQZ2400150");
  });
});
