# 变更日志（功能点 · 问题 · 方案）

按时间倒序追加。每条须包含：**背景问题**、**方案**、**数据影响**、**是否破坏性**。

风险评估等级：

| 等级 | 含义 |
|------|------|
| 无破坏 | 不改已有字段语义；仅新增可选字段 / UI |
| 兼容迁移 | 有 schema 变更，但 upgrade 或读时兜底，旧数据可读 |
| 破坏性 | 删除/重命名必填字段、改语义导致旧数据无法正确显示或导入失败 |

---

## 2026-07-21 · 兼容 Firebase 免费版（截图云同步可开关）

**问题**：项目用 Firebase 免费版（Spark），Storage 需 Blaze 付费方案才可用。原代码会尝试上传截图到 Storage，免费版下报错，导致同步状态误显「同步失败」——即使文字数据其实已同步成功。

**方案**：
- 新增开关 `CLOUD_IMAGE_SYNC_ENABLED`（读 env `VITE_CLOUD_IMAGE_SYNC`，默认关闭）。
- 关闭时：`repository` 不再把图片入同步队列；`engine.push()` 清理历史遗留 image 队列项；`engine.pull()` 跳过拉取图片。文字数据（交易/日复盘/赛季）仍走 Firestore 正常同步。
- 升级 Blaze 后设 `VITE_CLOUD_IMAGE_SYNC=on`，并发布 Storage 规则 + 配置 CORS 即可开启截图云同步。

**数据影响**：免费版下截图仅存本机 IndexedDB（不跨设备）；本地/云端 schema 无变更。

**破坏性**：无破坏。

---

## 2026-07-21 · 云同步测试视角自查与修复（P0/P1）

**问题**：以测试视角审查云同步实现，发现若干缺陷。详见 [`test-log.md`](./test-log.md)。

**方案**：
- **P0 嵌套 undefined 崩同步**：`operations[]` 内 `amount/pnlUsdt` 为 `undefined`，`stripUndefined` 只清顶层，Firestore `setDoc` 遇嵌套 undefined 抛错，导致「做 T」交易 push 失败。改用 `initializeFirestore(app, { ignoreUndefinedProperties: true })` 全局递归忽略。
- **P0 队首阻塞**：`push()` 单条失败即 `throw` 中断，一条坏记录永久卡住整个队列。改为单项失败记录后继续，循环末再抛汇总错误。
- **P1 换号数据混淆**：`AuthMenu` 检测「登录账号 ≠ 绑定账号」时显示「同步已暂停」警告并提供「改用当前账号云端数据」逃生入口；该状态隐藏易误操作按钮。
- **P1 截图跨端 CORS**：`CloudImageMetaDoc` 增加可选 `downloadURL`，`downloadImageBlob` 在 `getBytes` 失败时回退 `fetch(downloadURL)`；新增根目录 `storage.cors.json` 与配置说明（须手工 `gsutil cors set` 根治）。
- **流程**：新增 [`test-log.md`](./test-log.md)；`change-checklist.md` §6 明确「每次提交前必跑测试视角自查并记录」。

**数据影响**：云端 `images` 元数据新增可选字段 `downloadURL`（旧文档缺省不影响）；本地存储无变更。

**破坏性**：无破坏（云端 schema 版本仍为 1，字段为可选新增）。

---

## 2026-07-20 · 历史榜单入口 + 弹窗居中修复

**问题**：爆仓后找不到历史榜单入口；`BlowupDialog` 因顶栏 `backdrop-blur` 成为包含块，`fixed` 弹窗贴顶而非居中。

**方案**：
- `useHasSeasons` hook（监听数据变更事件）：有赛季记录时才显示入口
- 入口三处：顶栏「榜单」（桌面端，有赛季时）、首页操作区「历史榜单」、统计页顶部入口卡
- `BlowupDialog` / `QuickAddDialog` 改用 `createPortal` 挂到 `document.body`，脱离 blur 包含块，保证遮罩居中

**数据影响**：仅 UI；无存储变更。

**破坏性**：无破坏。

---

## 2026-07-20 · 快速记录（连续打损 / 超短线走人）

**问题**：连续打损或超短线走人时订单多，逐条走完整表单太慢。

**方案**：
- `QuickAddDialog`：仅交易对（复用 `SymbolCombobox` + MRU）、方向、盈亏结果（亏/盈 + USDT/% 可选）、止损离场/情绪单快捷、一句话备注
- 「保存并继续」连续录入：保留交易对与方向，清空盈亏与备注，顶部计数「本次已记录 N 笔」；「保存」则关闭
- 入口：顶栏 ⚡ 图标（任意页面可开）+ 首页操作区「⚡ 快速记录」
- 生成完整 `TradeRecord`（`status:'closed'`、开=平=当前时间、`entryPrice:0`），可稍后在详情补充；保存后派发数据变更事件刷新列表

**数据影响**：走既有 `tradeRepo.create`，与普通交易同构；无 schema 变更；已登录则照常入队同步。

**破坏性**：无破坏。

---

## 2026-07-20 · 开发者后门：一键清空本地+云端（测试用）

**问题**：反复测试同步/爆仓需要快速把当前账号数据清干净。

**方案**：
- `cloud-repository.wipeAllCloudData(uid)`：物理删除 Firestore `trades/dailyReviews/images/seasons` + 用户根文档 + Storage 截图
- `engine.devWipeAll()`：清云端（登录时）+ 清本地 Dexie 业务表与同步队列 + 重置 `syncState` + 清相关 localStorage（recent-symbols / last-form / custom-judgment-tags）
- `main.tsx` 挂载到 `window.__wipeAll()`，控制台随时调用（未登录仅清本地）

**数据影响**：仅在显式调用时清除；不影响正常流程。

**破坏性**：无破坏（新增测试工具）。

---

## 2026-07-20 · 爆仓重开 + 赛季历史榜单（P4）

**问题**：需要「爆仓」入口：结算当前成绩、清空数据、累计收益清零，并保留历次最高收益的历史榜单。

**方案**：
- **Dexie v6**：新增 `seasons` 表（赛季快照，不被爆仓清除）；`SyncEntityType` 增加 `season`，纳入云同步（Firestore `users/{uid}/seasons`）
- **类型**：`SeasonSnapshot`（seasonNo / 起止 / stats：交易数·平仓数·复盘数·累计·峰值·结算 / resetReason / note）
- **统计**：`computeBlowupStats` 按平仓时间累计求「最高收益(peak)」与「结算收益(final)」
- **服务**：`season-service.performBlowup` — 结算并（可选）存榜 → 清除所选（交易含截图 / 日复盘；已登录经 tombstone 传播云端与其他设备）→ 切换新赛季序号 +1 → 触发同步
- **UI**：`BlowupDialog`（预览成绩、多选清除范围、备注、输入「爆仓」确认）挂在 `DataMenu` 危险操作区；`LeaderboardPage`（`/leaderboard`，按峰值排名）；`StatsPage` 爆仓后出现「历史榜单」入口卡
- **赛季指针**：`syncState.currentSeasonId/No`（离线可用），登录后同步到云端根文档
- 尊重隐私开关：金额隐藏时榜单以 `••••` 展示

**数据影响**：新增 IndexedDB `seasons` 表；`trades/dailyReviews` 无字段变更；爆仓为用户显式操作且二次确认。

**破坏性**：无破坏（仅新增表 + 显式清除操作）。

---

## 2026-07-20 · 云端同步落地（P1–P3：登录绑定 + 增删改查 + 截图）

**问题**：已通 Google 登录与云端资源，需前端实现云端数据的增删改查与多端安全同步。

**方案**：
- **Dexie v5**：新增 `syncState`（绑定账号 / 拉取游标）、`syncQueue`（dirty/deleted 队列）两张表；**不改**既有业务表字段
- **同步层**（`src/services/sync/`）：
  - `local-store`：队列增删、`markDirty/markDeleted/markSynced`、dirty 事件
  - `cloud-repository`：Firestore（trades / dailyReviews / images 元数据 / 用户根文档）+ Storage（截图 Blob）增删改查与映射；软删除 `deletedAt`
  - `engine`：绑定状态机（首次绑定 / 同账号增量 / 换号保护）、`pull`+`push`、LWW 冲突、在线/离线与 debounce 推送
- **写入接入**：`repository` 各写操作后入队，`catch` 兜底不阻塞本地
- **UI**：`useSync` + 顶栏 `AuthMenu` 同步状态（已同步 / 同步中 / N 条待同步 / 失败）与操作（立即同步、从云端重新下载、清除本机保留云端）；`SyncDialog` 首次绑定与换号弹窗
- 本地优先不变：未登录行为与此前一致；截图沿用现有前端压缩后上传 `users/{uid}/images/{id}.jpg`
- 契约见 [cloud-schema.md](./cloud-schema.md)

**数据影响**：新增 IndexedDB 两表 + `trade-journal-device-id` 键；无既有字段语义变更。云端按 `users/{uid}/...` 隔离。

**破坏性**：无破坏（Dexie 仅新增表）。

**待办**：Firestore/Storage 安全规则需在控制台发布（见 cloud-schema §14）；爆仓 / 赛季 / 历史榜单（P4）与偏好同步（P5）后续实现。

---

## 2026-07-20 · 云端数据模型文档（cloud-schema）

**问题**：Google 登录已通，需定 Firestore / Storage / 本地同步层结构，避免多端串号与爆仓功能返工。

**方案**：
- 新增 [`docs/cloud-schema.md`](./cloud-schema.md)：用户根文档、trades / dailyReviews / images / seasons 集合；Storage 路径；本地 `syncState` / `syncQueue`；账号绑定状态机；软删除与赛季重置；`schemaVersion` + `extensions` 扩展约定
- 更新 `docs/README.md`、`data-schema.md` 交叉引用

**数据影响**：仅文档；未改 IndexedDB 版本与运行时行为。

**破坏性**：无破坏。

---

## 2026-07-20 · Google 登录入口（本地可测）

**问题**：已接 Firebase 配置，但界面无登录入口，无法验证 Google Auth。

**方案**：
- `auth` 服务：`signInWithPopup`（Google）/ `signOut`，错误码转中文提示
- `useAuth` + 顶栏 `AuthMenu`：未登录显示「登录」，已登录显示头像/邮箱与退出
- 明确提示：云同步尚未开启，数据仍仅本机

**数据影响**：无 IndexedDB / localStorage / Excel 变更；不上传交易数据。

**破坏性**：无破坏。

---

## 2026-07-20 · 接入 Firebase 配置（Auth / Firestore / Storage 就绪）

**问题**：需 Google 登录与云端同步，项目为静态站，需先落地 Firebase 客户端配置。

**方案**：
- 依赖 `firebase`；配置走 `VITE_FIREBASE_*`（`.env` / `.env.example`）
- `src/lib/firebase.ts` 初始化 App、Auth、Firestore、Storage；Analytics 按环境可选启用
- 本阶段仅基建，未改登录 UI / 同步逻辑 / 本地 schema

**数据影响**：无 IndexedDB / localStorage / Excel 变更。

**破坏性**：无破坏。

---

## 2026-07-17 · 做T：底仓提示 + 成本/已实现盈亏估算

**问题**：做T 时交易所单笔常显示浮亏，实际加减仓已赚钱；用户也容易误减原始底仓。

**方案**：
- 按操作流水用加权均价估算：底仓、当前持仓、持仓均价、做T 已实现盈亏
- 首次「开仓」标记为底仓；减仓后仓位低于底仓时警告，保存前二次确认
- 减仓/平仓草稿展示「相对均价估算」；详情页同步摘要

**数据影响**：无 schema 变更；纯前端由 `operations[]` 推导。

**破坏性**：无破坏。

---

## 2026-07-15 · 交易对：最近常用 + 全部列表，搜索按准确度排序

**问题**：下拉需先模糊搜；输入 `ETHUSDT` 时 `BETHUSDT` 等会排在真正匹配之前。

**方案**：
- 打开下拉默认「最近常用」+「全部币对」可滚动点选；改字后进入搜索
- 搜索按精确 / 前缀 / 基础资产 / includes 位置 / 子序列打分排序
- 选用后写入 `trade-journal-recent-symbols`（MRU）

**数据影响**：新增 localStorage 键；无 IndexedDB / Excel 变更。

**破坏性**：无破坏。

---

## 2026-07-15 · 隐藏绝对盈亏金额（仅保留百分比）

**问题**：截图分享或公开展示时不想暴露具体 USDT 盈亏。

**方案**：顶栏增加眼睛按钮，偏好写入 localStorage；开启后列表/详情/首页/统计/复盘汇总隐藏 USDT 金额，仅展示盈亏%；无百分比时显示「—」。录单表单仍可填写金额。

**数据影响**：新增 localStorage 键 `trade-journal-hide-pnl-amounts`；无 IndexedDB / Excel 变更。

**破坏性**：无破坏。

---

## 2026-07-15 · 整体盈亏漏填负号时自动纠偏

**问题**：价差估算已为亏损时，用户常把交易所绝对值填成正数，导致统计与自评方向错误。

**方案**：失焦与保存时，若参考估算为负且手动盈亏为正，自动改为负数；有保证金时同步重算另一侧（USDT↔%），并提示已纠偏。

**数据影响**：仅改本次表单写入值；无 schema 变更。

**破坏性**：无破坏。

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
