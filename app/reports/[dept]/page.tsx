import { db } from "../../../lib/db";
import { queryReports } from "../../../lib/reports";

// 去掉 generateStaticParams：不再把部门列表和报表行烤进构建产物。
// 请求期取数，部署后新数据立即可见；构建机没有库也能出产物。
export const dynamic = "force-dynamic";

export default async function ReportsPage({ params }: { params: Promise<{ dept: string }> }) {
  const { dept } = await params;
  const pool = db();
  const deptRes = await pool.query("SELECT code, name FROM departments ORDER BY id");
  const deptName = deptRes.rows.find((r: { code: string }) => r.code === dept)?.name ?? dept;
  const { total, rows } = await queryReports(pool, { dept, page: 1, pageSize: 20, sort: "updated_desc" });
  return (
    <main className="shell">
      <header className="brandbar">
        <img src="/logo.svg" alt="报表门户标识" />
        <h1>报表 · {deptName}</h1>
      </header>
      <p className="muted">共 {total} 条，显示最近 {rows.length} 条。</p>
      <table className="grid">
        <thead>
          <tr><th>编号</th><th>指标</th><th>金额</th><th>数量</th><th>区域</th><th>状态</th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.id}</td>
              <td>{r.metric}</td>
              <td>{r.amount}</td>
              <td>{r.qty}</td>
              <td>{r.region}</td>
              <td><span className={`badge ${r.status}`}>{r.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
