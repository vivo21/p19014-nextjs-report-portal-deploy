// 第二实现（alt）：不分叉 postbuild 生命周期，直接把拷贝步骤串在 build 链里
// （package.json: "build": "next build && node scripts/copy-standalone.mjs"）。
import { cpSync, existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const stages = [
  [path.join(root, ".next", "static"), path.join(root, ".next", "standalone", ".next", "static")],
  [path.join(root, "public"), path.join(root, ".next", "standalone", "public")]
];
for (const [src, dst] of stages) {
  if (!existsSync(src)) {
    console.error(`缺少 ${path.relative(root, src)}，先跑 next build`);
    process.exit(1);
  }
  cpSync(src, dst, { recursive: true });
}
console.log("alt: static 与 public 已并入 standalone 产物");
