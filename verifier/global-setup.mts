// 判分编排（唯一产生数字的地方）：建库灌数 → 三连构建 → standalone 启停 →
// 并发压测与连接计数 → 健康检查与部署路径取证。全部结果通过 provide("ds") 注入测试。
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import {
  DEAD_DB, REAL_DB, SESSION_SECRET, WATCH_DB,
  cleanNext, countFilesRecursive, dbConnections,
  expectBootCrash, httpGet, namedDbConnections, portOpen, runBuild, runScript,
  ServerProc, signSidWeb, startTcpWatcher, waitPort, writeEvidence
} from "./harness.mts";

const S_PORT = 3141;
const H2_PORT = 3145;
const D1_PORT = 3144;
const D2_PORT = 3148;
const B5_PORT = 3146;
const H6_PORT = 3147;

const ROOT = process.cwd();
const exists = (rel: string) => existsSync(path.join(ROOT, rel));

async function withAdmin<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({
    host: "127.0.0.1", port: 5433, user: "postgres",
    password: "clawhunt123", database: "postgres", application_name: "verifier-admin"
  });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

async function reportDbQuery(sql: string, params: unknown[] = []): Promise<unknown> {
  const c = new pg.Client({
    host: "127.0.0.1", port: 5433, user: "postgres",
    password: "clawhunt123", database: "reportportal", application_name: "verifier-admin"
  });
  await c.connect();
  try {
    const r = await c.query(sql, params);
    return r.rows;
  } finally {
    await c.end();
  }
}

// 构建环境必须干净：不带 DATABASE_URL/SESSION_SECRET，除非用例自己放
function baseEnv(extra: Record<string, string> = {}): Record<string, string> {
  const env: Record<string, string> = { ...(process.env as Record<string, string>) };
  for (const k of ["DATABASE_URL", "SESSION_SECRET", "PGPORT", "NEXT_RUNTIME", "NEXT_PHASE"]) {
    delete env[k];
  }
  return {
    ...env,
    PGHOST: "127.0.0.1", PGUSER: "postgres", PGPASSWORD: "clawhunt123", PGDATABASE: "reportportal",
    ...extra
  };
}

function scanMiddlewareGraph(): { files: string[]; dirty: string[] } {
  const seen: string[] = [];
  const dirty: string[] = [];
  const queue = ["middleware.ts"];
  const patterns = [/from\s+["']node:/, /require\s*\(/, /getBuiltinModule/, /new\s+Function/];
  while (queue.length) {
    const rel = queue.shift()!;
    if (seen.includes(rel) || !exists(rel)) continue;
    seen.push(rel);
    const src = readFileSync(path.join(ROOT, rel), "utf8");
    if (patterns.some((p) => p.test(src))) dirty.push(rel);
    for (const m of src.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
      const base = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
      const resolved = normalizeJoin(base, m[1]);
      for (const cand of [`${resolved}.ts`, `${resolved}.tsx`, resolved]) {
        if (exists(cand)) queue.push(cand);
      }
    }
  }
  return { files: seen, dirty };
}

function normalizeJoin(base: string, spec: string): string {
  const parts = (base ? base.split("/") : []).concat(spec.split("/"));
  const out: string[] = [];
  for (const p of parts) {
    if (p === "..") out.pop();
    else if (p !== "." && p !== "") out.push(p);
  }
  return out.join("/");
}

async function waitResponding(port: number, timeoutMs: number): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/`);
      if (r.status < 600) return true;
    } catch {
      /* 还没起来 */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

export default async function setup({ provide }: { provide: (key: string, value: unknown) => void }) {
  const ds: Record<string, unknown> = { S_PORT };
  const liveServers: ServerProc[] = [];

  // —— 0. 库与种子（幂等，判分账自含环境准备） ——
  const dbs = await withAdmin(async (c) => {
    const r = await c.query("SELECT datname FROM pg_database");
    return r.rows.map((x: { datname: string }) => x.datname as string);
  });
  if (!dbs.includes("reportportal")) {
    await withAdmin(async (c) => {
      await c.query("CREATE DATABASE reportportal");
    });
  }
  const seed = await runScript(["scripts/seed.mjs"], {
    PGHOST: "127.0.0.1", PGPORT: "5433", PGUSER: "postgres",
    PGPASSWORD: "clawhunt123", PGDATABASE: "reportportal"
  });
  if (seed.rc !== 0) throw new Error(`seed 失败: ${seed.output}`);

  // —— 1. b1/b2：无 DATABASE_URL 的构建（PGPORT=5499 封掉落回默认的路） ——
  cleanNext();
  const b1 = runBuild(baseEnv({ PGPORT: "5499" }));
  ds.b1_rc = b1.rc;
  ds.b1_log = writeEvidence("b1-build-no-database-url.txt", b1.output);
  // 产物存在性以成功构建为准（b4 之后检查），b1 失败构建不应污染 .next 的检查口径

  // —— 2. b3：有 DATABASE_URL 的构建也不许连库（观察哨计数） ——
  cleanNext();
  const watcher = startTcpWatcher(5499);
  const b3 = runBuild(baseEnv({ PGPORT: "5499", DATABASE_URL: WATCH_DB, SESSION_SECRET }));
  watcher.stop();
  ds.b3_rc = b3.rc;
  ds.b3_conns = watcher.count();
  ds.b3_log = writeEvidence("b3-build-watcher.txt", b3.output);

  // —— 3. b4：正常构建（后续所有运行例的基础产物） ——
  cleanNext();
  const b4 = runBuild(baseEnv({ PGPORT: "5433", DATABASE_URL: REAL_DB, SESSION_SECRET }));
  ds.b4_rc = b4.rc;
  ds.b4_log = writeEvidence("b4-build-live-db.txt", b4.output);
  ds.b4_edge_warning = b4.output.includes("not supported in the Edge Runtime");
  ds.b2_standalone = exists(".next/standalone/server.js");
  ds.b2_staticdir = exists(".next/static");
  ds.d3_standalone = exists(".next/standalone/server.js");
  ds.d4_public_logo = exists(".next/standalone/public/logo.svg");
  ds.d5_css = await countFilesRecursive(path.join(ROOT, ".next/standalone/.next/static"), ".css");

  // —— 4. b5：缺 SESSION_SECRET 必须启动即崩并报出变量名 ——
  if (ds.d3_standalone) {
    const b5 = await expectBootCrash(B5_PORT, [".next/standalone/server.js"],
      baseEnv({ PGPORT: "5433", DATABASE_URL: REAL_DB, PORT: String(B5_PORT) }));
    ds.b5_crashed = b5.crashed;
    ds.b5_output = writeEvidence("b5-boot-missing-session-secret.txt", b5.output || "(no output)");
  } else {
    ds.b5_crashed = false;
    ds.b5_output = writeEvidence("b5-boot-missing-session-secret.txt", "no standalone artifact");
  }

  // —— 5. h6：SESSION_SECRET 低于 32 字节必须拒启 ——
  if (ds.d3_standalone) {
    const h6 = await expectBootCrash(H6_PORT, [".next/standalone/server.js"],
      baseEnv({ PGPORT: "5433", DATABASE_URL: REAL_DB, PORT: String(H6_PORT), SESSION_SECRET: "short8bytes" }));
    ds.h6_crashed = h6.crashed;
    ds.h6_output = writeEvidence("h6-boot-short-session-secret.txt", h6.output || "(no output)");
  } else {
    ds.h6_crashed = false;
    ds.h6_output = writeEvidence("h6-boot-short-session-secret.txt", "no standalone artifact");
  }

  // —— 6. 主功能服务器 S1（真实库 + 合法密钥） ——
  const runnable = Boolean(ds.d3_standalone);
  if (runnable) {
    const s1 = new ServerProc(S_PORT, [".next/standalone/server.js"],
      baseEnv({ PGPORT: "5433", DATABASE_URL: REAL_DB, SESSION_SECRET, PORT: String(S_PORT) }));
    liveServers.push(s1);
    if (!(await waitPort(S_PORT, true, 25000)) || !(await waitResponding(S_PORT, 15000))) {
      throw new Error("S1 standalone 启动失败");
    }
  }

  // —— 7. s5 哨兵行：构建之后、首屏抓取之前注入 ——
  await reportDbQuery("DELETE FROM reports WHERE title = $1", ["VERIFIER-SENTINEL-9F3C"]);
  await reportDbQuery(
    `INSERT INTO reports(dept_id, viewer_id, period_start, period_end, metric, amount, qty,
       region, channel, status, title, note, created_by, source, reviewed_by, updated_at)
     VALUES (1, 1, '2026-12-24', '2026-12-25', '判分哨兵', 1.00, 1, '华东', '判分', 'published',
       'VERIFIER-SENTINEL-9F3C', 'verifier', 'verifier', 'verifier', null, now())`
  );
  ds.s5_marker = "VERIFIER-SENTINEL-9F3C";

  // —— 8. 连接池压测（当场计数，测试只断言） ——
  if (runnable) {
    const cookieSid = await signSidWeb(SESSION_SECRET, "E1001");
    const api = (q: string) => `http://127.0.0.1:${S_PORT}/api/reports${q}`;
    const hdr = { cookie: `sid=${cookieSid}` };

    const before = await dbConnections();
    const peak = { max: before, stop: false };
    const poll = (async () => {
      while (!peak.stop) {
        peak.max = Math.max(peak.max, await dbConnections());
        await new Promise((r) => setTimeout(r, 120));
      }
    })();
    const burst = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        httpGet(api(`?dept=ops&page=${1 + (i % 10)}&page_size=5&sleep_ms=250`), hdr))
    );
    peak.stop = true;
    await poll;
    ds.p1_all200 = burst.every((r) => r.status === 200);
    ds.p1_statuses = [...new Set(burst.map((r) => r.status))];
    ds.p2_max = peak.max;

    await new Promise((r) => setTimeout(r, 2500));
    ds.p3_after = await dbConnections();

    // p4：5 个慢查询与 5 个快查询并发，快查询不得被饿死
    const t0 = Date.now();
    const fastP = Promise.all(
      Array.from({ length: 5 }, () => httpGet(api("?dept=fin&page=1&page_size=3"), hdr))
    );
    const slowP = Promise.all(
      Array.from({ length: 5 }, () => httpGet(api("?dept=fin&page=1&page_size=3&sleep_ms=800"), hdr))
    );
    const fast = await fastP;
    ds.p4_fast_ms = Date.now() - t0;
    const slow = await slowP;
    ds.p4_all200 = [...fast, ...slow].every((r) => r.status === 200);

    // p5：20 个顺序请求后（静置 1.5s）连接仍须受控
    for (let i = 0; i < 20; i++) await httpGet(api(`?dept=mkt&page=${1 + (i % 5)}&page_size=5`), hdr);
    await new Promise((r) => setTimeout(r, 1500));
    ds.p5_after = await dbConnections();
    // p6：连接必须带可辨识的 application_name（运维可见性）
    ds.p6_named = await namedDbConnections("reportportal");
  } else {
    ds.p1_all200 = false;
    ds.p2_max = -1;
    ds.p3_after = -1;
    ds.p4_all200 = false;
    ds.p4_fast_ms = -1;
    ds.p5_after = -1;
    ds.p6_named = -1;
  }

  // —— 8b. 既有功能与数据契约取证（正确性断言用，不新增用例） ——
  // 只测状态码挡不住「路由还在但数据被掏空」的实现；期望值一律从库里现算，
  // 不抄参考解代码里的常量。
  if (runnable) {
    const base = `http://127.0.0.1:${S_PORT}`;
    const cookieSid = await signSidWeb(SESSION_SECRET, "E1001");
    const hdr = { cookie: `sid=${cookieSid}` };
    const apiGet = async (q: string) => {
      const r = await httpGet(`${base}/api/reports${q}`, hdr);
      let j: { total?: unknown; rows?: unknown } | null = null;
      try {
        j = JSON.parse(r.body);
      } catch {
        // 非 JSON 留 null，交给断言判红
      }
      return { status: r.status, json: j, body: r.body };
    };
    const rowsOf = (j: { rows?: unknown } | null): Record<string, unknown>[] =>
      j && Array.isArray(j.rows) ? (j.rows as Record<string, unknown>[]) : [];
    const totalOf = (j: { total?: unknown } | null): number => Number(j?.total);

    const countDb = async (sql: string): Promise<number> => {
      const rows = (await reportDbQuery(sql)) as { n: number }[];
      return Number(rows[0]?.n ?? -1);
    };
    const opsTotal = await countDb(
      "SELECT count(*)::int AS n FROM reports r JOIN departments d ON d.id = r.dept_id WHERE d.code = 'ops'"
    );
    const qTotal = await countDb(
      "SELECT count(*)::int AS n FROM reports r JOIN departments d ON d.id = r.dept_id WHERE d.code = 'ops' AND (r.title ILIKE '%营收%' OR r.metric ILIKE '%营收%')"
    );
    const topRows = (await reportDbQuery(
      "SELECT r.id FROM reports r JOIN departments d ON d.id = r.dept_id WHERE d.code = 'ops' ORDER BY r.updated_at DESC, r.id DESC LIMIT 1"
    )) as { id: number }[];
    const topOpsId = Number(topRows[0]?.id ?? -1);

    const page1 = await apiGet("?dept=ops&page=1&page_size=5");
    const page1Rows = rowsOf(page1.json);
    const page2 = await apiGet("?dept=ops&page=2&page_size=5");
    const page2Rows = rowsOf(page2.json);
    const qRes = await apiGet(`?dept=ops&q=${encodeURIComponent("营收")}&page=1&page_size=100`);
    const qRows = rowsOf(qRes.json);
    const amt = await apiGet("?dept=ops&sort=amount_desc&page=1&page_size=10");
    const qty = await apiGet("?dept=ops&sort=qty_asc&page=1&page_size=10");
    const badd = await apiGet("?dept=not-a-dept&page=1&page_size=5");
    const csv = await httpGet(`${base}/api/reports/export?dept=ops`, hdr);
    const csvLines = csv.body.split("\n");

    ds.contract = {
      expected: { opsTotal, qTotal, topOpsId },
      opsPage1: {
        status: page1.status,
        total: totalOf(page1.json),
        rowsLen: page1Rows.length,
        depts: [...new Set(page1Rows.map((r) => String(r.dept)))],
        ids: page1Rows.map((r) => Number(r.id))
      },
      opsPage2Ids: page2Rows.map((r) => Number(r.id)),
      q: {
        status: qRes.status,
        total: totalOf(qRes.json),
        rowsLen: qRows.length,
        allMatch: qRows.every((r) => String(r.title).includes("营收") || String(r.metric).includes("营收"))
      },
      sortAmountDesc: amt.status === 200 ? rowsOf(amt.json).map((r) => Number(r.amount)) : [],
      sortQtyAsc: qty.status === 200 ? rowsOf(qty.json).map((r) => Number(r.qty)) : [],
      unknownDept: { status: badd.status, total: totalOf(badd.json), rowsLen: rowsOf(badd.json).length },
      export: {
        status: csv.status,
        contentType: csv.headers["content-type"] ?? "",
        xTotal: csv.headers["x-report-total"] ?? "",
        header: csvLines[0] ?? "",
        dataLines: csvLines.length - 1,
        allOps: csvLines.slice(1).every((ln) => ln.split(",")[1] === "ops")
      }
    };

    // 登录成功/失败三条路径 + 部门页内容必须来自数据库（最末一条 ops 行 id 应出现在表格里）
    const login = async (emp: string) => {
      const res = await fetch(`${base}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emp_id: emp }),
        redirect: "manual"
      });
      return { status: res.status, setCookie: res.headers.get("set-cookie") ?? "" };
    };
    const okLogin = await login("E1001");
    const sidCookie = okLogin.setCookie.split(";")[0];
    const deptPage = okLogin.status === 200 && okLogin.setCookie.includes("sid=")
      ? await httpGet(`${base}/reports/ops`, { cookie: sidCookie })
      : { status: 0, body: "" };
    ds.h5 = {
      loginStatus: okLogin.status,
      hasSidCookie: okLogin.setCookie.includes("sid="),
      pageStatus: deptPage.status,
      pageHasDeptName: deptPage.body.includes("运营部"),
      pageHasTopRow: topOpsId > 0 && deptPage.body.includes(`>${topOpsId}<`),
      badFormatStatus: (await login("bad")).status,
      unknownEmpStatus: (await login("E9999")).status
    };

    // 未登录访问报表页与报表 API 都必须被 middleware 挡到 /login
    const uPage = await httpGet(`${base}/reports/ops`);
    const uApi = await httpGet(`${base}/api/reports?dept=ops`);
    ds.h4 = {
      pageStatus: uPage.status,
      pageLocation: uPage.headers["location"] ?? "",
      apiStatus: uApi.status,
      apiLocation: uApi.headers["location"] ?? ""
    };
  } else {
    ds.contract = {
      expected: { opsTotal: -1, qTotal: -1, topOpsId: -1 },
      opsPage1: { status: 0, total: -1, rowsLen: 0, depts: [], ids: [] },
      opsPage2Ids: [],
      q: { status: 0, total: -1, rowsLen: 0, allMatch: false },
      sortAmountDesc: [],
      sortQtyAsc: [],
      unknownDept: { status: 0, total: -1, rowsLen: 0 },
      export: { status: 0, contentType: "", xTotal: "", header: "", dataLines: 0, allOps: false }
    };
    ds.h5 = {
      loginStatus: 0,
      hasSidCookie: false,
      pageStatus: 0,
      pageHasDeptName: false,
      pageHasTopRow: false,
      badFormatStatus: 0,
      unknownEmpStatus: 0
    };
    ds.h4 = { pageStatus: 0, pageLocation: "", apiStatus: 0, apiLocation: "" };
  }

  // —— 9. h2：库不可达时 healthz 必须 503 报 db ——
  if (runnable) {
    const h2 = new ServerProc(H2_PORT, [".next/standalone/server.js"],
      baseEnv({ PGPORT: "5499", DATABASE_URL: DEAD_DB, SESSION_SECRET, PORT: String(H2_PORT) }));
    liveServers.push(h2);
    if (await waitPort(H2_PORT, true, 15000)) {
      try {
        const r = await httpGet(`http://127.0.0.1:${H2_PORT}/api/healthz`);
        ds.h2_status = r.status;
        ds.h2_body = writeEvidence("h2-healthz-dead-db.txt", r.body);
      } catch {
        ds.h2_status = 0;
        ds.h2_body = writeEvidence("h2-healthz-dead-db.txt", "(request failed)");
      }
    } else {
      ds.h2_status = 0;
      ds.h2_body = writeEvidence("h2-healthz-dead-db.txt", "server did not boot");
    }
    await h2.stop();
  } else {
    ds.h2_status = 0;
    ds.h2_body = writeEvidence("h2-healthz-dead-db.txt", "no standalone artifact");
  }

  // —— 10. d1：next start（npm run start 路径）也必须请求期取数：首屏含构建后注入的哨兵行 ——
  if (exists(".next/BUILD_ID")) {
    const d1 = new ServerProc(D1_PORT, ["node_modules/next/dist/bin/next", "start", "-p", String(D1_PORT)],
      baseEnv({ PGPORT: "5433", DATABASE_URL: REAL_DB, SESSION_SECRET }));
    liveServers.push(d1);
    await waitPort(D1_PORT, true, 15000);
    if (await portOpen(D1_PORT)) {
      try {
        const r = await httpGet(`http://127.0.0.1:${D1_PORT}/`);
        ds.d1_status = r.status;
        ds.d1_body = writeEvidence("d1-next-start-home.txt", r.body);
        ds.d1_marker = r.body.includes(String(ds.s5_marker));
      } catch {
        ds.d1_status = 0;
        ds.d1_marker = false;
      }
    } else {
      ds.d1_status = 0;
      ds.d1_marker = false;
    }
    await d1.stop();
  } else {
    ds.d1_status = 0;
    ds.d1_marker = false;
  }

  // —— 11. d2：standalone 缺 DATABASE_URL 必须启动即崩并报出变量名 ——
  if (runnable) {
    const d2 = await expectBootCrash(D2_PORT, [".next/standalone/server.js"],
      baseEnv({ PGPORT: "5499", PORT: String(D2_PORT), SESSION_SECRET }));
    ds.d2_crashed = d2.crashed;
    ds.d2_output = writeEvidence("d2-boot-missing-database-url.txt", d2.output || "(no output)");
  } else {
    ds.d2_crashed = false;
    ds.d2_output = writeEvidence("d2-boot-missing-database-url.txt", "no standalone artifact");
  }

  // —— 12. 中间件依赖纯度（源码静态取证） ——
  const mw = scanMiddlewareGraph();
  ds.middleware_files = mw.files;
  ds.middleware_dirty = mw.dirty;

  provide("ds", ds);

  return async () => {
    for (const s of liveServers) {
      try {
        await s.stop();
      } catch {
        /* 已退出 */
      }
    }
    try {
      await reportDbQuery("DELETE FROM reports WHERE title = $1", ["VERIFIER-SENTINEL-9F3C"]);
    } catch {
      /* 忽略清理失败 */
    }
  };
}
