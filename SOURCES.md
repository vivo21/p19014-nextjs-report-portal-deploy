# 来源与授权说明（SOURCES）

## 1. 自写内容

- 全部业务源码（页面、API 路由、lib、middleware、instrumentation）、verifier 8 个文件
  （5 个测试文件 + `harness.mts` + `globalSetup` + `run.sh`）、
  迁移与种子脚本、文档与补丁：均为本题构建时自行编写，无复制粘贴的第三方代码。
- `public/logo.svg`：自绘（文字＋简单几何路径），无第三方素材。
- 文案与业务设定（公司、部门、员工、报表字段）：虚构。

## 2. 第三方依赖与许可证（按已安装版本核对）

版本与许可证直接读取自 `node_modules/<pkg>/package.json`（见 EVIDENCE.md 的版本台账命令）：

| 包 | 版本 | 许可证 | 用途 |
|---|---|---|---|
| next | 15.5.31 | MIT | 框架（runtime） |
| react / react-dom | 19.0.0 | MIT | UI 运行时 |
| pg | 8.13.1 | MIT | PostgreSQL 驱动 |
| typescript | 5.7.2 | Apache-2.0 | 类型检查（dev） |
| vitest | 2.1.8 | MIT | verifier 运行器（dev） |
| @types/node / @types/pg / @types/react / @types/react-dom | 22.10.2 / 8.11.10 / 19.0.2 / 19.0.2 | MIT | 类型（dev） |

上述许可均允许商用与再分发，衍生题包随仓库 `LICENSES-NOTES`（本文件）即满足「开源素材须附来源与许可证」。
未使用任何 GPL/AGPL 传染许可依赖；未使用任何字体、图片、图标第三方素材。

## 3. 数据与凭证

- 报表数据：`scripts/seed.mjs` 用 mulberry32（固定 `SEED=20261224`）生成，4 部门 / 30 员工 / 1200 行，
  全部为合成数据，可复跑逐字节一致（EVIDENCE 有两次运行的计数核对）。
- `clawhunt123`：仅为本地 verifier 数据库的测试口令（本机 5433 实例），不是任何真实系统凭证；
  换环境时改连接串即可。
- verifier 注入的 `SESSION_SECRET`（`clawhunt-verifier-session-secret-0123456789abcdef`）：
  随机造的 48 字节串，仅用于测试签名互通，不对应任何真实密钥。
- 不含真实生产数据、个人隐私、真实公司名或有权属争议的素材。

## 4. 授权声明（对工单「来源与合规」条款）

本题全部交付物（代码、数据、文档、补丁）由解题方原创并有权再许可：
授权覆盖 AI 模型的训练与评测使用，并允许改写、加工、再分发；无需另行付费或署名限制（MIT/Apache-2.0 依赖照常标注）。
