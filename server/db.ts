import { Pool } from "pg";
import { requireDatabaseUrl } from "./config";

// 第二实现（alt）的连接池：globalThis 缓存（热重载/dev 复用同一池），
// 并注册 SIGTERM 优雅收尾；参数与 solution 分支同契约。
declare global {
  // eslint-disable-next-line no-var
  var __reportportalPool: Pool | undefined;
}

export function pool(): Pool {
  if (!globalThis.__reportportalPool) {
    globalThis.__reportportalPool = new Pool({
      connectionString: requireDatabaseUrl(),
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      keepAlive: true,
      application_name: "reportportal"
    });
  }
  return globalThis.__reportportalPool;
}

if (process.env.NEXT_RUNTIME !== "edge") {
  process.on("SIGTERM", () => {
    void globalThis.__reportportalPool?.end().catch(() => undefined);
  });
}
