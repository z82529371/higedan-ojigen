# 髭男應援歌詞工具 (higedan-ojigen)

Official髭男dism 演唱會應援歌詞練習 Web App，在歌曲播放時提供同步歌詞，並標示需要應援（合唱、手勢、拍手）的段落、3 秒入場倒數與羅馬拼音。

## 功能特色

- **雙播放模式**：預設「完整歌詞模式」（交錯顯示應援標記與歌詞行）與「卡拉OK模式」（同步高亮與自動捲動），皆支援常駐應援染色與 `⏳3` 入場倒數。
- **三類應援視覺**：合唱（藍 `#0057d9`）、手勢（黃 `#f59e0b`，支援片段錨定）、拍手（綠 `#047857`），間奏或未命中段落以獨立標記列呈現。
- **重疊歌詞支援**：支援主唱獨白／和聲與大合唱重疊（`overlap: true`）同時亮起。
- **Setlist 與快速操作**：清單頁支援搜尋與缺檔提示；播放頁支援 `Space` 暫停/播放、`←`/`→` 前後 5 秒跳轉、點擊歌詞跳轉、倍速練習與 Setlist 側拉選單。
- **開發對齊模式（`?dev=1`）**：提供句尾時間微調、開頭秒數直接輸入、行內空格切分（`✂️`）、行鎖定、應援點編輯器（`OuenEditorPanel`）並直接透過本機 dev server API 寫回 `public/data/<id>.json`。

## 環境需求與指令

本專案使用 **pnpm**（v10+）管理套件：

```bash
pnpm install        # 安裝相依套件
pnpm dev            # 啟動本機開發伺服器（含 /api/save-song-data 寫回介面）
pnpm test           # 執行 Vitest 單元測試
pnpm typecheck      # TypeScript 型別檢查
pnpm build          # 建置純靜態輸出至 dist/
pnpm preview        # 預覽建置結果
```

## 音檔準備

App 不內含也不散佈有版權的音檔。請自行準備對應歌曲音檔並放置於 `public/audio/` 目錄下（檔名對應各曲 `public/data/<id>.json` 中的 `audio` 欄位；載入時優先讀取 `.m4a`，缺失時自動嘗試 `.mp3` 備援）。

## 開發對齊模式

於網址加上 `?dev=1`（例如 `http://localhost:5173/?dev=1#/song/pretender` 或 `#/song/pretender?dev=1`）即可開啟開發對齊模式：

- 調整歌詞開始／結束時間，並透過行鎖定避免連鎖推擠已校對完成的句子。
- 使用行內 `✂️` 按鈕依播放時間即時切分含有空格的歌詞行。
- 點擊「應援點」或歌詞行上的 `+ 應援`／`✎ 應援` 開啟應援點編輯器，設定時間區間、複選動作與複製套用。

> **注意**：寫回 JSON 僅於本機 `pnpm dev` 運作；靜態部署版（GitHub Pages）無寫入 API。

## 部署

透過 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 於推送至 `main` 分支時自動以 `pnpm run build` 建置並部署至 GitHub Pages。

## 延伸閱讀

- 領域詞彙與系統規格：[CONTEXT.md](CONTEXT.md)
- 架構決策紀錄：[docs/adr/](docs/adr/)
