import { useEffect, useState } from "react";

export function UpdatePrompt() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);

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

  if (!waitingWorker || dismissed) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        left: "50%",
        bottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
        transform: "translateX(-50%)",
        zIndex: 60,
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "10px 14px",
        borderRadius: "9999px",
        background: "#f8f7f4",
        border: "1px solid rgba(209, 159, 0, 0.45)",
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.14)",
        color: "#1f1d18",
        fontSize: "13px",
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      <span>發現新版本歌詞與網站更新</span>
      <button
        type="button"
        onClick={() => waitingWorker.postMessage({ type: "SKIP_WAITING" })}
        style={{
          padding: "4px 12px",
          borderRadius: "9999px",
          border: "none",
          background: "#d19f00",
          color: "#fff",
          fontSize: "12px",
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        立即更新
      </button>
      <button
        type="button"
        aria-label="稍後再說"
        onClick={() => setDismissed(true)}
        style={{
          padding: "2px 6px",
          border: "none",
          background: "transparent",
          color: "#767168",
          fontSize: "14px",
          lineHeight: 1,
          cursor: "pointer",
        }}
      >
        ×
      </button>
    </div>
  );
}
