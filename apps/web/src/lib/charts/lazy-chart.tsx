import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ChartProps } from "./chart";

const Chart = lazy(() => import("./chart"));

export type LazyChartProps = ChartProps & {
  /** 开启后仅在容器进入视口（rootMargin: "200px"）时才挂载并初始化 ECharts；SSR 或无 IntersectionObserver 环境自动立即渲染 */
  deferUntilVisible?: boolean;
};

function canUseIntersectionObserver(): boolean {
  return typeof window !== "undefined" && typeof IntersectionObserver !== "undefined";
}

/** 懒加载的图表：ECharts 只在用到图表的页面下载，可选延后至接近视口再初始化 */
export function LazyChart({ deferUntilVisible = false, ...chartProps }: LazyChartProps) {
  const height = chartProps.height ?? 280;
  const [visible, setVisible] = useState(() => !deferUntilVisible || !canUseIntersectionObserver());
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!deferUntilVisible || !canUseIntersectionObserver()) {
      setVisible(true);
    }
  }, [deferUntilVisible]);

  useEffect(() => {
    if (visible || !deferUntilVisible) return;
    if (!canUseIntersectionObserver()) {
      setVisible(true);
      return;
    }
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting || entry.intersectionRatio > 0)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [deferUntilVisible, visible]);

  if (!visible) {
    return (
      <div
        ref={sentinelRef}
        data-slot="lazy-chart-placeholder"
        aria-hidden="true"
        className={cn("bg-surface-sunken", chartProps.className)}
        style={{ height }}
      />
    );
  }

  return (
    <Suspense fallback={<Skeleton className={chartProps.className} style={{ height }} />}>
      <Chart {...chartProps} />
    </Suspense>
  );
}

export { baseOption, categoryAxis, SERIES_SYMBOLS, valueAxis, type ChartTheme } from "./theme";
