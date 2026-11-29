import { Fragment } from "react";
import { Link } from "react-router";
import { V2_SEED_STATISTICS } from "@mdes/shared";
import { SectionTitle, TextLink } from "@/components/itei";
import { StatisticFigure } from "@/components/layout/statista-figure";
import { Button } from "@/components/ui/button";
import { ISSUE } from "@/content/issue";
import { useStatisticDetail } from "@/lib/api/queries";

function findSeedStat(statisticId: string) {
  return V2_SEED_STATISTICS.find((s) => s.statistic_id === statisticId)!;
}

/**
 * 医疗器械产业总览首页（极简两屏智库封面）：
 * - 首屏：左侧期次日期、主标题、核心判断、3 条带出处短结论与双主次按钮；右侧精简嵌入统计图卡；
 * - 二屏：无编号「本期重点专题与报告」6 行紧凑目录，直达研究栏目、省域独立统计页与本期报告。
 */
export default function OverviewPage() {
  const heroStatQuery = useStatisticDetail(ISSUE.heroStatisticId, ISSUE.heroStatisticVersion);
  const class3TrendStat = heroStatQuery.data?.statistic ?? findSeedStat("STAT-REG-CLASS3-TREND");

  return (
    <div className="w-full bg-surface">
      {/* 首屏：本期核心判断（左） + 精简嵌入式支撑统计图（右） */}
      <section aria-labelledby="overview-hero-heading" className="border-b border-border bg-surface py-8 md:py-10">
        <div className="mx-auto grid w-full max-w-content grid-cols-1 gap-8 px-4 md:px-8 lg:grid-cols-12 lg:items-start">
          <div className="grid min-w-0 grid-cols-1 content-start gap-5 lg:col-span-5">
            <div className="grid gap-2.5">
              <p className="caption tabular-nums text-ink-muted">
                {ISSUE.issueNo} · {ISSUE.publishedAt}
              </p>
              <h1 id="overview-hero-heading" className="title-page text-ink">
                {ISSUE.heroTitle}
              </h1>
              <p className="body text-ink">{ISSUE.headline}</p>
            </div>

            <ul className="grid gap-2.5 border-y border-border py-4">
              {ISSUE.heroBullets.map((item) => (
                <li
                  key={item.linkLabel}
                  className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 body-sm text-ink"
                >
                  <span className="min-w-0 flex-1">{item.text}</span>
                  <TextLink to={item.href} className="shrink-0 caption font-semibold">
                    {item.linkLabel}
                  </TextLink>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-3">
              <Button asChild variant="primary">
                <Link to={ISSUE.heroEvidenceHref}>查看依据</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link to={ISSUE.latestReportHref}>阅读本期报告</Link>
              </Button>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-7">
            <StatisticFigure
              id="fig-overview-class3-trend"
              variant="embedded"
              statistic={class3TrendStat}
              titleHref={ISSUE.heroEvidenceHref}
              height={312}
            />
          </div>
        </div>
      </section>

      {/* 二屏：本期重点专题与报告（6 行紧凑纯文字目录） */}
      <section aria-labelledby="overview-directory-heading" className="bg-surface-sunken py-8 md:py-10">
        <div className="mx-auto grid w-full max-w-content grid-cols-1 gap-5 px-4 md:px-8">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <SectionTitle level={2} as="h2">
              <span id="overview-directory-heading">本期重点专题与报告</span>
            </SectionTitle>
            <TextLink to="/statistics" className="body-sm font-semibold">
              全部统计成果
            </TextLink>
          </div>

          <ul className="divide-y divide-border border-y border-border bg-surface">
            {ISSUE.directory.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-1.5 px-4 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6 md:px-5"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-4">
                  <span className="w-32 shrink-0 body font-semibold text-ink">{row.topic}</span>
                  <span className="min-w-0 flex-1 body-sm text-ink-muted">{row.summary}</span>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 body-sm font-semibold">
                  {row.links.map((link, idx) => (
                    <Fragment key={link.href}>
                      {idx > 0 && (
                        <span aria-hidden="true" className="font-normal text-ink-muted">
                          ·
                        </span>
                      )}
                      <TextLink to={link.href}>{link.label}</TextLink>
                    </Fragment>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
