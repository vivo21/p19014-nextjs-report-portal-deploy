import { openPool } from "../lib/db";

// 原工程写法：模块加载即取数。构建机收集页面时会执行到这里——
// 没有数据库的构建机上 `npm run build` 当场失败。
const pool = openPool();
const summary = await pool.query(`
  SELECT count(*)::int AS total,
         count(DISTINCT dept_id)::int AS depts,
         to_char(max(updated_at), 'YYYY-MM-DD HH24:MI') AS latest
  FROM reports
`);
const latestRows = await pool.query(`
  SELECT r.id, d.name AS dept_name, r.metric, r.amount::text, r.status, r.title
  FROM reports r JOIN departments d ON d.id = r.dept_id
  ORDER BY r.updated_at DESC, r.id DESC
  LIMIT 5
`);

export default function PortalHome() {
  const s = summary.rows[0];
  return (
    <main className="shell">
      <header className="brandbar">
        <img src="/logo.svg" alt="报表门户标识" />
        <h1>报表门户</h1>
      </header>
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
          {latestRows.rows.map((r: { id: number; dept_name: string; metric: string; amount: string; status: string; title: string }) => (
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
