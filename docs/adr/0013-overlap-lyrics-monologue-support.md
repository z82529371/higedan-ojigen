# 重疊歌詞行（`overlap: true`）支援主唱獨白與合唱並行

## 脈絡

部分歌曲存在主唱獨白／和聲與觀眾大合唱或副歌主線同時進行的段落。既有歌詞驗證規則要求前後行時間嚴格遞增不可重疊，且時間對齊微調演算法會連鎖推擠後續句子，導致這類並行段落無法直接表達與校對。

## 決策

- 在 `LyricLine` 新增選填欄位 `overlap?: boolean`。
- **驗證（`src/data/validate.ts`）**：主線歌詞（未標記 `overlap` 者）仍嚴格禁止時間重疊；標記 `overlap: true` 的歌詞行允許與前後主線歌詞時間重疊，獨立參與播放同步。
- **播放與高亮（`src/time/playback.ts`、`src/components/LyricsArea.tsx`）**：`activeLineIndices` 回傳所有時間涵蓋 `currentTime` 的行索引集合，使重疊區間可同時亮起多行；`LyricsArea` 僅對同時滿足 `overlap: true` 且文字以括號 `（...）`／`(...)` 包住的副唱行套用縮排與縮小字級（`.overlap`），未加括號的延長主唱行維持主線樣式。
- **應援投射（`src/lyrics/projection.ts`）**：`overlap: true` 的歌詞行不參與 `ouenPoints` 覆蓋與染色計算，維持純粹的主唱／和聲提示。
- **時間對齊（`src/lyrics/alignment.ts`）**：微調主線歌詞時跳過 `overlap` 行，避免推擠重疊段落；微調 `overlap` 行本身亦不連鎖推擠前後主線歌詞。

## 考量

- 採行級布林標記 `overlap: true` 而非拆分獨立軌道（track）：保持資料檔為單一依時間排序的 `lyrics[]` 陣列，維持手寫 JSON 簡潔性與現有讀取結構。
- 排除 `ouenPoints` 染色可避免主唱獨白被誤染為觀眾應援色，讓閱讀焦點清楚區分「主唱／背景」與「觀眾應援」。

## 後果

- 相關顯示元件（`LyricsArea`）需以集合方式判斷目前行，而非假設任一時刻僅有單一 `activeIndex`。
- 未來若需在多軌歌詞間做更細緻的排版區隔，可依 `overlap` 旗標擴充樣式而無須更動資料格式。
