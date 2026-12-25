#!/usr/bin/env bash
# p19014 判分器唯一入口：5 个测试文件 27 例。
# 前置条件见 TASK.md：PostgreSQL 在 127.0.0.1:5433（postgres/clawhunt123）
# 数据库 reportportal 的创建与合成数据灌入由判分编排自动完成（幂等）。
set -euo pipefail
cd "$(dirname "$0")/.."
npx vitest run --config vitest.config.ts --reporter=verbose
