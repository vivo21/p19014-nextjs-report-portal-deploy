# 四轮构建轨迹（任务包如何被反馈推着长大）

本题要求「真实开发场景下、多轮反馈中持续修改并保留既有功能」。
下面按时间顺序记录任务包本身经历的四轮：每轮 = 客户反馈 → 决策 → 改动 → 影响。
最终数字统一以 `EVIDENCE.md` 的实测台账为准，这里只记演进逻辑。

## 第 1 轮 · 初始构建：一个会部署坏掉的报表站

**输入**：客户要「Next.js 全栈 · 部署排障」类题，要求初始 workspace 保留模块关系、依赖、业务数据与必要服务。

**产出**：

- 初始 workspace（`main`）：报表门户 18 个源文件——页面（首页 / 部门报表页 / 登录页）、
  三个 API 路由（登录 / 报表查询 / CSV 导出）、`lib/db.ts`、`lib/session.ts`、`lib/reports.ts`、
  `middleware.ts`、迁移与种子脚本；依赖只有 next / react / pg（无 ORM、无鉴权框架）。
- 埋入四个互相遮蔽的缺陷：构建期取数（D1）、standalone 不拷静态资源（D2）、
  每请求新建连接池（D3）、middleware 路径用 Node 专属 API 取 `node:crypto`（D4）。
- verifier 第 1 版：build / static / pool 三组 12 例，跑通「红基线 → 绿参考解」。

**当时没料到的**（成为下一轮反馈的入口）：pool 组用「响应变慢」当信号太软；
D4 的缺陷写法直接让 `next build` 编译失败，会把 D1 的构建期故障遮蔽掉——两个症状互相吞。

## 第 2 轮 · 客户反馈 ①：断言要客观，症状不许互吞

**反馈原文（转述）**：「构建机不可能连库，构建必须不依赖数据库要有硬证据；连接数要有可量化口径，
别拿延迟说事；Edge 兼容要能在构建日志里看到证据；缺配置必须启动即崩。」

**改动**：

1. 构建期证据换成**外部观察哨**：verifier 在 5499 端口 TCP 监听，把 `DATABASE_URL` 指向该端口跑构建，
   观察哨连接计数 = 0 才算 b3 通过——不读代码、不看日志措辞，直接数连接。
2. pool 组改口径为 **`pg_stat_activity` 直数**：峰值 ≤12、退去 2.5s 后 ≤10、20 顺序请求后 ≤10、
   `application_name='reportportal'` 计数 ≥1；慢查询（`pg_sleep`）与快查询并发断言不被饿死。
3. D4 改写为 `process.getBuiltinModule("node:crypto")`：编译能过、构建日志出
   “not supported in the Edge Runtime” 警告、部署后一切带 Cookie 的请求 500——
   这样 D4 不再遮蔽 D1，且 h3 可以「源码依赖图扫描＋构建日志无该警告」双断言。
4. 新增 fail-fast 面（症状 5）：Next 15 `instrumentation.ts register()` 做启动自检，
   缺 `DATABASE_URL` / `SESSION_SECRET` 或密钥 <32 字节直接 `exit(1)` 并报变量名；
   用 `NEXT_PHASE` 守卫避免自检在构建期误杀构建。会话签名迁到 Web Crypto，
   保证同一套 Cookie 在 baseline / solution / alt / verifier 四方互通。

**verifier 变化**：12 例 → 21 例（新增 health 组、b5 启动崩、观察哨断言）。

## 第 3 轮 · 客户反馈 ②：要反规避反例，要两个都对的实现

**反馈原文（转述）**：「AC4 要能演示『不完整实现与规避测试不通过；不同正确实现均通过』，
光靠正向题面不够——要给出被 verifier 精确捕获的规避样本，以及两份结构完全不同的正确解。」

**改动**：

1. **数据新鲜度哨兵**：globalSetup 在构建之后向 `reports` 插入哨兵行 `VERIFIER-SENTINEL-*`，
   s5（standalone 首屏）与 d1（`next start` 首屏）必须渲染出它——把数据烤死在构建期的实现当场红。
   这一招专杀「删掉 `generateStaticParams` 但仍模块顶层求值」与「只修产物不修渲染」两类规避。
2. **deploy 组（d1–d5）取代原「基线回归组」**：通过例不该只是陪跑，要能区分修复面。
3. **alt-ref 第二正确实现**：渲染用 `revalidate = 0` 而非 `force-dynamic`；连接池用
   globalThis 单例并挂 SIGTERM 排空；资源分发放 `npm run build` 链内而非 `postbuild`；
   会话实现放 `server/` 目录——与 solution-ref 无共享代码路径，均 27/27。
4. **三个规避样本入仓**（evade-1/2/3），并在 TASK.md §3 预告各自的目标捕获组，
   让验收方可直接复跑核对「verifier 打谁打得准」。

**verifier 变化**：21 例 → 27 例（新增 static 哨兵 s5、deploy 组 d1–d5 收尾），
`run.sh` 一条命令无人值守跑完全部构建 / 起服 / 连接数统计 / 清理。

## 第 4 轮 · 独立审核反馈：契约断言与口径校正

**反馈原文（转述）**：「修好部署面但把 `/api/reports` 改成返回空数据、导出整体 500，verifier 仍是
27/27 全绿；evade-3 的精确红集与数字换台机器复现不了；文档把参考解分支说成完整题包、
`sid` 格式写成隐含契约。」

**改动**：

1. **数据契约折进既有用例（不增例数，仍 27）**：p1 在并发之后追加顺序请求断言——`dept` 过滤与分页
   （`total` 与库内 SQL 计数一致、每页行数、两页不重叠）、`q` 搜索、`sort` 单调、未知部门空结果、
   CSV 导出（状态、类型、`x-report-total`、表头、行数、`dept` 列）；h4 追加 `/api/reports` 未登录
   3xx→`/login`；h5 追加页面必须渲染部门名与库内最新 ops 行 id，以及登录失败 400/401。
   期望值由 globalSetup 用 SQL 现算，不抄参考解常量。探针 A（`evidence/probes/probe-a.patch`）
   由全绿变为 p1 判红（`ledger-probe-a.log`）。
2. **evade-3 口径改为「pool 组必红」**：首轮台账 {p1,p2,p4,p5}（29/30/3436ms），复核与本轮
   {p2,p3,p5}（51/51/81）——p1/p4 随负载浮动、p3 随空闲回收窗口浮动，稳定红的是 p2、p5。
3. **文档口径**：verifier 计数统一 8 个文件；明确参考解与规避分支只含代码与 verifier、
   文档以 main 为准；`sid` 精确格式写进 TASK §7；连接池上限 ≤10 写进 TASK §5。

**verifier 变化**：仍 27 例（p1/h4/h5 断言加强），8 个文件同步到 6 个分支，8 份台账全部重跑。

## 四轮不变的不变量

- 所有轮次都**保留既有功能**：路由、数据契约、Cookie 互通从未变签名；
  参考解与替代解都只在「修复面」上动刀，业务代码 diff 见 `solution/deploy.patch` 与 `alt/fix.patch`。
- verifier 8 个文件在所有分支逐字节一致（MANIFEST 哈希核对），杜绝「解题顺手改题」。
