# 云端数据模型与同步结构（Firebase）

本文档定义 **Google 登录 + Firestore + Storage** 下的云端数据结构、本地同步元数据、账号绑定与赛季重置（爆仓）模型。  
本地 IndexedDB 仍以 [data-schema.md](./data-schema.md) 为准；本文档描述**云端层**与**同步层**，二者通过 `id` 对齐。

**状态**：设计稿（实现前必读）。Firestore / Storage 尚未在代码中落地时，以本文档为建库与实现契约。

---

## 1. 设计原则

| 原则 | 说明 |
|------|------|
| 本地优先 | 用户操作先写 IndexedDB；已登录时异步推云端 |
| 账号隔离 | 所有云端路径在 `users/{uid}/...` 下；Security Rules 强制 `request.auth.uid == uid` |
| ID 稳定 | 业务实体 `id` 由客户端生成（UUID），**本地 id = 云端文档 id**，避免合并时映射表膨胀 |
| 软删除 | 删除用 `deletedAt` tombstone，多端可传播删除，避免「删了又复活」 |
| 增量同步 | 只上传 `dirty` 记录；只拉取 `updatedAt > lastPullAt` 的变更 |
| 绑定保护 | 一台浏览器本地库只绑定一个 `linkedUid`；换号默认禁止自动同步 |
| 赛季边界 | 「爆仓 / 清零收益」通过 `season` 边界统计，不篡改历史 `pnlUsdt` 字段 |
| 可扩展 | 顶层 `schemaVersion` + 可选 `extensions` 对象，便于后续加字段而不破坏旧客户端 |

---

## 2. 总体架构

```mermaid
flowchart TB
  subgraph local [浏览器]
    IDB[(IndexedDB Dexie)]
    SYNC[(syncState / syncQueue)]
    LS[localStorage 绑定与设备]
    UI[React UI]
  end
  subgraph cloud [Firebase]
    FS[(Firestore)]
    ST[(Storage)]
    AUTH[Auth Google]
  end
  UI --> IDB
  UI --> SYNC
  SYNC --> AUTH
  SYNC --> FS
  SYNC --> ST
  IDB --> SYNC
```

### 2.1 同步范围

| 数据 | 是否上云 | 说明 |
|------|----------|------|
| `trades` | 是 | 含内嵌 `operations[]` |
| `dailyReviews` | 是 | 按 `date` 业务唯一 |
| `images` 元数据 + 文件 | 是 | 元数据在 Firestore，Blob 在 Storage |
| `customJudgmentTags` | 是（可选一期） | 偏好类，可放 `prefs` 文档 |
| `theme` / `hidePnl` / `recentSymbols` / `lastForm` | 可选 | 建议二期 `prefs` 单文档 |
| `binanceAssets` / `cacheMeta` | **否** | 可重新拉 Binance API |

---

## 3. Firestore 路径总览

根集合按 **用户** 隔离：

```text
users/{uid}                          # 用户根文档（profile + 同步摘要）
users/{uid}/trades/{tradeId}
users/{uid}/dailyReviews/{reviewId}
users/{uid}/images/{imageId}         # 截图元数据（无 blob）
users/{uid}/seasons/{seasonId}       # 赛季 / 爆仓历史快照
users/{uid}/devices/{deviceId}       # 可选：设备心跳，便于调试冲突
```

**不建**全局 `trades` 集合，避免跨用户查询与安全规则复杂化。

---

## 4. 用户根文档 `users/{uid}`

单文档，文档 id = Firebase Auth `uid`。

```ts
interface UserRootDoc {
  /** 云端 schema 版本，便于未来批量迁移 */
  schemaVersion: number;           // 当前设计：1

  email: string | null;
  displayName: string | null;
  photoURL: string | null;

  /** 当前活跃赛季 id（爆仓重开后指向新赛季） */
  currentSeasonId: string;

  /** 自增赛季序号，从 1 开始 */
  currentSeasonNo: number;

  /** 全库摘要，供首次登录弹窗展示 */
  summary: {
    tradeCount: number;
    reviewCount: number;
    imageCount: number;
    lastUpdatedAt: number | null;  // 任意实体最大 updatedAt
  };

  /** 客户端偏好（可扩展；二期同步） */
  prefs?: UserPrefsDoc;

  createdAt: number;
  updatedAt: number;
}

interface UserPrefsDoc {
  theme?: 'light' | 'dark' | 'system';
  hidePnlAmounts?: boolean;
  recentSymbols?: string[];
  customJudgmentTags?: Array<{ id: string; label: string }>;
  /** 扩展槽，避免频繁改根结构 */
  extensions?: Record<string, unknown>;
}
```

### 4.1 扩展约定

- 新增字段一律 **可选**。
- 非核心、试验性字段放 `extensions`，稳定后再提升到顶层。
- 客户端读文档时：`schemaVersion` 高于本机支持版本 → 提示升级 App，**禁止写回**以免覆盖新字段。

---

## 5. 交易 `users/{uid}/trades/{tradeId}`

业务字段与本地 [`TradeRecord`](../src/types/index.ts) **一致**，另加同步与赛季字段：

```ts
interface CloudTradeDoc extends TradeRecord {
  /** 所属赛季；统计页默认只计 currentSeasonId 匹配的记录 */
  seasonId: string;

  /** 软删除时间戳；有值表示已删除，同步时传播 */
  deletedAt?: number;

  /** 最后修改设备（可选，排障用） */
  lastEditedByDeviceId?: string;

  /** 扩展槽：如未来「标签 v2」「策略模板 id」 */
  extensions?: Record<string, unknown>;
}
```

### 5.1 字段说明

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `id` | string | 是 | = 文档 id |
| `seasonId` | string | 是 | 创建时写入当前 `currentSeasonId` |
| `operations` | TradeOperation[] | 是 | 与本地相同；无则 `[]` |
| `updatedAt` | number | 是 | 冲突合并：**较大者胜**（last-write-wins） |
| `deletedAt` | number? | 否 | 软删 |
| 其余 | — | — | 同 `TradeRecord` |

### 5.2 子操作 `operations[]`

不单独建集合（减少读写与一致性成本）。子操作 `id` 在父单内全局唯一即可。

---

## 6. 日复盘 `users/{uid}/dailyReviews/{reviewId}`

```ts
interface CloudDailyReviewDoc extends DailyReview {
  seasonId: string;
  deletedAt?: number;
  lastEditedByDeviceId?: string;
  extensions?: Record<string, unknown>;
}
```

| 约束 | 说明 |
|------|------|
| 业务唯一 | 同一 `seasonId` 下 `date`（YYYY-MM-DD）唯一；`reviewId` 建议 `review-{date}` 或 UUID |
| 冲突 | 同 `date` 两条：比较 `updatedAt`，或合并策略由产品定（默认 LWW） |

---

## 7. 截图元数据 `users/{uid}/images/{imageId}`

Firestore **不存** Blob；文件在 Storage。

```ts
interface CloudImageMetaDoc {
  id: string;
  /** 父单 id 或子操作 id，与本地 StoredImage.tradeId 一致 */
  tradeId: string;
  seasonId: string;

  mimeType: string;              // 通常 image/jpeg
  caption?: string;
  createdAt: number;
  updatedAt: number;

  /** Storage 对象路径，相对 bucket */
  storagePath: string;           // users/{uid}/images/{imageId}.jpg

  /** 下载直链（带 token）。getBytes 因 CORS 失败时作 <img>/fetch 兜底 */
  downloadURL?: string;

  sizeBytes: number;
  deletedAt?: number;

  extensions?: Record<string, unknown>;
}
```

### 7.1 Firebase Storage 路径

```text
users/{uid}/images/{imageId}.jpg
```

| 规则 | 值 |
|------|-----|
| 单文件上限 | 5 MB（Rules + 客户端压缩） |
| Content-Type | `image/*` |
| 上传前 | 客户端 `compressImage`（与本地一致） |

### 7.2 免费版（Spark）无 Storage：截图云同步可开关

Firebase Storage 需 **Blaze 付费方案**，免费版（Spark）不可用。为此设开关 `CLOUD_IMAGE_SYNC_ENABLED`（env `VITE_CLOUD_IMAGE_SYNC`，**默认关闭**）：

| 状态 | 行为 |
|------|------|
| 关闭（默认，免费版） | 截图仅存本机 IndexedDB；文字数据（trades/dailyReviews/seasons）仍经 Firestore 同步；`push/pull` 跳过图片 |
| 开启（`=on`，Blaze） | 截图上传 Storage 并跨设备同步；需发布 Storage 规则 + 配置下面的 CORS |

> 无论是否开启，都需先**发布 Firestore 安全规则**，否则同步报 `Missing or insufficient permissions`。

### 7.3 Storage CORS（开启截图同步后必配）

浏览器 `getBytes` / `fetch(downloadURL)` 受同源策略限制，Storage 默认 bucket **未配置 CORS**，跨设备下图会被浏览器拦截（现象：文字同步了但图不显示）。根治需一次性配置：

```bash
# 需 gcloud/gsutil，bucket 见 .env 的 VITE_FIREBASE_STORAGE_BUCKET
gsutil cors set storage.cors.json gs://<your-bucket>
```

`storage.cors.json` 在仓库根目录，`origin` 白名单须包含本地开发端口与**实际生产域名**（Vercel/Cloudflare 自定义域需自行补充）。代码侧已加兜底：上传时记录 `downloadURL`，`getBytes` 失败时回退 `fetch(downloadURL)`；但仍以配置 CORS 为准。

---

## 8. 赛季 / 爆仓历史 `users/{uid}/seasons/{seasonId}`

「爆仓重开」不直接改历史盈亏数字，而是 **结束当前赛季 → 写入快照 → 开启新赛季**。

```ts
type SeasonResetReason = 'blowup' | 'manual_reset';

interface SeasonSnapshotDoc {
  id: string;                    // = seasonId
  seasonNo: number;              // 1, 2, 3...

  startedAt: number;
  endedAt?: number;              // 爆仓/手动重置时写入

  /** 本赛季统计（重置时由客户端计算后写入，云端不二次推导） */
  stats: {
    tradeCount: number;
    closedTradeCount: number;
    reviewCount: number;
    /** 本赛季累计已实现盈亏（USDT） */
    totalPnlUsdt: number;
    /** 本赛季过程中出现过的最高累计收益（用于历史榜单） */
    peakPnlUsdt: number;
    /** 重置时最终累计收益 */
    finalPnlUsdt: number;
  };

  resetReason?: SeasonResetReason;
  note?: string;                 // 用户可选备注

  /** 重置时用户勾选清除的范围（审计用） */
  resetOptions?: {
    clearTrades: boolean;
    clearDailyReviews: boolean;
    clearImages: boolean;
    clearCloud: boolean;         // 是否同时删云端实体
  };

  createdAt: number;
  updatedAt: number;
  extensions?: Record<string, unknown>;
}
```

### 8.1 历史榜单

- 数据源：`seasons` 集合，按 `stats.peakPnlUsdt` 或 `stats.finalPnlUsdt` 排序。
- UI：爆仓后出现「历史榜单」入口；展示 TOP N 峰值、赛季编号、持续天数等。
- **当前赛季**收益：只聚合 `trades` 中 `seasonId === currentSeasonId` 且未 `deletedAt` 的记录。

### 8.2 重置向导（逻辑契约）

1. 用户多选：清除交易 / 日复盘 / 截图 / 是否含云端。
2. 默认勾选「保存本赛季到历史榜单」。
3. 计算本赛季 `stats` → 写入当前 `season` 文档 `endedAt` + `stats`。
4. 新建 `seasonId`，`currentSeasonNo++`，更新 `users/{uid}.currentSeasonId`。
5. 对勾选类型批量写 `deletedAt`（软删）或物理删除（用户确认「含云端」时）。
6. 本地同步队列清空对应实体；`syncState` 更新 `lastPullAt`。

---

## 9. 设备文档 `users/{uid}/devices/{deviceId}`（可选）

```ts
interface DeviceDoc {
  deviceId: string;
  label?: string;                // 如 "Chrome / Windows"
  lastSeenAt: number;
  appVersion?: string;
  extensions?: Record<string, unknown>;
}
```

用于冲突提示：「此记录最近由另一台设备修改」。一期可不实现，结构预留。

---

## 10. 本地同步层（Dexie 扩展）

**不修改**现有 `trades` / `dailyReviews` / `images` 业务字段（降低迁移风险）。新增独立表：

### 10.1 计划 Dexie v5 表

| 表 | 主键 | 说明 |
|----|------|------|
| `syncState` | `id`（固定 `'local'`） | 本机绑定与拉取游标 |
| `syncQueue` | `entityKey` | 待同步实体队列 |

定义位置（实现时）：[`src/db/database.ts`](../src/db/database.ts)

### 10.2 `syncState` 单例文档

```ts
interface LocalSyncState {
  id: 'local';

  /** 本机库绑定的云账号 uid；空表示从未绑定 */
  linkedUid: string | null;
  linkedEmail: string | null;
  firstLinkedAt: number | null;

  /** 用户是否在本机开启自动同步 */
  syncEnabled: boolean;

  /** 上次成功全量/增量拉取完成时间 */
  lastPullAt: number | null;
  /** 上次成功推送完成时间 */
  lastPushAt: number | null;

  /** 当前本地赛季 id（与云端 currentSeasonId 对齐） */
  currentSeasonId: string | null;
  currentSeasonNo: number | null;

  /** 本机设备 id，首次启动生成 UUID 存 localStorage */
  deviceId: string;
}
```

### 10.3 `syncQueue` 队列项

```ts
type SyncEntityType = 'trade' | 'dailyReview' | 'image' | 'prefs' | 'season';

interface SyncQueueItem {
  /** 如 trade:uuid / review:uuid / image:uuid */
  entityKey: string;
  entityType: SyncEntityType;
  entityId: string;

  dirty: boolean;
  deleted: boolean;              // 待同步删除 tombstone

  lastLocalUpdatedAt: number;
  lastSyncedAt: number | null;
  lastSyncError: string | null;
  retryCount: number;
}
```

### 10.4 localStorage 键（新增）

| Key | 用途 |
|-----|------|
| `trade-journal-device-id` | 本机 UUID，生成后不变 |
| `trade-journal-sync-dismissed-{uid}` | 可选：用户曾选择「暂不同步」的时间戳 |

现有主题、表单偏好等键见 [data-schema.md](./data-schema.md)，**勿改键名**。

---

## 11. 账号绑定与同步状态机

### 11.1 登录后分支

```mermaid
flowchart TD
  A[Google 登录成功] --> B{本地 linkedUid?}
  B -->|空| C[首次绑定弹窗]
  B -->|等于当前 uid| D[增量同步]
  B -->|不等于当前 uid| E[换号保护弹窗]
  C --> C1[上传本机 / 下载云端 / 暂不处理]
  E --> E1[仅登录不同步]
  E --> E2[清本机后拉云端]
  D --> F[标记 syncQueue dirty 项并推送]
```

### 11.2 首次绑定弹窗（契约）

| 用户选择 | 行为 |
|----------|------|
| 上传本机到云端 | 本机 → 云；写 `linkedUid`；队列全部标记已同步 |
| 下载云端到本机 | 云 → 本机；**合并策略**见 §12；写 `linkedUid` |
| 暂不处理 | 仅登录；`syncEnabled=false`；不写 `linkedUid` |

### 11.3 换号保护（契约）

| 选项 | 行为 |
|------|------|
| 仅切换账号 | 不修改本地业务数据；`linkedUid` 不变；暂停同步 |
| 清空本机并拉新账号云端 | 清 IndexedDB 业务表 + syncQueue；再下载 |
| ~~迁移本机数据到新账号~~ | **一期不做**（防串号） |

---

## 12. 冲突与合并策略

| 场景 | 策略 |
|------|------|
| 同 `id` 双方都有 | `updatedAt` 大者覆盖小者（LWW） |
| 一端 `deletedAt` 有值 | 删除胜（传播 tombstone） |
| 首次双方都有数据 | UI 让用户选「以本机为准 / 以云端为准 / 按条合并（二期）」 |
| 图片 | 元数据 LWW；Storage 文件以 `imageId` 为准，缺失则按元数据重新下载 |
| `dailyReviews` 同 date 不同 id | 保留 `updatedAt` 更大的一条，另一条软删 |

实现时所有写云端文档应带 `updatedAt = Date.now()`（与本地一致）。

---

## 13. 同步流水线（实现参考）

### 13.1 写路径（本地 → 云）

1. 业务 `repo` 写 IndexedDB 成功  
2. `syncQueue.upsert({ dirty: true, lastLocalUpdatedAt })`  
3. 若已登录 && `syncEnabled` && `linkedUid === auth.uid` → 后台 `push`  
4. 成功：`dirty=false`，`lastSyncedAt=now`  
5. 失败：保留 `dirty`，展示「N 条待同步」

### 13.2 读路径（云 → 本地）

1. 查询 `updatedAt > lastPullAt` 的各集合（分页）  
2. 对每条：比较本地 `updatedAt`，决定是否覆盖  
3. 处理 `deletedAt` → 本地删除或标记删除  
4. 图片：元数据入库后，按需 lazy 下载 Blob 到 `images` 表  
5. 更新 `lastPullAt`

### 13.3 触发时机

- 登录成功且绑定完成后  
- 业务保存后 debounce 推送  
- `visibilitychange` 回前台时 pull  
- 用户点击「立即同步」

---

## 14. Security Rules 草案

> 规则已留档为仓库根目录 [`firestore.rules`](../firestore.rules) 与 [`storage.rules`](../storage.rules)，并由 [`firebase.json`](../firebase.json) 引用。
> 发布方式二选一：①控制台 → 对应产品 → 规则 → 粘贴 → 发布；②CLI `firebase deploy --only firestore:rules`（Storage 同理）。
> **免费版（Spark）只需发布 Firestore；Storage 规则升级 Blaze 后再发布。**

### 14.1 Firestore

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;

      match /{collection}/{docId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }
    }
  }
}
```

生产可收紧：校验 `schemaVersion`、禁止改 `uid` 字段等（二期）。

### 14.2 Storage

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /users/{userId}/{allPaths=**} {
      allow read, write: if request.auth != null
        && request.auth.uid == userId
        && request.resource.size < 5 * 1024 * 1024
        && request.resource.contentType.matches('image/.*');
    }
  }
}
```

---

## 15. 索引建议（Firestore）

在控制台创建复合索引（按实现查询添加）：

| 集合 | 字段 | 用途 |
|------|------|------|
| `trades` | `seasonId` ASC, `updatedAt` DESC | 当前赛季列表 |
| `trades` | `updatedAt` ASC | 增量拉取 |
| `dailyReviews` | `seasonId` ASC, `date` DESC | 赛季内复盘列表 |
| `dailyReviews` | `updatedAt` ASC | 增量拉取 |
| `images` | `updatedAt` ASC | 增量拉取 |
| `seasons` | `stats.peakPnlUsdt` DESC | 历史榜单 |

---

## 16. schemaVersion 演进

| 版本 | 变更 |
|------|------|
| **1**（当前） | 初版：users 根文档、trades、dailyReviews、images、seasons；软删除；seasonId |

未来递增时：

1. 在本文档与 [changelog.md](./changelog.md) 追加说明  
2. 客户端读 `schemaVersion`：若 `remote > supported` → 只读模式  
3. 云端 migration 脚本（如有）由维护者手动跑，**不假设用户浏览器会跑迁移**

---

## 17. 与本地 schema 的关系

| 本地（IndexedDB） | 云端（Firestore） | 备注 |
|-------------------|-------------------|------|
| `TradeRecord` | `CloudTradeDoc` | 云端多 `seasonId`、`deletedAt` |
| `DailyReview` | `CloudDailyReviewDoc` | 同上 |
| `StoredImage.blob` | Storage 文件 | Firestore 只存元数据 |
| — | `UserRootDoc` | 仅云端 |
| — | `SeasonSnapshotDoc` | 仅云端（本地可缓存展示） |
| — | `syncState` / `syncQueue` | 仅本地 |

业务类型仍以 [`src/types/index.ts`](../src/types/index.ts) 为源；实现时可增加 `src/types/cloud.ts` 导出云端扩展类型。

---

## 18. 实现分期对照

| 期 | 内容 | 依赖本文档章节 |
|----|------|----------------|
| P0 | Firebase 配置 + Google 登录 | — |
| P1 | 绑定状态机、syncState、首次弹窗 | §10–11 |
| P2 | trades / dailyReviews 双向同步 | §5–6, §12–13 |
| P3 | 图片 Storage 同步 | §7 |
| P4 | 爆仓 / seasons / 历史榜单 | §8 |（已实现）
| P5 | prefs 同步、devices、细粒度合并 | §4, §9 |

> 实现进度：P0–P4 已落地。爆仓采用「快照 + 清除」：结算当前赛季写入 `seasons`，清除所选数据（本地；已登录经 tombstone 传播云端），切换新赛季，累计收益自新赛季从 0 起。`resetOptions` 精简为 `{ clearTrades, clearDailyReviews, clearCloud }`；截图随交易一并清除。历史榜单按 `stats.peakPnlUsdt` 排名。

---

## 19. 改文档时

- 变更云端字段或同步语义 → 更新本文档 + [changelog.md](./changelog.md)  
- 变更本地 Dexie → 更新 [data-schema.md](./data-schema.md)  
- 实现前 → 过 [change-checklist.md](./change-checklist.md)
