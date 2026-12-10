# Ezra Yu’s academic website

Four static pages, one stylesheet and a local portrait. GitHub Pages serves the root of the approved publishing branch. The `.nojekyll` marker allows Pages to serve these files directly. No package installation or compilation is needed.

| Update | File |
| --- | --- |
| Biography, affiliation, email and profile links | `index.html` |
| Research interests and applications | `research/index.html` |
| Published work | `publications/index.html` |
| Academic Profile, current training and awards | `cv/index.html` |
| Typography, spacing, colours and responsive layouts | `assets/site.css` |
| Portrait | `images/profile.jpg` |

The publication page preserves manually curated citations and appends new DOI-matched public ORCID journal articles and book chapters. The weekly ORCID workflow uses anonymous public reads and Crossref metadata, skips incomplete or conflicting records, never deletes existing citations, and requests a GitHub Pages build. Existing citations remain manually editable. New records are publication-type and author-identity checked; Crossref metadata alone does not prove peer review. Manual dispatch is available for a sync test. Link the title to the DOI, bold Yu X in the author list, and include the journal or book and publication details. Use published scholarly records; maintain public ORCID works accurately.

To preview privately, run `python -m http.server 4173 --bind 127.0.0.1` from the repository root and open `http://127.0.0.1:4173/`. Check all four navigation links, research anchors and a narrow mobile layout. The about and resume URLs redirect older bookmarks.

For a future page, copy an inner page, update the title, description, canonical URL and content, then update navigation in all four pages. Keep one current-page marker per navigation. Review changes on a development branch before merging to the publishing branch. Keep private source documents outside this repository.
