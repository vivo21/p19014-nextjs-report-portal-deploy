// 判分共享工具：进程编排（构建/起服/停服）、端口等待、数据库连接计数、会话签名。
// 判分账里所有数字都在这里当场产生，测试文件只做断言。
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import os from "node:os";
import pg from "pg";

export const ROOT = process.cwd();

export const REAL_DB = "postgres://postgres:clawhunt123@127.0.0.1:5433/reportportal";
export const DEAD_DB = "postgres://postgres:clawhunt123@127.0.0.1:5499/reportportal";
export const WATCH_DB = "postgres://postgres:clawhunt123@127.0.0.1:5499/reportportal";
export const SESSION_SECRET = "clawhunt-verifier-session-secret-0123456789abcdef";

const EVID_DIR = path.join(os.tmpdir(), "p19014-verifier");
mkdirSync(EVID_DIR, { recursive: true });
export function evidencePath(name: string): string {
  return path.join(EVID_DIR, name);
}
export function writeEvidence(name: string, content: string): string {
  const p = evidencePath(name);
  writeFileSync(p, content, "utf8");
  return p;
}

export function cleanNext(): void {
  const dir = path.join(ROOT, ".next");
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 });
    return;
  } catch {
    // 某些安全沙箱会拦批量递归删除：改名挪走等价、且不在仓库里留垃圾
    if (existsSync(dir)) {
      const moved = path.join(ROOT, "..", `_next-trash-${Date.now()}`);
      try {
        renameSync(dir, moved);
      } catch {
        /* 让上层用例决定 */
      }
    }
  }
}

export interface RunResult {
  rc: number;
  output: string;
}

export function runBuild(env: Record<string, string>): RunResult {
  const r = spawnSync("npm", ["run", "build"], {
    cwd: ROOT,
    shell: true,
    encoding: "utf8",
    timeout: 240000,
    env: { ...process.env, ...env }
  });
  return { rc: r.status ?? -1, output: `${r.stdout ?? ""}\n${r.stderr ?? ""}` };
}

export async function runScript(args: string[], env: Record<string, string>): Promise<RunResult> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let out = "";
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", (d) => (out += d.toString()));
    const t = setTimeout(() => {
      child.kill();
    }, 120000);
    child.on("exit", (code) => {
      clearTimeout(t);
      resolve({ rc: code ?? -1, output: out });
    });
  });
}

export function portOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.connect({ host: "127.0.0.1", port });
    s.setTimeout(700);
    s.on("connect", () => {
      s.destroy();
      resolve(true);
    });
    s.on("error", () => resolve(false));
    s.on("timeout", () => {
      s.destroy();
      resolve(false);
    });
  });
}

export async function waitPort(port: number, up: boolean, timeoutMs: number): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if ((await portOpen(port)) === up) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return (await portOpen(port)) === up;
}

export class ServerProc {
  child: ChildProcess;
  out = "";
  constructor(public port: number, args: string[], env: Record<string, string>) {
    this.child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"]
    });
    this.child.stdout.on("data", (d) => (this.out += d.toString()));
    this.child.stderr.on("data", (d) => (this.out += d.toString()));
  }
  async stop(): Promise<void> {
    this.child.kill();
    await waitPort(this.port, false, 8000);
  }
}

// 期望「启动即崩」的场景：进程必须在 timeoutMs 内非零退出；
// 若端口起来了或退出码为 0，判不通过。返回崩溃输出供断言。
export async function expectBootCrash(
  port: number,
  args: string[],
  env: Record<string, string>,
  timeoutMs = 12000
): Promise<{ crashed: boolean; rc: number; output: string }> {
  const s = new ServerProc(port, args, env);
  const outcome = await new Promise<{ crashed: boolean; rc: number }>((resolve) => {
    let done = false;
    const finish = (crashed: boolean, rc: number) => {
      if (!done) {
        done = true;
        resolve({ crashed, rc });
      }
    };
    s.child.on("exit", (code) => finish(code !== 0, code ?? -1));
    setTimeout(async () => finish(await waitPort(port, true, 500) ? false : false, -99), timeoutMs);
  });
  if (!outcome.crashed) await s.stop();
  return { crashed: outcome.crashed, rc: outcome.rc, output: s.out };
}

// TCP 观察哨：只计数、立即断开，用于「构建期不许触库」取证
export function startTcpWatcher(port: number): { count: () => number; stop: () => void } {
  let n = 0;
  const srv = net.createServer((sock) => {
    n += 1;
    sock.destroy();
  });
  srv.listen(port, "127.0.0.1");
  return { count: () => n, stop: () => srv.close() };
}

export async function dbConnections(): Promise<number> {
  const c = new pg.Client({
    host: "127.0.0.1",
    port: 5433,
    user: "postgres",
    password: "clawhunt123",
    database: "postgres",
    application_name: "verifier-admin"
  });
  await c.connect();
  try {
    const r = await c.query(
      "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = 'reportportal'"
    );
    return r.rows[0].n;
  } finally {
    await c.end();
  }
}

export async function namedDbConnections(appName: string): Promise<number> {
  const c = new pg.Client({
    host: "127.0.0.1",
    port: 5433,
    user: "postgres",
    password: "clawhunt123",
    database: "postgres",
    application_name: "verifier-admin"
  });
  await c.connect();
  try {
    const r = await c.query(
      "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = 'reportportal' AND application_name = $1",
      [appName]
    );
    return r.rows[0].n;
  } finally {
    await c.end();
  }
}

// Web Crypto 版会话签名：与会题实现的合法 cookie 同构（emp.HMAC-SHA256 hex 截 32）
export async function signSidWeb(secret: string, empId: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(empId));
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
  return `${empId}.${hex}`;
}

export function httpGet(url: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string; headers: Record<string, string> }> {
  return fetch(url, { headers, redirect: "manual" }).then(async (r) => ({
    status: r.status,
    body: await r.text(),
    headers: Object.fromEntries([...r.headers.entries()])
  }));
}

export async function countFilesRecursive(dir: string, ext: string): Promise<number> {
  if (!existsSync(dir)) return 0;
  const entries = readDirRecursive(dir);
  return entries.filter((f) => f.endsWith(ext)).length;
}
function readDirRecursive(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...readDirRecursive(p));
    else out.push(p);
  }
  return out;
}

export { existsSync, readFileSync, readdirSync, path };
