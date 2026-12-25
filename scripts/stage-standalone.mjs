// postbuild：把 public 与 .next/static 拷进 standalone 产物。
// Next 的 standalone 只含 server.js 与依赖，静态资源必须随产物分发，
// 否则部署机上 server.js 能起、样式与脚本全 404。
import { cpSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const standalone = path.join(root, ".next", "standalone");
if (!existsSync(standalone)) {
  console.error("standalone 产物不存在，先跑 next build");
  process.exit(1);
}

const staticSrc = path.join(root, ".next", "static");
const staticDst = path.join(standalone, ".next", "static");
mkdirSync(path.dirname(staticDst), { recursive: true });
cpSync(staticSrc, staticDst, { recursive: true });

const publicSrc = path.join(root, "public");
const publicDst = path.join(standalone, "public");
cpSync(publicSrc, publicDst, { recursive: true });

console.log("standalone 分发就绪：.next/static 与 public 已随产物打包");
