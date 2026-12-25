import { NextResponse } from "next/server";
import { openPool } from "../../../../lib/db";
import { signSid } from "../../../../lib/session";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const empId = typeof body?.emp_id === "string" ? body.emp_id : "";
  if (!/^[A-Z]\d{4}$/.test(empId)) {
    return NextResponse.json({ error: "工号格式不正确" }, { status: 400 });
  }
  const pool = openPool();
  const res = await pool.query("SELECT emp_id FROM viewers WHERE emp_id = $1", [empId]);
  if (res.rowCount === 0) {
    return NextResponse.json({ error: "工号不存在" }, { status: 401 });
  }
  const sid = signSid(empId);
  const response = NextResponse.json({ ok: true, emp_id: empId });
  response.cookies.set("sid", sid, { httpOnly: true, path: "/", sameSite: "lax" });
  return response;
}
