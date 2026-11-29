# 資料檔格式：索引 + 每歌一檔的英文 JSON

歌曲以手寫 JSON 資料檔維護（目前收錄 26 首）。採用 `songs.json`（歌曲清單）+ `gestures.json`（手勢目錄）+ `data/{id}.json`（每歌一檔）三層結構；時間皆為音檔開始為零的秒數，欄位與型別值全英文（`chorus`/`gesture`/`clap`）。理由是手寫資料的編輯範圍要最小（改一首只動一檔），手勢目錄是領域資料而非程式碼，且英文欄位在各種工具中無編碼風險。

## Schema

**`songs.json`**
```json
{
  "songs": [
    {
      "id": "subtitle",
      "title": "Subtitle",
      "alias": "Subtitle",
      "data": "data/subtitle.json",
      "coverUrl": "https://...",
      "youtubeId": "...",
      "spotifyTrackId": "...",
      "themeColor": "#16359a",
      "themeInk": "#ffffff"
    }
  ]
}
```
- `songs[]`：`id` 唯一（英文，也是資料檔檔名基準）；`title` 顯示用歌名；`data` 該歌資料檔相對路徑；其餘 `alias`、`coverUrl`、`youtubeId`、`spotifyTrackId`、`themeColor`、`themeInk` 皆為選填。

**`gestures.json`**
```json
{ "gestures": ["✌️", "🤣", "☝️", "🙆", "✊", "🙌", "✋"] }
```
- `gestures[]` — 可擴充目錄，目前 7 個 emoji；遇到新動作即追加。

**`data/{id}.json`**
```json
{
  "id": "subtitle",
  "title": "Subtitle",
  "audio": "audio/subtitle.m4a",
  "note": "開場有 intro，請提早準備應援",
  "lyrics": [
    { "start": 0.5, "end": 4.2, "text": "君は涙零しながら", "romaji": "kimi wa namida koboshi nagara" },
    { "start": 4.2, "end": 8.0, "text": "笑顔で僕に言った", "overlap": true }
  ],
  "ouenPoints": [
    { "start": 30.0, "end": 45.0,
      "actions": [
        { "type": "chorus" },
        { "type": "gesture", "gesture": "🙌" }
      ] },
    { "start": 90.0, "end": 96.0,
      "actions": [ { "type": "clap", "pattern": "👏 👏 👏" } ] },
    { "start": 120.0, "end": 126.0,
      "actions": [ { "type": "chorus", "text": "僕らの旅は続く！", "romaji": "bokura no tabi wa tsuzuku" } ] }
  ],
  "lockedLines": [0, 1]
}
```
- `note`：選填的**演唱會提示**文字，於播放頁標題下顯示；不一定每首都有。
- `lyrics[]`：每行 `start`/`end`/`text` 必填（秒，`end > start`）；`romaji` 選填，有填寫時常駐顯示於該行下方；`overlap` 選填布林值，標示與主線歌詞重疊之獨白／和聲行。
- `lockedLines`：選填之整數陣列（由小到大排序），記錄開發對齊模式下已鎖定的歌詞行索引。
- `ouenPoints[]`：`start`/`end` 必填，或改用 `times[]` 陣列（格式為 `[{ "start": s1, "end": e1 }, { "start": s2, "end": e2 }]`）一次指定多組重複時間段，不得與其他應援點時間重疊。
- `actions[]`：至少 1 個，`type` 為 `chorus`/`gesture`/`clap`。
  - `chorus`：選填 `text` + `romaji`（部分合唱片段或補充口號）。
  - `gesture`：必填 `gesture`，每個以半形空格分隔的組成皆須在 `gestures.json` 內；選填 `text` 供片段錨定與染色。
  - `clap`：必填 `pattern`，視覺字串（👏 重複 + 空格標示拍點）；選填 `text` 供片段染色。