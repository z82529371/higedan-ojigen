<div align="center">

# Official髭男dism 應援練習｜higedan-ojigen

**在歌曲播放時即時對齊歌詞，清楚標示演唱會現場合唱、手勢與拍手應援段落、3 秒倒數與羅馬拼音的純前端練習工具。**

<img src="public/og-image.png" alt="Official髭男dism 應援練習首頁預覽" width="100%">

[![Live App](https://img.shields.io/badge/Live%20App-Online-d19f00?style=flat-square)](https://higedan-ojigen.higedan-live.workers.dev/)
[![PWA](https://img.shields.io/badge/PWA-Offline%20Ready-111111?style=flat-square)](https://higedan-ojigen.higedan-live.workers.dev/)

</div>

---

## 這是什麼

**higedan-ojigen（髭男應援歌詞工具）** 是專為 Official 髭男 dism 樂迷打造的純前端同步應援歌詞練習 Web App。目前已收錄 26 首曲目歌詞、時間軸與合唱／手勢／拍手應援標記，支援單段重複、倍速練習、我的歌單收藏與 PWA 離線瀏覽。

## 為什麼需要它

首次參加演唱會的歌迷，往往得在社群貼文與零散片段之間反覆確認「哪一句要全場大合唱、哪個間奏要拍手或比特定手勢」。本工具把絕對時間軸上的應援指示直接投影到同步歌詞上，並提供 3 秒倒數準備與日文口號羅馬拼音，讓不熟日文或第一次進場的樂迷也能跟著節奏快速練熟。

## 你會得到什麼

- **單一閱讀播放介面**：歌詞行與應援標記依時間交錯排列，播放時高亮目前行並自動捲動；支援 `overlap: true` 主唱獨白／和聲與大合唱重疊同時亮起。
- **三類應援視覺系統**：合唱（藍 `#0057d9`）、手勢（黃 `#f59e0b`，支援字詞片段錨定）、拍手（綠 `#047857`），間奏或未命中段落以獨立標記列呈現，並於應援前 3 秒顯示倒數提示。
- **小白友善練習控制**：支援 `Space` 播放／暫停、`←`／`→` 前後 5 秒跳轉、點擊任意歌詞跳轉、`0.5x–1.5x` 倍速調整，以及應援點跳轉與單段重複（`‹ / ↻ / ›`）。
- **我的歌單與首次引導**：歌單頁支援 `全部 / ★`（含未標記曲目時亦提供 `有應援`）篩選與本機 `localStorage` 收藏，曲目卡片亦顯示英文別名輔助辨識；首次開啟自動顯示使用說明彈窗（亦可隨時點 `?` 開啟）。
- **開發對齊模式（`?dev=1`，僅限本機開發環境）**：提供句尾時間微調、間奏開頭秒數直接輸入、歌詞行切分／合併／新增／刪除、行鎖定、歌單拖曳排序與應援點編輯器（`OuenEditorPanel`），並於本機 dev server 寫回 JSON；正式建置會自動隱藏此模式。

## 工作方式

曲目索引與資料儲存於 `public/songs.json`、`public/gestures.json` 與 `public/data/<id>.json`，全站採 React 19 + TypeScript + Vite + Tailwind CSS 純前端架構並部署於 Cloudflare Workers 靜態資源（[`wrangler.jsonc`](wrangler.jsonc)）：

- **Edge Worker HTTP Range 串流**（[`src/worker.ts`](src/worker.ts)）：Cloudflare Workers 靜態資源預設對 Range 請求回傳 `200` 導致 `<audio>` 無法 seek；針對 `/audio/*` 以 `run_worker_first` 切片回傳 `206 Partial Content`。缺音檔時亦支援於瀏覽器選取或拖放本機音檔（`Object URL` 單次載入）與外部 YouTube／Spotify 對照。
- **播放控制器與時間軸引擎**（[`src/time/playback.ts`](src/time/playback.ts)、[`src/lyrics/`](src/lyrics/)）：封裝 `pendingSeek` 與 `seeking` 防護確保拖曳與點擊歌詞穩定定位；歌詞投影引擎將絕對時間應援點與歌詞解耦，並以連鎖對齊與鎖定機制保護已校對時間軸。
- **衝突安全寫回與 PWA 快取**（[`vite.config.ts`](vite.config.ts)、[`public/sw.js`](public/sw.js)）：開發模式存檔帶入 `expectedHash`，外部異動即回傳 `409 Conflict`；正式版 Service Worker 採 Network-First（頁面／JSON）與 Cache-First（雜湊資源），並提供手動更新提示。

## 快速開始

直接開啟線上版本即可開始練習：

- **線上練習工具**：[higedan-ojigen.higedan-live.workers.dev](https://higedan-ojigen.higedan-live.workers.dev/)

### 本地預覽與開發

環境需求：Node.js `>= 22` 與 `pnpm`（v10+）。

```bash
git clone https://github.com/z82529371/higedan-ojigen.git
cd higedan-ojigen
pnpm install
pnpm dev
```

常用驗證與維運指令：

```bash
# 完整檢查（TypeScript 型別 + ESLint --max-warnings=0 + 169 項 Vitest 測試）
pnpm check

# 盤點曲目歌詞、應援點與日文口號羅馬拼音覆蓋率
node scripts/audit-songs.mjs

# 建置正式靜態輸出與預覽 PWA 離線快取行為
pnpm build
pnpm preview

# 部署至 Cloudflare Workers
npx wrangler deploy
```

更多領域術語、設計準則與架構決策請參閱 [`CONTEXT.md`](./CONTEXT.md)、[`CODING_STANDARDS.md`](./CODING_STANDARDS.md)、[`docs/adr/README.md`](./docs/adr/README.md) 與 [`docs/long-lyrics-audit.md`](./docs/long-lyrics-audit.md)。

## 免責聲明

1. 本專案為歌迷社群獨立整理之非官方、非營利開放原始碼應援練習工具，與 Official 髭男 dism 及所屬經紀公司無直接隸屬關係。
2. 網站中提及之樂團名稱、商標、歌曲名稱、專輯封面及相關影音資產之著作權均屬 **Official 髭男 dism**、**IRORI Records / PONY CANYON INC.** 及各相關權利人所有。
3. 歌詞與應援標記僅供歌迷練習與現場同樂參考；若有時間軸或應援勘誤，歡迎透過 Instagram [@higedan_live](https://www.instagram.com/higedan_live/) 回報。
