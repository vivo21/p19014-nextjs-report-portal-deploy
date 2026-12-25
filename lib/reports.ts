import type { Pool } from "pg";

export interface ReportQuery {
  dept?: string;
  q?: string;
  page: number;
  pageSize: number;
  sort: "updated_desc" | "amount_desc" | "qty_asc";
}

export interface ReportRow {
  id: number;
  dept: string;
  dept_name: string;
  metric: string;
  amount: string;
  qty: number;
  region: string;
  channel: string;
  status: string;
  title: string;
  period_start: string;
  period_end: string;
  updated_at: string;
}

const ORDER_BY: Record<ReportQuery["sort"], string> = {
  updated_desc: "r.updated_at DESC, r.id DESC",
  amount_desc: "r.amount DESC, r.id DESC",
  qty_asc: "r.qty ASC, r.id DESC"
};

export async function queryReports(pool: Pool, fq: ReportQuery): Promise<{ total: number; rows: ReportRow[] }> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (fq.dept) {
    params.push(fq.dept);
    where.push(`d.code = $${params.length}`);
  }
  if (fq.q) {
    params.push(`%${fq.q}%`);
    where.push(`(r.title ILIKE $${params.length} OR r.metric ILIKE $${params.length})`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const totalRes = await pool.query(
    `SELECT count(*)::int AS total FROM reports r JOIN departments d ON d.id = r.dept_id ${whereSql}`,
    params
  );
  params.push(fq.pageSize, (fq.page - 1) * fq.pageSize);
  const rowsRes = await pool.query(
    `SELECT r.id, d.code AS dept, d.name AS dept_name, r.metric, r.amount::text, r.qty,
            r.region, r.channel, r.status, r.title,
            to_char(r.period_start, 'YYYY-MM-DD') AS period_start,
            to_char(r.period_end, 'YYYY-MM-DD') AS period_end,
            r.updated_at::text
     FROM reports r JOIN departments d ON d.id = r.dept_id
     ${whereSql}
     ORDER BY ${ORDER_BY[fq.sort]}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { total: totalRes.rows[0].total, rows: rowsRes.rows };
}
