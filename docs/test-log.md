# 测试记录（Test Log）

> 每次提交前必须走一遍「测试视角自查」，并把发现的问题与处理方式记录在此。
> 流程见 [`change-checklist.md`](./change-checklist.md) §6。最新记录放最上面，不要覆盖历史。

## 记录格式

```text
## YYYY-MM-DD 主题
- 范围：本次改动/自查覆盖的模块
- 问题清单：编号 · 严重级(P0/P1/P2) · 现象 · 处理方式(已修/已文档/待办)
- 验证：tsc / build / 手工冒烟结果
```

---

## 2026-07-21 免费版（Spark）无 Storage 适配

- 范围：同步引擎图片处理、`repository` 图片入队、环境开关。
- 背景：项目使用 Firebase 免费版（Spark），Storage 需 Blaze 付费方案才可用；截图无法上云。此前代码会尝试上传截图 → 报错 → 整体状态显示「同步失败」（即使文字数据已同步成功）。

### 问题清单

| 编号 | 级别 | 现象 | 处理方式 |
|------|------|------|----------|
| #10 | P1 | 免费版无 Storage，截图上传报错导致状态误显「同步失败」 | **已修**：新增开关 `CLOUD_IMAGE_SYNC_ENABLED`（env `VITE_CLOUD_IMAGE_SYNC`，默认关闭）。关闭时：`repository` 不再把 image 入同步队列；`push()` 清理历史遗留 image 队列项；`pull()` 跳过拉取图片。文字数据（trades/dailyReviews/seasons）照常经 Firestore 同步 |

### 影响与后续

- 免费版下：**文字数据云同步正常**；截图仅存本机 IndexedDB，不跨设备。
- 升级 Blaze 后：设 `VITE_CLOUD_IMAGE_SYNC=on`，并发布 Storage 规则 + 配置 CORS（见 `cloud-schema.md` §7.2），即可开启截图云同步。
- 前置仍需：**发布 Firestore 安全规则**（否则报 `Missing or insufficient permissions`）。

### 验证

- `npm run build`：通过（退出码 0）。

---

## 2026-07-21 云同步 / 爆仓 / 快速记录 首轮测试视角自查

- 范围：Firebase 同步引擎（`engine.ts` / `cloud-repository.ts`）、登录换号（`AuthMenu.tsx`）、截图跨端、爆仓与榜单、快速记录。

### 问题清单

| 编号 | 级别 | 现象 | 处理方式 |
|------|------|------|----------|
| #1 | P0 | `operations[]` 内嵌 `amount/pnlUsdt: undefined`，`stripUndefined` 只清顶层，Firestore `setDoc` 遇嵌套 undefined 抛错 → 任何「做 T」交易 push 失败 | **已修**：`firebase.ts` 改用 `initializeFirestore(app, { ignoreUndefinedProperties: true })` 全局递归忽略 undefined |
| #2 | P0 | `push()` 单条失败直接 `throw` 中断循环 → 一条坏记录（毒药消息）永久阻塞整个待同步队列 | **已修**：改为单项失败记录错误后继续，循环结束再抛汇总错误；健康记录仍能上传 |
| #3 | P1 | 换号选「仅切换」后，本机仍绑旧账号且同步暂停，用户易误以为在向当前账号同步，且无逃生入口 | **已修**：`AuthMenu` 检测「登录账号 ≠ 绑定账号」时显示明确「同步已暂停」警告，并提供「改用当前账号云端数据（清空本机）」按钮；此状态下隐藏易误操作的重新下载/清本机按钮 |
| #4 | P1 | 跨设备下载截图用 `getBytes`，Storage 默认未配置 CORS → 浏览器 CORS 报错，pull 静默吞掉，现象为「文字同步了但图不见」 | **部分已修 + 需手工配置**：①上传时记录 `downloadURL`，`downloadImageBlob` 在 `getBytes` 失败时回退 `fetch(downloadURL)`；②提供根目录 `storage.cors.json`，**须手工执行** `gsutil cors set storage.cors.json gs://<bucket>` 才是根治（并把生产域名加进白名单，当前含 localhost 与 firebase hosting 域，Vercel/Cloudflare 自定义域需自行补充） |
| #5 | P2 | LWW 按 `updatedAt` 覆盖会静默丢弃本地未推送的离线修改 | **已文档**：属既定 LWW 语义，多端同改同一条时以更晚者为准；暂不改 |
| #6 | P2 | `lastPullAt = maxUpdated` + 严格 `>` + 客户端 `Date.now()`，多端时钟偏差/同毫秒写入可能漏拉 | **待办**：个人多端场景概率低；根治需改用 Firestore `serverTimestamp` |
| #7 | P2 | push 上传期间用户又改同一条，`markSynced` 会覆盖新 dirty，需下次编辑才同步（小概率竞态） | **已文档**：窗口极小，低优先级 |
| #8 | P2 | 移动端 `signInWithPopup` 易被浏览器拦截 | **待办**：需要移动端时加 `signInWithRedirect` 兜底 |
| #9 | P2 | `cloudHasAnyData` 只探测 trades/reviews，不查 images/seasons，极端情况误判「云端无数据」 | **已文档**：影响面小 |
| 前置 | — | Firestore/Storage 安全规则未按 `cloud-schema.md` 发布时，所有同步 permission-denied | 提交/上线前须确认规则已发布 |

### 验证

- `npx tsc --noEmit`：通过（退出码 0）
- `npm run build`：见本次提交前运行结果
- 手工冒烟建议（尚需真机/双端）：①做 T 交易能同步；②双设备图片同步；③换号「仅切换」提示与逃生入口；④爆仓后榜单出现。
