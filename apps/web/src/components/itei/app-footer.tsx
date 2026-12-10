import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type AppFooterProps = {
  left: ReactNode;
  center: ReactNode;
  right: ReactNode;
  className?: string;
};

/**
 * 应用页脚（ITEI Footer）：深蓝通栏底色，高 40px，caption 文字；
 * 内部三段内容严格对齐全站 max-w-content（1200px）中轴线，右端保留品牌双色斜切装饰且安全避让文字。
 * 窄屏（<1024px）隐藏，由顶栏菜单抽屉承接机构落款与数据管理入口。
 */
export function AppFooter({ left, center, right, className }: AppFooterProps) {
  return (
    <footer
      className={cn(
        "relative hidden overflow-hidden bg-brand-navy caption text-on-brand lg:block",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-brand-sky clip-slash-start"
      >
        <span className="absolute inset-y-0 right-0 w-10 bg-brand-navy-deep clip-slash-start" />
      </span>
      <div className="relative mx-auto flex h-10 w-full max-w-content items-center justify-between gap-6 px-4 lg:pr-20 xl:px-8">
        <span className="min-w-0 truncate">{left}</span>
        <span className="min-w-0 truncate">{center}</span>
        <span className="shrink-0">{right}</span>
      </div>
    </footer>
  );
}
