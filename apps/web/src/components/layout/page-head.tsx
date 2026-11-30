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
  /** 可选右侧单条平实链接（与 action 二选一，优先渲染 action） */
  link?: PageHeadLink;
  /** 可选右侧轻量操作区（如详情页比较链接或贸易页导出按钮） */
  action?: ReactNode;
  /** 可选面包屑（仅用于深层详情页） */
  breadcrumbs?: Crumb[];
  className?: string;
};

/**
 * 统一极简页头原语：一行 <h1> + 可选右侧单条平实链接或轻量操作；深层详情页可选面包屑。
 * 不承载眉标、自我介绍导语与装饰徽章。
 */
export function PageHead({ title, titleId, link, action, breadcrumbs, className }: PageHeadProps) {
  return (
    <header className={cn("grid gap-2 border-b border-border pb-4", className)}>
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h1 id={titleId} className="title-page text-ink">
          {title}
        </h1>
        {action ? (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">{action}</div>
        ) : link ? (
          <TextLink to={link.to} className="shrink-0 body-sm">
            {link.label}
          </TextLink>
        ) : null}
      </div>
    </header>
  );
}
