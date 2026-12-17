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

运行前须准备一次性 PostgreSQL 测试库，库名中明确带 `_test` 或 `-test`，然后在当前命令环境中显式授权：

```sh
TEST_DATABASE_URL=postgresql://.../becoming_me_test BECOMING_ME_ALLOW_TEST_DB_RESET=1 pnpm --filter @becoming-me/server test
```

PowerShell:

```powershell
$env:TEST_DATABASE_URL = "postgresql://.../becoming_me_test"
$env:BECOMING_ME_ALLOW_TEST_DB_RESET = "1"
pnpm --filter @becoming-me/server test
```

测试夹具会拒绝非 PostgreSQL URL、不含 `test` 标记的数据库名，以及未设置 `BECOMING_ME_ALLOW_TEST_DB_RESET=1` 的运行。这个护栏不能替代隔离测试库：运行者仍必须确认连接目标是可丢弃的测试数据库。
