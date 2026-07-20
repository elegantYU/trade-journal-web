# 项目文档

本目录记录功能变更、问题与方案，以及**数据兼容性 / 破坏性变更**评估规范。

| 文档 | 用途 |
|------|------|
| [changelog.md](./changelog.md) | 功能点变更日志：问题 → 方案 → 影响范围 |
| [data-schema.md](./data-schema.md) | 当前数据结构、IndexedDB 版本与迁移 |
| [cloud-schema.md](./cloud-schema.md) | Firebase 云端模型、同步层、赛季重置与扩展约定 |
| [change-checklist.md](./change-checklist.md) | **改功能前必做**的风险评估清单 |

## 给后续开发 / AI Agent 的硬性要求

1. **改任何涉及存储的功能前**，先读完本目录相关文档（本地见 `data-schema.md`，云端见 `cloud-schema.md`）。
2. 评估是否破坏用户已有 IndexedDB / localStorage / Excel 数据。
3. 完成后在 `changelog.md` **追加**一条记录（不要覆盖历史）。
4. 若涉及 schema，同步更新 `data-schema.md`（本地）或 `cloud-schema.md`（云端）。

数据在用户浏览器本地，**无法统一推送迁移脚本给已部署用户以外的人**——只能靠 Dexie `version().upgrade()` 与读写兼容代码。破坏性修改必须慎之又慎。
