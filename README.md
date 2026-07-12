# 复盘笔记

加密货币交易复盘网页 — 记录每一笔交易的时间、订单、判断条件、止盈止损、情绪标记，支持贴图，数据保存在本机浏览器。

## 文档

功能变更、问题与方案、数据兼容性评估见 **[docs/](./docs/README.md)**。

- [变更日志](./docs/changelog.md)
- [数据模型与 DB 版本](./docs/data-schema.md)
- [变更风险评估清单](./docs/change-checklist.md)

改存储相关功能前请先完成风险评估清单。

## 功能

- **交易记录**：手动录入订单信息（交易所、币对、方向、时间、价格、盈亏）
- **做T 操作明细**：一笔持仓下可记录多次开仓/加仓/减仓/平仓，每笔可复盘与贴图
- **判断条件**：结构化标签 + 自定义技术指标 + 自由文本
- **止盈止损**：是否设置、价格、是否遵守
- **行为标记**：计划内/情绪单、情绪类型、1–5 自评
- **贴图**：父订单总览截图 + 子操作截图；压缩后存 IndexedDB
- **日复盘**：每日总结、收获、错误、明日规则；昨日规则遵守勾选
- **统计**：近 7/30 天胜率、纪律指标、按入场理由拆解
- **导出 / 导入 Excel**：交易记录 + 操作明细 + 日复盘（截图不随 Excel 迁移）
- **列表排序**：交易按平仓/开仓/最新操作时间倒序，日复盘按日期倒序
- **暗色/浅色切换**：币安风格主题；偏好保存在 localStorage

## 开发

```bash
cd trade-journal-web
npm install
npm run dev
```

浏览器打开终端显示的本地地址（默认 http://localhost:5173）。

## 构建

```bash
npm run build
npm run preview
```

## 技术栈

React · TypeScript · Vite · Tailwind CSS v4 · Dexie (IndexedDB) · React Router · Vercel
