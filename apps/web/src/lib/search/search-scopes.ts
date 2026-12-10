export type PublicSearchScope =
  | "/search"
  | "/regulation/registrations"
  | "/products"
  | "/enterprises"
  | "/policies"
  | "/standards"
  | "/trade"
  | "/statistics"
  | "/reports"
  | "/system"
  | "/papers"
  | "/patents"
  | "/swg26";

export type PublicScopeParam =
  | "all"
  | "reports-stats"
  | "registrations"
  | "products"
  | "enterprises"
  | "policies"
  | "ip"
  | "trade"
  | "swg26";

export type AdminSearchScope =
  | "/admin"
  | "/admin/import"
  | "/admin/batches"
  | "/admin/indicators"
  | "/admin/observations";

export type ScopeMeta<S extends string = string> = {
  scope: S;
  label: string;
  shortLabel: string;
  placeholder: string;
  hotQueries: readonly { label: string; query: string; href?: string }[];
};

export type SearchDetailField = {
  label: string;
  value: string;
};

export type SearchSuggestionItem = {
  id: string;
  scope: PublicSearchScope | AdminSearchScope;
  scopeLabel: string;
  badge: string;
  title: string;
  subtitle: string;
  href: string;
  keywords: string;
  /** 供搜索结果页内联展开展示结构化档案字段 */
  fields?: readonly SearchDetailField[];
  /** 指向实体详情页、单项统计页或资料查询页的直达链接 */
  subpageHref?: string;
  /** 可选：命中废止或误写别名时的提示 */
  aliasNote?: string;
};

export const PUBLIC_SEARCH_PLACEHOLDER = "输入名称、主题或编号";

export const PUBLIC_SCOPES: readonly ScopeMeta<PublicSearchScope>[] = [
  {
    scope: "/search",
    label: "全站搜索",
    shortLabel: "全站搜索",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "uMR Jupiter", query: "uMR Jupiter" },
      { label: "SWG26", query: "SWG26" },
      { label: "国械注准20223061141", query: "国械注准20223061141" },
      { label: "YY 9706.233-2021", query: "YY 9706.233-2021" },
      { label: "90181310", query: "90181310" },
      { label: "联影医疗", query: "联影医疗" },
    ],
  },
  {
    scope: "/reports",
    label: "报告与统计",
    shortLabel: "报告与统计",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "高端医学影像专题报告", query: "高端医学影像装备运行监测" },
      { label: "联影医疗研发投入", query: "联影医疗研发投入" },
      { label: "磁共振整机与零件进口", query: "90181310" },
    ],
  },
  {
    scope: "/regulation/registrations",
    label: "注册准入",
    shortLabel: "注册准入",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "国械注准20223061141", query: "国械注准20223061141" },
      { label: "CQZ2400150", query: "CQZ2400150" },
      { label: "脑机接口", query: "脑机接口" },
      { label: "磁共振审查指导原则", query: "磁共振成像系统注册审查指导原则" },
    ],
  },
  {
    scope: "/products",
    label: "产品与采购",
    shortLabel: "产品与采购",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "uMR Jupiter", query: "uMR Jupiter" },
      { label: "uMR 880", query: "uMR 880" },
      { label: "06971576830336", query: "06971576830336" },
      { label: "图迈 MT-1000", query: "MT-1000" },
    ],
  },
  {
    scope: "/enterprises",
    label: "企业与机构",
    shortLabel: "企业与机构",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "联影医疗", query: "联影医疗" },
      { label: "迈瑞医疗", query: "迈瑞医疗" },
      { label: "北京协和医院", query: "协和医院" },
    ],
  },
  {
    scope: "/policies",
    label: "政策监管",
    shortLabel: "政策监管",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "国发〔2024〕7号", query: "国发〔2024〕7号" },
      { label: "2025 注册工作报告", query: "2025 年度医疗器械注册工作报告" },
    ],
  },
  {
    scope: "/standards",
    label: "知识产权",
    shortLabel: "知识产权",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "YY 9706.233-2021", query: "YY 9706.233-2021" },
      { label: "GB 9706.1-2020", query: "GB 9706.1-2020" },
    ],
  },
  {
    scope: "/trade",
    label: "进出口贸易",
    shortLabel: "进出口贸易",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "CT 球管 9022.3000", query: "9022.3000" },
      { label: "磁共振 9018.1310", query: "9018.1310" },
      { label: "德国", query: "德国" },
    ],
  },
  {
    scope: "/swg26",
    label: "SWG26 工作组",
    shortLabel: "SWG26 工作组",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "全国医疗装备产业与应用标准化工作组", query: "SWG26" },
      { label: "20243439-T-469", query: "20243439-T-469" },
    ],
  },
  {
    scope: "/statistics",
    label: "统计成果库",
    shortLabel: "统计成果库",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "联影医疗研发投入", query: "联影医疗研发投入" },
      { label: "磁共振整机与零件进口", query: "90181310" },
      { label: "三通道注册审批", query: "三通道" },
      { label: "标杆企业名录", query: "企业名录" },
    ],
  },
  {
    scope: "/system",
    label: "指标与统计口径",
    shortLabel: "指标与统计口径",
    placeholder: PUBLIC_SEARCH_PLACEHOLDER,
    hotQueries: [
      { label: "01 注册与备案明细", query: "注册与备案" },
      { label: "35 企业专利清单", query: "专利" },
      { label: "36 研究论文", query: "论文" },
      { label: "37 国家与行业标准", query: "国家与行业标准" },
      { label: "38 进出口贸易", query: "进出口贸易" },
    ],
  },
];

export const VISIBLE_PUBLIC_SCOPE_KEYS: readonly PublicSearchScope[] = PUBLIC_SCOPES.map(
  (s) => s.scope,
);

export const VISIBLE_PUBLIC_SCOPES: readonly ScopeMeta<PublicSearchScope>[] = PUBLIC_SCOPES;

export const ADMIN_SCOPES: readonly ScopeMeta<AdminSearchScope>[] = [
  {
    scope: "/admin",
    label: "入库台账概况",
    shortLabel: "入库概况",
    placeholder: "在本栏检索入库指标序号、名称、导入通道或更新状态…",
    hotQueries: [
      { label: "待更新指标", query: "待更新" },
      { label: "01 注册与备案", query: "注册与备案" },
      { label: "38 进出口贸易", query: "进出口" },
      { label: "原件 + 解析 JSON", query: "JSON" },
    ],
  },
  {
    scope: "/admin/import",
    label: "新建导入通道",
    shortLabel: "新建导入",
    placeholder: "在本栏检索待导入指标序号、名称或通道（表格 / 文件+解析）…",
    hotQueries: [
      { label: "38 进出口贸易", query: "38" },
      { label: "01 注册明细", query: "01" },
      { label: "表格导入", query: "表格" },
      { label: "文件 + 解析", query: "解析" },
    ],
  },
  {
    scope: "/admin/batches",
    label: "导入批次记录",
    shortLabel: "导入记录",
    placeholder: "在本栏检索导入源文件名、状态或批次记录…",
    hotQueries: [
      { label: "trd_sample.csv", query: "trd" },
      { label: "已完成批次", query: "已完成" },
    ],
  },
  {
    scope: "/admin/indicators",
    label: "工程指标库(99项)",
    shortLabel: "工程指标库",
    placeholder: "在本栏检索 V12 工程指标编码（如 TRD-001）、名称或所属簇…",
    hotQueries: [
      { label: "TRD-001", query: "TRD-001" },
      { label: "REG-", query: "REG-" },
      { label: "进口", query: "进口" },
      { label: "单项冠军", query: "单项冠军" },
    ],
  },
  {
    scope: "/admin/observations",
    label: "原始观测值核查",
    shortLabel: "观测值核查",
    placeholder: "在本栏按工程指标编码（如 TRD-001）、地域或关键词检索全库观测值…",
    hotQueries: [
      { label: "TRD-001 进口金额", query: "TRD-001" },
      { label: "TRD-002 出口金额", query: "TRD-002" },
      { label: "TRD-005 贸易伙伴", query: "TRD-005" },
    ],
  },
];

const SCOPE_TO_PARAM: Record<PublicSearchScope, PublicScopeParam> = {
  "/search": "all",
  "/reports": "reports-stats",
  "/statistics": "reports-stats",
  "/system": "reports-stats",
  "/regulation/registrations": "registrations",
  "/products": "products",
  "/enterprises": "enterprises",
  "/policies": "policies",
  "/standards": "ip",
  "/papers": "ip",
  "/patents": "ip",
  "/trade": "trade",
  "/swg26": "swg26",
};

const PARAM_TO_SCOPE: Record<string, PublicSearchScope> = {
  all: "/search",
  "reports-stats": "/reports",
  statistics: "/reports",
  reports: "/reports",
  system: "/reports",
  registrations: "/regulation/registrations",
  products: "/products",
  markets: "/products",
  enterprises: "/enterprises",
  policies: "/policies",
  ip: "/standards",
  standards: "/standards",
  papers: "/standards",
  patents: "/standards",
  trade: "/trade",
  swg26: "/swg26",
  "/search": "/search",
  "/reports": "/reports",
  "/statistics": "/reports",
  "/system": "/reports",
  "/regulation/registrations": "/regulation/registrations",
  "/products": "/products",
  "/markets": "/products",
  "/enterprises": "/enterprises",
  "/policies": "/policies",
  "/standards": "/standards",
  "/papers": "/standards",
  "/patents": "/standards",
  "/trade": "/trade",
  "/swg26": "/swg26",
};

const RAW_TO_SCOPE_PARAM: Record<string, PublicScopeParam> = {
  all: "all",
  "reports-stats": "reports-stats",
  statistics: "reports-stats",
  reports: "reports-stats",
  system: "reports-stats",
  registrations: "registrations",
  products: "products",
  markets: "products",
  enterprises: "enterprises",
  policies: "policies",
  ip: "ip",
  standards: "ip",
  papers: "ip",
  patents: "ip",
  trade: "trade",
  swg26: "swg26",
  "/search": "all",
  "/reports": "reports-stats",
  "/statistics": "reports-stats",
  "/system": "reports-stats",
  "/regulation/registrations": "registrations",
  "/products": "products",
  "/markets": "products",
  "/enterprises": "enterprises",
  "/policies": "policies",
  "/standards": "ip",
  "/papers": "ip",
  "/patents": "ip",
  "/trade": "trade",
  "/swg26": "swg26",
};

export function scopeToParam(scope: PublicSearchScope): PublicScopeParam {
  return SCOPE_TO_PARAM[scope] ?? "all";
}

export function parseScopeParam(raw: string | null | undefined): PublicScopeParam {
  if (!raw) return "all";
  const normalized = raw.trim().toLowerCase();
  return RAW_TO_SCOPE_PARAM[normalized] ?? "all";
}

export function paramToPublicScope(raw: string | null | undefined): PublicSearchScope {
  if (!raw) return "/search";
  const normalized = raw.trim().toLowerCase();
  return PARAM_TO_SCOPE[normalized] ?? "/search";
}

/**
 * 统一构造独立搜索结果页 URL（/search?q=...&scope=...&item=...），
 * 保留已有关键词、分类和条目深链参数。
 */
export function buildPublicSearchUrl(opts: {
  q?: string;
  scope?: PublicSearchScope | PublicScopeParam;
  item?: string;
}): string {
  const params = new URLSearchParams();
  const cleanQ = opts.q?.trim() ?? "";
  if (cleanQ) params.set("q", cleanQ);

  if (opts.scope) {
    const paramVal = opts.scope.startsWith("/")
      ? scopeToParam(paramToPublicScope(opts.scope))
      : parseScopeParam(opts.scope);
    if (paramVal && paramVal !== "all") {
      params.set("scope", paramVal);
    }
  }

  if (opts.item) {
    params.set("item", opts.item);
  }

  const qs = params.toString();
  return qs ? `/search?${qs}` : "/search";
}

/**
 * 前台顶部全局搜索默认面向「全站搜索（/search）」；
 * 仅当处于 /search 且 URL 显式带有 ?scope=... 时回显所选业务栏目。
 */
export function resolveDefaultPublicScope(
  pathname: string,
  searchScopeParam?: string | null,
): PublicSearchScope {
  if (pathname === "/search" && searchScopeParam) {
    return paramToPublicScope(searchScopeParam);
  }
  return "/search";
}

export function resolveDefaultAdminScope(pathname: string): AdminSearchScope {
  if (pathname.startsWith("/admin/import")) return "/admin/import";
  if (pathname.startsWith("/admin/batches")) return "/admin/batches";
  if (pathname.startsWith("/admin/indicators")) return "/admin/indicators";
  if (pathname.startsWith("/admin/observations")) return "/admin/observations";
  return "/admin";
}
