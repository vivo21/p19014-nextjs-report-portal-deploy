# 报表门户（reportportal）

Next.js 15（App Router）+ React 19 + pg 8 的部门报表查看/导出小门户。
本分支是**带病的原工程**：本地能跑，部署即坏。修复方案与验收见 `TASK.md`、`verifier/`。

## 本机启动（开发）

```bash
# PostgreSQL：库名 reportportal，端口以 PGPORT 为准（本机实配 5433）
export PGHOST=127.0.0.1 PGPORT=5433 PGUSER=postgres PGPASSWORD=clawhunt123 PGDATABASE=reportportal
export DATABASE_URL="postgres://postgres:clawhunt123@127.0.0.1:5433/reportportal"
export SESSION_SECRET="至少32字节的本地开发值-please-change-me"

npm ci
npm run seed      # 建表 + 灌入合成数据（SEED=20261224）
npm run dev       # http://127.0.0.1:3111
```

## 已知症状（不修，留给做题者）

1. 构建机不连库执行 `npm run build` 直接失败；
2. `output: standalone` 产物启动后样式与脚本 404；
3. 50 并发报表请求时数据库连接数暴涨；
4. 中间件引用 Node 专属模块，部署时报错；
5. 缺少环境变量时不报错，用内置默认密钥照常起。
