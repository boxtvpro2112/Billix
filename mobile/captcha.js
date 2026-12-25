/* Billix CAPTCHA bridge — external script so the page works with a strict CSP. */
(() => {
  "use strict";

  const SITE_KEY = "0x4AAAAAAGrE9hTMZ1nYcbYo";
  const ALLOWED_PARENT_ORIGINS = [
    "capacitor://localhost",
    "http://localhost",
    "https://localhost",
    "https://billix-seven.vercel.app"
  ];

  const container = document.getElementById("captcha");
  const status = document.getElementById("status");
  let widgetId = null;
  let pollTimer = null;
  let timeoutTimer = null;

  function send(data) {
    for (const origin of ALLOWED_PARENT_ORIGINS) {
      try {
        window.parent.postMessage(data, origin);
      } catch (error) {
        console.warn("Billix CAPTCHA message could not be sent:", error);
      }
    }
  }

  function showStatus(message, isError = false) {
    if (!status) return;
    status.textContent = message;
    status.classList.toggle("error", isError);
    status.hidden = !message;
  }

  function fail(message, code) {
    showStatus(message, true);
    send({ type: "BILLIX_CAPTCHA_ERROR", code: code || "LOAD_ERROR" });
  }

  function renderCaptcha() {
    if (!window.turnstile || widgetId !== null || !container) return;

    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }

    try {
      showStatus("Robot doğrulaması hazırlanıyor…");
      widgetId = window.turnstile.render(container, {
        sitekey: SITE_KEY,
        theme: "dark",
        language: "tr",
        size: "normal",
        callback: (token) => {
          showStatus("");
          send({ type: "BILLIX_CAPTCHA_TOKEN", token });
        },
        "expired-callback": () => {
          send({ type: "BILLIX_CAPTCHA_TOKEN", token: "" });
          showStatus("Doğrulama süresi doldu. Lütfen tekrar doğrula.");
        },
        "error-callback": (errorCode) => {
          console.error("Billix Turnstile error:", errorCode);
          fail("Doğrulama başlatılamadı. Hata kodu: " + errorCode, errorCode);
          return true;
        }
      });
      showStatus("");
      if (timeoutTimer) clearTimeout(timeoutTimer);
    } catch (error) {
      console.error("Billix Turnstile render failed:", error);
      fail("Doğrulama yüklenemedi. Lütfen internet bağlantını kontrol et.");
    }
  }

  window.addEventListener("message", (event) => {
    if (!ALLOWED_PARENT_ORIGINS.includes(event.origin)) return;
    if (event.data && event.data.type === "BILLIX_CAPTCHA_RESET" && widgetId !== null) {
      try {
        window.turnstile.reset(widgetId);
        showStatus("Robot doğrulamasını tamamla.");
      } catch (error) {
        console.error("Billix Turnstile reset failed:", error);
        fail("Doğrulama yenilenemedi.");
      }
    }
  });

  // Polling avoids an onload-callback race in embedded Android WebViews.
  pollTimer = window.setInterval(() => {
    if (window.turnstile) renderCaptcha();
  }, 200);

  timeoutTimer = window.setTimeout(() => {
    if (!window.turnstile) {
      if (pollTimer) clearInterval(pollTimer);
      fail("Cloudflare doğrulama servisine ulaşılamadı. İnternet bağlantını kontrol et.");
    }
  }, 15000);
})();
