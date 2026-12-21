(function () {
  var key = "rb-theme";
  try {
    var saved = localStorage.getItem(key);
    if (saved === "light" || saved === "dark") {
      document.documentElement.setAttribute("data-theme", saved);
    }
  } catch (err) {
    /* localStorage can be blocked; dark remains the default. */
  }
})();

document.addEventListener("DOMContentLoaded", function () {
  var root = document.documentElement;
  var frame = document.getElementById("era-frame");
  var eraButtons = {
    "2026": document.getElementById("era-2026"),
    "2016": document.getElementById("era-2016")
  };
  var themeButtons = {
    dark: document.getElementById("theme-dark"),
    light: document.getElementById("theme-light")
  };

  function setPressed(group, active) {
    Object.keys(group).forEach(function (name) {
      group[name].setAttribute("aria-pressed", name === active ? "true" : "false");
    });
  }

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    setPressed(themeButtons, theme);
    try {
      localStorage.setItem("rb-theme", theme);
    } catch (err) {
      /* Ignore storage failures; the toggle still updates this view. */
    }
  }

  function showEra(era) {
    var vintage = era === "2016";
    document.body.classList.toggle("era-2016", vintage);
    setPressed(eraButtons, era);
    if (vintage) {
      if (frame.getAttribute("src") !== "/2016/") {
        frame.src = "/2016/";
      }
      frame.removeAttribute("hidden");
    } else {
      frame.setAttribute("hidden", "");
    }
  }

  themeButtons.dark.addEventListener("click", function () {
    applyTheme("dark");
  });
  themeButtons.light.addEventListener("click", function () {
    applyTheme("light");
  });
  eraButtons["2026"].addEventListener("click", function () {
    showEra("2026");
  });
  eraButtons["2016"].addEventListener("click", function () {
    showEra("2016");
  });

  applyTheme(root.getAttribute("data-theme") === "light" ? "light" : "dark");
  showEra("2026");

  var copyButton = document.getElementById("copy-email");
  var copyLabel = document.getElementById("copy-email-label");
  var fallback = document.getElementById("copy-email-fallback");
  var email = copyButton.getAttribute("data-email");
  var copyTimer = 0;

  function showCopied() {
    copyLabel.textContent = "Copied";
    copyButton.classList.add("is-copied");
    window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(function () {
      copyLabel.textContent = email;
      copyButton.classList.remove("is-copied");
    }, 2000);
  }

  function fallbackCopy(text) {
    fallback.hidden = false;
    fallback.value = text;
    fallback.focus();
    fallback.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (err) {
      ok = false;
    }
    if (!ok) {
      copyLabel.textContent = "Press Ctrl+C to copy";
    }
    return ok;
  }

  copyButton.addEventListener("click", function () {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(email).then(showCopied).catch(function () {
        if (fallbackCopy(email)) {
          showCopied();
        }
      });
      return;
    }
    if (fallbackCopy(email)) {
      showCopied();
    }
  });
});
