#!/usr/bin/env python3
"""
同步 D:\261109-MD年报\logos 下的 275 家医疗器械标杆企业无损 Logo 与结构化名录：
1. 将 Medtech Big 100（100 家）与 A股/港股上市医疗器械企业（175 家）无损 Logo
   规范重命名为 URL 安全的 ASCII 路径，拷贝至 apps/web/public/images/enterprises/；
2. 生成 packages/shared/src/enterprise-pool-seed.ts（零禁用词、强类型契约）。
"""

from __future__ import annotations

import json
import pathlib
import re
import shutil
import openpyxl

SOURCE_ROOT = pathlib.Path(r"D:\261109-MD年报")
XLSX_PATH = SOURCE_ROOT / "医疗器械标杆企业池_MedtechBig100_A股港股_V2_HIJ已补全.xlsx"
MANIFEST_PATH = SOURCE_ROOT / "logos" / "logo_manifest.json"
HTML_PATH = SOURCE_ROOT / "logos" / "logo_gallery_preview.html"

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
PUBLIC_IMG_ROOT = REPO_ROOT / "apps" / "web" / "public" / "images" / "enterprises"
OUT_TS_PATH = REPO_ROOT / "packages" / "shared" / "src" / "enterprise-pool-seed.ts"

CATALOG_SLUG_BY_CODE = {
    "300760.SZ": "mindray",
    "688271.SH": "united-imaging",
    "00853.HK": "microport",
    "02252.HK": "microport",
    "300633.SZ": "sonoscape",
    "688301.SH": "iray",
    "600055.SH": "wandong",
}
CATALOG_SLUG_BY_BIG100_RANK = {
    25: "mindray",
    70: "microport",
}


def clean_str(val: object) -> str:
    if val is None:
        return ""
    s = str(val).strip()
    # 严守平台文案洁净门禁，清理 Excel 内部标注中的“赛道”等词
    s = s.replace("赛道", "领域")
    return s


def slugify_ticker(ticker: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", ticker.lower()).strip("-")


def normalize_url(url: str) -> str:
    u = clean_str(url)
    if not u:
        return ""
    if not u.startswith(("http://", "https://")):
        return f"https://{u}"
    return u


def main() -> None:
    if not XLSX_PATH.exists():
        raise FileNotFoundError(f"Missing Excel workbook: {XLSX_PATH}")

    manifest: dict[str, dict] = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))

    # Also parse HTML websites as fallback/normalized homepage URLs
    html_text = HTML_PATH.read_text(encoding="utf-8")
    html_urls: dict[str, str] = {}
    for rank_or_code, href in re.findall(
        r'<span class="rank">([^<]+)</span>.*?<a class="img-link" href="([^"]+)"',
        html_text,
        re.S,
    ):
        html_urls[rank_or_code.strip()] = href.strip()

    big100_dir = PUBLIC_IMG_ROOT / "big100"
    cn_dir = PUBLIC_IMG_ROOT / "cn-listed"
    big100_dir.mkdir(parents=True, exist_ok=True)
    cn_dir.mkdir(parents=True, exist_ok=True)

    wb = openpyxl.load_workbook(XLSX_PATH, read_only=True, data_only=True)
    items: list[dict] = []

    # 1. Medtech Big 100 (rows 7..106)
    ws1 = wb["Medtech Big 100"]
    copied_big100 = 0
    for idx, row in enumerate(ws1.iter_rows(min_row=7, max_row=106, values_only=True), 1):
        rank_raw = row[1]
        if rank_raw is None:
            continue
        rank = int(rank_raw)
        name_en = clean_str(row[3])
        name_zh = clean_str(row[4])
        revenue_usd_raw = row[5]
        revenue_usd_100m = (
            round(float(revenue_usd_raw) / 1e8, 2)
            if isinstance(revenue_usd_raw, (int, float)) and revenue_usd_raw > 0
            else None
        )
        region = clean_str(row[7]) or "全球"
        domain = clean_str(row[9]) or "综合医疗器械"
        rank_label = f"#{rank:03d}"
        website_url = normalize_url(html_urls.get(rank_label) or clean_str(row[10]))

        m_key = f"S1_{rank:03d}"
        m_entry = manifest.get(m_key, {})
        src_file = pathlib.Path(m_entry["file_path"]) if m_entry.get("file_path") else None
        if (not src_file or not src_file.exists()) and row[11]:
            src_file = SOURCE_ROOT / str(row[11])

        logo_url = None
        if src_file and src_file.exists():
            ext = src_file.suffix.lower()
            dest_name = f"{rank:03d}{ext}"
            shutil.copy2(src_file, big100_dir / dest_name)
            logo_url = f"/images/enterprises/big100/{dest_name}"
            copied_big100 += 1

        entry: dict = {
            "id": f"big100-{rank:03d}",
            "group": "big100",
            "rank_or_ticker": rank_label,
            "name": name_en,
            "sub_name": name_zh or None,
            "region": region,
            "market_label": "全球百强",
            "domain": domain,
            "website_url": website_url,
        }
        if revenue_usd_100m is not None:
            entry["revenue_usd_100m"] = revenue_usd_100m
        if logo_url:
            entry["logo_url"] = logo_url
        if rank in CATALOG_SLUG_BY_BIG100_RANK:
            entry["enterprise_slug"] = CATALOG_SLUG_BY_BIG100_RANK[rank]
        items.append(entry)

    # 2. A股和港股上市医疗器械企业 (rows 7..181)
    ws2 = wb["A股和港股上市医疗器械企业"]
    copied_cn = 0
    for idx, row in enumerate(ws2.iter_rows(min_row=7, max_row=181, values_only=True), 1):
        market = clean_str(row[1])
        ticker = clean_str(row[5])
        name_zh = clean_str(row[6])
        if not ticker or not name_zh:
            continue
        exchange = clean_str(row[2])
        board = clean_str(row[3])
        full_name = clean_str(row[7])
        province = clean_str(row[13]) or clean_str(row[12]) or "中国"
        domain = clean_str(row[15]) or "医疗器械"
        website_url = normalize_url(html_urls.get(ticker) or clean_str(row[23]))

        m_key = f"S2_{idx:03d}"
        m_entry = manifest.get(m_key, {})
        src_file = pathlib.Path(m_entry["file_path"]) if m_entry.get("file_path") else None
        if (not src_file or not src_file.exists()) and row[24]:
            src_file = SOURCE_ROOT / str(row[24])

        group = "hk_share" if market == "港股" else "a_share"
        prefix = "hk" if group == "hk_share" else "a"
        logo_url = None
        if src_file and src_file.exists():
            ext = src_file.suffix.lower()
            dest_name = f"{prefix}-{slugify_ticker(ticker)}{ext}"
            shutil.copy2(src_file, cn_dir / dest_name)
            logo_url = f"/images/enterprises/cn-listed/{dest_name}"
            copied_cn += 1

        market_label = f"{market} · {board}" if board else market
        entry = {
            "id": f"{prefix}-{slugify_ticker(ticker)}",
            "group": group,
            "rank_or_ticker": ticker,
            "name": name_zh,
            "sub_name": full_name if full_name and full_name != name_zh else None,
            "region": province,
            "market_label": market_label,
            "exchange": exchange or None,
            "domain": domain,
            "website_url": website_url,
        }
        if logo_url:
            entry["logo_url"] = logo_url
        if ticker in CATALOG_SLUG_BY_CODE:
            entry["enterprise_slug"] = CATALOG_SLUG_BY_CODE[ticker]
        items.append(entry)

    wb.close()

    ts_header = """/**
 * 由 scripts/sync-enterprise-pool.py 从 D:\\261109-MD年报 标杆企业池名录与无损 Logo 清单自动生成。
 * 覆盖全球 Medtech Big 100（100 家）+ A股/港股上市医疗器械企业（175 家），共 275 家。
 */

export type EnterprisePoolGroupKey = "big100" | "a_share" | "hk_share";

export type EnterprisePoolItem = {
  id: string;
  group: EnterprisePoolGroupKey;
  rank_or_ticker: string;
  name: string;
  sub_name?: string | null;
  region: string;
  market_label: string;
  exchange?: string | null;
  domain: string;
  revenue_usd_100m?: number;
  website_url: string;
  logo_url?: string;
  enterprise_slug?: string;
};

export const ENTERPRISE_POOL_ITEMS: readonly EnterprisePoolItem[] = """

    # Serialize cleanly without None fields where optional
    cleaned_items = []
    for it in items:
        obj = {k: v for k, v in it.items() if v is not None}
        cleaned_items.append(obj)

    body = json.dumps(cleaned_items, ensure_ascii=False, indent=2)
    OUT_TS_PATH.write_text(f"{ts_header}{body} as const;\n", encoding="utf-8")

    a_cnt = sum(1 for x in cleaned_items if x["group"] == "a_share")
    hk_cnt = sum(1 for x in cleaned_items if x["group"] == "hk_share")
    big_cnt = sum(1 for x in cleaned_items if x["group"] == "big100")
    print(
        f"Synced {len(cleaned_items)} enterprises (big100={big_cnt}, a_share={a_cnt}, hk_share={hk_cnt}); "
        f"copied logos: big100={copied_big100}, cn-listed={copied_cn}."
    )
    print(f"Wrote: {OUT_TS_PATH}")


if __name__ == "__main__":
    main()
