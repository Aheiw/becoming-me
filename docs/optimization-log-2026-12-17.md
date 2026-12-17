# 成我持续优化日志

## 2026-12-17 — 前端拆分验证与服务端错误日志脱敏

### 本轮目标

- 验证上一轮档案页懒加载、人生书章节拆分和快速搜索焦点管理改动。
- 避免模型、数据库和媒体服务异常对象把对话、日记、模型输出或服务端响应写入日志。

### 改动

- 为档案工作区按需加载页面，并在首次访问后保留挂载状态；将人生书章节和快速搜索拆分为独立组件。相关工作区改动仍未提交。
- 新增 `safeLog.ts`：日志只输出白名单错误类型、HTTP 状态和已知服务商错误码，不输出错误消息、提示词、模型响应或异常对象。
- 将访谈、聊天、导出、进度、会话、语音转写、语音合成、迁移和启动等错误日志切换为安全摘要。
- 收紧日记分析诊断中的错误名称、服务商代码和结束原因，避免记录任意错误字段。
- 新增虚构敏感字符串测试，确认日志中不出现错误正文、provider body、模型输出或聊天内容。
- 日记对话已指定某批资料时，把 `batchId` 和 `userId` 一起下推到数据库查询；不再先读取该用户全部批次再在 Node.js 里过滤。新增 SQL 形状测试验证使用了批次主键条件。
- 日记检索只为有关键词候选或已有语义向量缓存的来源构建文本块；向量查询只取候选文档的 embedding。没有关键词的宽泛请求沿用原有“最近五篇预览”，但不再把全库切成 chunks。候选过滤用 `includes` 做无漏召回的宽松预筛，最终排序仍走原精确关键词/向量算法。
- 日历增加 ARIA grid / 行列语义与 roving focus；支持方向键、Home/End 和 PageUp/PageDown，跨月时等待记录加载完成后恢复焦点。
- 长期对话的流式回复移到独立组件：增量文本在 ref 中累积，每 50 ms 合并一次 UI 更新；父组件不再在每个增量上扫描/复制全部消息列表。保存事件到达后才把完整助手消息一次性并入历史。回复仍保留简单 Markdown 渲染，失败时只移除临时用户消息。

### 验证结果

- `npm exec --yes --package=pnpm@10 -- pnpm build`：通过。最终前端入口 bundle 为 **376.86 kB**，gzip **115.64 kB**；档案页、日记资料库等另含按需加载的页面 chunk。
- `npm exec --yes --package=pnpm@10 -- pnpm --filter @becoming-me/server exec vitest run src/personal/diaryRecall.test.ts src/personal/search.test.ts src/personal/reading.test.ts src/safeLog.test.ts src/llm/provider.test.ts src/llm/diarySummary.test.ts`：6 个测试文件、20 项通过。
- 日记召回测试验证了所选批次查询包含用户 ID 和批次 ID 条件、候选预筛不漏掉精确匹配、语义缓存中的非词面候选仍可召回。真实资料/数据库延迟未测，另见下方合成基准边界。
- `node --import tsx local-runtime/smoke-personal-workspace.mjs`：通过。
- `node --import tsx local-runtime/smoke-mobile-access.mjs`：通过。
- `node --import tsx --test local-runtime/calendar-navigation.test.mjs`：4 项日历键盘日期计算测试通过，覆盖跨月/跨年、周首尾与闰年。
- `node --import tsx --test local-runtime/stream-batcher.test.mjs`：2 项流式批处理测试通过，确认连续增量只触发一次合并刷新、文本不丢失、取消时不残留定时器。
- `git -c core.safecrlf=false diff --check`：通过。
- 本轮没有读取真实日记、数据库或密钥，也没有调用真实模型 API。

### 可重复的合成日记检索基准

脚本：`node --import tsx local-runtime/benchmark-diary-recall.mjs`。Windows 10、Node 26.13.1、Ryzen 5 5600 / 31.9 GB RAM；内存中的虚构资料、关闭向量模型、不含 PostgreSQL I/O。每篇正文 576 字符，1 次预热后各测 7 次，比较当前路径与“全量构造 chunks”的参考路径：

| 5,000 篇场景 | 当前 p50 / p95 | 全量 chunks 参考 p50 / p95 |
|---|---:|---:|
| 稀有主题检索 | 50.28 / 61.31 ms | 473.38 / 492.88 ms |
| 宽泛最近记录预览 | 21.99 / 25.88 ms | 28.15 / 33.00 ms |
| 高频主题（几乎每篇命中） | 504.55 / 527.19 ms | 461.51 / 669.15 ms |

在这组 5,000 篇合成数据上，稀有主题路径相对参考值 p50 约快 **89%**、p95 约快 **88%**；宽泛预览 p50/p95 约快 **22%**。高频主题没有观察到明确的 p50 改善（本次反而略慢），但 p95 低于参考值；不能推广为全库或真实磁盘性能承诺。后续应在有代表性的 PostgreSQL 合成库上测 I/O，再决定是否要做分页或数据规范化。

流式 UI 的本轮验证是行为级的：2 个批处理测试证明 4 个同步增量只合并成 1 次刷新；没有浏览器性能采样，因此不把它换算成“整体性能提升百分比”。

### 边界与后续

- 服务器端全量测试未在本轮重跑；此前已知部分集成测试依赖本机 PostgreSQL。
- 检查时本地 `4527` 端口没有监听进程，因此没有重启服务。
- 当前工作仍在 `optimize/quality-performance-2026-12-17`；未提交、未推送。原有未提交 UI 改动保持在工作区。
- 下一优先项：检查长对话流式渲染是否每个增量都反复扫描全部消息，并用模拟流测 p50/p95；另需在合成 PostgreSQL 上验证全库日记检索 I/O。不要用真实资料建立基准。
