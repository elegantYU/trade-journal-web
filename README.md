# 复盘笔记

加密货币交易复盘网页 — 记录每一笔交易的时间、订单、判断条件、止盈止损、情绪标记，支持贴图，数据保存在本机浏览器。

## 功能

- **交易记录**：手动录入订单信息（交易所、币对、方向、时间、价格、盈亏）
- **判断条件**：结构化标签 + 自由文本（为什么做这单）
- **止盈止损**：是否设置、价格、是否遵守
- **行为标记**：计划内/情绪单、情绪类型、1–5 自评
- **贴图**：每笔交易可上传多张截图（点击、拖拽、Ctrl+V 粘贴）；压缩后存 IndexedDB，纯本地可正常显示
- **日复盘**：每日总结、收获、错误、明日规则、情绪与纪律自评
- **导出 CSV**：交易记录、日复盘单独或全部导出（UTF-8 BOM，Excel 可直接打开）
- **暗色/浅色切换**：偏好保存在 localStorage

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

React · TypeScript · Vite · Tailwind CSS v4 · Dexie (IndexedDB) · React Router
