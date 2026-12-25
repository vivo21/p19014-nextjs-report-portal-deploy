// 第二实现（alt）的配置层：启动与取数入口都会先过这里。
// 与 solution 分支同一契约：缺哪个变量报哪个名字；密钥长度有下限。

function missing(name: string): never {
  throw new Error(`CONFIG_MISSING: ${name} 未设置`);
}

export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) missing("DATABASE_URL");
  return url;
}

export function requireSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) missing("SESSION_SECRET");
  if (new TextEncoder().encode(secret).length < 32) {
    throw new Error("CONFIG_INVALID: SESSION_SECRET 至少 32 字节");
  }
  return secret;
}

export function startupErrors(): string[] {
  const out: string[] = [];
  try {
    requireDatabaseUrl();
  } catch (e) {
    out.push(String((e as Error).message));
  }
  try {
    requireSessionSecret();
  } catch (e) {
    out.push(String((e as Error).message));
  }
  return out;
}
