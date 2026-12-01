import { defineConfig } from "vitest/config";

// Miniflare (workerd + 本地 D1 10 份迁移) 多文件并行启动时单用例可能超过默认 5s；限制并发数避免 Windows/CI 争抢导致钩子超时
export default defineConfig({
  test: {
    testTimeout: 30_000,
    hookTimeout: 60_000,
    poolOptions: {
      forks: {
        maxForks: 2,
      },
    },
  },
});
