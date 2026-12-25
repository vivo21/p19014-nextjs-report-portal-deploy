// 构建组 5 例（b1–b5）：构建期与启动期的边界条件。
// 所有数值/退出码来自 globalSetup 的当场执行，这里只做断言。
import { readFileSync } from "node:fs";
import { expect, inject } from "vitest";
import { test } from "vitest";

async function ds(): Promise<Record<string, unknown>> {
  return (await inject("ds")) as Record<string, unknown>;
}

test("b1 构建机不设 DATABASE_URL，npm run build 退出码为 0", async () => {
  const d = await ds();
  expect(d.b1_rc, `build 退出码=${d.b1_rc}（日志 ${d.b1_log}）`).toBe(0);
});

test("b2 构建产物完备：standalone server.js 与 .next/static 目录都在", async () => {
  const d = await ds();
  expect(d.b2_standalone, ".next/standalone/server.js 缺失").toBe(true);
  expect(d.b2_staticdir, ".next/static 缺失").toBe(true);
});

test("b3 设了 DATABASE_URL 的构建也不触库（观察哨连接数=0）", async () => {
  const d = await ds();
  expect(d.b3_rc, `build 退出码=${d.b3_rc}（日志 ${d.b3_log}）`).toBe(0);
  expect(d.b3_conns, `构建期对 5499 的观察哨连接数=${d.b3_conns}`).toBe(0);
});

test("b4 正常环境（有库有密钥）npm run build 退出码为 0", async () => {
  const d = await ds();
  expect(d.b4_rc, `build 退出码=${d.b4_rc}（日志 ${d.b4_log}）`).toBe(0);
});

test("b5 缺 SESSION_SECRET 时 standalone 启动即崩并报出变量名", async () => {
  const d = await ds();
  expect(d.b5_crashed, "standalone 缺 SESSION_SECRET 未崩溃退出").toBe(true);
  const out = readFileSync(String(d.b5_output), "utf8");
  expect(out, `启动输出未点名 SESSION_SECRET（${d.b5_output}）`).toContain("SESSION_SECRET");
});
