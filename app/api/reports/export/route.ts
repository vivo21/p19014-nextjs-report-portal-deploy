import { NextResponse } from "next/server";
import { db } from "../../../../lib/db";
import { queryReports, type ReportQuery } from "../../../../lib/reports";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const sortRaw = url.searchParams.get("sort") ?? "updated_desc";
  const sort = sortRaw === "amount_desc" || sortRaw === "qty_asc" ? sortRaw : "updated_desc";
  const fq: ReportQuery = {
    dept: url.searchParams.get("dept") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
    page: 1,
    pageSize: 1000,
    sort
  };
  const { total, rows } = await queryReports(db(), fq);
  const header = "id,dept,metric,amount,qty,region,channel,status,title";
  const lines = rows.map((r) =>
    [r.id, r.dept, r.metric, r.amount, r.qty, r.region, r.channel, r.status, `"${r.title.replaceAll('"', '""')}"`].join(",")
  );
  const csv = [header, ...lines].join("\n");
  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="reports-${fq.dept ?? "all"}.csv"`,
      "x-report-total": String(total)
    }
  });
}
