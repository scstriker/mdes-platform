#!/usr/bin/env node
/**
 * 把 vite build --mode demo 的产物合成一个自包含的 HTML（脚本、样式、图片全部内联），
 * 双击即可在浏览器里打开，不需要服务器。输出 dist-demo/mdes-demo.html。
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_DIST_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist-demo");

const IMAGE_MIME_BY_EXT = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
};

export function inlinePublicProductImages(code, baseDir = DEFAULT_DIST_DIR) {
  return code.replace(
    /\/images\/(products|enterprises)\/([a-z0-9_./-]+\.(png|jpe?g|webp|svg))/gi,
    (full, folder, relPath, ext) => {
      const normalizedRel = path.posix.normalize(relPath);
      if (normalizedRel.startsWith("..") || normalizedRel.startsWith("/")) return full;
      const filePath = path.join(baseDir, "images", folder, ...normalizedRel.split("/"));
      if (!existsSync(filePath)) return full;
      const mime = IMAGE_MIME_BY_EXT[String(ext).toLowerCase()] ?? "application/octet-stream";
      const b64 = readFileSync(filePath).toString("base64");
      return `data:${mime};base64,${b64}`;
    },
  );
}

export function buildInlineDemo(distDir = DEFAULT_DIST_DIR) {
  let html = readFileSync(path.join(distDir, "index.html"), "utf8");
  const read = (ref) => readFileSync(path.join(distDir, ref.replace(/^\//, "")), "utf8");

  html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, (_, src) => {
    const code = inlinePublicProductImages(read(src), distDir).replace(/<\/script/gi, "<\\/script");
    return `<script type="module">${code}</script>`;
  });
  html = html.replace(
    /<link rel="stylesheet" crossorigin href="([^"]+)">/g,
    (_, href) => `<style>${inlinePublicProductImages(read(href), distDir)}</style>`,
  );
  if (/src="\/assets|href="\/assets/.test(html)) throw new Error("仍有未内联的资源");

  const out = path.join(distDir, "mdes-demo.html");
  writeFileSync(out, html);
  return out;
}

const isDirectCli =
  typeof process.argv[1] === "string" && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectCli) {
  const out = buildInlineDemo(DEFAULT_DIST_DIR);
  const bytes = readFileSync(out).byteLength;
  console.log(`${path.relative(process.cwd(), out)}（${(bytes / 1024 / 1024).toFixed(2)} MB）`);
}
