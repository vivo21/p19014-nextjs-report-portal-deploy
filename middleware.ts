import { NextResponse, type NextRequest } from "next/server";
import { readSid } from "./server/session-edge";

// 第二实现（alt）：Edge 安全会话校验，依赖图只有 Edge 兼容模块。
export async function middleware(req: NextRequest) {
  const sid = req.cookies.get("sid")?.value ?? "";
  const emp = sid ? await readSid(sid) : null;
  if (!emp) {
    const target = new URL("/login", req.url);
    target.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(target);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/reports/:path*", "/api/reports/:path*"]
};
