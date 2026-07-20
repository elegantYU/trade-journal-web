# 功能变更风险评估清单

在实现任何功能或修复前，若触及下方「触发条件」，必须先完成评估，并在 PR / 对话 / `changelog.md` 中写明结论。

## 何时必须做本清单

- 修改 [`src/types/index.ts`](../src/types/index.ts) 中持久化类型
- 修改 [`src/db/database.ts`](../src/db/database.ts) 版本或 upgrade
- 修改 Excel 导入导出列 / 工作表
- 修改 localStorage 键或 JSON 结构
- 修改 `images.tradeId` 语义、删除级联逻辑
- 批量改写已有交易 / 日复盘字段含义

仅改 UI 文案、样式、路由展示且不写库 → 可标「无破坏」并简短记入 changelog。

## 评估步骤（顺序执行）

### 1. 对照历史

阅读 [changelog.md](./changelog.md) 与 [data-schema.md](./data-schema.md)，确认：

- 是否已有相似迁移（如 marginUsdt→marginAmount、operations: []）
- 新方案是否与「本地优先、Excel 可迁移文本」冲突

### 2. 数据流影响面

勾选会碰到的存储：

- [ ] IndexedDB `trades`
- [ ] IndexedDB `images`
- [ ] IndexedDB `dailyReviews`
- [ ] IndexedDB logo 缓存表
- [ ] localStorage
- [ ] Excel 导出格式
- [ ] Excel 导入兼容旧文件

### 3. 变更分类（必选其一）

| 分类 | 允许条件 | 必须动作 |
|------|----------|----------|
| **无破坏** | 只新增可选字段/UI；旧记录缺字段时有默认值 | changelog 记录 |
| **兼容迁移** | 字段重命名或结构扩展，可用 upgrade / 读时兜底 | Dexie version++、upgrade、读写双兼容、更新 data-schema |
| **破坏性** | 删除字段、改枚举语义、主键变化、导入必挂 | **默认禁止**；若业务必须：升级路径、用户须知（导出备份）、changelog 大红字 |

### 4. 破坏性自测问题

对每个改动的字段回答：

1. 用户已有 IndexedDB 里**没有新字段**时，列表/详情/统计会不会报错或显示 NaN？
2. 用户导出的**旧 Excel** 再导入，会不会丢列或写坏 ID？
3. 是否会**清空或覆盖**用户截图 Blob？
4. 已平仓订单不可改回进行中等业务约束是否仍成立？
5. 自定义标签 / 主题 / 表单偏好 localStorage 是否被误删？

任一题答「会坏」且无迁移方案 → 不得合并。

### 5. 推荐迁移模式（本项目）

```text
新增可选字段     → 类型加 ? 或默认值；upgrade 里补默认（如 []）
重命名字段       → upgrade 拷贝旧→新；读代码保留旧字段兜底 1～2 个大版本
扩展枚举/字符串  → 放宽类型（如 JudgmentTag → string）；旧值仍识别
嵌套数组        → 默认 []；勿要求旧数据立刻填满
删除字段         → 先停止写入 → 两版只读兼容 → 再从类型移除
```

### 6. 完成后（每次提交前必做）

1. **走一遍测试视角自查**，并把发现的问题与处理方式记入 [test-log.md](./test-log.md)（最新在最上，勿覆盖历史）。
   - 至少覆盖：本次改动模块 + 相关数据流（同步/爆仓/导入导出/截图）。
   - 每个问题标注严重级（P0/P1/P2）与处理方式（已修 / 已文档 / 待办）。
   - P0 必须在提交前修复；P1 需给出处理或明确风险；P2 可记录后续跟进。
2. `npx tsc --noEmit` 与 `npm run build` 通过。
3. 手工冒烟：旧数据场景（无 operations、仅有 marginUsdt 语义的旧导出若仍支持则测导入）；涉及云端时补双端/换号冒烟。
4. 追加 [changelog.md](./changelog.md)。
5. 若有 DB/Excel/localStorage/云端 schema 变更 → 更新 [data-schema.md](./data-schema.md) / [cloud-schema.md](./cloud-schema.md)。

## 快速结论模板（可贴到对话）

```text
风险评估：
- 分类：无破坏 | 兼容迁移 | 破坏性
- IndexedDB：无变更 | vN：……
- 旧用户数据：可读 / 需 upgrade / 需用户导出备份
- Excel：无变更 | 新增列/表且兼容旧文件 | 不兼容（说明）
- 回滚：……
```
