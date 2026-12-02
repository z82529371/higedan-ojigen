import { useEffect, useState } from "react";

function isDevPreviewEnabled(): boolean {
  if (!import.meta.env.DEV || typeof window === "undefined") {
    return false;
  }
  if (new URLSearchParams(window.location.search).get("previewUpdate") === "1") {
    return true;
  }
  const hashQuery = window.location.hash.split("?")[1] ?? "";
  return new URLSearchParams(hashQuery).get("previewUpdate") === "1";
}

export function UpdatePrompt() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const devPreview = isDevPreviewEnabled();

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
      return;
    }

    let refreshing = false;
    const onControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    let registration: ServiceWorkerRegistration | undefined;
    const onUpdateFound = () => {
      const installing = registration?.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller) {
          setWaitingWorker(installing);
          setDismissed(false);
        }
      });
    };

    navigator.serviceWorker
      .register("./sw.js")
      .then((reg) => {
        registration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(reg.waiting);
        }
        reg.addEventListener("updatefound", onUpdateFound);
      })
      .catch(() => {
        // Ignore registration errors in unsupported/private contexts
      });

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      registration?.removeEventListener("updatefound", onUpdateFound);
    };
  }, []);

  if ((!waitingWorker && !devPreview) || dismissed) {
    return null;
  }

  return (
    <div role="status" aria-live="polite" className="update-prompt">
      <span className="update-prompt-text">發現新版本歌詞與網站更新</span>
      <div className="update-prompt-actions">
        <button
          type="button"
          className="update-prompt-btn"
          onClick={() => {
            if (waitingWorker) {
              waitingWorker.postMessage({ type: "SKIP_WAITING" });
            } else {
              setDismissed(true);
            }
          }}
        >
          立即更新
        </button>
        <button
          type="button"
          className="update-prompt-close"
          aria-label="稍後再說"
          onClick={() => setDismissed(true)}
        >
          ×
        </button>
      </div>
    </div>
  );
}
