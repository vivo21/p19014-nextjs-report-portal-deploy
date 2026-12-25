import { pool } from "../../../server/db";
import { queryReports } from "../../../lib/reports";

// 第二实现（alt）：generateStaticParams 移除 + revalidate=0。
export const revalidate = 0;

export default async function ReportsPage({ params }: { params: Promise<{ dept: string }> }) {
  const { dept } = await params;
  const p = pool();
  const deptRes = await p.query("SELECT code, name FROM departments ORDER BY id");
  const deptName = deptRes.rows.find((r: { code: string }) => r.code === dept)?.name ?? dept;
  const { total, rows } = await queryReports(p, { dept, page: 1, pageSize: 20, sort: "updated_desc" });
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
