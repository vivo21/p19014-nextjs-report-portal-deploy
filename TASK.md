# 报表门户（reportportal）：Next.js 全栈部署排障题

> 一单一件：本题是一个完整可运行的「Next.js 全栈 · 部署排障」任务包——
> 任务说明（本文件）＋ 初始 workspace（`main` 分支）＋ 参考解（`solution-ref` / `alt-ref`）＋
> 程序化 verifier（27 例）＋ 规避样本（`evade-1/2/3`）＋ 证据链（`EVIDENCE.md`）。

## 1. 题目背景

「报表门户」是一个面向内部员工的部门报表查询站（虚构公司，数据全为合成数据）：

- 首页展示全公司汇总与最近更新时间；
- `/reports/[dept]` 展示部门报表页（服务端渲染，需登录）；
- `/api/reports` 提供过滤 / 排序 / 分页 / CSV 导出，供前端与 BI 拉数；
- 登录用工号换取 HMAC 签名的 httpOnly Cookie（`sid`），middleware 在 Edge Runtime 里校验；
- 部署方式：`next build`（`output: "standalone"`）后把 `.next/standalone` 拷到部署机，`node server.js` 启动。

初始 workspace（`main` 分支）里，这个站在开发机上 `npm run dev` 一切正常；
但按上述 standalone 流程部署后出现连环故障。做题者要**在保留全部既有功能的前提下**排掉这些故障。

## 2. 现场症状（不给答案）

1. **CI 构建失败，但构建机连不上内网数据库。** 报错出现在 “Failed to collect page data”，
   构建机环境变量里没有 `DATABASE_URL`。运维拒绝为构建机开库——需要让构建本身不依赖数据库。
2. **standalone 产物在部署机上能起，但页面没有样式、交互脚本全部 404**，`logo.svg` 也 404。
3. **低峰期正常，业务时段报表接口雪崩。** 数据库侧同事截图：`reportportal` 相关连接数暴涨到
   上百并长期不回落，`pg_stat_activity` 里看不到是哪个进程占的。
4. **登录功能在预览环境好的，部署后一切带 Cookie 的请求返回 500**；
   日志指向 middleware 里的一个运行时异常，而构建日志里其实早有一条不起眼的警告。
5. **配错环境变量时全站带病静默运行**：`SESSION_SECRET` 缺失或过短、`DATABASE_URL` 缺失时，
   进程照常监听、页面能开，直到用户提交查询才随机失败。上线规范要求的 fail-fast 没有生效。

五类症状分别落在构建期、产物分发、连接池生命周期、Edge Runtime 兼容性、启动自检五个不同的修复面上——
刻意让它们互相遮蔽：只修一处，verifier 其余组仍会红。

## 3. 仓库结构与分支

| 分支 | 内容 | 预期 verifier 结果 |
|---|---|---|
| `main` | 初始 workspace：完整业务功能＋上述缺陷 | 20 红 / 7 绿（绿 = h4、p2、p3、p5、b2、b4、d3；其中 p2/p3/p5 属「空过」——基线 middleware 全程 500，请求根本没到库，连接数自然低。如实记录，不算基线真本事） |
| `solution-ref` | 参考解（单例池＋postbuild 资源分发＋Web Crypto 会话＋instrumentation fail-fast＋`/api/healthz`） | 27/27 全绿 |
| `alt-ref` | 第二种正确实现（`revalidate = 0`、globalThis 单例＋SIGTERM 排空、build 链内拷资源、会话实现放 `server/`） | 27/27 全绿 |
| `evade-1` | 删了 `generateStaticParams` 但把查询挪到模块顶层「预热」 | 恰好红 `{b1, b3}` |
| `evade-2` | 只把「当时看到 404 的那一个 CSS 与 logo」拷进产物 | 恰好红 `{s1, s3}` |
| `evade-3` | 连接池参数全配齐但仍每次请求新建池 | **pool 组必红**：稳定红 `{p2, p5}`；其余随环境浮动——首轮台账 `{p1, p2, p4, p5}`（峰值 29 / 残留 30 / 3436ms），复核对账与本轮均为 `{p2, p3, p5}`（峰值 51 / 静置 51 / 顺序 81，p1 全 200、p4 通过）。详见 EVIDENCE §3 |

verifier 8 个文件（5 个测试文件＋`harness.mts`＋`globalSetup`＋`run.sh`）在所有分支上逐字节一致（见 `MANIFEST.sha256`）；
补丁通道：`solution/deploy.patch`（main→solution-ref）、`alt/fix.patch`（main→alt-ref），
可 `git apply` 到一个干净 checkout 后直接跑 verifier。

说明：`solution-ref` / `alt-ref` / `evade-1/2/3` 只携带代码树与 verifier（36 个文件，不含文档与
证据）；任务说明、证据链、补丁与 `MANIFEST.sha256` 一律以 `main` 为准（这些分支上的
`MANIFEST.sha256` 口径不适用，也不应在这些分支上核对清单）。

## 4. 环境要求与启动步骤

已验证环境（EVIDENCE.md 有完整版本台账）：

- Node.js v22.23.4（需 ≥ 20，Web Crypto 与 `fetch` 在 Edge/Node 两侧可用）；npm 10.9.9
- PostgreSQL 17.6（本地 127.0.0.1:5433；5432 亦可，改连接串即可）
- Windows / Linux 均可；verifier 用 `npm run build` 的 shell 语义，不依赖特定 OS 命令

步骤：

```bash
# 1) 建库（一次性）
createdb -h 127.0.0.1 -p 5433 -U postgres reportportal

# 2) 灌入合成数据（幂等，可重复跑）
node scripts/seed.mjs

# 3) 起开发服（环境变量导出方式见 README.md；SESSION_SECRET 须 ≥32 字节）
export DATABASE_URL="postgres://postgres:clawhunt123@127.0.0.1:5433/reportportal"
export SESSION_SECRET="至少32字节的本地开发值-please-change-me"
npm run dev            # http://127.0.0.1:3111

# 4) 跑 verifier（自带构建/起服/连接数统计编排，全程无人值守）
bash verifier/run.sh
```

verifier 运行期间会多次读写 `reportportal` 库、在 3141–3148 端口起独立服务器进程，
不需要预先手动起服；`SESSION_SECRET` 由 verifier 自己注入（见 `verifier/harness.mts`），
不污染仓库。种子数据固定（`SEED=20261224`，mulberry32），4 部门 / 30 员工 / 1200 报表行。

## 5. verifier 的 27 例

五个组，每例都是可执行断言，不靠人眼判断：

- **build（b1–b5）**：无 `DATABASE_URL` 构建退出码 0；产物完备；构建期观察哨（TCP 监听计数）
  证明构建不触库；正常环境构建退出码 0；缺 `SESSION_SECRET` 时 standalone 启动即崩并报出变量名。
- **static（s1–s5）**：首屏 HTML 引用的每个 CSS/JS 子资源 200；CSS 200 且 >1KB；JS chunk 200 且 >1KB；
  `logo.svg` 200；**构建后新插入的哨兵报表行必须出现在首屏**（把数据烤死在构建期的实现过不了 s5/d1）。
- **pool（p1–p6）**：50 并发全 200，并在顺序请求上校验既有数据契约——`dept` 过滤与分页
  （`total` 与库内计数一致、每页行数、`dept` 列、两页不重叠）、`q` 搜索（`total`、行数、命中）、
  `sort=amount_desc` / `qty_asc` 单调、未知部门返回空结果、CSV 导出（200、`text/csv`、
  `x-report-total`、表头、行数、`dept` 列）；并发期 `pg_stat_activity` 连接峰值 ≤12；
  退去 2.5s 后回落 ≤10；慢查询并发时快查询不被饿死；20 个顺序请求后连接 ≤10（禁止请求内新建池）；
  连接带 `application_name='reportportal'`。
  池大小契约：**连接池上限须 ≤10**——p3/p5 的稳态阈值 10 是硬上限，p2 的 12 只是并发瞬时余量。
- **health（h1–h6）**：`/api/healthz` 200 且 `db=up`＋版本串含 `17.`；库不可达时 503 并报 db 状态；
  middleware 依赖图纯净＋构建日志无 Edge Runtime 警告；未登录访问 `/reports/ops` 与 `/api/reports`
  均 3xx 到 `/login`；合法工号登录后 `/reports/ops` 200 且页面渲染部门名与库内最新一条报表行，
  登录失败路径（格式非法 400、工号不存在 401）返回对应状态；`SESSION_SECRET` 短于 32 字节启动即崩并报出变量名。
- **deploy（d1–d5）**：`next start` 路径下首屏含构建后哨兵行；缺 `DATABASE_URL` 启动即崩并报变量名；
  standalone 产物含 `server.js`、含 `public` 资源、含 `.next/static` CSS。

组间故意正交：h3 的「无 Edge 警告」断言与 b4 的构建日志联动，s5/d1 的哨兵行由 globalSetup
在构建**之后**插入——任何在构建期求值的实现都会漏掉它。

## 6. 验收标准映射（对应工单五条）

1. **题全**：任务说明（本文件）＋初始 workspace（main）＋参考解（两个）＋verifier（27 例）齐全。
2. **独立复现**：EVIDENCE.md 给出 `npm ci` 后全新 clone 的完整台账，命令与原始输出逐条在案。
3. **verifier 独立设计与覆盖**：五个正交组覆盖构建 / 产物 / 数据新鲜度 / 连接池 / Edge 兼容 / fail-fast，
   全部为程序化断言；覆盖动机与反例设计见 trajectory.md 第二轮。
4. **不完整实现与规避测试不通过；不同正确实现均通过**：main 台账 20 红；evade-1/2 各自恰好红
   对应组，evade-3 的 pool 组必红（红集随环境浮动的区间见 §3 表）；solution-ref 与 alt-ref
   两份独立实现均 27/27；把 `/api/reports` 数据掏空、导出改 500 的探针 A 被 p1 判红（EVIDENCE §3）。
5. **来源与授权**：SOURCES.md——全部代码本题自写，依赖 MIT/Apache-2.0 清单＋版本台账，
   数据为种子生成，无任何真实生产数据 / 有效凭证 / 第三方受限素材。

## 7. 边界与非目标

- 只考「单机 standalone 部署」路径；多容器编排、CDN、反代不在范围。
- p 组考的是**连接数与池生命周期**（用 `pg_stat_activity` 直接判定），不是 QPS 压测。
- 不改认证体系（保持 HMAC Cookie），不引入 ORM/新依赖；修复必须保留既有路由与数据契约。
  `sid` Cookie 的精确格式为 `${emp_id}.${hex(HMAC-SHA256(SESSION_SECRET, emp_id)) 的前 32 位}`
  （p 组用例按此格式直接构造会话 Cookie，登录接口下发的 Cookie 也被同一实现校验；换格式视为破坏既有契约）。
- 修订边界：允许重构 `lib/` 内部实现，不允许删改 verifier 或业务路由签名。

## 8. 与竞标承诺的两处偏差（如实声明）

1. 竞标稿预估初始分支基线为「约 19 红 / 8 绿」；全新 clone 实测基线为 **20 红 / 7 绿**
   （7 绿里 p2/p3/p5 属级联「空过」——判定依赖连接计数，而基线 middleware 全程 500，请求根本没到库）。
   本题全部数字以 EVIDENCE.md 实测台账为准，不以竞标预估为准。
2. 竞标稿写「基线回归组通过」；实际设计把该组替换为 **deploy 路径组（d1–d5）**——
   「通过例」无法示范 AC4 的覆盖面，deploy 组与 s 组共用哨兵行机制，能区分「修了产物分发但没修请求期渲染」的实现。
