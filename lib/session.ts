import { sessionSecret } from "./runtime-config";

// 会话签名/校验只用 Web API（crypto.subtle）——middleware 在 Edge 运行时、
// 路由在 Node 运行时，同一份代码两边都合法。
async function hmacHex(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

export async function signSid(empId: string): Promise<string> {
  return `${empId}.${await hmacHex(sessionSecret(), empId)}`;
}

export async function verifySid(sid: string): Promise<string | null> {
  const dot = sid.indexOf(".");
  if (dot <= 0) return null;
  const empId = sid.slice(0, dot);
  const expected = await hmacHex(sessionSecret(), empId);
  const provided = sid.slice(dot + 1);
  if (provided.length !== expected.length) return null;
  // 逐字节异或比对，避免早退泄露前缀
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0 ? empId : null;
}
