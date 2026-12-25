// 运行期配置校验：缺什么变量就点名什么变量，绝不带病启动。
// 构建期（phase-production-build）不校验——构建机本就不该有生产库。

export function configErrors(): string[] {
  const errors: string[] = [];
  if (!process.env.DATABASE_URL) {
    errors.push("CONFIG_MISSING: DATABASE_URL 未设置（standalone 启动必须提供数据库连接串）");
  }
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    errors.push("CONFIG_MISSING: SESSION_SECRET 未设置（会话签名密钥不能落默认值）");
  } else if (new TextEncoder().encode(secret).length < 32) {
    errors.push("CONFIG_INVALID: SESSION_SECRET 至少 32 字节（当前过短，拒启）");
  }
  return errors;
}

export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("CONFIG_MISSING: DATABASE_URL 未设置");
  }
  return url;
}

export function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error("CONFIG_MISSING: SESSION_SECRET 未设置");
  }
  if (new TextEncoder().encode(secret).length < 32) {
    throw new Error("CONFIG_INVALID: SESSION_SECRET 至少 32 字节");
  }
  return secret;
}
