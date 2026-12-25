import { defineConfig } from "vitest/config";

// 判分器专用配置：globalSetup 负责构建、起服、压测编排；
// 测试文件按字母序串行（fileParallelism:false），共享 provide 注入的判分状态。
export default defineConfig({
  test: {
    include: ["verifier/**/*.test.ts"],
    globalSetup: ["./verifier/global-setup.mts"],
    pool: "threads",
    fileParallelism: false,
    sequence: { concurrent: false },
    testTimeout: 30000,
    hookTimeout: 600000
  }
});
