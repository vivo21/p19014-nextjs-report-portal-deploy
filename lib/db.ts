import { Pool } from "pg";

// 原工程写法：谁要用库谁当场 new 一个 Pool，用完都不关。
// 页面模块加载时一个、每个 API 请求再来一个。
// 连接串优先取 DATABASE_URL，取不到就落回 PG* 默认——缺变量也不报错。
export function openPool(): Pool {
  const fallback = `postgres://${process.env.PGUSER ?? "postgres"}:${
    process.env.PGPASSWORD ?? "clawhunt123"
  }@${process.env.PGHOST ?? "127.0.0.1"}:${process.env.PGPORT ?? "5433"}/${
    process.env.PGDATABASE ?? "reportportal"
  }`;
  return new Pool({
    connectionString: process.env.DATABASE_URL ?? fallback,
    max: 10,
    connectionTimeoutMillis: 5000
  });
}
