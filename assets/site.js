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
      const selected = button.dataset.themeChoice === choice;
      button.setAttribute('aria-pressed', String(selected));
      const label = button.dataset.themeChoice === 'light' ? 'Light appearance' : 'Dark appearance';
      button.title = selected ? label + ' (click again to follow system)' : label;
    }
  }
  function initialize() {
    apply(choice);
    for (const link of document.querySelectorAll('[data-email-contact]')) {
      link.addEventListener('click', event => {
        event.preventDefault();
        window.location.href = 'mailto:' + ['ezraxyu', 'student.ubc.ca'].join('@');
      });
    }
    for (const menu of document.querySelectorAll('.ris-nav')) {
      document.addEventListener('click', event => { if (!menu.contains(event.target)) menu.open = false; });
      menu.addEventListener('keydown', event => { if (event.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); event.preventDefault(); } });
    }
    for (const node of document.querySelectorAll('[data-copyright-year]')) node.textContent = String(new Date().getFullYear());
    for (const button of document.querySelectorAll('[data-theme-choice]')) {
      button.addEventListener('click', () => {
        apply(choice === button.dataset.themeChoice ? 'system' : button.dataset.themeChoice);
        try { localStorage.setItem(key, choice); } catch (_) {}
      });
    }
  }
  apply(choice);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, {once: true});
  else initialize();
  window.addEventListener('storage', event => { if (event.key === key || event.key === null) apply(event.newValue); });
})();
