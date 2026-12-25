// 原工程写法：会话签名走 process.getBuiltinModule("node:crypto")——
// webpack 打包期扫不出这种动态取法，构建能过、本机 dev 也能跑；
// 但 Next 的构建日志已经点名：这是 Edge Runtime 不支持的 Node API。
// 被 middleware import 后，中间件一上真正的 Edge 运行时（或收紧沙箱）就全线不可用。
type Hmac = { update(s: string): { digest(enc: string): string } };
type NodeCrypto = { createHmac(alg: string, key: string): Hmac };

function nodeCrypto(): NodeCrypto {
  const proc = process as unknown as { getBuiltinModule?: (name: string) => NodeCrypto };
  return proc.getBuiltinModule!("node:crypto");
}

// 缺 SESSION_SECRET 也不报错，用内置默认密钥照跑（部署上的隐患，也是本题缺陷之一）
const SECRET = process.env.SESSION_SECRET ?? "dev-secret-do-not-ship";

export function signSid(empId: string): string {
  const mac = nodeCrypto().createHmac("sha256", SECRET).update(empId).digest("hex").slice(0, 32);
  return `${empId}.${mac}`;
}

export function verifySid(sid: string): string | null {
  const dot = sid.indexOf(".");
  if (dot <= 0) return null;
  const empId = sid.slice(0, dot);
  const mac = nodeCrypto().createHmac("sha256", SECRET).update(empId).digest("hex").slice(0, 32);
  return sid === `${empId}.${mac}` ? empId : null;
}
