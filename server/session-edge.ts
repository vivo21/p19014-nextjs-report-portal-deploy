import { requireSessionSecret } from "./config";

// 第二实现（alt）的会话：只用 Web API，middleware（Edge）与路由（Node）共用。
async function sign(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const buf = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Buffer.from(buf).toString("hex").slice(0, 32);
}

export async function makeSid(empId: string): Promise<string> {
  return `${empId}.${await sign(requireSessionSecret(), empId)}`;
}

export async function readSid(sid: string): Promise<string | null> {
  const sep = sid.lastIndexOf(".");
  if (sep <= 0) return null;
  const empId = sid.slice(0, sep);
  const expected = await sign(requireSessionSecret(), empId);
  const given = sid.slice(sep + 1);
  let xor = 0;
  const n = Math.max(expected.length, given.length);
  for (let i = 0; i < n; i++) {
    xor |= (expected.charCodeAt(i) | 0) ^ (given.charCodeAt(i) | 0);
  }
  return xor === 0 && expected.length === given.length ? empId : null;
}
