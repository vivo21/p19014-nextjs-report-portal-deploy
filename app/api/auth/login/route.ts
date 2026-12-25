import { NextResponse } from "next/server";
import { pool } from "../../../../server/db";
import { makeSid } from "../../../../server/session-edge";

export const revalidate = 0;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const empId = typeof body?.emp_id === "string" ? body.emp_id : "";
  if (!/^[A-Z]\d{4}$/.test(empId)) {
    return NextResponse.json({ error: "工号格式不正确" }, { status: 400 });
  }
  const res = await pool().query("SELECT emp_id FROM viewers WHERE emp_id = $1", [empId]);
  if (res.rowCount === 0) {
    return NextResponse.json({ error: "工号不存在" }, { status: 401 });
  }
  const sid = await makeSid(empId);
  const response = NextResponse.json({ ok: true, emp_id: empId });
  response.cookies.set("sid", sid, { httpOnly: true, path: "/", sameSite: "lax" });
  return response;
}
