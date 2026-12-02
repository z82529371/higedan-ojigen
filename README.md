# 髭男應援歌詞工具 (higedan-ojigen)

Official髭男dism 演唱會應援歌詞練習 Web App，在歌曲播放時提供同步歌詞，並標示需要應援（合唱、手勢、拍手）的段落、3 秒入場倒數與羅馬拼音。

## 功能特色

- **單一閱讀播放介面**：歌詞行與應援標記依時間交錯排列，播放時高亮目前行並自動捲動，支援常駐應援染色與 `⏳3` 入場倒數。
- **三類應援視覺**：合唱（藍 `#0057d9`）、手勢（黃 `#f59e0b`，支援片段錨定）、拍手（綠 `#047857`），間奏或未命中段落以獨立標記列呈現。
- **重疊歌詞支援**：支援主唱獨白／和聲與大合唱重疊（`overlap: true`）同時亮起。
- **歌單與練習控制**：清單頁支援搜尋、`全部 / 有應援 / ★ 我的歌單` 篩選與「應援編寫中」標示；播放頁支援 `Space` 暫停/播放、`←`/`→` 前後 5 秒跳轉、點擊歌詞跳轉、倍速練習、上／下個應援跳轉與單段重複、首次開啟使用說明彈窗，以及缺音檔時本機音檔選取／拖放備援。
- **開發對齊模式（`?dev=1`）**：提供句尾時間微調、開頭秒數直接輸入、歌詞行切分／合併／新增／刪除、行鎖定、應援點編輯器（`OuenEditorPanel`），並直接透過本機 dev server API 寫回 `public/data/<id>.json`。
- **PWA 離線瀏覽與更新提示**：支援安裝為 PWA；頁面與歌詞資料採 Network-First、雜湊資源採 Cache-First，並刻意繞過音檔與 `/api/`。正式環境偵測到新版時會跳出更新提示由使用者手動重新整理。

## 環境需求與指令

本專案使用 **pnpm**（v10+）管理套件：

```bash
pnpm install        # 安裝相依套件
pnpm dev            # 啟動本機開發伺服器（含 /api/save-song-data 寫回介面）
pnpm test           # 執行 Vitest 單元測試
pnpm typecheck      # TypeScript 型別檢查
pnpm lint           # ESLint 檢查（--max-warnings=0）
pnpm check          # 型別檢查＋Lint＋單元測試（pre-commit 使用）
pnpm build          # 建置純靜態輸出至 dist/
pnpm preview        # 預覽建置結果
```

`pnpm install` 會執行 `prepare`，把 git hooks 指向 `.githooks/`；commit 前會自動跑 `tsc -b`、`eslint src --max-warnings=0` 與 `vitest run`，失敗即中止。

## 音檔準備

App 不內含也不散佈有版權的音檔。請自行準備對應歌曲音檔並放置於 `public/audio/` 目錄下（檔名對應各曲 `public/data/<id>.json` 中的 `audio` 欄位；載入時優先讀取 `.m4a`，缺失時自動嘗試 `.mp3` 備援）。

## 安裝為 App

正式站支援 PWA：以 Chrome／Edge 開啟後可選擇「安裝應用程式」，iOS Safari 可「加入主畫面」。Service Worker 僅在正式建置註冊，`pnpm dev` 不會啟用離線快取，避免開發時拿到舊頁面。

## 開發對齊模式

於網址加上 `?dev=1`（例如 `http://localhost:5173/?dev=1#/song/pretender` 或 `#/song/pretender?dev=1`）即可開啟開發對齊模式：

- 調整歌詞開始／結束時間，並透過行鎖定避免連鎖推擠已校對完成的句子。
- 使用行內 `✂️` 按鈕開啟切分彈窗，可自訂左右文字並以手動輸入、字數比例或目前播放時間決定切點。
- 使用 `⇵` 合併相鄰兩行、`＋` 於前後新增歌詞行（可勾選重疊副唱）、`✕` 刪除多餘行；已鎖定的行不可切分、合併或刪除。
- 點擊「應援點」或歌詞行上的 `+ 應援`／`✎ 應援` 開啟應援點編輯器，設定時間區間、複選動作與複製套用。

> **注意**：寫回 JSON 僅於本機 `pnpm dev` 運作；正式靜態部署版無寫入 API。若 `public/data/<id>.json` 已被外部修改，存檔會顯示錯誤並取消寫入（HTTP 409），請重新整理頁面後再操作。

## 部署

目前以 **Cloudflare Workers** 靜態資源方式部署（設定見 [`wrangler.jsonc`](wrangler.jsonc)，SPA fallback 由 `not_found_handling` 處理）。執行 `pnpm run build` 後以 `npx wrangler deploy` 上傳 `dist/`；GitHub Pages 自動部署已移除。

Workers 靜態資源不支援 HTTP Range，會讓音檔無法 seek（點歌詞跳回 0 秒），因此 `/audio/*` 由 [`src/worker.ts`](src/worker.ts) 以 `run_worker_first` 接手並回 `206 Partial Content`（見 [ADR 0019](docs/adr/0019-audio-range-worker.md)）。部署後可這樣驗證：

```bash
curl -s -o /dev/null -w '%{http_code}\n' -H 'Range: bytes=0-1' https://higedan-ojigen.higedan-live.workers.dev/audio/sweet-tweet.m4a
```

預期輸出 `206`；若得到 `200`，表示音檔又回到不支援 range 的路徑。

## 延伸閱讀

- 領域詞彙與系統規格：[CONTEXT.md](CONTEXT.md)
- 架構決策紀錄：[docs/adr/](docs/adr/)
- 程式風格與資料不變量：[CODING_STANDARDS.md](CODING_STANDARDS.md)
- 長歌詞盤點報告（一次性資料盤點）：[docs/long-lyrics-audit.md](docs/long-lyrics-audit.md)
