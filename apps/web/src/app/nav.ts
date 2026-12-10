import {
  IconArchive,
  IconBook2,
  IconBuildingFactory2,
  IconBuildingHospital,
  IconCertificate,
  IconChartBar,
  IconChartLine,
  IconFileCertificate,
  IconFileDescription,
  IconFileText,
  IconHome,
  IconListDetails,
  IconRulerMeasure,
  IconScale,
  IconSettings,
  IconShieldCheck,
  IconUsersGroup,
  IconWorld,
  type Icon,
} from "@tabler/icons-react";
import { resolveRegistrationTab } from "@/lib/registrations/tab-resolver";

export const PRODUCT_NAME = "医疗器械产业数据平台";

export type TopNavKey =
  | "overview"
  | "reports-stats"
  | "registration"
  | "product"
  | "enterprise"
  | "policy"
  | "ip"
  | "trade"
  | "swg26";

export type TopNavChild = {
  href: string;
  label: string;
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
};

export type TopNavDisclosureSlot = {
  key: TopNavKey;
  label: string;
  kind: "disclosure";
  align: "start" | "end";
  drawerGroupTitle: string;
  children: readonly TopNavChild[];
};

export type TopNavSlot = TopNavLinkSlot | TopNavDisclosureSlot;

export type MobileDrawerItem = {
  href: string;
  label: string;
  icon?: Icon;
  current?: boolean;
};

export type MobileDrawerGroup = {
  id: string;
  title: string;
  items: MobileDrawerItem[];
};

/**
 * 全站公共页九槽两级导航定义（阶段 5 统一修订版）：
 * - 一级按「总览、报告与统计、注册准入、产品与采购、企业与机构、政策监管、知识产权、进出口贸易、SWG26 工作组」排列；
 * - 顶部菜单最多展示两级，展开项仅列纯中文资料或页面名称（指标编号、建设阶段与覆盖范围归入页内说明）。
 */
export const TOP_NAV_SLOTS: readonly TopNavSlot[] = [
  {
    key: "overview",
    label: "总览",
    kind: "link",
    href: "/",
    icon: IconHome,
    drawerGroupTitle: "总览",
    drawerLabel: "总览",
  },
  {
    key: "reports-stats",
    label: "报告与统计",
    kind: "disclosure",
    align: "start",
    drawerGroupTitle: "报告与统计",
    children: [
      {
        href: "/reports",
        label: "研究报告",
        icon: IconFileDescription,
      },
      {
        href: "/statistics",
        label: "统计成果库",
        icon: IconChartLine,
      },
      {
        href: "/system",
        label: "指标与统计口径",
        icon: IconListDetails,
      },
    ],
  },
  {
    key: "registration",
    label: "注册准入",
    kind: "disclosure",
    align: "start",
    drawerGroupTitle: "注册准入",
    children: [
      {
        href: "/regulation/registrations",
        label: "注册与审批查询",
        icon: IconShieldCheck,
      },
      {
        href: "/regulation/registrations?tab=guideline",
        label: "注册审查指导原则",
        icon: IconFileText,
      },
    ],
  },
  {
    key: "product",
    label: "产品与采购",
    kind: "disclosure",
    align: "start",
    drawerGroupTitle: "产品与采购",
    children: [
      {
        href: "/products",
        label: "产品型号与唯一标识",
        icon: IconCertificate,
      },
      {
        href: "/markets",
        label: "采购成交与临床启用",
        icon: IconChartBar,
      },
    ],
  },
  {
    key: "enterprise",
    label: "企业与机构",
    kind: "disclosure",
    align: "start",
    drawerGroupTitle: "企业与机构",
    children: [
      {
        href: "/enterprises",
        label: "企业档案",
        icon: IconBuildingFactory2,
      },
      {
        href: "/institutions",
        label: "研发与服务机构",
        icon: IconBuildingHospital,
      },
    ],
  },
  {
    key: "policy",
    label: "政策监管",
    kind: "disclosure",
    align: "end",
    drawerGroupTitle: "政策监管",
    children: [
      {
        href: "/policies",
        label: "产业政策",
        icon: IconScale,
      },
      {
        href: "/sources",
        label: "监管年报与官方文件",
        icon: IconArchive,
      },
    ],
  },
  {
    key: "ip",
    label: "知识产权",
    kind: "disclosure",
    align: "end",
    drawerGroupTitle: "知识产权",
    children: [
      {
        href: "/papers",
        label: "论文",
        icon: IconBook2,
      },
      {
        href: "/patents",
        label: "专利",
        icon: IconFileCertificate,
      },
      {
        href: "/standards",
        label: "标准",
        icon: IconRulerMeasure,
      },
    ],
  },
  {
    key: "trade",
    label: "进出口贸易",
    kind: "link",
    href: "/trade",
    icon: IconWorld,
    drawerGroupTitle: "进出口贸易",
    drawerLabel: "进出口贸易",
  },
  {
    key: "swg26",
    label: "SWG26 工作组",
    kind: "link",
    href: "/swg26",
    icon: IconUsersGroup,
    drawerGroupTitle: "SWG26 工作组",
    drawerLabel: "SWG26 工作组",
  },
];

export const PLATFORM_ADMIN_DRAWER_ITEM: Omit<MobileDrawerItem, "current"> = {
  href: "/admin",
  label: "数据管理",
  icon: IconSettings,
};

function normalizePath(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
}

function matchRoutePrefix(normalizedPath: string, prefix: string): boolean {
  return normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`);
}

/**
 * 计算当前 URL 对应的顶栏高亮槽位（九槽互斥）。
 * `/search`、`/__design`、`/admin*` 及未匹配 404 返回 `null`。
 */
export function resolveActiveNavKey(pathname: string, _search = ""): TopNavKey | null {
  const normalized = normalizePath(pathname);
  if (normalized === "/") return "overview";
  if (
    matchRoutePrefix(normalized, "/reports") ||
    matchRoutePrefix(normalized, "/statistics") ||
    matchRoutePrefix(normalized, "/system")
  ) {
    return "reports-stats";
  }
  if (
    matchRoutePrefix(normalized, "/regulation/registrations") ||
    matchRoutePrefix(normalized, "/regulation/certificates") ||
    matchRoutePrefix(normalized, "/policies/guidelines")
  ) {
    return "registration";
  }
  if (
    matchRoutePrefix(normalized, "/products") ||
    matchRoutePrefix(normalized, "/markets") ||
    matchRoutePrefix(normalized, "/technologies")
  ) {
    return "product";
  }
  if (matchRoutePrefix(normalized, "/enterprises") || matchRoutePrefix(normalized, "/institutions")) {
    return "enterprise";
  }
  if (matchRoutePrefix(normalized, "/policies") || matchRoutePrefix(normalized, "/sources")) {
    return "policy";
  }
  if (
    matchRoutePrefix(normalized, "/papers") ||
    matchRoutePrefix(normalized, "/patents") ||
    matchRoutePrefix(normalized, "/standards")
  ) {
    return "ip";
  }
  if (matchRoutePrefix(normalized, "/trade")) {
    return "trade";
  }
  if (matchRoutePrefix(normalized, "/swg26")) {
    return "swg26";
  }
  return null;
}

/**
 * 判断单个目的地链接是否为当前页（精确区分注册与审批查询、注册审查指导原则及独立兼容路径）。
 */
export function isNavDestinationCurrent(href: string, pathname: string, search = ""): boolean {
  if (href.startsWith("#")) return false;
  const normalizedPath = normalizePath(pathname);
  const qIdx = href.indexOf("?");
  const targetPath = normalizePath(qIdx >= 0 ? href.slice(0, qIdx) : href);
  const targetSearch = qIdx >= 0 ? href.slice(qIdx) : "";

  if (targetPath === "/regulation/registrations") {
    const isGuidelineTarget = Boolean(targetSearch) && resolveRegistrationTab(targetSearch) === "guideline";
    if (isGuidelineTarget) {
      if (matchRoutePrefix(normalizedPath, "/policies/guidelines")) return true;
      return (
        matchRoutePrefix(normalizedPath, "/regulation/registrations") &&
        resolveRegistrationTab(search) === "guideline"
      );
    }
    if (matchRoutePrefix(normalizedPath, "/regulation/certificates")) return true;
    if (!matchRoutePrefix(normalizedPath, "/regulation/registrations")) return false;
    return resolveRegistrationTab(search) !== "guideline";
  }

  if (targetPath === "/policies" && matchRoutePrefix(normalizedPath, "/policies/guidelines")) {
    return false;
  }

  if (targetPath === "/") return normalizedPath === "/";
  return matchRoutePrefix(normalizedPath, targetPath);
}

/**
 * 构建 `<1024 px` 菜单抽屉分组（覆盖全部 9 个一级业务栏目与子项，底部保留「数据管理」）。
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
        icon: child.icon,
        current: isNavDestinationCurrent(child.href, pathname, search),
      })),
    };
  });

  groups.push({
    id: "platform-admin",
    title: "数据管理",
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
