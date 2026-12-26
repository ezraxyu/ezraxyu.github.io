# Ezra Yu’s academic website

Four main navigation pages, a shared private-contact landing page, a shared stylesheet and a local portrait. GitHub Pages serves the root of the approved publishing branch. The `.nojekyll` marker allows Pages to serve these files directly. No package installation or compilation is needed.

| Update | File |
| --- | --- |
| Biography, affiliation, email and profile links | `index.html` |
| Research interests and applications | `research/index.html` |
| Academic Profile, current training, awards and published work | `cv/index.html` |
| Typography, spacing, colours and responsive layouts | `assets/site.css` |
| Portrait | `images/profile.jpg` |

The Publications section of `cv/index.html` is the single citation source; `publications/index.html` redirects to it. Any publication synchronization must target `cv/index.html` and preserve the surrounding training and awards sections. Add a list item under its year, newest first. Link the title to the DOI, bold Yu X in the author list, and include the journal or book and publication details. Use peer-reviewed, published records.

Preview and test in approved cloud infrastructure (GitHub Actions or Codespaces), not the owner's computer. Check all four navigation links, research anchors and a narrow mobile layout. The about, resume and publications URLs redirect older bookmarks.

For a future page, copy an inner page, update the title, description, canonical URL and content, then preserve the navigation order Home, Academic Profile, Research, Research Intelligence across the main pages, dynamic Digest issue template and feedback landing page. Keep one current-page marker per navigation. Review changes on a development branch before merging to the publishing branch. Keep private source documents outside this repository.

## Copyright and third-party notices

Copyright © 2026 Ezra Yu, to the extent of his rights in the original website content and original contributions. All rights reserved for those materials except where explicitly indicated otherwise or permitted by applicable law. Public availability of this repository is not a general grant of permission to reuse those materials.

The website originated from the Academic Pages template. Applicable upstream code and other third-party material retain their respective copyright notices and license terms. The inherited template notice is preserved in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). This statement does not limit rights granted by third-party licenses or licenses previously granted for earlier versions. Publications, external materials, and third-party assets remain subject to their respective rights.

## WD 1: engagement and continuity

The shared `feedback/index.html` page routes website, scientific exchange and RIS feedback through private email with distinct subject lines. It is an interim contact mechanism, not a hosted submission form. Do not expose submissions publicly or automatically admit suggestions to the RIS corpus. Future form infrastructure must use approved cloud storage, rate limiting, privacy notice, and existing budget/approval safeguards. Replace contact addresses only after the professional domain mailbox is provisioned and verified. The shared `assets/site.js` displays the current copyright year, with a static fallback. Preserve signed/generated Digest archives and generated Explorer snapshots; their presentation changes belong in the RIS publishing templates. RIS progress statuses must be supplied by verified RIS release state, not inferred from dates or copied manually across pages.

### Shared asset cache keys

When a shared asset changes, update its `?v=` key in every editable HTML page that references it in the same PR. Keep one current key per asset, including redirect fallbacks and the dynamic Digest issue and Explorer wrapper pages; use the current Digest archive page as the reference for `assets/digest.js`. Before merging, check all shared asset references for drift. Do not rewrite signed/generated monthly Digest HTML or the generated Explorer catalogue to normalize historical keys; coordinate those through the RIS publisher instead.

### Design source and appearance

The private website-editor repository publishes approved design overlays via its existing cloud workflow. The WD 1 source was reconciled against the current public design before adding appearance preferences. The six shared pages use a system-default light/dark theme with an optional local browser preference; no tracking or new services. Keep generated Explorer and signed Digest issues outside the design overlay. Their appearance and any RSS publication must be coordinated with the RIS authoritative publisher. The sitemap lists stable public landing pages only; it is not a scientific publication manifest.
