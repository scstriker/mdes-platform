import { cn } from "@/lib/utils";

type Top10MapPin = {
  rank: number;
  name: string;
  hq: string;
  logo: string;
  dot: readonly [number, number];
  box: readonly [number, number, number, number];
  pts: readonly (readonly [number, number])[];
};

const TOP10_GLOBAL_PINS: readonly Top10MapPin[] = [
  // 左侧太平洋列（美国中西部 4 家，正交零交叉）
  {
    rank: 5,
    name: "Stryker（史赛克）",
    hq: "美国密歇根",
    logo: "/images/enterprises/big100/005.svg",
    dot: [275, 146],
    box: [14, 42, 158, 46],
    pts: [
      [275, 146],
      [275, 65],
      [172, 65],
    ],
  },
  {
    rank: 3,
    name: "Medline Industries（麦朗医疗）",
    hq: "美国伊利诺伊",
    logo: "/images/enterprises/big100/003.svg",
    dot: [262, 149],
    box: [14, 108, 158, 46],
    pts: [
      [262, 149],
      [262, 131],
      [172, 131],
    ],
  },
  {
    rank: 6,
    name: "GE HealthCare（GE医疗）",
    hq: "美国芝加哥",
    logo: "/images/enterprises/big100/006.svg",
    dot: [266, 156],
    box: [14, 180, 158, 46],
    pts: [
      [266, 156],
      [202, 156],
      [202, 203],
      [172, 203],
    ],
  },
  {
    rank: 8,
    name: "Abbott（雅培）",
    hq: "美国伊利诺伊",
    logo: "/images/enterprises/big100/008.svg",
    dot: [260, 162],
    box: [14, 244, 158, 46],
    pts: [
      [260, 162],
      [260, 267],
      [172, 267],
    ],
  },

  // 中大西洋列（美国东海岸 3 家，按纬度自上而下零交叉）
  {
    rank: 9,
    name: "Boston Scientific（波士顿科学）",
    hq: "美国马萨诸塞",
    logo: "/images/enterprises/big100/009.svg",
    dot: [305, 146],
    box: [342, 194, 162, 46],
    pts: [
      [305, 146],
      [324, 146],
      [324, 217],
      [342, 217],
    ],
  },
  {
    rank: 10,
    name: "BD（碧迪医疗）",
    hq: "美国新泽西",
    logo: "/images/enterprises/big100/010.svg",
    dot: [299, 152],
    box: [342, 254, 162, 46],
    pts: [
      [299, 152],
      [299, 277],
      [342, 277],
    ],
  },
  {
    rank: 2,
    name: "Johnson & Johnson MedTech（强生医疗科技）",
    hq: "美国新泽西",
    logo: "/images/enterprises/big100/002.svg",
    dot: [293, 158],
    box: [342, 314, 162, 46],
    pts: [
      [293, 158],
      [293, 337],
      [342, 337],
    ],
  },

  // 欧洲上方三连排（爱尔兰 / 荷兰 / 德国 3 家，按经度自左向右零交叉）
  {
    rank: 1,
    name: "Medtronic（美敦力）",
    hq: "爱尔兰都柏林 / 美国",
    logo: "/images/enterprises/big100/001.svg",
    dot: [460, 113],
    box: [414, 10, 158, 46],
    pts: [
      [460, 113],
      [460, 56],
    ],
  },
  {
    rank: 7,
    name: "Royal Philips（飞利浦）",
    hq: "荷兰阿姆斯特丹",
    logo: "/images/enterprises/big100/007.svg",
    dot: [488, 117],
    box: [584, 10, 158, 46],
    pts: [
      [488, 117],
      [488, 70],
      [663, 70],
      [663, 56],
    ],
  },
  {
    rank: 4,
    name: "Siemens Healthineers（西门子医疗）",
    hq: "德国埃尔朗根",
    logo: "/images/enterprises/big100/004.svg",
    dot: [506, 129],
    box: [754, 10, 190, 46],
    pts: [
      [506, 129],
      [506, 84],
      [849, 84],
      [849, 56],
    ],
  },
];

export function EnterpriseTop10Map({
  compact = true,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      data-testid="enterprise-top10-map"
      className={cn(
        "relative aspect-video w-full overflow-hidden border border-border bg-surface",
        className,
      )}
    >
      <img
        src="/images/enterprises/world-map-base.jpg"
        alt="全球医疗器械十强企业总部地理分布地图"
        className="absolute inset-0 h-full w-full object-cover select-none"
      />
      <svg
        viewBox="0 0 960 540"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {TOP10_GLOBAL_PINS.map((pin) => (
          <g key={pin.rank}>
            <polyline
              points={pin.pts.map((p) => p.join(",")).join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth={compact ? 1.6 : 1.35}
              strokeLinejoin="miter"
              className="text-brand-navy"
            />
            <circle cx={pin.dot[0]} cy={pin.dot[1]} r={compact ? 5.5 : 4.8} fill="currentColor" className="text-surface" />
            <circle
              cx={pin.dot[0]}
              cy={pin.dot[1]}
              r={compact ? 3.5 : 3.1}
              fill="currentColor"
              className="text-brand-navy"
            />
          </g>
        ))}
      </svg>

      {TOP10_GLOBAL_PINS.map((pin) => {
        const [bx, by, bw, bh] = pin.box;
        return (
          <div
            key={pin.rank}
            title={`#${pin.rank} ${pin.name}（${pin.hq}）`}
            style={{
              left: `${(bx / 960) * 100}%`,
              top: `${(by / 540) * 100}%`,
              width: `${(bw / 960) * 100}%`,
              height: `${(bh / 540) * 100}%`,
            }}
            className={cn(
              "absolute flex items-center rounded-sm border border-border-strong border-l-2 border-l-brand-navy bg-surface/95",
              compact ? "gap-1 px-1 py-0.5" : "gap-1.5 px-2 py-1",
            )}
          >
            <span
              className={cn(
                "shrink-0 font-bold tabular-nums text-brand-navy",
                compact ? "caption leading-none" : "caption",
              )}
            >
              #{pin.rank}
            </span>
            <span className="flex h-full min-w-0 flex-1 items-center justify-center">
              <img
                src={pin.logo}
                alt={pin.name}
                loading="lazy"
                className="max-h-full max-w-full object-contain"
              />
            </span>
          </div>
        );
      })}
    </div>
  );
}
