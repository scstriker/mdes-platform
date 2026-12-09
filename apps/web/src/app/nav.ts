import {
  IconArchive,
  IconBuildingFactory2,
  IconBuildingHospital,
  IconCertificate,
  IconChartBar,
  IconChartLine,
  IconCpu,
  IconFileDescription,
  IconFileText,
  IconHome,
  IconListDetails,
  IconRulerMeasure,
  IconScale,
  IconSettings,
  IconShieldCheck,
  IconWorld,
  type Icon,
} from "@tabler/icons-react";
import { resolveRegistrationTab } from "@/lib/registrations/tab-resolver";

export const PRODUCT_NAME = "医疗器械产业数据平台";

export type TopNavKey =
  | "overview"
  | "registration"
  | "product"
  | "enterprise"
  | "policy"
  | "ip-standard"
  | "trade"
  | "report-system";

export type TopNavChild = {
  href: string;
  label: string;
  description: string;
  icon: Icon;
};

export type TopNavLinkSlot = {
  key: TopNavKey;
  label: string;
  kind: "link";
  href: string;
  icon: Icon;
  drawerGroupTitle: string;
  drawerLabel?: string;
  drawerDescription?: string;
};

export type TopNavDisclosureSlot = {
  key: TopNavKey;
  label: string;
  kind: "disclosure";
  align: "start" | "end";
  v3Domain: string;
  drawerGroupTitle: string;
  children: readonly TopNavChild[];
};

export type TopNavSlot = TopNavLinkSlot | TopNavDisclosureSlot;

export type MobileDrawerItem = {
  href: string;
  label: string;
  description?: string;
  icon: Icon;
  current?: boolean;
};

export type MobileDrawerGroup = {
  id: string;
  title: string;
  items: MobileDrawerItem[];
};

/**
 * V3.0 八槽顶栏导航定义（严格对齐 ADR-008 与《指标体系 V3.0》一期范围真值表）。
 * 面板内范围提示严格区分「指标一期范围」与「当前页面已有展示功能」：
 * 一期 √（9 项）：01, 02, 03, 05, 12, 13, 24, 28, 38；一期部分（1 项）：23；其余非一期。
 */
export const TOP_NAV_SLOTS: readonly TopNavSlot[] = [
  {
    key: "overview",
    label: "总览",
    kind: "link",
    href: "/",
    icon: IconHome,
    drawerGroupTitle: "门户首页",
    drawerLabel: "产业总览",
    drawerDescription: "跨领域总览与产业动态",
  },
  {
    key: "registration",
    label: "注册准入",
    kind: "link",
    href: "/regulation/registrations",
    icon: IconShieldCheck,
    drawerGroupTitle: "一、审评注册与上市准入",
    drawerLabel: "注册与准入",
    drawerDescription: "01–03 审评注册与证书检索（一期）；04 非一期扩展",
  },
  {
    key: "product",
    label: "产品",
    kind: "disclosure",
    align: "start",
    v3Domain: "二、产品（05–08）",
    drawerGroupTitle: "二、产品",
    children: [
      {
        href: "/products",
        label: "产品型号与 UDI",
        description: "05 真实磁共振 UDI-DI（一期），当前页附型号技术档案与双型号对比展示",
        icon: IconCertificate,
      },
      {
        href: "/markets",
        label: "招采与临床装机",
        description: "07 政府招采成交、08 配置许可（非一期扩展，当前页提供示范记录）",
        icon: IconChartBar,
      },
    ],
  },
  {
    key: "enterprise",
    label: "企业机构",
    kind: "disclosure",
    align: "start",
    v3Domain: "三、企业与机构（09–22）",
    drawerGroupTitle: "三、企业与机构",
    children: [
      {
        href: "/enterprises",
        label: "企业研究档案",
        description: "12 单项冠军、13 上市企业名录（一期），当前页附代表企业年报样例与多企对标",
        icon: IconBuildingFactory2,
      },
      {
        href: "/institutions",
        label: "研发与服务机构",
        description: "19–22 创新平台、临床医学中心与检验机构（非一期扩展）",
        icon: IconBuildingHospital,
      },
    ],
  },
  {
    key: "policy",
    label: "政策监管",
    kind: "disclosure",
    align: "start",
    v3Domain: "四、政策与监管（23–32）",
    drawerGroupTitle: "四、政策与监管",
    children: [
      {
        href: "/policies",
        label: "产业政策条款",
        description: "23 国家及地方产业政策条款（一期部分）",
        icon: IconScale,
      },
      {
        href: "/regulation/registrations?tab=guideline",
        label: "注册审查指导原则",
        description: "24 国家药监局现行注册审查指导原则（一期）",
        icon: IconFileText,
      },
      {
        href: "/sources",
        label: "官方年报与来源",
        description: "28 官方注册年报、运行报告及原件溯源（一期）",
        icon: IconArchive,
      },
    ],
  },
  {
    key: "ip-standard",
    label: "知产标准",
    kind: "disclosure",
    align: "end",
    v3Domain: "五、知识产权与标准（35–37）",
    drawerGroupTitle: "五、知识产权与标准",
    children: [
      {
        href: "/standards",
        label: "国家与行业标准",
        description: "37 医疗器械国家标准与行业标准（非一期扩展，含废止别名纠偏）",
        icon: IconRulerMeasure,
      },
      {
        href: "/technologies",
        label: "技术路线与前沿文献",
        description: "35–36 专利、临床文献与核心技术路线（非一期扩展）",
        icon: IconCpu,
      },
    ],
  },
  {
    key: "trade",
    label: "进出口贸易",
    kind: "link",
    href: "/trade",
    icon: IconWorld,
    drawerGroupTitle: "六、进出口贸易",
    drawerLabel: "进出口贸易",
    drawerDescription: "38 中国海关实采月度对账发布（一期核心）",
  },
  {
    key: "report-system",
    label: "报告与口径",
    kind: "disclosure",
    align: "end",
    v3Domain: "跨领域产出与口径底座",
    drawerGroupTitle: "报告与口径",
    children: [
      {
        href: "/statistics",
        label: "ITEI 研判 · 成果库",
        description: "DIKW 信息层：由指标簇自动生成的简报、图表、图鉴、规格与企业名录",
        icon: IconChartLine,
      },
      {
        href: "/reports",
        label: "权威发布 · 深度报告",
        description: "DIKW 知识层：产业链、技术原理与政策专题深度研究报告",
        icon: IconFileDescription,
      },
      {
        href: "/system",
        label: "V3.0 指标与口径",
        description: "DIKW 数据层：33 项三级指标释义、采数来源与一期边界",
        icon: IconListDetails,
      },
    ],
  },
];

export const PLATFORM_ADMIN_DRAWER_ITEM: Omit<MobileDrawerItem, "current"> = {
  href: "/admin",
  label: "数据管理",
  description: "数据导入、工程指标库与观测值核查",
  icon: IconSettings,
};

function normalizePath(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

function matchRoutePrefix(normalizedPath: string, prefix: string): boolean {
  return normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`);
}

/**
 * 计算当前 URL 对应的顶栏高亮槽位（query 感知互斥）。
 * `/search`、`/__design`、`/admin*` 及未匹配 404 返回 `null`。
 */
export function resolveActiveNavKey(pathname: string, search = ""): TopNavKey | null {
  const normalized = normalizePath(pathname);
  if (normalized === "/") return "overview";
  if (matchRoutePrefix(normalized, "/regulation/registrations")) {
    return resolveRegistrationTab(search) === "guideline" ? "policy" : "registration";
  }
  if (matchRoutePrefix(normalized, "/regulation/certificates")) {
    return "registration";
  }
  if (matchRoutePrefix(normalized, "/products") || matchRoutePrefix(normalized, "/markets")) {
    return "product";
  }
  if (matchRoutePrefix(normalized, "/enterprises") || matchRoutePrefix(normalized, "/institutions")) {
    return "enterprise";
  }
  if (matchRoutePrefix(normalized, "/policies") || matchRoutePrefix(normalized, "/sources")) {
    return "policy";
  }
  if (matchRoutePrefix(normalized, "/standards") || matchRoutePrefix(normalized, "/technologies")) {
    return "ip-standard";
  }
  if (matchRoutePrefix(normalized, "/trade")) {
    return "trade";
  }
  if (
    matchRoutePrefix(normalized, "/reports") ||
    matchRoutePrefix(normalized, "/statistics") ||
    matchRoutePrefix(normalized, "/system")
  ) {
    return "report-system";
  }
  return null;
}

/**
 * 判断单个目的地链接是否为当前页（精确区分注册准入与指导原则 query）。
 */
export function isNavDestinationCurrent(href: string, pathname: string, search = ""): boolean {
  if (href.startsWith("#")) return false;
  const normalizedPath = normalizePath(pathname);
  const qIdx = href.indexOf("?");
  const targetPath = normalizePath(qIdx >= 0 ? href.slice(0, qIdx) : href);
  const targetSearch = qIdx >= 0 ? href.slice(qIdx) : "";

  if (targetPath === "/regulation/registrations") {
    if (!matchRoutePrefix(normalizedPath, "/regulation/registrations")) return false;
    const activeTab = resolveRegistrationTab(search);
    if (targetSearch) {
      return activeTab === resolveRegistrationTab(targetSearch);
    }
    return activeTab !== "guideline";
  }

  if (targetPath === "/") return normalizedPath === "/";
  return matchRoutePrefix(normalizedPath, targetPath);
}

/**
 * 构建 `<1024 px` 菜单抽屉分组（完整覆盖全部 14 公开路由 + 指导原则视图，并显式承接 `/statistics`、`/system` 与 `/admin`）。
 */
export function buildMobileDrawerGroups(pathname: string, search = ""): MobileDrawerGroup[] {
  const groups: MobileDrawerGroup[] = TOP_NAV_SLOTS.map((slot) => {
    if (slot.kind === "link") {
      return {
        id: slot.key,
        title: slot.drawerGroupTitle,
        items: [
          {
            href: slot.href,
            label: slot.drawerLabel ?? slot.label,
            description: slot.drawerDescription,
            icon: slot.icon,
            current: isNavDestinationCurrent(slot.href, pathname, search),
          },
        ],
      };
    }

    return {
      id: slot.key,
      title: slot.drawerGroupTitle,
      items: slot.children.map((child) => ({
        href: child.href,
        label: child.label,
        description: child.description,
        icon: child.icon,
        current: isNavDestinationCurrent(child.href, pathname, search),
      })),
    };
  });

  groups.push({
    id: "platform-admin",
    title: "平台入口",
    items: [
      {
        ...PLATFORM_ADMIN_DRAWER_ITEM,
        current: isNavDestinationCurrent(PLATFORM_ADMIN_DRAWER_ITEM.href, pathname, search),
      },
    ],
  });

  return groups;
}

export function isCurrent(href: string, pathname: string): boolean {
  return isNavDestinationCurrent(href, pathname);
}
