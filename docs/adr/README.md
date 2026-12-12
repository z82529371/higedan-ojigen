# Architecture Decision Records

Index of the decisions in this folder. Update the **Status** column when a decision is superseded; the ADR bodies stay as written.

| # | Title | Status |
|---|---|---|
| [0001](0001-user-provided-audio.md) | 音檔由使用者自備、App 內播放 | Active (updated with bundled audio & Object URL fallback) |
| [0002](0002-ouen-points-anchored-to-absolute-time.md) | 應援點錨定絕對時間而非歌詞 | Active |
| [0003](0003-data-format.md) | 資料檔格式：索引 + 每歌一檔的英文 JSON | Active |
| [0004](0004-tech-stack.md) | 技術棧：Vite + React + TypeScript + Tailwind + HTML5 audio 的純前端 | Active |
| [0005](0005-dev-server-save-api.md) | 開發期 Vite API 寫入與 HMR 忽略機制 | Active (extended with `ouenPoints` save, `songs.json` ignore & `/api/save-songs-order`) |
| [0006](0006-cascading-time-alignment-and-line-locking.md) | 連鎖無縫時間對齊、剩餘時間平分與行鎖定機制 | Active |
| [0007](0007-dev-mode-ui-separation.md) | 一般瀏覽模式與開發對齊模式解耦 | Active |
| [0008](0008-direct-time-input-and-downstream-shifting.md) | 間奏開頭秒數直接輸入與後續句子整段平移機制 | Active |
| [0009](0009-multi-line-ouen-coverage-and-countdown.md) | 應援區間跨句多行涵蓋與應援前倒數機制 | Active; decision 1 colors and decision 4 fonts/colors superseded |
| [0010](0010-chorus-coloring-three-types-and-persistent-markers.md) | 合唱染色三分類與標記常駐化（取代括號染色） | Active; decision 2 superseded by 0011, label/mode parts superseded |
| [0011](0011-gesture-fragment-anchoring-return.md) | 手勢片段錨定回歸（取代 ADR 0010 決策 2） | Active |
| [0012](0012-inline-lyric-split-via-dev-button.md) | 行內空格切分的循序按鈕與自動鎖定 | Superseded by 0016 |
| [0013](0013-overlap-lyrics-monologue-support.md) | 重疊歌詞行（`overlap: true`）支援主唱獨白與合唱並行 | Active (exact-matching `ouenPoints` attachment later allowed in `projection.ts`) |
| [0014](0014-dev-ouen-editor-panel.md) | 開發模式應援點編輯器（`OuenEditorPanel`） | Active |
| [0015](0015-pwa-offline-and-update-prompt.md) | PWA 離線快取策略與手動更新提示 | Active |
| [0016](0016-lyric-line-edit-modal.md) | 歌詞行編輯彈窗：切分、合併、新增與刪除 | Active (supersedes 0012) |
| [0017](0017-cloudflare-workers-deployment.md) | 部署平台遷移至 Cloudflare Workers 靜態資源 | Active |
| [0018](0018-conflict-safe-dev-saves.md) | 開發模式存檔的衝突偵測（`expectedHash` 與 409） | Active |
| [0019](0019-audio-range-worker.md) | 以 Worker 回應音檔 Range 請求 | Active |
