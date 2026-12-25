import { pool } from "../server/db";

// 第二实现（alt）：revalidate=0（每次请求服务端渲染），
// 构建期不取数；库不可达时外壳可服务。
export const revalidate = 0;

export default async function PortalHome() {
  let total = 0;
  let depts = 0;
  let latest = "-";
  let rows: { id: number; dept_name: string; metric: string; amount: string; status: string; title: string }[] = [];
  let degraded = false;
  try {
    const p = pool();
    const s = await p.query(`
      SELECT count(*)::int AS total,
             count(DISTINCT dept_id)::int AS depts,
             to_char(max(updated_at), 'YYYY-MM-DD HH24:MI') AS latest
      FROM reports
    `);
    const r = await p.query(`
      SELECT r.id, d.name AS dept_name, r.metric, r.amount::text, r.status, r.title
      FROM reports r JOIN departments d ON d.id = r.dept_id
      ORDER BY r.updated_at DESC, r.id DESC
      LIMIT 5
    `);
    total = s.rows[0].total;
    depts = s.rows[0].depts;
    latest = s.rows[0].latest;
    rows = r.rows;
  } catch {
    degraded = true;
  }
  return (
    <main className="shell">
      <header className="brandbar">
        <img src="/logo.svg" alt="报表门户标识" />
        <h1>报表门户</h1>
      </header>
      {degraded ? <p className="muted">数据源暂不可达，页面外壳与服务状态正常。</p> : null}
      <section className="stats">
        <div className="stat"><b>{total}</b><span>报表记录</span></div>
        <div className="stat"><b>{depts}</b><span>接入部门</span></div>
        <div className="stat"><b>{latest}</b><span>最近更新</span></div>
        <div className="stat"><b>5</b><span>首页展示行数</span></div>
      </section>
      <table className="grid">
        <thead>
          <tr><th>编号</th><th>部门</th><th>指标</th><th>金额</th><th>状态</th><th>标题</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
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
