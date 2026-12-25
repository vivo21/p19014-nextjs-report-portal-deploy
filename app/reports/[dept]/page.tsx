import { openPool } from "../../../lib/db";
import { queryReports } from "../../../lib/reports";

// 原工程写法：generateStaticParams 在构建期直连数据库枚举部门，
// 报表行也一并烤进静态 HTML——构建机没有库就失败，有库则数据冻结。
const pool = openPool();

export async function generateStaticParams() {
  const res = await pool.query("SELECT code FROM departments ORDER BY id");
  return res.rows.map((r: { code: string }) => ({ dept: r.code }));
}

const deptRes = await pool.query(
  "SELECT code, name FROM departments ORDER BY id"
);
const DEPT_NAMES = new Map<string, string>(deptRes.rows.map((r: { code: string; name: string }) => [r.code, r.name]));

export default async function ReportsPage({ params }: { params: Promise<{ dept: string }> }) {
  const { dept } = await params;
  const { total, rows } = await queryReports(pool, { dept, page: 1, pageSize: 20, sort: "updated_desc" });
  const deptName = DEPT_NAMES.get(dept) ?? dept;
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
