#!/usr/bin/env node
/**
 * 页面截图自查：核心门户与管理页 × 桌面 1440 / 手机 390 × 浅色 / 深色，整页截图。
 *
 * 前置：API 与 Web dev/preview server 已启动（可选：演示数据已导入）。
 * 用法：node apps/web/scripts/page-screenshots.cjs [输出目录]
 * 可选过滤：ONLY_PAGES=registrations,products,product-umr-jupiter,enterprise-united-imaging,system-02
 * 注意：自查截图严禁提交入 Git 仓库，请输出至仓库外临时目录。
 */
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://127.0.0.1:5173";
const OUT = path.resolve(process.argv[2] || "docs/screenshots/phase3");
const ONLY_SET = process.env.ONLY_PAGES
  ? new Set(
      process.env.ONLY_PAGES.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    )
  : null;

/** @type {[string, string, ((page: import('playwright').Page) => Promise<void>)?][]} */
const PAGES = [
  ["overview", "/"],
  ["registrations", "/regulation/registrations"],
  ["products", "/products"],
  ["product-umr-jupiter", "/products/umr-jupiter"],
  ["enterprise-united-imaging", "/enterprises/united-imaging"],
  ["system", "/system"],
  ["system-01", "/system/01"],
  ["system-02", "/system/02"],
  ["admin-overview", "/admin"],
  [
    "admin-import-validate",
    "/admin/import?seq=01",
    async (page) => {
      // 演示步：上传样例后进入校验（字段对照并入校验步）
      const sample = path.resolve(__dirname, "../../../data/samples/trd_sample.csv");
      if (!fs.existsSync(sample)) return;
      await page.locator('input[type="file"]').first().setInputFiles(sample);
      await page.getByRole("button", { name: /进入校验|下一步/ }).first().click({ timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(400);
    },
  ],
  [
    "admin-import-file",
    "/admin/import?seq=24",
    async (page) => {
      await page.getByRole("button", { name: /下一步|进入/ }).first().click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(400);
    },
  ],
];
const TARGET_PAGES = ONLY_SET ? PAGES.filter(([name]) => ONLY_SET.has(name)) : PAGES;
const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
};

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const [device, opts] of Object.entries(DEVICES)) {
      for (const theme of ["light", "dark"]) {
        const ctx = await browser.newContext({ ...opts, deviceScaleFactor: 1, locale: "zh-CN" });
        await ctx.addInitScript((t) => localStorage.setItem("mdes-theme", t), theme);
        const page = await ctx.newPage();
        for (const [name, route, setup] of TARGET_PAGES) {
          await page.goto(BASE + route);
          await page.waitForLoadState("networkidle");
          if (setup) await setup(page);
          await page.waitForTimeout(700);
          const file = path.join(OUT, `${name}-${device}-${theme}.png`);
          await page.screenshot({ path: file, fullPage: true });
          console.log(file);
        }
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});