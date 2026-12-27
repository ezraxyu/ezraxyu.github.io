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
  // Adopt the current site chrome for legacy monthly Digest snapshots without changing their signed HTML.
  function enhanceMonthlyDigest() {
    if (!/^\/digest\/\d{4}-\d{2}(?:\/index\.html|\/)?$/.test(location.pathname)) return;
    const header = document.querySelector('body > header');
    const main = document.querySelector('body > main');
    if (!header || !main || header.querySelector('nav') || !main.querySelector(':scope > time[datetime]')) return;
    const brand = header.querySelector(':scope > a.brand');
    const legacyResearchLink = header.querySelector(':scope > a[href="https://ezraxyu.com/research/"]');
    if (!brand || !legacyResearchLink) return;
    document.body.classList.add('site-typography', 'digest-monthly');
    header.classList.add('wrap', 'mast');
    main.classList.add('wrap', 'inner-main', 'digest-monthly-main');
    main.id = 'main';
    main.tabIndex = -1;
    brand.setAttribute('aria-label', 'Ezra Yu — Home');
    legacyResearchLink.remove();
    header.insertAdjacentHTML('beforeend', "<nav aria-label=\"Main navigation\">\n    <a href=\"/\">Home</a>\n    <a href=\"/cv/\">Academic Profile</a>\n    <a href=\"/research/\">Research</a>\n    <details class=\"ris-nav\" data-current=\"true\"><summary>Research Intelligence <span aria-hidden=\"true\" class=\"ris-nav-chevron\"></span></summary><div class=\"ris-nav-menu\"><a href=\"/digest/about/\">About</a><a href=\"/digest/explorer/\">Literature Explorer</a><a href=\"/digest/\" aria-current=\"location\">Research Digest</a></div></details>\n  </nav>");
    if (!document.querySelector('.skip')) header.insertAdjacentHTML('beforebegin', '<a class="skip" href="#main">Skip to content</a>');
    if (!document.querySelector('body > footer')) main.insertAdjacentHTML('afterend', "<footer class=\"wrap\"><span>&copy; <span data-copyright-year>2026</span> Ezra Yu</span><div class=\"footer-details\"><span>Vancouver, Canada &middot; <a href=\"https://docs.google.com/forms/d/e/1FAIpQLSeoslH6Pia_CRUH9XDrd2yNfNtY9RnUnSggjXMh33LYvWO1uw/viewform\" class=\"email-contact\" data-email-contact aria-label=\"Email Ezra Yu\" title=\"Email Ezra Yu\"><svg aria-hidden=\"true\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m3 7 9 6 9-6\"/></svg></a> &middot; <a href=\"https://docs.google.com/forms/d/e/1FAIpQLSeoslH6Pia_CRUH9XDrd2yNfNtY9RnUnSggjXMh33LYvWO1uw/viewform\">Website Feedback</a></span><div class=\"appearance-control\" role=\"group\" aria-label=\"Appearance\"><div class=\"appearance-buttons\"><button type=\"button\" data-theme-choice=\"light\" aria-pressed=\"false\" aria-label=\"Light appearance\" title=\"Light appearance\"><svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42\"/></svg></button><button type=\"button\" data-theme-choice=\"dark\" aria-pressed=\"false\" aria-label=\"Dark appearance\" title=\"Dark appearance\"><svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.65\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z\"/></svg></button></div></div></div></footer>");
  }
  function initialize() {
    enhanceMonthlyDigest();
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
