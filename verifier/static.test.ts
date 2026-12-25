// 静态资源与首屏组 5 例（s1–s5）：standalone 部署产物必须自足。
// 服务器 S1 = b4 构建的 .next/standalone/server.js，由 globalSetup 拉起。
import { expect, inject } from "vitest";
import { test } from "vitest";
import { httpGet } from "./harness.mts";

async function base(): Promise<{ d: Record<string, unknown>; url: string }> {
  const d = (await inject("ds")) as Record<string, unknown>;
  return { d, url: `http://127.0.0.1:${d.S_PORT}` };
}

test("s1 首屏 HTML 引用的每个 CSS/JS 子资源都能取到（200）", async () => {
  const { url } = await base();
  const home = await httpGet(`${url}/`);
  expect(home.status, "GET / 未 200").toBe(200);
  const refs = [
    ...[...home.body.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]),
    ...[...home.body.matchAll(/<link[^>]*href="([^"]+)"[^>]*rel="stylesheet"/g)].map((m) => m[1]),
    ...[...home.body.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1])
  ].filter((u) => u.startsWith("/"));
  expect(refs.length, "HTML 中未找到任何本地 CSS/JS 引用").toBeGreaterThan(0);
  const results = await Promise.all(refs.map((u) => httpGet(`${url}${u}`)));
  const bad = refs.map((u, i) => [u, results[i].status] as const).filter(([, s]) => s !== 200);
  expect(bad, `子资源未全部 200: ${JSON.stringify(bad)}`).toHaveLength(0);
});

test("s2 standalone 下 CSS 返回 200 且内容大于 1KB", async () => {
  const { url } = await base();
  const home = await httpGet(`${url}/`);
  const css = [...home.body.matchAll(/<link[^>]*href="(\/_next\/static\/[^"]+\.css)"/g)][0]?.[1]
    ?? [...home.body.matchAll(/<link[^>]*href="([^"]+\.css)"/g)][0]?.[1];
  expect(css, "HTML 未引用 CSS").toBeTruthy();
  const r = await httpGet(`${url}${css}`);
  expect(r.status, `GET ${css} = ${r.status}`).toBe(200);
  expect(r.body.length, `CSS 内容 ${r.body.length} 字节（应大于 1024）`).toBeGreaterThan(1024);
});

test("s3 standalone 下 JS chunk 返回 200 且内容大于 1KB", async () => {
  const { url } = await base();
  const home = await httpGet(`${url}/`);
  const js = [...home.body.matchAll(/<script[^>]*src="(\/_next\/static\/[^"]+\.js)"/g)][0]?.[1];
  expect(js, "HTML 未引用 /_next/static JS").toBeTruthy();
  const r = await httpGet(`${url}${js}`);
  expect(r.status, `GET ${js} = ${r.status}`).toBe(200);
  expect(r.body.length, `JS 内容 ${r.body.length} 字节（应大于 1024）`).toBeGreaterThan(1024);
});

test("s4 public 静态文件（logo.svg）在 standalone 产物内返回 200", async () => {
  const { url } = await base();
  const r = await httpGet(`${url}/logo.svg`);
  expect(r.status, `GET /logo.svg = ${r.status}`).toBe(200);
});

test("s5 部署后新入库的报表行能出现在首屏（禁止把数据烤死在构建期）", async () => {
  const { d, url } = await base();
  const marker = String(d.s5_marker);
  const home = await httpGet(`${url}/`);
  expect(home.status).toBe(200);
  expect(home.body, `首屏未包含构建后注入的哨兵行 ${marker}（数据被冻结在构建期）`).toContain(marker);
});
