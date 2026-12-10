import { Link } from "react-router";
import { MVP_CORE_LINKS, type MvpCoreLink } from "@/app/nav";

export { MVP_CORE_LINKS, type MvpCoreLink };

/**
 * 首页顶部「一期已开放」轻量快捷通道条：
 * - 紧贴顶栏下方、位于 HeroCarousel 之前，直接暴露一期已完整交付的 6 项核心入口；
 * - 严格遵守 ITEI 克制排版（浅灰底 + 细底线 + 深蓝左锚标 + 6 项平实文字直链，零浮夸胶囊）。
 */
export function MvpQuickStrip() {
  return (
    <section aria-label="一期已开放快捷入口" className="border-b border-border bg-surface-sunken">
      <div className="mx-auto flex w-full max-w-content flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 md:px-8 lg:flex-nowrap lg:gap-x-5">
        <span className="inline-flex shrink-0 items-center gap-1.5 label text-brand-navy">
          <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-pill bg-brand-sky" />
          <span>一期已开放</span>
        </span>
        <span aria-hidden="true" className="hidden h-3.5 w-px shrink-0 bg-border-strong sm:inline-block" />
        <nav
          aria-label="一期已开放栏目"
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5 lg:flex-nowrap lg:justify-between lg:gap-x-3"
        >
          {MVP_CORE_LINKS.map((item) => (
            <Link
              key={item.href}
              to={item.href}
              title={item.shortDesc}
              className="whitespace-nowrap body-sm font-medium text-ink underline-offset-4 transition-colors duration-150 ease-out hover:text-brand-navy hover:underline focus-ring"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </section>
  );
}
