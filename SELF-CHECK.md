# 自查报告（R1 冻结前）— p19014 Next.js 部署排障题包

结论：**交付物完成，自查通过，待主人交叉验证放行后才 push / POST solution。**

## 1. 测试真能拦住缺陷吗？（用缺陷实现跑新测试应大面积红）

- 基线 `main` 全新 clone 台账：**20 failed / 7 passed**（EVIDENCE §2 台账 A）。
- 7 个绿例逐一复核：b2/b4/d3 是产物存在性（基线本来有 standalone，只是内容不全，合理）；
  h4 重定向不依赖库；**p2/p3/p5 为级联空过**（middleware 500 → 请求未到库），
  已在 TASK.md §3 与 EVIDENCE §2 如实标注，未粉饰成基线能力。
- 三个规避样本打中对应组（evade-1 {b1,b3} / evade-2 {s1,s3} 精确命中；evade-3 的 pool 组必红，
  稳定红 {p2,p5}，本轮实测 {p2,p3,p5}），既证明每组断言各有独立杀伤力，也证明没有「顺手全红」的糊题。
- 数据契约反例探针 A（`/api/reports` 返回 `{total:0,rows:[]}`、导出整体 500）：强化前 27/27 全绿，
  强化后 `Tests 1 failed | 26 passed (27)`，由 p1 判红（`dept=ops total=0，库内应为 301`，见
  `evidence/ledgers/ledger-probe-a.log` 与 `evidence/probes/probe-a.patch`）。

## 2. 期望值是否由实现自证生成？

- 阈值（峰值 ≤12、稳态 ≤10、快批 <1200ms、CSS/JS >1024B）是外部硬编码口径，非由参考解跑出来的分位数；
  参考解的 max=10 单例池天然低于 12，有 2 的连接余量；池上限 ≤10 的硬约束已写进 TASK §5。
- 契约断言的期望值不由参考解自证：`opsTotal`、`qTotal`、最新 ops 行 id、CSV 行数都在
  globalSetup 里用 SQL 从库里现算；CSV 表头与 JSON 字段名是 main 既有路由的契约，不是参考解新定的。
- s5/d1 哨兵行 `VERIFIER-SENTINEL-9F3C` 由 globalSetup 在构建**之后**从旁路 INSERT，
  参考解源码里不含该串——渲染出来才算过，实现无法自证。
- b3 观察哨（5499 TCP 监听计数）独立于被测代码，构建是否触库由外部计数器判定。

## 3. 第三方来源交叉校验

- 依赖许可证逐个读自 `node_modules/<pkg>/package.json`（EVIDENCE §0），与 SOURCES.md 清单一致；
  无 GPL/AGPL 传染项。数据 mulberry32 种子生成，两次运行输出逐字节一致（EVIDENCE §1）。
- 无任何真实生产数据 / 有效凭证 / 第三方受限素材；口令与密钥均为测试专用虚构值（SOURCES §3）。

## 4. 逐字节一致与全新 clone

- verifier 8 文件在 6 个分支 blob 哈希一致（EVIDENCE §4），杜绝「解题顺手改题」。
- 全新空目录 clone `_p19014-clone-12260103`：`npm ci`（93 包 34s）→ seed 幂等 →
  三台账（基线红 / deploy.patch 27 绿 / fix.patch 27 绿）全部通过，补丁 apply/revert 退出码 0。
- 2026-12-26 强化断言后，在 9 个全新 clone 上重跑全部台账（8 份分支/补丁台账 + 探针 A），
  基线仍 20 红 7 绿、solution/alt 27/27、evade-1/2 红集不变，日志已归档。

## 5. 自述数字与实测一致

- 本文与 TASK.md 引用的每个分数都能在 `evidence/ledgers/*.log` grep 到原文行；
  竞标预估（19/8）与实测（20/7）的偏差已在 TASK.md §8 显式声明，不覆盖实测。
- 规避样本的断言级数值摘自 evade-3 日志原文：首轮为峰值 29 / 残留 30 / 3436ms / [200,500]，
  本轮为峰值 51 / 静置 51 / 顺序 81 / p1 全 200；浮动原因与稳定集合已在 TASK §3、EVIDENCE §3 写明。

## 6. 文本纪律

- 禁词扫描（1 个中文示意词 + 2 个英文示意文本词，大小写不敏感，含 .patch 内容）：6 分支 0 命中。
- 换行符：`git ls-files --eol` 全部 LF。
- 交付页无 mock 控制面板（本项目为代码题包，无前端交付页，不适用项已核对）。

## 7. 与规格/竞标承诺的偏差声明（两处，均已写入 TASK.md §8）

1. 基线红绿数与竞标预估不同（20/7 vs 19/8），以实测为准。
2. 「基线回归组」改为 deploy 组（d1–d5）：通过例不该陪跑，deploy 组与哨兵机制联动，
   能区分「修产物分发但未修请求期渲染」的实现——覆盖动机在 trajectory.md 第 3 轮展开。

## 8. 已知风险与噪音（如实）

- 环境依赖：PostgreSQL 需在 127.0.0.1:5433（改 harness 常量可迁 5432）；
  验证期占用 3141–3148 端口，需空闲。TASK.md 已写明前置条件。
- vitest 收尾 `close timed out` 噪音：不影响退出码与结果（已核对 8 份台账）。
- evade-3 的 p1/p3/p4 随机器与负载浮动（pool 组稳定红 p2/p5）：属 evasion 样本侧的现象，
  不是 verifier 缺陷；已在 TASK.md §3 与 EVIDENCE §3 按稳定集合描述。
- 工单 `review_mode: self`、`max_rework_rounds: 3`、deadline 2026-12-28T13:08:49Z（≈72h 窗口内余量充足）。

## 9. 交付物清单核对（对照竞标承诺逐项）

| 承诺 | 位置 | 状态 |
|---|---|---|
| TASK.md 任务说明 | 根目录 | ✓ |
| 初始 workspace（保留模块/依赖/数据/服务） | `main` 源码 + migrations + seed | ✓ |
| 参考解 | `solution-ref` 分支 + `solution/deploy.patch` | ✓ 27/27 |
| 第二正确实现 | `alt-ref` 分支 + `alt/fix.patch` | ✓ 27/27 |
| 规避样本 ×3 | `evade-1/2/3` 分支 + `evidence/evasion/*.patch` | ✓ 对应组判红 |
| 数据契约反例探针 A | `evidence/probes/probe-a.patch` + `ledger-probe-a.log` | ✓ p1 判红 |
| verifier（8 文件 27 例）+ run.sh | `verifier/` 六分支一致 | ✓ |
| 4 轮轨迹 | `trajectory.md` | ✓ |
| 证据链 | `EVIDENCE.md` + `evidence/ledgers` + `evidence/runtime` | ✓ |
| 来源与授权 | `SOURCES.md` | ✓ |
| 完整性清单 | `MANIFEST.sha256`（末位提交生成） | ✓（提交后生成） |
