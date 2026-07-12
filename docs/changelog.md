# 变更日志（功能点 · 问题 · 方案）

按时间倒序追加。每条须包含：**背景问题**、**方案**、**数据影响**、**是否破坏性**。

风险评估等级：

| 等级 | 含义 |
|------|------|
| 无破坏 | 不改已有字段语义；仅新增可选字段 / UI |
| 兼容迁移 | 有 schema 变更，但 upgrade 或读时兜底，旧数据可读 |
| 破坏性 | 删除/重命名必填字段、改语义导致旧数据无法正确显示或导入失败 |

---

## 2026-07-12 · 表单区块顺序：单笔价格优先于做T操作

**问题**：新建时「操作记录」排在「单笔价格」之前，简单记一笔时路径绕。

**方案**：无操作明细时顺序改为 02 单笔价格 → 03 操作记录；有操作明细时隐藏单笔区块，操作记录为 02。

**数据影响**：无。

**破坏性**：无破坏。

---


**问题**：一笔持仓会反复加减仓（做T），原先只有「一单一复盘」，无法记录多次操作。

**方案**：
- 父订单保留仓位总览 + 整体复盘
- 新增 `operations[]` 子操作（开仓/加仓/减仓/平仓），每笔可有笔记与独立截图
- 已平仓后操作只读；可新增「平仓」操作并确认关单
- Excel 增加「操作明细」工作表

**数据影响**：
- IndexedDB **v4**：旧 trade 补 `operations: []`
- `StoredImage.tradeId` 可指向父单 id 或子操作 id
- 无操作时仍可用父级入场/出场价（兼容旧用法）

**破坏性**：兼容迁移（非破坏）。旧单无操作列表，行为与改前一致。

**涉及文件**：`types/index.ts`、`db/database.ts`、`TradeOperationsEditor.tsx`、`TradeFormPage.tsx`、`repository.ts`、excel 导入导出

---

## 2026-07-12 · 币种 Logo 正圆显示

**问题**：币安 logo 原图多为非正方形，列表中显示为椭圆。

**方案**：固定正方形容器 + `overflow-hidden rounded-full` + `object-cover`。

**数据影响**：无。

**破坏性**：无破坏。

---

## 2026-07-12 · 自定义技术指标标签

**问题**：入场理由只有内置标签，用户无法添加如「MACD 金叉」等指标。

**方案**：
- `+ 添加指标`，存 localStorage（`trade-journal-custom-judgment-tags`）
- `judgmentTags` 改为 `string[]`（内置 key + `custom_` 前缀）
- 删除自定义标签时从所有交易记录中移除引用

**数据影响**：
- `judgmentTags` 类型从严格 `JudgmentTag[]` 放宽为 `string[]`（旧内置值仍有效）
- localStorage 新增键；换设备不同步（与本地策略一致）

**破坏性**：无破坏（向前兼容；旧 Excel 内置标签仍可导入）。

---

## 2026-07-11 · 盈亏参考估算 + 浅色输入框对比度

**问题**：
1. 自动盈亏不含手续费/资金费，直接写入会误导
2. 浅色模式输入框白底 + 浅边框几乎看不见

**方案**：
1. 取消自动覆盖实际盈亏；下方显示「价差×仓位」参考提示；用户手动核对填写
2. 曾短暂加入手续费/资金费字段，后按产品决定**移除**（避免录入负担）
3. 引入 `--color-input-*` 与 `.form-control` 统一表单样式

**数据影响**：无持久字段（手续费字段未长期保留在生产数据模型中）。

**破坏性**：无破坏。

---

## 2026-07-11 · 币安 Logo CDN 403 + 下拉批量请求

**问题**：直连 `bin.bnbstatic.com` 因 Referer 防盗链返回 403；下拉打开最多 50 个 img 并发放大红错。

**方案**：
1. `/api/binance-static` 同源代理（Vercel rewrite + Vite proxy）
2. URL 规范化写入缓存；`<img referrerPolicy="no-referrer">`
3. 下拉：空搜索 15 条、搜索 30 条；`IntersectionObserver` 可见再加载

**数据影响**：IndexedDB 中 logo URL 可能从直链变为代理路径；读时 `toProxiedLogoUrl` 兜底。

**破坏性**：无破坏。

---

## 2026-07-11 · 产品增强与币安主题（大包）

**问题汇总与方案**：

| 问题 | 方案 |
|------|------|
| 日复盘只有编辑入口无列表 | `/review` 列表 + `/review/:date` 编辑 |
| 缺少过程统计 | `/stats` 近 7/30 天、纪律指标、按标签拆解 |
| 明日规则写完即沉 | 首页昨日规则 + 遵守勾选 |
| 已平仓未复盘 | 待复盘筛选与首页提醒 |
| 保证金只有 USDT | `marginUnit`: usdt \| coin + `marginAmount` |
| CSV 中文/逗号差 | 改为 Excel 导入导出 |
| 主题偏冷灰 | 币安黄/绿/红主题 |

**数据影响**：
- IndexedDB **v3**：`marginUsdt` → `marginAmount`，默认 `marginUnit: 'usdt'`
- DailyReview 可选 `yesterdayRuleFollowed`
- Excel 列变更需兼容旧列名 `保证金(USDT)`

**破坏性**：兼容迁移（非破坏）。旧 `marginUsdt` 在 upgrade 中拷贝。

**备注**：此提交亦含 PWA、币安 logo 列表缓存、表单偏好记忆等。

---

## 2026-07 · 初始版本

**方案**：纯前端 SPA，Dexie IndexedDB；交易 + 日复盘 + 截图 Blob；Vercel 部署 + SPA rewrite。

**数据影响**：DB **v1** 初始表 `trades` / `images` / `dailyReviews`；**v2** 增加 `binanceAssets` / `cacheMeta`。

**破坏性**：无（新建）。

---

## 模板（复制到文首下方追加）

```markdown
## YYYY-MM-DD · 标题

**问题**：

**方案**：

**数据影响**：
- IndexedDB：无 / vN 迁移说明
- localStorage：无 / 键名
- Excel：无 / 列变更与兼容

**破坏性**：无破坏 | 兼容迁移 | 破坏性（须写明迁移与用户须知）

**涉及文件**：
```
