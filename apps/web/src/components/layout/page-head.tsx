import type { ReactNode } from "react";
import { Breadcrumbs, TextLink, type Crumb } from "@/components/itei";
import { cn } from "@/lib/utils";

export type PageHeadLink = {
  label: string;
  to: string;
};

export type PageHeadProps = {
  /** 页面主标题（渲染为 <h1>） */
  title: ReactNode;
  /** 可选 <h1> 元素 id */
  titleId?: string;
  /** 可选紧跟主标题右侧同行的精简一句话导语（用于核心监测工作台页头） */
  lead?: ReactNode;
  /** 可选右侧单条平实链接（与 action 二选一，优先渲染 action） */
  link?: PageHeadLink;
  /** 可选右侧轻量操作区（如详情页比较链接或贸易页期间/导出操作组） */
  action?: ReactNode;
  /** 可选面包屑（仅用于深层详情页） */
  breadcrumbs?: Crumb[];
  /** 可选测试标识 */
  testId?: string;
  className?: string;
};

/**
 * 统一极简页头原语：一行 <h1> + 可选右侧轻量操作或单条链接，可选紧贴标题下方的精简一句话导语与深层详情面包屑。
 */
export function PageHead({ title, titleId, lead, link, action, breadcrumbs, testId, className }: PageHeadProps) {
  return (
    <header data-testid={testId} className={cn("grid gap-2 border-b border-border pb-4", className)}>
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3.5 gap-y-1">
          <h1 id={titleId} className={cn("shrink-0 text-ink", lead ? "title-page-compact" : "title-page")}>
            {title}
          </h1>
          {lead && (
            <div className="min-w-0 body text-ink-muted md:border-l md:border-border-strong md:pl-3.5">
              {lead}
            </div>
          )}
        </div>
        {action ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>
        ) : link ? (
          <TextLink to={link.to} className="shrink-0 body-sm">
            {link.label}
          </TextLink>
        ) : null}
      </div>
    </header>
  );
}
