import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { IconArrowRight } from "@tabler/icons-react";
import underConstructionImg from "@/assets/visuals/under-construction.jpg";
import { Breadcrumbs } from "@/components/itei";
import { MVP_CORE_LINKS } from "./mvp-quick-strip";

export type UnderConstructionGateProps = {
  sectionName: string;
  pageTitle: string;
  description: string;
  children: ReactNode;
};

/**
 * 在建栏目统一门控页：
 * - 完整保留底层真实页面源码与数据，仅在默认访问时呈现部委/智库风格「正在建设中」说明与一期开放引导；
 * - 内部评审或核查人员在任意受控路由附加 `?preview=1` 即可直达原始底层页面。
 */
export function UnderConstructionGate({
  sectionName,
  pageTitle,
  description,
  children,
}: UnderConstructionGateProps) {
  const [searchParams] = useSearchParams();
  if (searchParams.get("preview") === "1") {
    return <>{children}</>;
  }

  return (
    <div className="mx-auto grid w-full max-w-content gap-8 px-4 py-8 md:px-8 md:py-10">
      <Breadcrumbs items={[{ label: "产业总览", href: "/" }, { label: sectionName }]} />

      <section
        aria-labelledby="under-construction-heading"
        className="grid items-center gap-8 border border-border border-t-2 border-t-brand-navy bg-surface p-6 md:p-8 lg:grid-cols-12"
      >
        <div className="grid gap-4 lg:col-span-6">
          <p className="caption font-semibold text-brand-navy">栏目建设中 · 底层数据持续归集</p>
          <h1 id="under-construction-heading" className="title-page text-ink">
            {pageTitle}正在建设中
          </h1>
          <p className="body text-ink-muted">{description}</p>
          <p className="body-sm text-ink-muted">
            平台已保留相关底层参考记录与数据结构，完成全量核验与口径复审后将分批面向公众开放。
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/"
              className="inline-flex items-center border border-brand-navy bg-brand-navy px-4 py-2 button text-on-brand transition-colors duration-150 ease-out hover:bg-brand-navy-deep focus-ring"
            >
              返回产业总览
            </Link>
            <Link
              to="/statistics"
              className="inline-flex items-center border border-border-strong bg-surface px-4 py-2 button text-brand-navy transition-colors duration-150 ease-out hover:border-brand-navy hover:bg-info-bg focus-ring"
            >
              浏览统计成果库
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="overflow-hidden border border-border bg-surface-sunken">
            <img
              src={underConstructionImg}
              alt="栏目正在建设示意图"
              width={1024}
              height={682}
              className="block h-auto w-full object-cover"
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="mvp-open-links-heading" className="grid gap-4">
        <div className="flex items-baseline justify-between border-b border-border pb-2.5">
          <h2
            id="mvp-open-links-heading"
            className="-mb-2.75 border-b-2 border-brand-navy pb-2.5 title-sub text-brand-navy"
          >
            优先体验一期已开放内容
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-px border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {MVP_CORE_LINKS.map((item) => (
            <Link
              key={item.href}
              to={item.href}
              className="group flex flex-col justify-between gap-3 bg-surface p-5 transition-colors duration-150 ease-out hover:bg-surface-sunken focus-ring-inset"
            >
              <div className="grid gap-1.5">
                <h3 className="title-nav text-ink transition-colors duration-150 group-hover:text-brand-navy">
                  {item.label}
                </h3>
                <p className="body-sm text-ink-muted">{item.shortDesc}</p>
              </div>
              <span className="inline-flex items-center gap-1 body-sm font-semibold text-link group-hover:text-brand-navy">
                <span>进入查看</span>
                <IconArrowRight size={15} aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
