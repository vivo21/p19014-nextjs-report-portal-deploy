// 合成数据种子：4 部门、30 查看者、1200 条报表（SEED=20261224 可复现）。
// 幂等：先建表（IF NOT EXISTS）再清空重灌。凭据走环境变量，默认指向本机 5433。
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

const SEED = Number(process.env.SEED ?? 20261224);
const here = path.dirname(fileURLToPath(import.meta.url));
const ddl = readFileSync(path.join(here, "..", "migrations", "001_reports.sql"), "utf8");

// mulberry32：不依赖 Math.random，跨机器逐行一致
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rnd = mulberry32(SEED);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

const DEPTS = [
  { id: 1, code: "ops", name: "运营部" },
  { id: 2, code: "fin", name: "财务部" },
  { id: 3, code: "mkt", name: "市场部" },
  { id: 4, code: "svc", name: "客服部" }
];
const METRICS = ["营收", "成本", "毛利", "客单价", "转化率", "退费率", "工单量", "响应时长"];
const REGIONS = ["华东", "华南", "华北", "西南", "东北", "西北", "华中", "港澳台区"];
const CHANNELS = ["直营", "经销", "线上", "大客户", "渠道A", "渠道B"];
const STATUSES = ["draft", "reviewed", "published"];

const client = new pg.Client({
  host: process.env.PGHOST ?? "127.0.0.1",
  port: Number(process.env.PGPORT ?? 5433),
  user: process.env.PGUSER ?? "postgres",
  password: process.env.PGPASSWORD ?? "clawhunt123",
  database: process.env.PGDATABASE ?? "reportportal"
});

await client.connect();
await client.query(ddl);
await client.query("TRUNCATE reports, viewers, departments RESTART IDENTITY CASCADE");

for (const d of DEPTS) {
  await client.query("INSERT INTO departments(id, code, name) VALUES ($1,$2,$3)", [d.id, d.code, d.name]);
}

const viewers = [];
for (let i = 1; i <= 30; i++) {
  const dept = DEPTS[i % DEPTS.length];
  const v = {
    id: i,
    emp_id: `E${String(1000 + i)}`,
    name: `查看者${String(i).padStart(2, "0")}`,
    dept_id: dept.id,
    email: `viewer${i}@example.invalid`
  };
  viewers.push(v);
  await client.query(
    "INSERT INTO viewers(id, emp_id, name, dept_id, email) VALUES ($1,$2,$3,$4,$5)",
    [v.id, v.emp_id, v.name, v.dept_id, v.email]
  );
}

const VALUES_PER_DEPT = 300;
for (let i = 1; i <= 1200; i++) {
  const dept = DEPTS[(i - 1) % DEPTS.length];
  const viewer = viewers[Math.floor(rnd() * viewers.length)];
  const month = 1 + ((i - 1) % 12);
  const day = 1 + Math.floor(rnd() * 27);
  const row = {
    dept_id: dept.id,
    viewer_id: viewer.id,
    period_start: `2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    period_end: `2026-${String(month).padStart(2, "0")}-${String(Math.min(day + 3, 28)).padStart(2, "0")}`,
    metric: pick(METRICS),
    amount: Math.round((100 + rnd() * 9900) * 100) / 100,
    qty: 1 + Math.floor(rnd() * 500),
    region: pick(REGIONS),
    channel: pick(CHANNELS),
    status: pick(STATUSES),
    title: `${dept.name}·${pick(METRICS)}·2026-${String(month).padStart(2, "0")}`,
    note: rnd() < 0.3 ? "合成备注样本" : null,
    created_by: viewer.emp_id,
    source: `synthetic-${SEED}`,
    reviewed_by: rnd() < 0.6 ? pick(viewers).emp_id : null
  };
  await client.query(
    `INSERT INTO reports(dept_id, viewer_id, period_start, period_end, metric, amount, qty,
       region, channel, status, title, note, created_by, source, reviewed_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [row.dept_id, row.viewer_id, row.period_start, row.period_end, row.metric, row.amount, row.qty,
     row.region, row.channel, row.status, row.title, row.note, row.created_by, row.source, row.reviewed_by]
  );
}

const counts = await client.query(`
  SELECT (SELECT count(*) FROM departments)::int AS departments,
         (SELECT count(*) FROM viewers)::int AS viewers,
         (SELECT count(*) FROM reports)::int AS reports`);
await client.end();
console.log(JSON.stringify({ seed: SEED, values_per_dept: VALUES_PER_DEPT, ...counts.rows[0] }));
