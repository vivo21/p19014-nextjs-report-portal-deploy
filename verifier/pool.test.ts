// 连接池组 6 例（p1–p6）：并发受控、用完回池、慢查询不饿死快查询、连接可辨识。
// 所有计数在 globalSetup 压测阶段当场从 pg_stat_activity 读取，这里只做断言。
import { expect, inject } from "vitest";
import { test } from "vitest";

async function ds(): Promise<Record<string, unknown>> {
  return (await inject("ds")) as Record<string, unknown>;
}

test("p1 50 并发报表请求全部 200", async () => {
  const d = await ds();
  expect(d.p1_all200, `并发响应状态集合=${JSON.stringify(d.p1_statuses)}`).toBe(true);
});

test("p2 50 并发期间 reportportal 库的连接峰值不超过 12", async () => {
  const d = await ds();
  expect(Number(d.p2_max), `连接峰值=${d.p2_max}`).toBeLessThanOrEqual(12);
});

test("p3 并发退去 2.5s 后连接回落到 10 以内（连接归还池而非泄漏）", async () => {
  const d = await ds();
  expect(Number(d.p3_after), `静置后连接数=${d.p3_after}`).toBeLessThanOrEqual(10);
});

test("p4 5 个慢查询并发时快查询不被饿死（全部 200 且最快批次小于 1200ms）", async () => {
  const d = await ds();
  expect(d.p4_all200, "慢/快查询存在非 200 响应").toBe(true);
  expect(Number(d.p4_fast_ms), `快查询批次耗时=${d.p4_fast_ms}ms`).toBeLessThan(1200);
});

test("p5 20 个顺序请求后（静置 1.5s）连接数仍不超过 10（禁止请求内新建池）", async () => {
  const d = await ds();
  expect(Number(d.p5_after), `顺序请求后连接数=${d.p5_after}`).toBeLessThanOrEqual(10);
});

test("p6 连接带 reportportal 的 application_name（运维可辨识与治理）", async () => {
  const d = await ds();
  expect(Number(d.p6_named), `application_name='reportportal' 的连接数=${d.p6_named}`).toBeGreaterThanOrEqual(1);
});
