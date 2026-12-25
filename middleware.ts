import { NextResponse, type NextRequest } from "next/server";
import { verifySid } from "./lib/session";

// 未登录访问报表路径 → 302 到 /login。
// 问题：verifySid 动态取 Node 专属模块，中间件跑在 Edge 运行时——部署后被拦截路径全 500。
export function middleware(req: NextRequest) {
  const sid = req.cookies.get("sid")?.value;
  if (!sid || !verifySid(sid)) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/reports/:path*", "/api/reports/:path*"]
};
