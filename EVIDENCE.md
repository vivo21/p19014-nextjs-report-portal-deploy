# 证据链（EVIDENCE）

所有数字来自当场执行的命令与原始日志（`evidence/ledgers/*.log`、`evidence/runtime/*.txt`），
未做美化；日志内 ANSI 颜色码保留原样。命令均可在本机逐条复跑。

## 0. 环境台账

| 项 | 实测值 | 复核命令 |
|---|---|---|
| Node.js | v22.23.4 | `node --version` |
| npm | 10.9.9 | `npm --version` |
| git | 2.55.0.windows.3 | `git --version` |
| PostgreSQL | 17.6 @ 127.0.0.1:5433（`postgres/clawhunt123`，测试口令见 SOURCES.md） | `netstat -ano \| grep 5433` |
| OS | Windows（Git Bash） | — |

依赖版本与许可证（读自 `node_modules/<pkg>/package.json`，与 SOURCES.md 一致）：
next 15.5.31 MIT / pg 8.13.1 MIT / react・react-dom 19.0.0 MIT / typescript 5.7.2 Apache-2.0 /
vitest 2.1.8 MIT / @types-* MIT。

## 1. 全新空目录 clone 复验（AC2「独立启动并稳定复现」）

目录：`_p19014-clone-12260103`（全新 clone，非拷贝工作目录）：

```bash
git clone -b main <repo> _p19014-clone-12260103   # 成功
npm ci            # exit 0，added 93 packages in 34s
node scripts/seed.mjs   # 两次运行输出逐字节一致（幂等）：
# {"seed":20261224,"values_per_dept":300,"departments":4,"viewers":30,"reports":1200}
```

## 2. 三台账（同一 clone，verifier 一字未改；2026-12-26 强化契约断言后重跑）

| 台账 | 树 | 结果（vitest 原文） |
|---|---|---|
| A | `main` 基线 | `Tests 20 failed \| 7 passed (27)`；绿 = h4 p2 p3 p5 b2 b4 d3 |
| B | `main` + `git apply solution/deploy.patch` | `Tests 27 passed (27)` |
| C | `main` + `git apply alt/fix.patch` | `Tests 27 passed (27)` |

- 原始日志：`evidence/ledgers/ledger-main.log`、`ledger-main+deploy-patch.log`、`ledger-main+fix-patch.log`。
- 补丁在 clone 上的 `git apply` 与 `git apply -R` 退出码均为 0；两棵打过补丁的树
  `npx tsc --noEmit` 退出码均为 0。
- 台账 A 的 7 绿中 p2/p3/p5 为「空过」：基线 middleware 在请求期 500，请求未触库，
  连接计数断言自然成立——TASK.md §3 已如实标注，不视为基线功能正确。

## 3. 分支直跑台账（AC3/AC4）

| 分支 | vitest 原文 | 日志 |
|---|---|---|
| `solution-ref` | `Tests 27 passed (27)` | `ledger-solution-ref.log` |
| `alt-ref` | `Tests 27 passed (27)` | `ledger-alt-ref.log` |
| `evade-1`（删 gSP 但模块顶层预热） | `Tests 2 failed \| 25 passed (27)`；红 = {b1, b3} | `ledger-evade-1.log` |
| `evade-2`（只拷当时 404 的那一个 CSS+logo） | `Tests 2 failed \| 25 passed (27)`；红 = {s1, s3} | `ledger-evade-2.log` |
| `evade-3`（参数齐全但每请求新建池） | `Tests 3 failed \| 24 passed (27)`；红 = {p2, p3, p5} | `ledger-evade-3.log` |

evade-3 的断言级证据（本轮日志原文）：`连接峰值=51`、`静置后连接数=51`、`顺序请求后连接数=81`；
p1 全部 200、p4 通过。该样本**不跨机固定**，口径是「pool 组必红」：稳定红的是 p2、p5；
首轮台账为 {p1, p2, p4, p5}（峰值 29 / 残留 30 / 3436ms，p3 侥幸绿），2026-12-26 复核对账与本轮
均为 {p2, p3, p5}（峰值 51 / 静置 51 / 顺序 81）——p1/p4 取决于并发时库连接余量，p3 取决于
空闲连接回收窗口，二者都不是判定依据；p2/p5 是。

数据契约反例（`evidence/probes/probe-a.patch`，在 main+deploy.patch 之上应用；只改两处路由：
`/api/reports` 返回 `{total:0, rows:[]}`、`/api/reports/export` 整体 500）：

| 树 | vitest 原文 | 红例 | 日志 |
|---|---|---|---|
| solution + probe-a | `Tests 1 failed \| 26 passed (27)` | {p1}（`dept=ops total=0，库内应为 301`） | `ledger-probe-a.log` |

同一探针在契约断言加入之前是 27/27 全绿（缺陷由独立审核发现）；加入后由 p1 判红，
证明「部署面修好但把数据契约掏空」的实现不再能通过。

两份互不共享代码路径的正确实现（solution-ref / alt-ref）均 27/27 → AC4 后半句成立；
基线 20 红 + 三个规避样本各打中对应组 + 探针 A 判红 → AC4 前半句成立。

## 4. verifier 未被篡改（六个分支逐字节一致）

`git ls-tree -r <branch> verifier` 的 blob 哈希在 main / solution-ref / alt-ref / evade-1/2/3
完全一致（8 个文件）：

```
9f0f176 build.test.ts  56cd7e9 deploy.test.ts  0a605d1 global-setup.mts
e337810 harness.mts    b60add3 health.test.ts  b464b93 pool.test.ts
ba80bf4 run.sh         170ee34 static.test.ts
```

（前 7 位简写；完整 40 位可用 `git ls-tree -r main verifier` 现算核对。）

## 5. 运行时证据文件（harness 自动落盘，`evidence/runtime/`）

`solution-ref` 台账运行期间由 verifier harness 写入（`%TEMP%/p19014-verifier/`），关键内容当场回读：

| 文件 | 断言点 | 实测 |
|---|---|---|
| `b4-build-live-db.txt` | 正常构建日志 | `not supported in the Edge Runtime` 出现 0 次 |
| `b5-boot-missing-session-secret.txt` | 缺密钥启动崩 | 含 `CONFIG_MISSING: SESSION_SECRET` |
| `d2-boot-missing-database-url.txt` | 缺库地址启动崩 | 含 `CONFIG_MISSING: DATABASE_URL` |
| `h2-healthz-dead-db.txt` | 库不可达健康检查 | `{"db":"down","error":"ECONNREFUSED"}` |
| `b1-build-no-database-url.txt` `b3-build-watcher.txt` `d1-next-start-home.txt` `h6-boot-short-session-secret.txt` | 其余原始日志 | 全文在文件内 |

## 6. 文本纪律扫描（全部分支）

```bash
# 对六个分支（main/solution-ref/alt-ref/evade-1/2/3）逐分支执行禁词 grep：
# 禁词 = 1 个中文示意词 + 2 个英文示意文本词（大小写不敏感，含 .patch 内容）——0 命中
git ls-files --eol | grep -v lf                              # 0 命中（全部 LF）
```

## 6b. 完整性清单

`MANIFEST.sha256`：main 分支全部受版本控制文件（除清单本身，60 项，含强制入库的
`evidence/ledgers/*.log` 原始台账与探针补丁）的 SHA-256，
按 git 存储内容计算。核对方法（全新 checkout 上，`eol=lf` 归一后）：

```bash
sha256sum -c MANIFEST.sha256   # 应全部 OK
```

## 7. 分支头（写稿时刻；最终 HEAD 以 `git branch -v` 为准）

```
main        3f9331c（verifier 强化提交；docs/证据/MANIFEST 在其后追加提交，只动文档与证据文件）
solution-ref f288982   alt-ref f9793a8
evade-1 856a508        evade-2 da33869   evade-3 15e0fdd
```

## 8. 已知噪音（不影响判定，如实说明）

- 每次 vitest 结束有 `close timed out after 10000ms / something prevents Vite server from exiting`：
  globalSetup 收尾时 Vite 主进程多留 10s 的已知现象；退出码与用例结果不受影响（上表退出码均已核对）。
- p 组阈值口径：**连接池上限须 ≤10**（p3/p5 的稳态 ≤10 是硬上限）；p2 的峰值 ≤12 只给并发瞬时
  留 2 的余量。solution 与 alt 的池 max=10 满足该口径（TASK.md §5 已写明）。
- evade-3 的红例集合与数值随机器/负载浮动（见 §3）：p2、p5 稳定红，p1/p3/p4 因环境而异。
