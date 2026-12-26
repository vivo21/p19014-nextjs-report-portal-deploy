// 连接池组 6 例（p1–p6）：并发受控、用完回池、慢查询不饿死快查询、连接可辨识。
// 所有计数在 globalSetup 压测阶段当场从 pg_stat_activity 读取，这里只做断言。
import { expect, inject } from "vitest";
import { test } from "vitest";

async function ds(): Promise<Record<string, unknown>> {
  return (await inject("ds")) as Record<string, unknown>;
}

test("p1 50 并发报表请求全部 200，且过滤/搜索/排序/分页/CSV 数据契约保持正确", async () => {
  const d = await ds();
  expect(d.p1_all200, `并发响应状态集合=${JSON.stringify(d.p1_statuses)}`).toBe(true);
  const c = d.contract as {
    expected: { opsTotal: number; qTotal: number; topOpsId: number };
    opsPage1: { status: number; total: number; rowsLen: number; depts: string[]; ids: number[] };
    opsPage2Ids: number[];
    q: { status: number; total: number; rowsLen: number; allMatch: boolean };
    sortAmountDesc: number[];
    sortQtyAsc: number[];
    unknownDept: { status: number; total: number; rowsLen: number };
    export: { status: number; contentType: string; xTotal: string; header: string; dataLines: number; allOps: boolean };
  };

  // 部门过滤 + 分页：total 与库内口径一致、每页 5 行且全为 ops、两页不重叠
  expect(c.opsPage1.status, `GET /api/reports?dept=ops 状态=${c.opsPage1.status}`).toBe(200);
  expect(c.opsPage1.total, `dept=ops total=${c.opsPage1.total}，库内应为 ${c.expected.opsTotal}`).toBe(c.expected.opsTotal);
  expect(c.opsPage1.rowsLen, "dept=ops&page_size=5 返回行数").toBe(5);
  expect(c.opsPage1.depts, `dept=ops 返回行的 dept 集合=${JSON.stringify(c.opsPage1.depts)}`).toEqual(["ops"]);
  expect(c.opsPage2Ids.filter((id) => c.opsPage1.ids.includes(id)), "page=2 与 page=1 返回了重复行").toHaveLength(0);

  // q 搜索：total 与库内一致、行数受 page_size 约束、每行命中关键字
  expect(c.q.status, `GET /api/reports?q=营收 状态=${c.q.status}`).toBe(200);
  expect(c.q.total, `dept=ops&q=营收 total=${c.q.total}，库内应为 ${c.expected.qTotal}`).toBe(c.expected.qTotal);
  expect(c.q.total, "q=营收 在种子数据里应有命中").toBeGreaterThan(0);
  expect(c.q.rowsLen, "q=营收&page_size=100 返回行数").toBe(Math.min(c.expected.qTotal, 100));
  expect(c.q.allMatch, "q=营收 返回了不匹配关键字的行").toBe(true);

  // 排序：amount_desc 单调不增、qty_asc 单调不减
  expect(c.sortAmountDesc.length, "sort=amount_desc 未返回行").toBeGreaterThan(1);
  for (let i = 1; i < c.sortAmountDesc.length; i++) {
    expect(
      c.sortAmountDesc[i - 1],
      `amount_desc 第 ${i} 行 ${c.sortAmountDesc[i - 1]} 小于第 ${i + 1} 行 ${c.sortAmountDesc[i]}`
    ).toBeGreaterThanOrEqual(c.sortAmountDesc[i]);
  }
  expect(c.sortQtyAsc.length, "sort=qty_asc 未返回行").toBeGreaterThan(1);
  for (let i = 1; i < c.sortQtyAsc.length; i++) {
    expect(
      c.sortQtyAsc[i - 1],
      `qty_asc 第 ${i} 行 ${c.sortQtyAsc[i - 1]} 大于第 ${i + 1} 行 ${c.sortQtyAsc[i]}`
    ).toBeLessThanOrEqual(c.sortQtyAsc[i]);
  }

  // 未知部门：空结果而非报错
  expect(c.unknownDept.status, "dept=not-a-dept 状态码").toBe(200);
  expect(c.unknownDept.total, "dept=not-a-dept total").toBe(0);
  expect(c.unknownDept.rowsLen, "dept=not-a-dept rows 行数").toBe(0);

  // CSV 导出：状态、类型、总数头、表头、行数、部门列逐项核对
  expect(c.export.status, `GET /api/reports/export?dept=ops 状态=${c.export.status}`).toBe(200);
  expect(c.export.contentType, `导出 content-type=${c.export.contentType}`).toContain("text/csv");
  expect(Number(c.export.xTotal), `x-report-total=${c.export.xTotal}，库内应为 ${c.expected.opsTotal}`).toBe(c.expected.opsTotal);
  expect(c.export.header, "CSV 表头").toBe("id,dept,metric,amount,qty,region,channel,status,title");
  expect(c.export.dataLines, "CSV 数据行数").toBe(Math.min(c.expected.opsTotal, 1000));
  expect(c.export.allOps, "CSV 含非 ops 行").toBe(true);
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
