import { NextResponse } from "next/server";
import { db } from "../../../lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const res = await db().query("SELECT version() AS v");
    const full = String(res.rows[0].v);
    return NextResponse.json({ db: "up", version: full.split(" ")[1] ?? full });
  } catch (err) {
    const code = (err as { code?: string }).code ?? "unknown";
    return NextResponse.json({ db: "down", error: String(code) }, { status: 503 });
  }
}
