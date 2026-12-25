// 原工程配置：standalone 产物开启，但没有任何把 .next/static 与 public
// 拷进产物的步骤——部署机上 server.js 能起，样式与脚本却全 404。
const nextConfig = {
  output: "standalone",
  reactStrictMode: true
};

export default nextConfig;
