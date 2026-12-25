import { Pool } from "pg";
import { databaseUrl } from "./runtime-config";

// 全进程唯一连接池：模块级单例，参数集中治理。
// max=10 是连接预算的硬上限；连接带 application_name 便于运维侧辨识与回收。
let pool: Pool | undefined;

export function db(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: databaseUrl(),
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      application_name: "reportportal"
    });
  }
  return pool;
}
