/* Zero-dependency static Research Digest renderer for GitHub Pages.
 * Reads approved monthly issues strictly from digest/data/.
 */

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'className') {
      node.className = value;
    } else if (key === 'text') {
      node.textContent = String(value);
    } else {
      node.setAttribute(key, String(value));
    }
  }
  const items = Array.isArray(children) ? children : [children];
  for (const child of items) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function safeHref(url) {
  if (typeof url !== 'string' || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^(\.{0,2}\/|#)[a-zA-Z0-9._/?=&%-]*$/.test(trimmed)) return trimmed;
  return null;
}

function isValidSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9-]+$/i.test(slug);
}

function formatDisplayDate(issue) {
  if (typeof issue?.displayDate === 'string' && issue.displayDate.trim()) {
    return issue.displayDate.trim();
  }
  const match = /^(\d{4})-(\d{2})$/.exec(String(issue?.date || ''));
  if (match) {
    const monthIndex = Number(match[2]) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      return `${MONTH_NAMES[monthIndex]} ${match[1]}`;
    }
  }
  return String(issue?.date || 'Monthly issue');
}

function formatPublishedDate(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ''));
  if (!match) return null;
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  return `${MONTH_NAMES[monthIndex]} ${day}, ${match[1]}`;
}

function sortIssuesDescending(issues) {
  if (!Array.isArray(issues)) return [];
  return [...issues].sort((a, b) => {
    const dateA = String(a?.date || '');
    const dateB = String(b?.date || '');
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    return (Number(b?.issueNumber) || 0) - (Number(a?.issueNumber) || 0);
  });
}

function formatIssueLabel(issue) {
  if (typeof issue?.issueNumber === 'number' && Number.isFinite(issue.issueNumber)) {
    return `Issue ${String(issue.issueNumber).padStart(2, '0')}`;
  }
  return 'Monthly issue';
}

function resolveIssueHref(base, issue) {
  const custom = safeHref(issue?.url);
  if (custom) return custom;
  // Signed native issues have one public, canonical month URL.
  if (issue?.nativeEntry && /^\d{4}-(0[1-9]|1[0-2])$/.test(issue.date)) return `${base}/${issue.date}/`;
  const slug = isValidSlug(issue?.slug) ? issue.slug : '';
  return `${base}/issue/?id=${encodeURIComponent(slug)}`;
}

function buildThemesLine(themes) {
  if (!Array.isArray(themes) || themes.length === 0) return null;
  return el('p', { className: 'digest-themes' }, [
    el('span', { className: 'digest-themes-label', text: 'Themes: ' }),
    document.createTextNode(themes.join(' \u00b7 ')),
  ]);
}

function appendTextWithCitations(parent, text, validRefNumbers) {
  const source = String(text || '');
  if (!validRefNumbers || validRefNumbers.size === 0) {
    parent.textContent = source;
    return;
  }

  const pattern = /\[(\d+(?:\s*,\s*\d+)*)\]/g;
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(source)) !== null) {
    if (match.index > lastIndex) {
      parent.append(document.createTextNode(source.slice(lastIndex, match.index)));
    }

    const rawNums = match[1].split(',').map((s) => Number(s.trim()));
    const allValid = rawNums.every((n) => validRefNumbers.has(n));

    if (!allValid) {
      parent.append(document.createTextNode(match[0]));
    } else {
      parent.append(document.createTextNode('['));
      rawNums.forEach((num, idx) => {
        if (idx > 0) parent.append(document.createTextNode(', '));
        parent.append(
          el('a', {
            className: 'cite-link',
            href: `#ref-${num}`,
            'aria-label': `Reference ${num}`,
            text: String(num),
          }),
        );
      });
      parent.append(document.createTextNode(']'));
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < source.length) {
    parent.append(document.createTextNode(source.slice(lastIndex)));
  }
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`Unable to load ${url} (${response.status})`);
  }
  return response.json();
}

/* RIS publishes its signed native issue JSON and a generated public index.
 * Prefer that actual index; retain the original empty/legacy manifest only
 * before the first RIS publication. Never read private drafts or Drive.
 */
async function loadPublishedIssues(base) {
  const response = await fetch(`${base}/data/issues.json`, { headers: { Accept: 'application/json' }, cache: 'no-cache' });
  if (response.status === 404) {
    return sortIssuesDescending((await fetchJson(`${base}/data/index.json`)).issues);
  }
  if (!response.ok) throw new Error('Published Digest index unavailable');
  const manifest = await response.json();
  if (manifest.schema_version !== 'ris.digest.data.v1' || !Array.isArray(manifest.issues)) {
    throw new Error('Invalid published Digest index');
  }
  const months = new Set();
  return sortIssuesDescending(manifest.issues.map((entry) => {
    if (entry.schema_version !== 'ris.digest.v1' ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(entry.month) ||
        months.has(entry.month) || typeof entry.title !== 'string' ||
        entry.json_path !== `digest/${entry.month}/issue.json` ||
        !Number.isInteger(entry.source_count) || entry.source_count < 1 ||
        !Number.isInteger(entry.theme_count) || entry.theme_count < 1 ||
        !Array.isArray(entry.sources) || entry.sources.length !== entry.source_count) {
      throw new Error('Invalid published Digest entry');
    }
    months.add(entry.month);
    const sources = entry.source_count;
    const themes = entry.theme_count;
    return {
      slug: entry.month, date: entry.month, title: entry.title,
      dataPath: `${entry.month}/issue.json`,
      overview: `${sources} ${sources === 1 ? 'publication' : 'publications'} · ${themes} ${themes === 1 ? 'theme' : 'themes'}`,
      nativeEntry: entry,
    };
  }));
}

// Format only the already-cleared public prose. Signed issue JSON and HTML remain unchanged.
function digestSentences(text) {
  const source = text.trim();
  if (!source) return [];
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
    return Array.from(segmenter.segment(source), part => part.segment.trim()).filter(Boolean);
  }
  // Preserve the complete prose rather than risk mis-segmenting scientific abbreviations.
  return [source];
}

function digestLeadIn(sentence, limitation) {
  // Descriptive presentation labels for the existing public issues; a neutral
  // default avoids assigning unsupported study roles to future issue sentences.
  const labels = [
    [/^Preliminary screening examined\b/, 'Study focus'],
    [/^In the Jinchang occupational cohort\b/, 'Study design'],
    [/^In a Beijing case-control study\b/, 'Study design'],
    [/^Among 1,722 workers\b/, 'Mixture association'],
    [/^Vanadium and strontium\b/, 'Prominent metals'],
    [/^Three mixture methods\b/, 'Mixture association'],
    [/^The studies illustrate\b/, 'Methodological insight'],
    [/^Preliminary AI-assisted screening\b/, 'Validation'],
    [/^Findings are based on preliminary AI-assisted screening\b/, 'Validation'],
    [/^Domain signals\b/, 'Uncertainty'],
    [/^Evidence mode\b/, 'Evidence source'],
    [/^The occupational study measured\b/, 'Exposure measurement'],
    [/^In the Beijing study\b/, 'Temporality'],
    [/^Neither study investigated\b/, 'Scope'],
    [/^These findings cannot be pooled\b/, 'Transferability'],
  ];
  return labels.find(([pattern]) => pattern.test(sentence))?.[1] || (limitation ? 'Limitation' : 'Highlight');
}

function adaptNativeIssue(raw, entry) {
  const native = entry.nativeEntry;
  if (!native || raw.schema_version !== 'ris.digest.v1' ||
      raw.month !== entry.date || raw.title !== entry.title ||
      !Array.isArray(raw.sources) || raw.sources.length !== native.source_count ||
      !Array.isArray(raw.themes) || raw.themes.length !== native.theme_count) {
    throw new Error('Published issue does not match the archive index');
  }
  const sourceNumbers = new Map();
  const references = raw.sources.map((source, index) => {
    const metadata = native.sources.find(item => item.identifier === source.identifier);
    if (!metadata || metadata.title !== source.title || metadata.published !== source.published ||
        sourceNumbers.has(source.identifier) || !safeHref(metadata.url)) {
      throw new Error('Published source does not match the archive index');
    }
    sourceNumbers.set(source.identifier, index + 1);
    return { number: index + 1, title: source.title, url: metadata.url, note: `Published ${source.published}` };
  });
  const sections = raw.themes.map((theme, index) => {
    if (typeof theme.heading !== 'string' || typeof theme.synthesis !== 'string' ||
        typeof theme.limitations !== 'string' || !Array.isArray(theme.sources) ||
        !theme.sources.length || theme.sources.some(id => !sourceNumbers.has(id))) {
      throw new Error('Invalid published issue theme');
    }
    const citations = theme.sources.map(id => sourceNumbers.get(id)).join(', ');
    const highlights = [
      ...digestSentences(theme.synthesis).map(sentence => ({ label: digestLeadIn(sentence, false), text: sentence })),
      ...digestSentences(theme.limitations).map(sentence => ({ label: digestLeadIn(sentence, true), text: sentence })),
    ];
    return { id: `theme-${index + 1}`, title: theme.heading, highlights, citations: `[${citations}]` };
  });
  const count = references.length;
  return { title: raw.title, date: raw.month, themes: raw.themes.map(t => t.heading), sections, references,
    cyclePulse: `${count} selected ${count === 1 ? 'publication' : 'publications'} in ${sections.length} ${sections.length === 1 ? 'research theme' : 'research themes'}.`,
    paperBriefs: references.map(ref => ({ heading: ref.title, source: ref })),
    briefingComplete: false,
    researchRelevance: 'My research interests include environmental exposures, lung cancer epidemiology, and Bayesian spatial modeling. The featured studies may offer methodological or contextual insights; they do not necessarily provide direct evidence across all three themes.' };
}

// Presentation-only briefs are pinned to the exact, already-published native issue
// bytes. A new or revised issue can never inherit stale paper-specific claims.
function applyPresentationBriefing(issue, raw, collection, issueHash) {
  if (collection?.schema_version !== 'ris.digest.presentation-briefings.v1' || !Array.isArray(collection.issues)) return issue;
  const matching = collection.issues.filter(item => item?.month === raw.month && item.issue_sha256 === issueHash);
  if (matching.length !== 1) return issue;
  const brief = matching[0];
  const validText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 600;
  if (!validText(brief.cyclePulse) || !validText(brief.relevance) ||
      !Array.isArray(brief.papers) || brief.papers.length !== raw.sources.length ||
      !Array.isArray(brief.themeSummaries) || brief.themeSummaries.length !== raw.themes.length) return issue;
  const byId = new Map(raw.sources.map((source, index) => [source.identifier, issue.references[index]]));
  const seen = new Set();
  const papers = [];
  const paperById = new Map();
  for (const paper of brief.papers) {
    if (!paper || !byId.has(paper.source_id) || seen.has(paper.source_id) ||
        ![paper.heading, paper.question, paper.method, paper.takeaway, paper.limitation].every(validText)) return issue;
    seen.add(paper.source_id);
    const item = { heading: paper.heading, question: paper.question, method: paper.method,
      takeaway: paper.takeaway, limitation: paper.limitation, source: byId.get(paper.source_id) };
    papers.push(item);
    paperById.set(paper.source_id, item);
  }
  // Group the reviewed paper briefs by the source IDs in each signed theme.
  // Never infer membership from titles or generate missing scientific claims.
  const assigned = new Set();
  const briefingThemes = [];
  for (const [index, theme] of raw.themes.entries()) {
    const summary = brief.themeSummaries[index];
    if (!summary || summary.heading !== theme.heading || !validText(summary.summary) ||
        new Set(theme.sources).size !== theme.sources.length ||
        theme.sources.some(id => !paperById.has(id))) return issue;
    theme.sources.forEach(id => assigned.add(id));
    briefingThemes.push({ id: `theme-${index + 1}`, title: theme.heading, summary: summary.summary,
      papers: theme.sources.map(id => paperById.get(id)) });
  }
  if (assigned.size !== raw.sources.length) return issue;
  return { ...issue, cyclePulse: brief.cyclePulse, paperBriefs: papers, briefingThemes,
    researchRelevance: brief.relevance, briefingComplete: true, sections: [] };
}

async function loadNativeIssueBriefing(entry, dataPath) {
  const response = await fetch(dataPath, { headers: { Accept: 'application/json' }, cache: 'no-cache' });
  if (!response.ok) throw new Error('Published Digest issue unavailable');
  const bytes = await response.arrayBuffer();
  const raw = JSON.parse(new TextDecoder('utf-8').decode(bytes));
  const issue = adaptNativeIssue(raw, entry);
  try {
    const [buffer, collection] = await Promise.all([
      globalThis.crypto.subtle.digest('SHA-256', bytes),
      fetchJson('/assets/digest-briefings.json?v=digest-one-page-20261227'),
    ]);
    const hash = Array.from(new Uint8Array(buffer), value => value.toString(16).padStart(2, '0')).join('');
    return applyPresentationBriefing(issue, raw, collection, hash);
  } catch {
    // Fail back to the source-linked, cleared thematic highlights, not invented
    // paper-level claims. This also preserves access in older browsers.
    return issue;
  }
}

function renderHomepageFeature(container, issue, base) {
  const issueHref = resolveIssueHref(base, issue);
  const displayDate = formatDisplayDate(issue);
  const dateEl = issue?.date
    ? el('time', { className: 'digest-feed-label', datetime: issue.date, text: displayDate })
    : el('p', { className: 'digest-feed-label', text: displayDate });
  container.replaceChildren(
    dateEl,
    el('h3', { className: 'digest-feature-title' }, [
      el('a', { href: issueHref, text: issue.title }),
    ]),
    el('div', { className: 'digest-newsletter-footer' }, [
      el('span', { text: 'Latest monthly edition' }),
      el('a', { className: 'digest-feed-link', href: issueHref, text: 'Read Digest →' }),
      el('a', { className: 'digest-feed-link', href: `${base}/`, text: 'Archive' }),
    ]),
  );
}

function renderHomepageEmpty(container, base) {
  container.replaceChildren(
    el('p', { className: 'digest-feed-label', text: 'The first monthly edition is in preparation.' }),
    el('div', { className: 'digest-newsletter-footer' }, [
      el('span', { text: 'Curated research literature' }),
      el('a', { className: 'digest-feed-link', href: `${base}/`, text: 'Explore Digest →' }),
    ]),
  );
}

async function initHomepage(root) {
  const container = root.querySelector('#digest-latest');
  if (!container) return;
  const base = root.getAttribute('data-digest-base') || './digest';

  try {
    const issues = await loadPublishedIssues(base);

    if (issues.length > 0) {
      renderHomepageFeature(container, issues[0], base);
      return;
    }

    renderHomepageEmpty(container, base);
  } catch {
    // Retain static HTML fallback if the manifest cannot be fetched.
  }
}

function buildArchiveListItem(issue, base) {
  const counts = issue.nativeEntry || issue.editorialSnapshot ? issue.overview : null;
  const row = el('li', { className: 'digest-archive-entry' }, [
    el('div', { className: 'digest-archive-entry-header' }, [
      el('a', { className: 'work-title', href: resolveIssueHref(base, issue), text: formatDisplayDate(issue) }),
      counts ? el('span', { className: 'digest-archive-counts', text: counts }) : null,
    ]),
  ]);
  const showThemes = (themes) => {
    if (!Array.isArray(themes) || !themes.length ||
        themes.some(theme => typeof theme !== 'string' || !theme.trim())) return;
    row.append(el('p', { className: 'digest-archive-themes', text: themes.join(' · ') }));
  };
  if (issue.nativeEntry) {
    // Reuse the published issue adapter: display headings only after the
    // issue matches its public index. No AI-generated summaries or private data.
    fetchJson(`${base}/${issue.dataPath}`)
      .then(raw => showThemes(adaptNativeIssue(raw, issue).themes))
      .catch(() => { /* Keep the verified index counts and issue link. */ });
  } else {
    showThemes(issue.themes);
  }
  return row;
}

async function initArchive(root) {
  const container = root.querySelector('#digest-archive-content');
  if (!container) return;
  const base = root.getAttribute('data-digest-base') || '.';

  // Editorial snapshots are explicit static archive links, not signed issues.
  // A later signed issue for the same month takes precedence.
  const editorial = Array.from(container.querySelectorAll('a[data-editorial-month]')).flatMap(link => {
    const month = link.getAttribute('data-editorial-month');
    const url = link.getAttribute('href');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || url !== `${base}/${month}/`) return [];
    const row = link.closest('li');
    const overview = row?.querySelector('.digest-archive-counts')?.textContent.trim() || '';
    const theme = row?.querySelector('.digest-archive-themes')?.textContent.trim() || '';
    return [{ date: month, slug: month, url, editorialSnapshot: true, overview, themes: theme ? [theme] : [] }];
  });

  try {
    const published = await loadPublishedIssues(base);
    const months = new Set(published.map(issue => issue.date));
    const issues = sortIssuesDescending([...published, ...editorial.filter(issue => !months.has(issue.date))]);

    if (issues.length > 0) {
      const byYear = new Map();
      for (const issue of issues) {
        const year = String(issue.date || '').slice(0, 4) || 'Archive';
        if (!byYear.has(year)) byYear.set(year, []);
        byYear.get(year).push(issue);
      }

      const years = Array.from(byYear.keys());
      const nodes = [];

      if (years.length > 1) {
        nodes.push(
          el('nav', { className: 'digest-year-nav', 'aria-label': 'Jump to year' }, [
            el('span', { className: 'digest-year-nav-label', text: 'Years' }),
            ...years.map((year) => el('a', { href: `#year-${year}`, text: year })),
          ]),
        );
      }

      for (const [year, yearIssues] of byYear.entries()) {
        const headingId = `year-${year}`;
        const list = el(
          'ol',
          { className: 'digest-list' },
          yearIssues.map((issue) => buildArchiveListItem(issue, base)),
        );
        nodes.push(
          el('section', { className: 'block digest-archive-year', 'aria-labelledby': headingId }, [
            el('h2', { id: headingId, className: 'year', text: year }),
            el('div', {}, [list]),
          ]),
        );
      }
      container.replaceChildren(...nodes);
      return;
    }

    container.replaceChildren(
      el('section', { className: 'block', 'aria-labelledby': 'published-issues' }, [
        el('h2', { id: 'published-issues', text: 'Published Issues' }),
        el('div', {}, [
          el('p', {
            className: 'digest-empty',
            text: 'The first approved monthly edition is in preparation. Published issues will appear here in reverse chronological order.',
          }),
        ]),
      ]),
    );
  } catch {
    // Preserve the static archive links, including the editorial snapshot,
    // when the published index is unavailable.
  }
}

// Keep links beside the concise paper headings and apply a single reading style.
function renderPaperHighlight(paper, complete, headingTag = 'h4') {
  const source = paper.source;
  const sourceLink = el('a', { href: source.url, className: 'digest-paper-link',
    'aria-label': `Read publication: ${source.title}`, text: '[Read paper]' });
  const body = [el(headingTag, {}, [paper.heading, ' ', sourceLink])];
  if (complete) {
    body.push(el('ul', { className: 'digest-paper-bullets' }, [
      el('li', {}, [el('strong', { text: 'Question: ' }), paper.question]),
      el('li', {}, [el('strong', { text: 'Method/model: ' }), paper.method]),
      el('li', {}, [el('strong', { text: 'Key takeaway: ' }), paper.takeaway]),
      el('li', { className: 'digest-paper-limitation' }, [el('strong', { text: 'Limitation: ' }), paper.limitation]),
    ]));
  }
  return el('article', { className: 'digest-paper' }, body);
}

function renderIssueDocument(container, issue, options = {}) {
  const { archiveHref = '../', prevIssue = null, nextIssue = null, issueBase = '..' } = options;
  const displayDate = formatDisplayDate(issue);
  const publishedText = formatPublishedDate(issue?.publishedAt);

  const validRefNumbers = new Set(
    Array.isArray(issue?.references)
      ? issue.references.map((r, idx) => Number(r?.number) || idx + 1)
      : [],
  );

  document.title = `${issue.title} | Research Digest | Ezra Yu`;
  const descMeta = document.querySelector('meta[name="description"]');
  if (descMeta && issue.overview) {
    descMeta.setAttribute('content', issue.overview);
  }

  const fragments = [];

  fragments.push(
    el('nav', { className: 'breadcrumb', 'aria-label': 'Breadcrumb' }, [
      el('a', { href: archiveHref, text: 'Research Digest' }),
      el('span', { 'aria-hidden': 'true', text: '/' }),
      el('span', { text: displayDate }),
    ]),
  );

  const tocItems = [];
  if (Array.isArray(issue.editorialIntroduction) && issue.editorialIntroduction.length > 0) {
    tocItems.push({ id: 'editorial-introduction', label: 'Editorial Introduction' });
  }
  if (Array.isArray(issue.keyDevelopments) && issue.keyDevelopments.length > 0) {
    tocItems.push({ id: 'key-developments', label: 'Key Developments' });
  }
  if (Array.isArray(issue.sections)) {
    for (const sec of issue.sections) {
      if (sec && sec.id && sec.title) {
        tocItems.push({ id: sec.id, label: sec.title });
      }
    }
  }
  if (issue.researchRelevance) {
    tocItems.push({ id: 'research-relevance', label: 'Relevance to my research themes' });
  }
  if (issue.implications && Array.isArray(issue.implications.paragraphs) && issue.implications.paragraphs.length > 0) {
    tocItems.push({ id: 'implications', label: 'Implications' });
  }
  if (!issue.briefingComplete && Array.isArray(issue.references) && issue.references.length > 0) {
    tocItems.push({ id: 'references', label: 'References' });
  }

  const metaParts = [];
  if (issue.date) {
    metaParts.push(el('time', { datetime: issue.date, text: displayDate }));
  } else {
    metaParts.push(document.createTextNode(displayDate));
  }
  metaParts.push(document.createTextNode(` \u00b7 ${formatIssueLabel(issue)}`));
  if (publishedText) {
    metaParts.push(document.createTextNode(` \u00b7 Published ${publishedText}`));
  }

  const groupedBrief = issue.briefingComplete && Array.isArray(issue.briefingThemes) && issue.briefingThemes.length > 0;
  const headerChildren = [
    el('p', { className: 'digest-meta' }, metaParts),
    el('h1', { className: 'digest-title', text: issue.title }),
    issue.cyclePulse
      ? (!groupedBrief
        ? el('p', { className: 'digest-cycle-pulse' }, [el('strong', { text: 'Cycle pulse: ' }), issue.cyclePulse])
        : null)
      : buildThemesLine(issue.themes),
  ];

  if (!issue.cyclePulse && tocItems.length > 0) {
    headerChildren.push(
      el('nav', { className: 'digest-toc', 'aria-label': 'In this issue' }, [
        el('p', { className: 'digest-toc-label', text: 'In this issue' }),
        el(
          'ul',
          {},
          tocItems.map((item) =>
            el('li', {}, [el('a', { href: `#${item.id}`, text: item.label })]),
          ),
        ),
      ]),
    );
  }

  fragments.push(el('header', { className: 'digest-header' }, headerChildren));

  if (groupedBrief) {
    for (const theme of issue.briefingThemes) {
      fragments.push(el('section', { className: 'block digest-theme-brief', 'aria-labelledby': theme.id }, [
        el('h2', { id: theme.id, text: theme.title }),
        el('div', {}, [
          el('p', { className: 'digest-theme-summary', text: theme.summary }),
          el('h3', { className: 'digest-paper-highlights', text: 'Paper highlights' }),
          el('div', { className: 'digest-paper-list' }, theme.papers.map(paper => renderPaperHighlight(paper, true))),
        ]),
      ]));
    }
  } else if (Array.isArray(issue.paperBriefs) && issue.paperBriefs.length > 0) {
    const cards = issue.paperBriefs.map(paper => renderPaperHighlight(paper, issue.briefingComplete, 'h3'));
    const body = el('div', { className: 'digest-paper-list' }, cards);
    if (!issue.briefingComplete) body.append(el('p', { className: 'digest-paper-fallback',
      text: 'Paper-specific questions, methods and findings have not been separately prepared for this issue; the cleared thematic highlights are shown below.' }));
    fragments.push(el('section', { className: 'block digest-paper-section', 'aria-labelledby': 'paper-highlights' }, [
      el('h2', { id: 'paper-highlights', text: 'Paper highlights' }), body,
    ]));
  }

  if (Array.isArray(issue.editorialIntroduction) && issue.editorialIntroduction.length > 0) {
    const introBody = el('div');
    for (const para of issue.editorialIntroduction) {
      const p = el('p');
      appendTextWithCitations(p, para, validRefNumbers);
      introBody.append(p);
    }
    fragments.push(
      el('section', { className: 'block', 'aria-labelledby': 'editorial-introduction' }, [
        el('h2', { id: 'editorial-introduction', text: 'Editorial Introduction' }),
        introBody,
      ]),
    );
  }

  if (Array.isArray(issue.keyDevelopments) && issue.keyDevelopments.length > 0) {
    const list = el(
      'ul',
      { className: 'digest-highlights' },
      issue.keyDevelopments.map((item) => {
        const p = el('p');
        appendTextWithCitations(p, item.summary, validRefNumbers);
        return el('li', {}, [el('h3', { text: item.heading }), p]);
      }),
    );
    fragments.push(
      el('section', { className: 'block', 'aria-labelledby': 'key-developments' }, [
        el('h2', { id: 'key-developments', text: 'Key Scientific Developments' }),
        el('div', {}, [list]),
      ]),
    );
  }

  if (Array.isArray(issue.sections)) {
    for (const sec of issue.sections) {
      if (!sec || !sec.title) continue;
      const secId = isValidSlug(sec.id) ? sec.id : 'section';
      const content = el('div');

      if (Array.isArray(sec.highlights)) {
        const list = el('ul', { className: 'digest-theme-highlights' });
        for (const item of sec.highlights) {
          const li = el('li', {}, [el('strong', { text: item.label + ': ' })]);
          const detail = el('span');
          appendTextWithCitations(detail, item.text, validRefNumbers);
          li.append(detail);
          list.append(li);
        }
        content.append(list);
        if (sec.citations) {
          const sources = el('p', { className: 'digest-theme-sources' }, [el('strong', { text: 'Sources: ' })]);
          const links = el('span');
          appendTextWithCitations(links, sec.citations, validRefNumbers);
          sources.append(links);
          content.append(sources);
        }
      }

      if (Array.isArray(sec.paragraphs)) {
        for (const para of sec.paragraphs) {
          const p = el('p');
          appendTextWithCitations(p, para, validRefNumbers);
          content.append(p);
        }
      }

      if (Array.isArray(sec.topics) && sec.topics.length > 0) {
        const topicsWrap = el('div', { className: 'digest-section-topics' });
        for (const topic of sec.topics) {
          const bodyP = el('p');
          appendTextWithCitations(bodyP, topic.body, validRefNumbers);
          topicsWrap.append(
            el('div', { className: 'topic' }, [
              el('h3', { text: topic.heading }),
              bodyP,
            ]),
          );
        }
        content.append(topicsWrap);
      }

      if (sec.methodologicalNote) {
        const noteEl = el('aside', { className: 'digest-callout' }, [
          el('strong', { text: 'Methodological note: ' }),
        ]);
        const span = el('span');
        appendTextWithCitations(span, sec.methodologicalNote, validRefNumbers);
        noteEl.append(span);
        content.append(noteEl);
      }

      fragments.push(
        el('section', { className: 'block', 'aria-labelledby': secId }, [
          el('h2', { id: secId, text: sec.title }),
          content,
        ]),
      );
    }
  }

  if (issue.researchRelevance) {
    fragments.push(el('section', { className: 'block', 'aria-labelledby': 'research-relevance' }, [
      el('h2', { id: 'research-relevance', text: 'Relevance to my research themes' }),
      el('div', {}, [el('p', { text: issue.researchRelevance })]),
    ]));
  }

  if (issue.implications && Array.isArray(issue.implications.paragraphs)) {
    const impContent = el('div');
    for (const para of issue.implications.paragraphs) {
      const p = el('p');
      appendTextWithCitations(p, para, validRefNumbers);
      impContent.append(p);
    }

    if (Array.isArray(issue.implications.points) && issue.implications.points.length > 0) {
      const pts = el(
        'ul',
        { className: 'digest-implications-list' },
        issue.implications.points.map((pt) => {
          const detailP = el('p');
          appendTextWithCitations(detailP, pt.detail, validRefNumbers);
          return el('li', {}, [el('strong', { text: pt.label }), detailP]);
        }),
      );
      impContent.append(pts);
    }

    fragments.push(
      el('section', { className: 'block', 'aria-labelledby': 'implications' }, [
        el('h2', { id: 'implications', text: 'Implications for Epidemiological Research' }),
        impContent,
      ]),
    );
  }

  if (!issue.briefingComplete && Array.isArray(issue.references) && issue.references.length > 0) {
    const refList = el(
      'ol',
      { className: 'citations digest-refs' },
      issue.references.map((ref, idx) => {
        const num = Number(ref.number) || idx + 1;
        const href = safeHref(ref.url);

        const titleNode = href
          ? el('a', {
              className: 'digest-ref-title',
              href,
              rel: 'noopener noreferrer',
              text: ref.title,
            })
          : el('span', { className: 'digest-ref-title-text', text: ref.title });

        const venueParts = [ref.venue, ref.theme].filter(Boolean).join(' \u00b7 ');
        const detailChildren = [
          titleNode,
          ref.authors ? el('span', { className: 'authors', text: ref.authors }) : null,
          venueParts ? el('span', { className: 'venue', text: venueParts }) : null,
          ref.note ? el('span', { className: 'digest-ref-note', text: ref.note }) : null,
        ];

        return el('li', { id: `ref-${num}` }, [
          el('span', { className: 'digest-ref-num', text: `[${num}]` }),
          el('div', {}, detailChildren),
        ]);
      }),
    );

    fragments.push(
      el('section', { className: 'block', 'aria-labelledby': 'references' }, [
        el('h2', { id: 'references', text: 'References & Sources' }),
        el('div', {}, [refList]),
      ]),
    );
  }

  const neighborLinks = [];
  if (nextIssue) {
    neighborLinks.push(
      el('a', {
        href: resolveIssueHref(issueBase, nextIssue),
        text: `Newer: ${formatDisplayDate(nextIssue)}`,
      }),
    );
  }
  if (prevIssue) {
    neighborLinks.push(
      el('a', {
        href: resolveIssueHref(issueBase, prevIssue),
        text: `Older: ${formatDisplayDate(prevIssue)}`,
      }),
    );
  }

  fragments.push(
    el('nav', { className: 'digest-pager', 'aria-label': 'Digest navigation' }, [
      el('a', { href: archiveHref, text: '\u2190 Back to Research Digest archive' }),
      neighborLinks.length > 0
        ? el('div', { className: 'digest-pager-neighbors' }, neighborLinks)
        : null,
    ]),
  );

  container.replaceChildren(el('article', { className: 'digest-article' }, fragments));
}

function renderIssueUnavailable(container, archiveHref, isForthcoming) {
  container.replaceChildren(
    el('nav', { className: 'breadcrumb', 'aria-label': 'Breadcrumb' }, [
      el('a', { href: archiveHref, text: 'Research Digest' }),
    ]),
    el('h1', {
      className: 'digest-title',
      text: isForthcoming ? 'Forthcoming' : 'Issue not found',
    }),
    el('p', {
      className: 'lede',
      text: isForthcoming
        ? 'The first approved monthly Research Digest edition is in preparation.'
        : 'The requested Research Digest edition is not available.',
    }),
    el('div', { className: 'digest-actions' }, [
      el('a', { className: 'digest-secondary-link', href: archiveHref, text: 'Browse archive' }),
    ]),
  );
}

// Render the reviewed presentation at the original signed month's canonical URL.
// The legacy HTML remains available to non-JavaScript readers and on fetch failure.
export async function renderNativeMonthlyDigest(main, month) {
  if (!main || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return false;
  const issues = await loadPublishedIssues('/digest');
  const index = issues.findIndex(item => item.nativeEntry && item.date === month);
  if (index === -1) return false;
  const entry = issues[index];
  const issue = await loadNativeIssueBriefing(entry, `/digest/${entry.dataPath}`);
  // If the reviewed presentation cannot be verified, preserve the signed HTML.
  if (!issue.briefingComplete) return false;
  const next = index > 0 ? issues[index - 1] : null;
  const editorialDecember = month === '2026-11' && !issues.some(item => item.date === '2026-12')
    ? { date: '2026-12', slug: '2026-12', url: '/digest/2026-12/' } : null;
  renderIssueDocument(main, issue, {
    archiveHref: '/digest/',
    issueBase: '/digest',
    nextIssue: editorialDecember && (!next || next.date > editorialDecember.date) ? editorialDecember : next,
    prevIssue: index < issues.length - 1 ? issues[index + 1] : null,
  });
  return true;
}

async function initProductionIssue(root) {
  const container = root.querySelector('#digest-issue-content');
  if (!container) return;

  const params = new URLSearchParams(window.location.search);
  const requestedId = params.get('id');

  try {
    const issues = await loadPublishedIssues('..');

    if (issues.length === 0) {
      renderIssueUnavailable(container, '../', !requestedId);
      return;
    }

    let targetIndex = 0;
    if (requestedId) {
      if (!isValidSlug(requestedId)) {
        renderIssueUnavailable(container, '../', false);
        return;
      }
      targetIndex = issues.findIndex((item) => item.slug === requestedId);
      if (targetIndex === -1) {
        renderIssueUnavailable(container, '../', false);
        return;
      }
    }

    const entry = issues[targetIndex];
    if (entry.nativeEntry) {
      // Compatibility route only: render the briefing at the canonical month URL.
      window.location.replace(resolveIssueHref('..', entry));
      return;
    }
    const dataPath = entry.dataPath
      ? `../${entry.dataPath.replace(/^\.?\//, '')}`
      : `../data/issues/${entry.slug}.json`;
    const issue = await fetchJson(dataPath);

    renderIssueDocument(container, issue, {
      archiveHref: '../',
      issueBase: '..',
      nextIssue: targetIndex > 0 ? issues[targetIndex - 1] : null,
      prevIssue: targetIndex < issues.length - 1 ? issues[targetIndex + 1] : null,
    });
  } catch {
    renderIssueUnavailable(container, '../', false);
  }
}

function paginateEmbeddedExplorer(doc) {
  const results = doc.getElementById('results');
  const count = doc.getElementById('count');
  const data = doc.getElementById('ris-explorer-data');
  if (!results || !count || !data || doc.getElementById('public-pages') || doc.getElementById('ris-explorer-pager')) return;
  const total = JSON.parse(data.textContent).records.length;
  const pageSize = 5;
  let page = 0;
  const toolbar = doc.createElement('div');
  toolbar.className = 'ris-explorer-toolbar';
  const pager = doc.createElement('nav');
  pager.id = 'ris-explorer-pager';
  pager.setAttribute('aria-label', 'Publication result pages');
  const previous = doc.createElement('button');
  previous.type = 'button';
  previous.textContent = 'Previous';
  const pageLabel = doc.createElement('span');
  const next = doc.createElement('button');
  next.type = 'button';
  next.textContent = 'Next';
  pager.append(previous, pageLabel, next);
  count.parentNode.insertBefore(toolbar, count);
  toolbar.append(count, pager);

  function update() {
    const cards = Array.from(results.querySelectorAll(':scope > article.card'));
    const pages = Math.max(1, Math.ceil(cards.length / pageSize));
    page = Math.max(0, Math.min(page, pages - 1));
    const start = page * pageSize;
    const end = Math.min(start + pageSize, cards.length);
    cards.forEach((card, index) => { card.hidden = index < start || index >= end; });
    const fmt = n => n.toLocaleString('en-CA');
    const range = cards.length ? `${fmt(start + 1)}–${fmt(end)}` : '0';
    count.textContent = `Showing ${range} of ${fmt(cards.length)} matches · ${fmt(total)} publications`;
    pageLabel.textContent = `${fmt(page + 1)} / ${fmt(pages)}`;
    previous.disabled = page === 0;
    next.disabled = page === pages - 1;
    pager.hidden = pages === 1;
  }

  previous.addEventListener('click', () => { page--; update(); });
  next.addEventListener('click', () => { page++; update(); });
  // The existing renderer replaces result children after each search/filter/reset.
  // Observe only those changes, not the hidden attributes or pager controls.
  new doc.defaultView.MutationObserver(() => { page = 0; update(); })
    .observe(results, {childList: true});
  update();
}

function fitEmbeddedExplorer(doc, frame) {
  // Fit the one visible result page, regardless of which pager owns it.
  if (doc.defaultView.ResizeObserver) {
    const resize = () => {
      const height = Math.ceil(doc.body.getBoundingClientRect().height) + 2;
      if (height > 0) {
        frame.style.minHeight = '0';
        frame.style.height = `${height}px`;
      }
    };
    new doc.defaultView.ResizeObserver(resize).observe(doc.body);
    resize();
  }
}

/* The public catalogue is regenerated weekly. Apply embedding-only spacing
 * from the site shell, not to the generated catalogue or its standalone view. */
/* Bridge the existing snapshot's legacy header until the authoritative
 * RIS renderer emits the new provenance paragraphs. Preserve source links. */
function formatEmbeddedProvenance(doc) {
  const note = doc.querySelector('header .meta-note');
  if (!note || doc.querySelector('.meta-provenance')) return;
  const match = note.textContent.match(/^(.*?) Snapshot: ([^ ]+)\. Sources: /);
  const links = Array.from(note.querySelectorAll('a'));
  if (!match || links.length !== 5 || links[4].textContent !== 'Academic website') return;
  const stamp = new Date(match[2]);
  if (!Number.isFinite(stamp.getTime())) return;
  const date = new Intl.DateTimeFormat('en-US', {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'}).format(stamp);
  const clock = stamp.toISOString().slice(11, 16);
  const create = (tag, text) => { const node = doc.createElement(tag); if (text) node.textContent = text; return node; };
  const purpose = create('p', match[1]);
  purpose.className = 'meta-note';
  const provenance = create('p');
  provenance.className = 'meta-note meta-provenance';
  const time = create('time', date + ', ' + clock + ' UTC');
  time.dateTime = match[2];
  provenance.append(create('strong', 'Last updated:'), ' ', time);
  const sources = create('p');
  sources.className = 'meta-note';
  sources.append(create('strong', 'Data sources:'), ' ', links[0].cloneNode(true), ' and ', links[1].cloneNode(true), '.');
  const disclaimer = create('p');
  disclaimer.className = 'meta-note meta-disclaimer';
  disclaimer.append('This snapshot may not reflect the most current records from either source. Neither source endorses this resource. See ', links[2].cloneNode(true), ' and ', links[3].cloneNode(true), '.');
  const footer = create('footer');
  footer.className = 'meta-sources';
  footer.setAttribute('aria-label', 'Data sources and notices');
  footer.append(sources, disclaimer);
  note.replaceWith(purpose, provenance);
  doc.body.appendChild(footer);
}

function alignEmbeddedExplorer(root) {
  const frame = root.querySelector('.ris-explorer-frame');
  if (!frame) return;
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  const syncAppearance = () => {
    try {
      const doc = frame.contentDocument;
      if (!doc?.documentElement) return;
      const choice = document.documentElement.dataset.appearance;
      doc.documentElement.dataset.siteAppearance =
        choice === 'dark' || choice === 'light' ? choice : (systemTheme.matches ? 'dark' : 'light');
    } catch { /* Standalone or unavailable frame. */ }
  };
  const align = () => {
    try {
      syncAppearance();
      const doc = frame.contentDocument;
      if (!doc?.querySelector('#ris-explorer-data') || doc.getElementById('ris-embedded-style')) return;
      const style = doc.createElement('style');
      style.id = 'ris-embedded-style';
      style.textContent = `
        body { max-width: none; margin: 0; padding: 0 0 1rem; color: #202b26; font: 1.0625rem/1.68 "Segoe UI", Arial, sans-serif; }
        header { border: 0; padding: 0; margin: 0 0 1rem; }
        header h1 { display: none; }
        .meta-note { margin: 0; color: #4e5b54; }
        .meta-provenance { margin-top: .65rem; }
        .meta-disclaimer { margin-top: .65rem; font-size: .82rem; }
        .meta-sources { border-top: 1px solid #cdd1c8; margin-top: 1rem; padding-top: .75rem; }
        :root[data-site-appearance="dark"] .meta-sources { border-color: #53655c; }
        .meta-site-link { display: none; }
        :root { color-scheme: light; }
        body { background: #faf9f6; overflow-wrap: anywhere; }
        a, a:visited { color: #315b47; text-underline-offset: .2em; }
        .controls { gap: .55rem; align-items: end; }
        /* The generated catalogue owns the public control grid at every width. */
        .controls-secondary { grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); }
        #public-bibliographic { margin: .4rem 0 1rem; }
        #public-bibliographic summary { cursor: pointer; min-height: 28px; }
        :focus-visible { outline: 2px solid #315b47; outline-offset: 3px; }
        .controls > *, .controls input, .controls select { min-width: 0; max-width: 100%; }
        .controls input, .controls select { width: 100%; height: 40px; }
        .controls #clear { width: auto; min-width: 0; height: 40px; font-size: .84rem; justify-self: end; align-self: end; padding: 0 .85rem; white-space: nowrap; }
        :root[data-site-appearance="dark"] { color-scheme: dark; background: #19231f; }
        :root[data-site-appearance="dark"] body { background: #19231f; color: #f0eee7; }
        :root[data-site-appearance="dark"] a, :root[data-site-appearance="dark"] a:visited,
        :root[data-site-appearance="dark"] .card h2 a { color: #a9d0b7; }
        :root[data-site-appearance="dark"] .meta-note, :root[data-site-appearance="dark"] .bibliographic,
        :root[data-site-appearance="dark"] label,
        :root[data-site-appearance="dark"] .summary-bar, :root[data-site-appearance="dark"] .line,
        :root[data-site-appearance="dark"] .empty { color: #becbc2; }
        :root[data-site-appearance="dark"] input, :root[data-site-appearance="dark"] select,
        :root[data-site-appearance="dark"] .card { background: #26332d; color: #f0eee7; border-color: #53655c; }
        :root[data-site-appearance="dark"] input::placeholder { color: #becbc2; }
        :root[data-site-appearance="dark"] button { background: #a9d0b7; color: #19231f; }
        :root[data-site-appearance="dark"] button:hover { background: #c6e1d0; }
        :root[data-site-appearance="dark"] button:disabled { opacity: .5; cursor: default; }
        :root[data-site-appearance="dark"] .badge { background: #35443c; color: #e0e9e2; border-color: #53655c; }
        :root[data-site-appearance="dark"] .badge-canonical { background: #254938; color: #bbebcd; border-color: #6b9b7e; }
        :root[data-site-appearance="dark"] .badge-preliminary { background: #293f50; color: #c9e4f8; border-color: #7394ae; }
        :root[data-site-appearance="dark"] .badge-uncertain { background: #50442b; color: #f3dfa1; border-color: #a99555; }
        :root[data-site-appearance="dark"] .badge-stale, :root[data-site-appearance="dark"] .badge-revoked { background: #522f31; color: #ffd2d2; border-color: #b67c7c; }
        :root[data-site-appearance="dark"] .empty, :root[data-site-appearance="dark"] header { border-color: #53655c; }
        :root[data-site-appearance="dark"] :focus-visible { outline: 3px solid #a9d0b7; outline-offset: 3px; }
        .ris-explorer-toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .45rem 1rem; margin: .75rem 0 1rem; }
        .ris-explorer-toolbar .summary-bar { margin: 0; }
        #public-pages, #ris-explorer-pager { display: flex; flex-wrap: wrap; align-items: center; gap: .55rem; font-size: .84rem; }
        #public-pages button, #ris-explorer-pager button { box-sizing: border-box; padding: .35rem .65rem; min-height: 40px; height: 40px; font-size: .84rem; }
        #public-pages button:disabled, #ris-explorer-pager button:disabled { opacity: .5; cursor: default; }
        #public-pages[hidden], #ris-explorer-pager[hidden], .card[hidden] { display: none; }
        /* Keep advanced result-set facets on the standalone catalogue only. */
        #public-facets { display: none !important; }
        @media (max-width: 420px) {
          .controls-secondary { grid-template-columns: minmax(0, 1fr); }
        }
      `;
      doc.head.appendChild(style);
      // Appraise links opt into the preliminary filters; normal discovery stays collapsed.
      if (new URLSearchParams(window.location.search).get('filters') === 'open') {
        const assessment = doc.getElementById('ris-scientific-inventory');
        if (assessment?.tagName === 'DETAILS') assessment.open = true;
      }
      formatEmbeddedProvenance(doc);
      const siteLink = doc.querySelector('.meta-site-link');
      if (siteLink) {
        const trailing = siteLink.nextSibling;
        if (trailing?.nodeType === 3 && trailing.textContent.trim() === '.') trailing.remove();
      }
      const nativePager = doc.getElementById('public-pages');
      const count = doc.getElementById('count');
      if (nativePager && count?.parentNode) {
        // Keep the catalogue's own total and navigation, including results on
        // later pages. Move the existing controls without changing listeners.
        const toolbar = doc.createElement('div');
        toolbar.className = 'ris-explorer-toolbar';
        count.parentNode.insertBefore(toolbar, count);
        toolbar.append(count, nativePager);
      } else if (!nativePager) {
        paginateEmbeddedExplorer(doc);
      }
      fitEmbeddedExplorer(doc, frame);
    } catch {
      // Preserve the standalone catalogue layout if embedding is unavailable.
    }
  };
  frame.addEventListener('load', align);
  new MutationObserver(syncAppearance).observe(document.documentElement, { attributes: true, attributeFilter: ['data-appearance'] });
  systemTheme.addEventListener('change', syncAppearance);
  align();
}

document.addEventListener('DOMContentLoaded', () => {
  const viewRoot = document.querySelector('[data-digest-view]');
  if (!viewRoot) return;

  const view = viewRoot.getAttribute('data-digest-view');
  if (view === 'home') {
    initHomepage(viewRoot);
  } else if (view === 'archive') {
    const legacy = {'#literature-explorer': '/digest/explorer/', '#explorer-heading': '/digest/explorer/', '#methodological-note': '/digest/about/#ris-capabilities-title', '#ris-roadmap-title': '/digest/about/#filter-methodology', '#feedback-contributions': '/digest/about/#feedback-contributions'};
    if (Object.prototype.hasOwnProperty.call(legacy, window.location.hash)) { window.location.replace(legacy[window.location.hash]); return; }
    initArchive(viewRoot);
  } else if (view === 'explorer') {
    alignEmbeddedExplorer(viewRoot);
  } else if (view === 'issue') {
    initProductionIssue(viewRoot);
  }
});
