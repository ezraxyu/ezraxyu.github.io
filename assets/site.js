/* Shared presentation enhancement. No tracking or network requests. */
for (const node of document.querySelectorAll('[data-copyright-year]')) {
  node.textContent = String(new Date().getFullYear());
}
