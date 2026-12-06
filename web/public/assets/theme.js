try {
  if (localStorage.getItem("rustpy2wheel-theme") === "light") {
    document.documentElement.dataset.theme = "light";
  }
} catch { /* Use dark when browser storage is unavailable. */ }
