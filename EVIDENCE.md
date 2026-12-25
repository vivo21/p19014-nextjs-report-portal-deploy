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

## 2. 三台账（同一 clone，verifier 一字未改）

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
| `evade-3`（参数齐全但每请求新建池） | `Tests 4 failed \| 23 passed (27)`；红 = {p1, p2, p4, p5} | `ledger-evade-3.log` |

evade-3 的断言级证据（摘自该日志）：
`并发响应状态集合=[200,500]`、`连接峰值=29`、`快查询批次耗时=3436ms`、`顺序请求后连接数=30`。
（p3 侥幸绿：该例在 p 组顺序里跑在计数回落之后——TASK.md §3 已如实写明。）

两份互不共享代码路径的正确实现（solution-ref / alt-ref）均 27/27 → AC4 后半句成立；
基线 20 红 + 三个规避样本各打中对应组 → AC4 前半句成立。

## 4. verifier 未被篡改（六个分支逐字节一致）

`git ls-tree -r <branch> verifier` 的 blob 哈希在 main / solution-ref / alt-ref / evade-1/2/3
完全一致（8 个文件）：

```
9f0f176 build.test.ts  56cd7e9 deploy.test.ts  be795ba global-setup.mts
e337810 harness.mts    bac8ea8 health.test.ts  ff53acf pool.test.ts
ba80bf4 run.sh         170ee34 static.test.ts
```

（前 7 位简写；完整 40 位可用 `git ls-tree -r main verifier` 现算核对。）

## 5. 运行时证据文件（harness 自动落盘，`evidence/runtime/`）

台账 C 运行期间由 verifier harness 写入（`%TEMP%/p19014-verifier/`），关键内容当场回读：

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

`MANIFEST.sha256`：main 分支全部受版本控制文件（除清单本身，50 项）的 SHA-256，
按 git 存储内容计算。核对方法（全新 checkout 上，`eol=lf` 归一后）：

```bash
sha256sum -c MANIFEST.sha256   # 应全部 OK
```

## 7. 分支头（写稿时刻；最终 HEAD 以 `git branch -v` 为准）

```
main        ec5a3f0（源码态；docs 与 MANIFEST 在其后追加提交，只动文档/证据文件）
solution-ref 577a567   alt-ref ef20467
evade-1 c1be26f        evade-2 5ea9a39   evade-3 84f3c4f
```

## 8. 已知噪音（不影响判定，如实说明）

- 每次 vitest 结束有 `close timed out after 10000ms / something prevents Vite server from exiting`：
  globalSetup 收尾时 Vite 主进程多留 10s 的已知现象；退出码与用例结果不受影响（上表退出码均已核对）。
- p 组阈值（峰值 ≤12 / 稳态 ≤10）与 solution 实测的 max=10 池之间有 2 的余量；换更快/更慢机器
  余量不变（计数口径是 `pg_stat_activity`，不是时间测量）。
