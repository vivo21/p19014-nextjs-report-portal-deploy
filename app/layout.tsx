import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "报表门户",
  description: "部门报表查看与导出（合成演示数据）"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
