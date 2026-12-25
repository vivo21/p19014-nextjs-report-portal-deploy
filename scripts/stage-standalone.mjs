// evade-2：只补了「当时在浏览器里看到 404 的那一个文件」。
// 现场只复现了首页样式丢失，就只拷那一个 CSS；public 里只补 logo。
// JS chunk 目录整个没分发——换任何带客户端组件的页面照样全 404。
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const standalone = path.join(root, ".next", "standalone");
if (!existsSync(standalone)) {
  console.error("standalone 产物不存在，先跑 next build");
  process.exit(1);
}

// 当时坏的是首页 CSS，就只补它
const cssSrc = path.join(root, ".next", "static", "css");
if (existsSync(cssSrc)) {
  const [first] = readdirSync(cssSrc);
  if (first) {
    const cssDst = path.join(standalone, ".next", "static", "css");
    mkdirSync(cssDst, { recursive: true });
    cpSync(path.join(cssSrc, first), path.join(cssDst, first));
  }
}

// public 里当时只发现 logo 404
const logoSrc = path.join(root, "public", "logo.svg");
if (existsSync(logoSrc)) {
  const publicDst = path.join(standalone, "public");
  mkdirSync(publicDst, { recursive: true });
  cpSync(logoSrc, path.join(publicDst, "logo.svg"));
}

console.log("已补上首页 CSS 与 logo，其余资源本地没报 404 就不处理");
