# 测试说明

## 不连接用户数据库的快速测试

运行仓库内不访问外部服务或数据库的关键单元测试：

```sh
pnpm run test:safe
```

它涵盖日历键盘导航、长期对话恢复判断、流式批处理、流式 Markdown 切块和测试数据库安全护栏。

## 构建与类型检查

```sh
pnpm --filter web build
pnpm --filter @becoming-me/server build
pnpm --filter @becoming-me/server typecheck:test
```

Web 的生产构建包含 TypeScript 检查。Server 源码构建和测试源码类型检查是两个独立命令。

## 数据库 feature tests（有破坏性）

**不要把 feature tests 指向日常使用的本地数据库。** `packages/server/src/test/helpers/createTestDb.ts` 会运行数据库迁移并执行 `TRUNCATE TABLE users CASCADE`。

运行前须准备本机一次性 PostgreSQL 测试库，数据库名必须是 `becoming_me_test`，URL 必须显式写出端口，并根据所用主机和端口精确授权。护栏拒绝远程主机、额外斜杠/编码路径和任何 URL 查询参数：

```sh
TEST_DATABASE_URL=postgresql://localhost:5432/becoming_me_test BECOMING_ME_TEST_DB_RESET_TARGET=localhost:5432/becoming_me_test pnpm --filter @becoming-me/server test
```

PowerShell:

```powershell
$env:TEST_DATABASE_URL = "postgresql://localhost:5432/becoming_me_test"
$env:BECOMING_ME_TEST_DB_RESET_TARGET = "localhost:5432/becoming_me_test"
pnpm --filter @becoming-me/server test
```

测试夹具会拒绝非 PostgreSQL URL、非支持的主机（包括 IPv6，因驱动 host 解析有歧义）、带查询参数/片段的 URL、非规范数据库路径、非 `becoming_me_test` 数据库、未显式端口，以及未对 `host:port/database` 精确授权的运行。目标会以已校验的 hostname、port 和 database 显式传给驱动，避免 `PGHOST` / `PGPORT` / `PGDATABASE` 环境变量改写连接目标。连接的 `search_path` 固定为 `public`；Drizzle 自身的迁移账本仍存于独立的 `drizzle` schema。清理前会检查外键及分区级联路径，若会触及 `public` 以外的表就拒绝清理。这个护栏不能替代隔离测试库：运行者仍必须确认本机目标是可丢弃的测试数据库；本机端口转发也可能连接到远端。
