/* Shared presentation only: no tracking or network requests. */
(() => {
  const key = 'ezra-site-appearance';
  const allowed = ['system', 'light', 'dark'];
  let choice = 'system';
  try { const saved = localStorage.getItem(key); if (allowed.includes(saved)) choice = saved; } catch (_) {}
  function apply(value) {
    choice = allowed.includes(value) ? value : 'system';
    if (choice === 'system') delete document.documentElement.dataset.appearance;
    else document.documentElement.dataset.appearance = choice;
    for (const button of document.querySelectorAll('[data-theme-choice]')) {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === choice));
    }
  }
  function initialize() {
    apply(choice);
    for (const node of document.querySelectorAll('[data-copyright-year]')) node.textContent = String(new Date().getFullYear());
    for (const button of document.querySelectorAll('[data-theme-choice]')) {
      button.addEventListener('click', () => {
        apply(button.dataset.themeChoice);
        try { localStorage.setItem(key, choice); } catch (_) {}
      });
    }
  }
  apply(choice);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, {once: true});
  else initialize();
  window.addEventListener('storage', event => { if (event.key === key || event.key === null) apply(event.newValue); });
})();
