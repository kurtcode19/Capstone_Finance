(function () {
  try {
    var saved =
      localStorage.getItem("finez-theme") ||
      localStorage.getItem("capstone-theme");
    if (saved === "light" || saved === "dark") {
      document.documentElement.setAttribute("data-theme", saved);
    }
  } catch (e) {
    // Ignore storage access errors in restricted contexts
  }
})();
