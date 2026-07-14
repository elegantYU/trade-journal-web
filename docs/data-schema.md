# 数据模型与 IndexedDB 版本

用户数据 **100% 本地**：`TradeJournalDB`（Dexie）+ 部分偏好在 `localStorage`。  
改 schema 前必读 [change-checklist.md](./change-checklist.md)，并更新本页与 [changelog.md](./changelog.md)。

## 当前 DB 版本：4

定义位置：[`src/db/database.ts`](../src/db/database.ts)

| Version | 变更 | Upgrade 行为 |
|---------|------|----------------|
| 1 | `trades`, `images`, `dailyReviews` | — |
| 2 | + `binanceAssets`, `cacheMeta` | 新表，无 trade 字段改动 |
| 3 | 保证金字段迁移 | `marginUsdt` → `marginAmount`；默认 `marginUnit: 'usdt'` |
| 4 | 做T 子操作 | 补 `operations: []` |

### 表与主键

| 表 | 主键 | 索引（Dexie stores） | 说明 |
|----|------|----------------------|------|
| trades | id | symbol, status, openedAt, closedAt, createdAt, updatedAt | 父订单；内嵌 `operations[]` |
| images | id | tradeId, createdAt | `tradeId` = 父单 id **或** 子操作 id |
| dailyReviews | id | date, createdAt | 按 date 业务唯一 |
| binanceAssets | asset | — | logo 缓存 |
| cacheMeta | id | — | logo 缓存元数据 |

## TradeRecord（父订单）要点

路径：[`src/types/index.ts`](../src/types/index.ts)

**兼容字段（无 operations 时仍用）**：`openedAt`, `closedAt`, `entryPrice`, `exitPrice`, `marginAmount`, `marginUnit`

**做T**：`operations: TradeOperation[]`（必有数组，旧数据由 v4 补 `[]`）

**标签**：`judgmentTags: string[]`（内置枚举值 + `custom_*`）

### 已废弃 / 历史字段

| 字段 | 状态 | 处理 |
|------|------|------|
| `marginUsdt` | 历史 | v3 upgrade 写入 `marginAmount`；读时仍可兜底 |

## TradeOperation（子操作）

| 字段 | 说明 |
|------|------|
| type | open \| add \| reduce \| close |
| executedAt, price, amount?, pnlUsdt?, note | 精简记账 |
| imageIds | 截图 id，对应 images.tradeId = 本操作 id |

## DailyReview

可选：`yesterdayRuleFollowed?: 'yes' \| 'partial' \| 'no'`

## localStorage 键

| Key | 用途 | 迁移注意 |
|-----|------|----------|
| `trade-journal-theme` | 主题 | 勿改键名 |
| `trade-journal-hide-pnl-amounts` | `1`=隐藏 USDT 绝对盈亏仅显示%；缺省或 `0`=显示全部 | 仅 UI，可删键重置 |
| `trade-journal-recent-symbols` | 交易对 MRU 列表 JSON `string[]` | 缺省可读 last-form.symbol |
| `trade-journal-last-form` | 表单偏好；曾含 `marginUsdt`，读时映射到 `marginAmount`；保存时同步 push recent symbol | 改结构需兼容旧 JSON |
| `trade-journal-custom-judgment-tags` | 自定义入场标签 | 删键则用户自定义标签丢失 |

## Excel 契约

| 工作表 | 内容 |
|--------|------|
| 交易记录 | 父订单一行（兼容旧列 `保证金(USDT)`） |
| 操作明细 | 子操作（交易ID / 操作ID / …） |
| 日复盘 | 日复盘 |

**截图无法经 Excel 迁移**（Blob 本地）。导入更新同 ID 交易时：保留本地 `imageIds` / 已有操作截图。

## 读写兼容惯例（代码）

1. **永远** `operations ?? []`、`imageIds ?? []`
2. 读旧偏好 / 旧 trade 时检查废弃字段别名
3. Excel 导入解析新旧列名
4. Logo URL 经 `toProxiedLogoUrl` 规范化
5. 新增 Dexie version 时：**只增不删** stores 关键字段；删除字段需多版本过渡 + changelog 标明破坏性
