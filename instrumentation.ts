import { startupErrors } from "./server/config";

// 第二实现（alt）的 fail-fast：与契约同——构建与 Edge 跳过，其余进程启动即校验。
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "edge") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const errs = startupErrors();
  if (errs.length) {
    errs.forEach((line) => console.error(line));
    process.exit(1);
  }
}
