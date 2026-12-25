import { NextResponse, type NextRequest } from "next/server";
import { verifySid } from "./lib/session";

// 未登录访问报表路径 → 重定向到 /login。
// 依赖图（middleware.ts → lib/session.ts → lib/runtime-config.ts）只含 Web API，
// Edge 运行时与 Node 运行时通用，构建日志不再出现 Edge 警告。
export async function middleware(req: NextRequest) {
  const sid = req.cookies.get("sid")?.value;
  if (!sid || !(await verifySid(sid))) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/reports/:path*", "/api/reports/:path*"]
};
