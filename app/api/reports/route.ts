import { NextResponse } from "next/server";
import { db } from "../../../lib/db";
import { queryReports, type ReportQuery } from "../../../lib/reports";

export const dynamic = "force-dynamic";

function parseQuery(url: URL): ReportQuery {
  const sortRaw = url.searchParams.get("sort") ?? "updated_desc";
  const sort = sortRaw === "amount_desc" || sortRaw === "qty_asc" ? sortRaw : "updated_desc";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
  const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("page_size") ?? "20") || 20));
  return {
    dept: url.searchParams.get("dept") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
    page,
    pageSize,
    sort
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const pool = db();
  const sleepMs = Number(url.searchParams.get("sleep_ms") ?? "0") || 0;
  if (sleepMs > 0) {
    const client = await pool.connect();
    try {
      await client.query("SELECT pg_sleep($1)", [sleepMs / 1000]);
    } finally {
      client.release();
    }
  }
  const { total, rows } = await queryReports(pool, parseQuery(url));
  return NextResponse.json({ total, rows });
}
