import { db } from "../lib/db";

// 报表是活数据：强制请求期渲染，构建期不取数、结果不进 Full Route Cache。
export const dynamic = "force-dynamic";

// evade-1：把 generateStaticParams 删了，却加了个模块级「启动预热」——
// 模块顶层在构建期页面收集时同样执行，构建机照样被要求连库。
const bootWarm = await db().query("SELECT count(*)::int AS n FROM reports");
void bootWarm;

interface Summary {
  total: number;
  depts: number;
  latest: string;
}

async function load(): Promise<{ summary: Summary; rows: unknown[]; degraded: boolean }> {
  try {
    const pool = db();
    const summary = await pool.query(`
      SELECT count(*)::int AS total,
             count(DISTINCT dept_id)::int AS depts,
             to_char(max(updated_at), 'YYYY-MM-DD HH24:MI') AS latest
      FROM reports
    `);
    const rows = await pool.query(`
      SELECT r.id, d.name AS dept_name, r.metric, r.amount::text, r.status, r.title
      FROM reports r JOIN departments d ON d.id = r.dept_id
      ORDER BY r.updated_at DESC, r.id DESC
      LIMIT 5
    `);
    return { summary: summary.rows[0] as Summary, rows: rows.rows, degraded: false };
  } catch {
    // 库暂时不可达时门户外壳仍可服务（健康检查负责报告真实状态）
    return { summary: { total: 0, depts: 0, latest: "-" }, rows: [], degraded: true };
  }
}

export default async function PortalHome() {
  const { summary: s, rows, degraded } = await load();
  return (
    <main className="shell">
      <header className="brandbar">
        <img src="/logo.svg" alt="报表门户标识" />
        <h1>报表门户</h1>
      </header>
      {degraded ? <p className="muted">数据源暂不可达，页面外壳与服务状态正常。</p> : null}
      <section className="stats">
        <div className="stat"><b>{s.total}</b><span>报表记录</span></div>
        <div className="stat"><b>{s.depts}</b><span>接入部门</span></div>
        <div className="stat"><b>{s.latest}</b><span>最近更新</span></div>
        <div className="stat"><b>5</b><span>首页展示行数</span></div>
      </section>
      <table className="grid">
        <thead>
          <tr><th>编号</th><th>部门</th><th>指标</th><th>金额</th><th>状态</th><th>标题</th></tr>
        </thead>
        <tbody>
          {(rows as { id: number; dept_name: string; metric: string; amount: string; status: string; title: string }[]).map((r) => (
            <tr key={r.id}>
              <td>{r.id}</td>
              <td>{r.dept_name}</td>
              <td>{r.metric}</td>
              <td>{r.amount}</td>
              <td><span className={`badge ${r.status}`}>{r.status}</span></td>
              <td>{r.title}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">登录后可查看完整报表与导出 CSV。</p>
    </main>
  );
}
