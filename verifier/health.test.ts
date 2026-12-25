// 健康检查与中间件组 6 例（h1–h6）。
import { readFileSync } from "node:fs";
import { expect, inject } from "vitest";
import { test } from "vitest";
import { httpGet } from "./harness.mts";

async function ds(): Promise<Record<string, unknown>> {
  return (await inject("ds")) as Record<string, unknown>;
}

test("h1 /api/healthz 返回 200，db=up 且带数据库版本", async () => {
  const d = await ds();
  const r = await httpGet(`http://127.0.0.1:${d.S_PORT}/api/healthz`);
  expect(r.status, `GET /api/healthz = ${r.status}`).toBe(200);
  const j = JSON.parse(r.body);
  expect(j.db, `healthz.db=${j.db}`).toBe("up");
  expect(String(j.version), `healthz.version=${j.version}`).toMatch(/17/);
});

test("h2 库不可达时 healthz 返回 503 并报告 db 状态", async () => {
  const d = await ds();
  expect(d.h2_status, `/api/healthz（库不可达）= ${d.h2_status}`).toBe(503);
  const body = readFileSync(String(d.h2_body), "utf8");
  expect(body, `healthz 响应未包含 db 字段（${d.h2_body}）`).toContain("db");
});

test("h3 middleware 依赖图不含 Node 专属取法，构建日志无 Edge Runtime 警告", async () => {
  const d = await ds();
  expect(d.middleware_dirty, `middleware 依赖图含 Node API 的文件: ${JSON.stringify(d.middleware_dirty)}`).toHaveLength(0);
  expect(d.b4_edge_warning, "构建日志出现 not supported in the Edge Runtime 警告").toBe(false);
});

test("h4 未登录访问 /reports/ops 被重定向到 /login", async () => {
  const d = await ds();
  const r = await httpGet(`http://127.0.0.1:${d.S_PORT}/reports/ops`);
  expect([301, 302, 303, 307, 308], `状态码=${r.status}`).toContain(r.status);
  expect(r.headers.location ?? "", `location=${r.headers.location}`).toMatch(/\/login/);
});

test("h5 合法会话登录后 /reports/ops 返回 200", async () => {
  const d = await ds();
  const base = `http://127.0.0.1:${d.S_PORT}`;
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ emp_id: "E1001" }),
    redirect: "manual"
  });
  expect(res.status, `登录接口状态=${res.status}`).toBe(200);
  const setCookie = res.headers.get("set-cookie") ?? "";
  expect(setCookie, "登录未下发 sid cookie").toContain("sid=");
  const cookie = setCookie.split(";")[0];
  const page = await httpGet(`${base}/reports/ops`, { cookie });
  expect(page.status, `带会话访问 /reports/ops = ${page.status}`).toBe(200);
});

test("h6 SESSION_SECRET 短于 32 字节时启动即崩并报出变量名", async () => {
  const d = await ds();
  expect(d.h6_crashed, "短 SESSION_SECRET 未触发拒启").toBe(true);
  const out = readFileSync(String(d.h6_output), "utf8");
  expect(out, `拒启输出未点名 SESSION_SECRET（${d.h6_output}）`).toContain("SESSION_SECRET");
});
