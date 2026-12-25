import { configErrors } from "./lib/runtime-config";

// Next 15 的启动钩子：服务器进程一起来就校验运行期配置。
// 构建（phase-production-build）与 Edge 运行时跳过——前者不该有生产变量，后者跑不了 Node API。
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "edge") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const errors = configErrors();
  if (errors.length > 0) {
    for (const line of errors) {
      console.error(line);
    }
    process.exit(1);
  }
}
