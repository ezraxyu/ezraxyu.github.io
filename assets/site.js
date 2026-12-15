/* Shared presentation only: no tracking or network requests. */
(() => {
  const key = 'ezra-site-appearance';
  const allowed = ['system', 'light', 'dark'];
  let choice = 'system';
  try { const saved = localStorage.getItem(key); if (allowed.includes(saved)) choice = saved; } catch (_) { /* Storage unavailable. */ }
  function apply(value) {
    choice = allowed.includes(value) ? value : 'system';
    if (choice === 'system') delete document.documentElement.dataset.appearance;
    else document.documentElement.dataset.appearance = choice;
    for (const select of document.querySelectorAll('[data-appearance]')) select.value = choice;
  }
  apply(choice);
  document.addEventListener('DOMContentLoaded', () => {
    for (const node of document.querySelectorAll('[data-copyright-year]')) node.textContent = String(new Date().getFullYear());
    for (const select of document.querySelectorAll('[data-appearance]')) {
      select.value = choice;
      select.closest('label').hidden = false;
      select.addEventListener('change', () => { apply(select.value); try { localStorage.setItem(key, choice); } catch (_) {} });
    }
  });
  window.addEventListener('storage', (event) => { if (event.key === key || event.key === null) apply(event.newValue); });
})();
