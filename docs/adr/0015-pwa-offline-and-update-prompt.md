# PWA 離線快取策略與手動更新提示

App 支援以 PWA 安裝並於離線／弱網環境下瀏覽歌詞與應援標記。我們以自訂 Service Worker（`public/sw.js`）搭配 Vite 建置時注入（`vite.config.ts` 的 `pwaPrecachePlugin`）實作快取，而不引入 `vite-plugin-pwa` 等額外依賴；快取策略採頁面導覽（附 1.8 秒逾時）與 `.json` 資料檔 **Network-First**、帶雜湊的 `/assets/` **Cache-First**，並刻意**繞過音檔（`.m4a`/`.mp3`/`.ogg`/`.wav`）與 `/api/`**，避免大型音檔佔滿快取空間、影響範圍請求（Range requests）或干擾本機開發寫入 API。

版本更新不採背景強制接管，而是由 `UpdatePrompt` 僅於正式環境註冊 Service Worker，在偵測到新版本就緒時提示使用者手動觸發 `SKIP_WAITING` 並重新載入，避免使用者在對齊或閱讀歌詞中途畫面突然重整。
