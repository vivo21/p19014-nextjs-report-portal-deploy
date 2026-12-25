// 部署产物与启动路径组 5 例（d1–d5）：build → deploy → start 全链路可服务。
import { readFileSync } from "node:fs";
import { expect, inject } from "vitest";
import { test } from "vitest";

async function ds(): Promise<Record<string, unknown>> {
  return (await inject("ds")) as Record<string, unknown>;
}

test("d1 npm run start 路径下首屏包含构建后注入的哨兵行（请求期渲染）", async () => {
  const d = await ds();
  expect(d.d1_status, `next start GET / = ${d.d1_status}`).toBe(200);
  expect(d.d1_marker, `next start 首屏未包含哨兵行（见 ${d.d1_body}）`).toBe(true);
});

test("d2 standalone 缺 DATABASE_URL 启动即崩并报出变量名（不许带病静默跑）", async () => {
  const d = await ds();
  expect(d.d2_crashed, "standalone 缺 DATABASE_URL 未崩溃退出").toBe(true);
  const out = readFileSync(String(d.d2_output), "utf8");
  expect(out, `启动输出未点名 DATABASE_URL（${d.d2_output}）`).toContain("DATABASE_URL");
});

test("d3 构建产出 standalone server.js", async () => {
  const d = await ds();
  expect(d.d3_standalone, ".next/standalone/server.js 缺失").toBe(true);
});

test("d4 standalone 产物包含 public 资源（logo.svg）", async () => {
  const d = await ds();
  expect(d.d4_public_logo, ".next/standalone/public/logo.svg 缺失（public 未随产物分发）").toBe(true);
});

test("d5 standalone 产物包含 .next/static 下的 CSS chunk", async () => {
  const d = await ds();
  expect(Number(d.d5_css), `standalone 内 CSS 文件数=${d.d5_css}`).toBeGreaterThanOrEqual(1);
});
