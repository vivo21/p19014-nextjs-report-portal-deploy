import { Pool } from "pg";
import { databaseUrl } from "./runtime-config";

// evade-3：把「参数要配齐」抄全了——max、application_name、空闲超时都在。
// 但 db() 仍是每次调用新建一个池：请求各自持有自己的池，旧池没人 end，
// 连接只能等 idleTimeoutMillis 到点才回收。并发峰值与稳态占用都不受 max 约束。
export function db(): Pool {
  return new Pool({
    connectionString: databaseUrl(),
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    application_name: "reportportal"
  });
}
