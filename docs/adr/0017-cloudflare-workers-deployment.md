# 部署平台遷移至 Cloudflare Workers 靜態資源

## 脈絡

原本以 GitHub Pages 部署（`.github/workflows/deploy.yml`）。PWA 與 SPA 的雜湊路由需要可控的 404 fallback，且希望擺脫 GitHub Pages 的專案子路徑慣例與 Actions 發佈流程。實測兩個站台都曾同時存在，但只有一個應視為正式站。

## 決策

- 正式站改以 **Cloudflare Workers 靜態資源**部署：`wrangler.jsonc` 指向 `./dist`，並以 `not_found_handling: "single-page-application"` 讓未知路徑回到 `index.html`。
- 建置流程維持 `pnpm run build` 產出 `dist/`，再以 Wrangler 上傳；部署憑證不進 repo。
- `index.html` 的 canonical 與 Open Graph 網址固定指向正式網域 `https://higedan-ojigen.higedan-live.workers.dev/`。
- **移除 GitHub Pages 自動部署 workflow**，GitHub Actions 不再負責發佈。

## 考量

- Workers 靜態資源直接走 Cloudflare CDN，SPA fallback 只需一行設定，比 GitHub Pages 的 404 慣例單純。
- 保留 `base: "./"`，讓相對路徑在子路徑與網域根目錄都能運作。
- 不在 CI 自動部署，避免每次 push 都要維護 Cloudflare API token secret；代價是部署需手動執行。

## 後果

- 正式網域為 workers.dev 子網域；若日後綁定自訂網域，`index.html` 的 canonical／OG 與 `manifest.webmanifest` 需同步更新。
- 舊的 GitHub Pages 站台不再更新，可能殘留舊版本，應避免對外分享。
