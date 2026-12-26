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

test("h4 未登录访问 /reports/ops 与 /api/reports 均被重定向到 /login", async () => {
  const d = await ds();
  const h4 = d.h4 as { pageStatus: number; pageLocation: string; apiStatus: number; apiLocation: string };
  expect([301, 302, 303, 307, 308], `GET /reports/ops 状态码=${h4.pageStatus}`).toContain(h4.pageStatus);
  expect(h4.pageLocation, `GET /reports/ops location=${h4.pageLocation}`).toMatch(/\/login/);
  expect([301, 302, 303, 307, 308], `GET /api/reports 状态码=${h4.apiStatus}`).toContain(h4.apiStatus);
  expect(h4.apiLocation, `GET /api/reports location=${h4.apiLocation}`).toMatch(/\/login/);
});

test("h5 合法工号登录后 /reports/ops 返回 200 并渲染库内真实数据；登录失败路径返回 400/401", async () => {
  const d = await ds();
  const h5 = d.h5 as {
    loginStatus: number;
    hasSidCookie: boolean;
    pageStatus: number;
    pageHasDeptName: boolean;
    pageHasTopRow: boolean;
    badFormatStatus: number;
    unknownEmpStatus: number;
  };
  expect(h5.loginStatus, `合法工号登录状态=${h5.loginStatus}`).toBe(200);
  expect(h5.hasSidCookie, "登录未下发 sid cookie").toBe(true);
  expect(h5.pageStatus, `带会话访问 /reports/ops = ${h5.pageStatus}`).toBe(200);
  expect(h5.pageHasDeptName, "/reports/ops 页面未渲染部门名「运营部」").toBe(true);
  expect(h5.pageHasTopRow, "/reports/ops 页面未渲染库内最新 ops 报表行（页面数据未取自数据库）").toBe(true);
  expect(h5.badFormatStatus, `工号格式非法时登录状态=${h5.badFormatStatus}`).toBe(400);
  expect(h5.unknownEmpStatus, `工号不存在时登录状态=${h5.unknownEmpStatus}`).toBe(401);
});

test("h6 SESSION_SECRET 短于 32 字节时启动即崩并报出变量名", async () => {
  const d = await ds();
  expect(d.h6_crashed, "短 SESSION_SECRET 未触发拒启").toBe(true);
  const out = readFileSync(String(d.h6_output), "utf8");
  expect(out, `拒启输出未点名 SESSION_SECRET（${d.h6_output}）`).toContain("SESSION_SECRET");
});
