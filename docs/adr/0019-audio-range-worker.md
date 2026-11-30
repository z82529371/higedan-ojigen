# 以 Worker 回應音檔 Range 請求

## 脈絡

搬到 Cloudflare Workers 靜態資源（ADR 0017）後，`/audio/*` 對 `Range` 請求一律回 `200 OK` 加完整檔案，且沒有 `Accept-Ranges` 或 `Content-Range`。瀏覽器因此把整首音檔視為不可 seek（`HTMLAudioElement.seekable` 為 `[0, 0]`），點擊歌詞設定 `currentTime` 時被夾回 0，播放位置永遠回到第一句。

Cloudflare 文件將此列為 static assets 的限制，並建議以 `run_worker_first` 把需要 byte range 的路徑導向 Worker，由 Worker 自行切出 `206 Partial Content`。

## 決策

- 新增 `src/worker.ts`，只負責 `/audio/*`：
  - 向 `env.ASSETS.fetch()` 取完整檔案後，解析單一 `Range: bytes=...`（`0-99`、`90-`、`-10` 三種形式）。
  - 有 range 回 `206` 並帶 `Content-Range`、`Content-Length`、`Accept-Ranges: bytes`；無 range 回 `200` 完整檔案；超出範圍回 `416`；多範圍或格式錯誤則忽略 range 回 `200`。
  - `HEAD` 只取標頭、不緩衝檔案，因為歌單載入時 `probeAllAudio` 會對每首歌發 HEAD 探測。
- `wrangler.jsonc` 加上 `main`、`assets.binding: "ASSETS"` 與 `run_worker_first: ["/audio/*"]`，其餘路徑維持免費且不限量的靜態資源服務，並保留 `not_found_handling: "single-page-application"`。
- `src/time/playback.ts` 的 `preload`、`pendingSeek`、`seeking` 防護維持不變；問題在伺服器不支援 range，不在播放控制器。

## 考量

- 每個 range 請求都會把整個音檔讀進 Worker 記憶體再切片。單檔約 6.5 MB，遠低於靜態資源 25 MiB 與 Worker 128 MB 記憶體上限；換來的是不必引入 R2 bucket，也不必開啟 Workers Caching（後者會讓所有靜態請求都計入 Workers 額度）。
- `run_worker_first` 一旦使用陣列，就等於宣告「Worker 負責的完整路徑清單」。目前只有 `/audio/*`；若日後新增其他 Worker 路由（例如寫入 API），必須一併列進同一個陣列，否則那些路徑會被靜態資源層接走。
- `/audio/*` 的請求會計入 Workers 免費額度（每日 10 萬次），且超額後直接回 429、不會退回靜態資源。每次進入歌曲頁約有 26 次 HEAD 探測加上數次媒體 GET，對小型練習站仍足夠；其餘頁面、圖片與程式碼維持免費且不限量。
- 回應帶 `Cache-Control: public, max-age=3600`。替換同名音檔後，最慢一小時內仍可能拿到舊內容；若需要立即生效，可調降或加上版本化檔名。

## 後果

- 部署後應以 `curl -s -o /dev/null -w '%{http_code}\n' -H 'Range: bytes=0-1' <站台>/audio/<歌>.m4a` 驗證回 `206`，並在瀏覽器確認 `audio.seekable` 不再是 `[0, 0]`。
- 這是部署平台的限制，不是前端程式錯誤；任何把音檔改由其他不支援 range 的來源提供時，同樣的症狀會再出現。
