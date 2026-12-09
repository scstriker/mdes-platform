import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import type { Statistic, StatisticProductGalleryItem } from "@mdes/shared";
import { IconArrowRight, IconPhotoOff, IconRotate, IconSearch, IconX } from "@tabler/icons-react";
import { EmptyState, Tag, type TagTone } from "@/components/itei";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type ChannelFilter = "all" | StatisticProductGalleryItem["channel_type"];

const ALL_CATEGORIES = "__ALL_CATEGORIES__";

const CHANNEL_BADGE: Record<
  StatisticProductGalleryItem["channel_type"],
  { short: string; tone: TagTone }
> = {
  innovation: { short: "创新", tone: "brand" },
  priority: { short: "优先", tone: "warning" },
  regular: { short: "常规", tone: "info" },
};

export function ProductGalleryRenderer({ statistic }: { statistic: Statistic }) {
  const payload = statistic.artifact_payload;
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>(ALL_CATEGORIES);
  const [inputValue, setInputValue] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const isComposingRef = useRef(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, true>>({});

  const items = payload?.kind === "product_gallery" ? payload.items : [];

  const categoryOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const item of items) {
      if (item.product_category) seen.add(item.product_category);
    }
    return Array.from(seen);
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (channelFilter !== "all" && item.channel_type !== channelFilter) return false;
      if (categoryFilter !== ALL_CATEGORIES && item.product_category !== categoryFilter) return false;
      if (q) {
        const haystack = [
          item.product_name,
          item.model_spec ?? "",
          item.enterprise_name,
          item.reg_no ?? "",
          item.product_category,
          item.region,
          item.channel_label,
          item.image_caption,
          item.source_label,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, channelFilter, categoryFilter, searchQuery]);

  if (!payload || payload.kind !== "product_gallery") return null;

  const hasActiveFilters =
    channelFilter !== "all" || categoryFilter !== ALL_CATEGORIES || searchQuery.trim().length > 0;

  const resetFilters = () => {
    setChannelFilter("all");
    setCategoryFilter(ALL_CATEGORIES);
    setInputValue("");
    setSearchQuery("");
  };

  const channelTabs: { key: ChannelFilter; label: string; count: number }[] = [
    { key: "all", label: "全部", count: payload.total_count },
    { key: "innovation", label: "创新特别审查", count: payload.channel_counts.innovation },
    { key: "priority", label: "优先审批", count: payload.channel_counts.priority },
    { key: "regular", label: "常规第三类注册", count: payload.channel_counts.regular },
  ];

  return (
    <section aria-label="产品图鉴" className="grid gap-4">
      <div className="grid gap-3 border border-border border-t-2 border-t-brand-navy bg-surface-sunken p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label="按审批通道筛选" className="flex flex-wrap items-center gap-1.5">
            {channelTabs.map((tab) => {
              const active = channelFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setChannelFilter(tab.key)}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1 rounded-sm border px-3 body-sm tabular-nums transition-colors duration-150 focus-ring",
                    active
                      ? "border-brand-navy bg-brand-navy font-semibold text-on-brand"
                      : "border-border-strong bg-surface text-ink hover:bg-info-bg hover:text-brand-navy",
                  )}
                >
                  <span>{tab.label}</span>
                  <span>（{tab.count}）</span>
                </button>
              );
            })}
          </div>

          <span className="caption text-ink-muted tabular-nums">
            当前展示 {filteredItems.length} / {payload.total_count} 款
          </span>
        </div>

        <div className="grid gap-2.5 md:grid-cols-12">
          <div className="md:col-span-4">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger size="sm" aria-label="按产品领域筛选" className="border-border-strong">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_CATEGORIES}>全部产品领域</SelectItem>
                {categoryOptions.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative flex items-center md:col-span-8">
            <IconSearch
              size={15}
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 text-ink-muted"
            />
            <Input
              type="search"
              aria-label="按产品名称、型号、企业或注册证号检索"
              value={inputValue}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                const val = e.currentTarget.value;
                setInputValue(val);
                setSearchQuery(val);
              }}
              onChange={(e) => {
                const val = e.target.value;
                setInputValue(val);
                const nativeComposing = Boolean((e.nativeEvent as { isComposing?: boolean }).isComposing);
                if (!isComposingRef.current && !nativeComposing) {
                  setSearchQuery(val);
                }
              }}
              placeholder="检索产品名称、型号规格、企业名称或注册证号…"
              className="h-8 border-border-strong pr-8 pl-8 body-sm md:h-8"
            />
            {inputValue && (
              <button
                type="button"
                aria-label="清空检索词"
                onClick={() => {
                  setInputValue("");
                  setSearchQuery("");
                }}
                className="absolute right-2 inline-flex size-5 cursor-pointer items-center justify-center rounded-sm text-ink-muted hover:text-brand-navy focus-ring"
              >
                <IconX size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm border border-border-strong bg-surface px-2.5 caption font-semibold text-ink transition-colors duration-150 hover:bg-info-bg hover:text-brand-navy focus-ring"
            >
              <IconRotate size={13} aria-hidden="true" />
              <span>重置筛选</span>
            </button>
          </div>
        )}
      </div>

      {filteredItems.length === 0 ? (
        <EmptyState
          title="未找到匹配的产品实拍记录"
          description="请调整审批通道、产品领域或清空检索关键词后重试。"
          action={
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-sm border border-brand-navy bg-surface px-3 body-sm font-semibold text-brand-navy transition-colors duration-150 hover:bg-info-bg focus-ring"
            >
              <IconRotate size={14} aria-hidden="true" />
              <span>显示全部产品</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const badge = CHANNEL_BADGE[item.channel_type];
            const isBroken = Boolean(brokenImages[item.id]);

            return (
              <article key={item.id} className="flex min-w-0 flex-col border border-border bg-surface">
                <div className="flex h-40 items-center justify-center border-b border-border bg-surface p-3">
                  {!isBroken && item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.product_name}
                      loading="lazy"
                      onError={() =>
                        setBrokenImages((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: true }))
                      }
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-ink-muted">
                      <IconPhotoOff size={24} aria-hidden="true" />
                      <span className="caption">实拍官图暂未加载</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-2 p-3.5">
                  <div className="flex items-start gap-2">
                    <Tag tone={badge.tone} size="sm" className="mt-0.5 shrink-0">
                      {badge.short}
                    </Tag>
                    <h3 className="min-w-0 flex-1 body font-semibold text-ink">{item.product_name}</h3>
                  </div>

                  <dl className="grid gap-1 body-sm text-ink-muted">
                    {item.model_spec && (
                      <div className="flex items-baseline gap-1.5">
                        <dt className="shrink-0 caption">型号</dt>
                        <dd className="min-w-0 truncate text-ink">{item.model_spec}</dd>
                      </div>
                    )}
                    {item.reg_no && (
                      <div className="flex items-baseline gap-1.5">
                        <dt className="shrink-0 caption">证号</dt>
                        <dd className="min-w-0 truncate code text-ink tabular-nums">{item.reg_no}</dd>
                      </div>
                    )}
                    <div className="flex items-baseline gap-1.5">
                      <dt className="shrink-0 caption">企业</dt>
                      <dd className="min-w-0 truncate text-ink">
                        {item.enterprise_name}
                        {item.region ? ` · ${item.region}` : ""}
                      </dd>
                    </div>
                    <div className="caption text-ink-muted">
                      {item.product_category} · {item.stage_label}
                    </div>
                  </dl>

                  <div className="mt-auto grid gap-1 border-t border-border pt-2">
                    {item.image_caption && (
                      <p className="caption text-ink-muted line-clamp-2">{item.image_caption}</p>
                    )}
                    <p className="caption text-ink-muted truncate" title={item.source_label}>
                      图源：{item.source_label}
                    </p>
                    <div className="pt-1">
                      <Link
                        to={item.drill_href}
                        className="inline-flex items-center gap-1 body-sm font-semibold text-link hover:underline focus-ring"
                      >
                        <span>查看注册档案</span>
                        <IconArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
