const MAINTENANCE_MESSAGE =
  "⏳ Hệ thống đang cập nhật & khởi động lại máy chủ (khoảng 30 giây). Vui lòng đợi ~30 giây rồi đăng nhập hoặc thử lại nhé!";

const BANNER_ID = "app-server-maintenance-banner";
let countdownTimer = null;
let autoHideTimer = null;
let remainSeconds = 30;
let isMaintenanceVisible = false;

function getOrCreateBanner() {
  if (typeof document === "undefined") return null;
  let el = document.getElementById(BANNER_ID);
  if (el) return el;

  el = document.createElement("div");
  el.id = BANNER_ID;
  el.style.cssText = [
    "position:fixed",
    "top:12px",
    "left:50%",
    "transform:translateX(-50%)",
    "z-index:99999",
    "width:min(94vw,540px)",
    "border-radius:16px",
    "padding:12px 16px",
    "box-shadow:0 14px 35px rgba(15,23,42,0.22)",
    "font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif",
    "font-size:13px",
    "line-height:1.45",
    "display:none",
    "align-items:flex-start",
    "justify-content:space-between",
    "gap:12px",
    "transition:all 0.2s ease",
  ].join(";");

  document.body.appendChild(el);
  return el;
}

function hideBanner() {
  isMaintenanceVisible = false;
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  if (autoHideTimer) {
    clearTimeout(autoHideTimer);
    autoHideTimer = null;
  }
  const el = typeof document !== "undefined" ? document.getElementById(BANNER_ID) : null;
  if (el) el.style.display = "none";
}

function renderBanner(mode) {
  const el = getOrCreateBanner();
  if (!el) return;

  if (mode === "ready") {
    el.style.background = "#ECFDF5";
    el.style.color = "#065F46";
    el.style.border = "1px solid #A7F3D0";
    el.innerHTML =
      '<div style="flex:1"><strong style="display:block;font-size:13px;margin-bottom:2px">✅ Máy chủ đã hoạt động trở lại!</strong><span>Hệ thống đã cập nhật xong, bạn có thể đăng nhập hoặc thao tác lại bình thường.</span></div>' +
      '<button type="button" data-close-banner style="background:transparent;border:none;color:#065F46;font-weight:700;font-size:16px;cursor:pointer;padding:0 4px;line-height:1">&times;</button>';
  } else {
    el.style.background = "#FFFBEB";
    el.style.color = "#92400E";
    el.style.border = "1px solid #FCD34D";
    const timeText = remainSeconds > 0 ? `Còn khoảng <strong>${remainSeconds}s</strong>...` : "Bạn có thể thử đăng nhập / tải lại ngay!";
    el.innerHTML =
      `<div style="flex:1"><strong style="display:block;font-size:13px;margin-bottom:2px">⏳ Hệ thống đang cập nhật máy chủ (~30 giây)</strong><span>Vui lòng đợi khoảng 30 giây rồi đăng nhập hoặc thử lại nhé! (${timeText})</span></div>` +
      '<button type="button" data-close-banner style="background:transparent;border:none;color:#92400E;font-weight:700;font-size:16px;cursor:pointer;padding:0 4px;line-height:1">&times;</button>';
  }

  el.style.display = "flex";
  const closeBtn = el.querySelector("[data-close-banner]");
  if (closeBtn) closeBtn.onclick = hideBanner;
}

function showMaintenanceBanner() {
  if (autoHideTimer) {
    clearTimeout(autoHideTimer);
    autoHideTimer = null;
  }
  isMaintenanceVisible = true;
  remainSeconds = 30;
  renderBanner("waiting");

  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    if (!isMaintenanceVisible) {
      clearInterval(countdownTimer);
      countdownTimer = null;
      return;
    }
    remainSeconds = Math.max(0, remainSeconds - 1);
    renderBanner("waiting");
    if (remainSeconds === 0) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }, 1000);
}

function showRecoveredBanner() {
  if (!isMaintenanceVisible) return;
  isMaintenanceVisible = false;
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  renderBanner("ready");
  if (autoHideTimer) clearTimeout(autoHideTimer);
  autoHideTimer = setTimeout(hideBanner, 5000);
}

function makeSyntheticErrorResponse(status) {
  return new Response(JSON.stringify({ message: MAINTENANCE_MESSAGE }), {
    status: status || 503,
    headers: { "Content-Type": "application/json" },
  });
}

function extractUrlString(input) {
  if (typeof input === "string") return input;
  if (input && typeof input.url === "string") return input.url;
  return "";
}

export function installServerMaintenanceNotice() {
  if (typeof window === "undefined" || typeof window.fetch !== "function") return;
  if (window.__serverMaintenanceInstalled) return;
  window.__serverMaintenanceInstalled = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const urlStr = extractUrlString(input);
    const isApiCall = urlStr.includes("/api/");

    if (!isApiCall) {
      return originalFetch(input, init);
    }

    try {
      const res = await originalFetch(input, init);

      if (res.ok) {
        showRecoveredBanner();
        return res;
      }

      if (res.status === 502 || res.status === 503 || res.status === 504) {
        showMaintenanceBanner();
        return makeSyntheticErrorResponse(res.status);
      }

      if (res.status >= 500) {
        try {
          const text = await res.clone().text();
          const lower = text.toLowerCase();
          if (
            lower.includes("serviceloader") ||
            lower.includes("io.jsonwebtoken") ||
            lower.includes("bad gateway") ||
            lower.trim().startsWith("<!doctype") ||
            lower.trim().startsWith("<html")
          ) {
            showMaintenanceBanner();
            return makeSyntheticErrorResponse(503);
          }
        } catch {
          // Ignore body inspection failure and pass original response through
        }
      }

      return res;
    } catch (err) {
      if (err && err.name === "AbortError") {
        throw err;
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new Error("Mất kết nối mạng Internet. Vui lòng kiểm tra lại Wi-Fi / 4G.");
      }
      showMaintenanceBanner();
      throw new Error(MAINTENANCE_MESSAGE);
    }
  };
}
