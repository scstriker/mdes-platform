import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link } from "react-router";
import {
  IconArrowRight,
  IconChevronLeft,
  IconChevronRight,
  IconPlayerPause,
  IconPlayerPlay,
} from "@tabler/icons-react";
import heroMedtechImg from "@/assets/visuals/hero-medtech-focus.webp";
import heroReportQ2Img from "@/assets/visuals/hero-report-q2-supply.webp";
import heroReportQ3Img from "@/assets/visuals/hero-report-q3-mri.webp";
import heroTopicMriImg from "@/assets/visuals/hero-topic-5t-mri.webp";
import { buildHeroSlides, type HeroCarouselSlide, type HeroSlideKind } from "@/content/issue";
import { cn } from "@/lib/utils";

const AUTO_INTERVAL_MS = 6500;

const SLIDE_COVER_SRC: Record<HeroSlideKind, string> = {
  "report-q3": heroReportQ3Img,
  "report-q2": heroReportQ2Img,
  "topic-mri": heroTopicMriImg,
  "topic-policy": heroMedtechImg,
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)
  );
}

/**
 * 首页焦点图文轮播（7:5 纵轴对齐，承载 2 篇权威发布 + 2 个深度专题，与下方 Band 2 监测数据零重复）：
 * - 左侧 7 列：封面舞台（几何封面仅留白字主标题与机构落款两层，无外框/期号行/装饰线；实景图纯图零叠字）+ 4 枚缩略图；
 * - 右侧 5 列：主标题（h1）+ 客观公报摘要 + 详情链接与右下分页控制。
 */
export function HeroCarousel() {
  const slides = useMemo(() => buildHeroSlides(), []);
  const [active, setActive] = useState(0);
  const [userPaused, setUserPaused] = useState(() => prefersReducedMotion());
  const [hoverPaused, setHoverPaused] = useState(false);

  const count = slides.length;
  const current = slides[active] ?? slides[0]!;

  const go = useCallback(
    (next: number) => {
      setActive(((next % count) + count) % count);
    },
    [count],
  );

  useEffect(() => {
    if (userPaused || hoverPaused) return undefined;
    const id = globalThis.setInterval(() => {
      setActive((prev) => (prev + 1) % count);
    }, AUTO_INTERVAL_MS);
    return () => globalThis.clearInterval(id);
  }, [userPaused, hoverPaused, count]);

  function handleKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(active - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(active + 1);
    }
  }

  return (
    <section
      role="region"
      aria-roledescription="轮播"
      aria-label="本期焦点发布"
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocusCapture={() => setHoverPaused(true)}
      onBlurCapture={() => setHoverPaused(false)}
      onKeyDown={handleKeyDown}
      className="bg-surface py-6 md:py-7"
    >
      <div className="mx-auto grid w-full max-w-content gap-7 px-4 md:px-8 lg:grid-cols-12 lg:gap-11">
        {/* 左侧 7 列：视觉舞台 + 左右切换键 + 底部 4 枚缩略图 */}
        <div className="flex min-w-0 flex-col overflow-hidden border border-border bg-banner-bg lg:col-span-7">
          <div className="relative h-72 w-full sm:h-76">
            <button
              type="button"
              onClick={() => go(active - 1)}
              aria-label="上一帧"
              className="absolute top-1/2 left-0 z-20 flex h-12 w-9 -translate-y-1/2 cursor-pointer items-center justify-center bg-banner-bg/80 text-on-banner transition-opacity duration-150 hover:bg-banner-bg focus-ring-inset"
            >
              <IconChevronLeft size={20} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => go(active + 1)}
              aria-label="下一帧"
              className="absolute top-1/2 right-0 z-20 flex h-12 w-9 -translate-y-1/2 cursor-pointer items-center justify-center bg-banner-bg/80 text-on-banner transition-opacity duration-150 hover:bg-banner-bg focus-ring-inset"
            >
              <IconChevronRight size={20} aria-hidden="true" />
            </button>

            <SlideCanvas key={current.id} slide={current} />
          </div>

          {/* 左侧底缘 4 帧直角标签式切换轨道（序号 + 类别 + 帧标题，高对比度清晰可读） */}
          <div
            role="group"
            aria-label="焦点缩略图切换"
            className="grid grid-cols-2 divide-x divide-y divide-banner-border border-t border-banner-border bg-brand-navy-deep sm:grid-cols-4 sm:divide-y-0"
          >
            {slides.map((slide, idx) => {
              const isSelected = idx === active;
              const indexBadge = String(idx + 1).padStart(2, "0");
              const categoryLabel = slide.href.startsWith("/reports/") ? "年度报告" : "监测工作台";
              return (
                <button
                  key={slide.id}
                  type="button"
                  aria-pressed={isSelected}
                  aria-current={isSelected ? "true" : undefined}
                  aria-label={`第 ${idx + 1} 帧：${slide.thumbLabel}`}
                  onClick={() => go(idx)}
                  className={cn(
                    "relative flex min-w-0 cursor-pointer flex-col items-start justify-center gap-1 rounded-none border-t-2 px-2.5 py-2.5 text-left transition-colors duration-150 focus-ring-inset",
                    isSelected
                      ? "border-t-brand-sky bg-surface text-brand-navy"
                      : "border-t-transparent bg-brand-navy-deep text-on-banner hover:bg-banner-bg",
                  )}
                >
                  <span className="inline-flex items-center gap-1.5 caption tabular-nums">
                    <span
                      className={cn(
                        "inline-flex h-4 items-center px-1 font-bold",
                        isSelected
                          ? "bg-brand-navy text-on-brand"
                          : "border border-banner-border bg-banner-bg text-on-banner-muted",
                      )}
                    >
                      {indexBadge}
                    </span>
                    <span
                      className={cn(
                        "font-semibold",
                        isSelected ? "text-brand-sky" : "text-on-banner-muted",
                      )}
                    >
                      {categoryLabel}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "w-full truncate caption font-semibold",
                      isSelected ? "text-brand-navy" : "text-on-banner",
                    )}
                  >
                    {slide.thumbLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 右侧 5 列：主标题（h1）+ 摘要 + 详情链接与右下分页控制 */}
        <div className="flex min-w-0 flex-col justify-between py-1 lg:col-span-5 lg:py-2">
          <div key={current.id} className="grid gap-4 animate-panel-reveal">
            <h1 className="title-sub text-ink">
              <Link
                to={current.href}
                className="transition-colors duration-150 hover:text-brand-navy focus-ring"
              >
                {current.title}
              </Link>
            </h1>
            <p className="body leading-7 text-ink-muted tabular-nums">{current.synopsis}</p>
          </div>

          <div className="mt-6 flex items-center justify-between gap-4">
            <Link
              to={current.href}
              className="inline-flex items-center gap-1 body text-link transition-colors duration-150 hover:underline focus-ring"
            >
              {current.ctaLabel}
              <IconArrowRight size={16} aria-hidden="true" />
            </Link>

            <div role="group" aria-label="轮播分页指示" className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setUserPaused((p) => !p)}
                aria-pressed={userPaused}
                aria-label={userPaused ? "恢复自动轮播" : "暂停自动轮播"}
                className="mr-1 inline-flex cursor-pointer items-center justify-center p-1 text-ink-muted transition-colors duration-150 hover:text-brand-navy focus-ring"
              >
                {userPaused ? (
                  <IconPlayerPlay size={15} aria-hidden="true" />
                ) : (
                  <IconPlayerPause size={15} aria-hidden="true" />
                )}
              </button>

              {slides.map((slide, idx) => {
                const isSelected = idx === active;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    aria-pressed={isSelected}
                    aria-current={isSelected ? "true" : undefined}
                    aria-label={`切换到第 ${idx + 1} 帧：${slide.thumbLabel}`}
                    onClick={() => go(idx)}
                    className={cn(
                      "h-2.5 cursor-pointer rounded-pill transition-all duration-150 focus-ring",
                      isSelected ? "w-6 bg-brand-navy" : "w-2.5 bg-border hover:bg-border-strong",
                    )}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function SlideCanvas({ slide }: { slide: HeroCarouselSlide }) {
  const src = SLIDE_COVER_SRC[slide.kind];

  return (
    <div className="relative flex h-full w-full items-center overflow-hidden bg-banner-bg animate-panel-reveal">
      <img
        src={src}
        alt=""
        width={960}
        height={540}
        className="absolute inset-0 h-full w-full object-cover"
      />
      {slide.posterLines && slide.posterLines.length > 0 && (
        <div className="relative z-10 flex w-1/2 flex-col gap-4 pr-4 pl-12 text-on-banner sm:pl-14">
          <p className="title-sub text-on-banner">
            {slide.posterLines[0]}
            <br />
            {slide.posterLines[1]}
          </p>
          {slide.posterFoot && (
            <p className="caption text-on-banner-muted sm:body-sm">{slide.posterFoot}</p>
          )}
        </div>
      )}
    </div>
  );
}
