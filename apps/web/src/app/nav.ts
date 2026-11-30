import {
  IconArchive,
  IconBuildingFactory2,
  IconBuildingHospital,
  IconCategory2,
  IconCertificate,
  IconChartBar,
  IconChartLine,
  IconCpu,
  IconFileDescription,
  IconHome,
  IconListDetails,
  IconRulerMeasure,
  IconScale,
  IconShieldCheck,
  IconWorld,
} from "@tabler/icons-react";
import type { NavItem } from "@/components/itei";

export const PRODUCT_NAME = "医疗器械产业数据平台";

/** 完整前台桌面主研究导航定义（7 项）：保留全量配置，便于后续按需恢复隐藏栏目 */
export const ALL_PUBLIC_NAV: Omit<NavItem, "current">[] = [
  { href: "/", label: "产业总览", icon: IconHome },
  { href: "/markets", label: "市场", icon: IconChartBar },
  { href: "/technologies", label: "技术", icon: IconCpu },
  { href: "/products", label: "产品", icon: IconCertificate },
  { href: "/enterprises", label: "企业", icon: IconBuildingFactory2 },
  { href: "/trade", label: "进出口贸易", icon: IconWorld },
  { href: "/reports", label: "研究报告", icon: IconFileDescription },
];

const VISIBLE_PUBLIC_NAV_HREFS = new Set<string>(["/", "/trade"]);

/** 当前前台桌面页眉展示的主导航（仅保留「产业总览」「进出口贸易」，其余暂先隐藏） */
export const PUBLIC_NAV: Omit<NavItem, "current">[] = ALL_PUBLIC_NAV.filter((item) =>
  VISIBLE_PUBLIC_NAV_HREFS.has(item.href),
);

/** 页眉「资料查询」下拉菜单完整定义（7 项）：保留全量配置，当前暂不在页眉展示 */
export const REFERENCE_NAV: Omit<NavItem, "current">[] = [
  { href: "/statistics", label: "统计成果库", icon: IconChartLine },
  { href: "/regulation/registrations", label: "注册与准入", icon: IconShieldCheck },
  { href: "/institutions", label: "机构名录", icon: IconBuildingHospital },
  { href: "/policies", label: "产业政策", icon: IconScale },
  { href: "/standards", label: "技术标准", icon: IconRulerMeasure },
  { href: "/sources", label: "官方来源", icon: IconArchive },
  { href: "/system", label: "指标与口径", icon: IconListDetails },
];

/** 完整窄屏底部 TabBar 定义（5 项）：保留全量配置，便于后续恢复 */
export const ALL_MOBILE_NAV: Omit<NavItem, "current">[] = [
  { href: "/", label: "总览", icon: IconHome },
  { href: "/markets", label: "市场", icon: IconChartBar },
  { href: "/products", label: "产品", icon: IconCertificate },
  { href: "/trade", label: "贸易", icon: IconWorld },
  { href: "#all", label: "全部", icon: IconCategory2 },
];

const VISIBLE_MOBILE_NAV_HREFS = new Set<string>(["/", "/trade"]);

/** 当前窄屏底部 TabBar（与桌面页眉保持一致，仅保留「总览」「贸易」，其余暂先隐藏） */
export const MOBILE_NAV: Omit<NavItem, "current">[] = ALL_MOBILE_NAV.filter((item) =>
  VISIBLE_MOBILE_NAV_HREFS.has(item.href),
);

/** @deprecated 使用 PUBLIC_NAV；保留别名以免旧引用报错 */
export const NAV = PUBLIC_NAV;

export function isCurrent(href: string, pathname: string) {
  if (href.startsWith("#")) return false;
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function isReferenceRoute(pathname: string) {
  return REFERENCE_NAV.some((item) => isCurrent(item.href, pathname));
}
