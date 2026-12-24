"""Append verified public ORCID works without replacing manually curated citations."""
import argparse
import datetime
import html
import json
import re
import sys
import unicodedata
from pathlib import Path
from urllib.parse import quote, unquote
from urllib.request import Request, urlopen

ORCID = "0000-0002-2396-9258"
WORK_TYPES = {"journal-article": "journal-article", "book-chapter": "book-chapter"}
DOI = re.compile(r"10\.\d{4,9}/[^\s<>\"']+", re.I)
YEAR_SECTION = re.compile(r'<section class="block" aria-labelledby="year-(\d{4})">.*?</section>', re.S)


def fetch(url):
    req = Request(url, headers={"Accept": "application/json",
        "User-Agent": "EzraYuAcademicWebsite/1.0 (+https://ezraxyu.com/)"})
    with urlopen(req, timeout=30) as response:
        data = response.read(4 * 1024 * 1024 + 1)
        if len(data) > 4 * 1024 * 1024:
            raise ValueError("Response too large")
        return json.loads(data)


def normalize_doi(value):
    value = str(value or "").strip()
    value = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", value, flags=re.I)
    return value.lower() if DOI.fullmatch(value) else None


def plain(value):
    return " ".join(html.unescape(re.sub(r"<[^>]*>", "", str(value or ""))).split())


def public_dois(record):
    groups = record.get("group")
    if not isinstance(groups, list):
        raise ValueError("Unexpected ORCID response")
    result = {}
    for group in groups:
        for work in group.get("work-summary", []):
            kind = work.get("type")
            if kind not in WORK_TYPES or work.get("visibility") != "PUBLIC":
                continue
            for identifier in (work.get("external-ids") or {}).get("external-id", []):
                if identifier.get("external-id-type") != "doi" or identifier.get("external-id-relationship") != "self":
                    continue
                doi = normalize_doi(identifier.get("external-id-value"))
                if doi:
                    if doi in result and result[doi] != kind:
                        raise ValueError("Conflicting ORCID work types")
                    result[doi] = kind
    return result


def first_text(values):
    return plain(values[0]) if isinstance(values, list) and values else ""


def author_key(value):
    return unicodedata.normalize("NFKC", str(value or "")).casefold().strip()


def citation(doi, kind, item, today):
    if normalize_doi(item.get("DOI")) != doi or item.get("type") != kind:
        return None
    title = first_text(item.get("title"))
    venue = first_text(item.get("container-title"))
    authors = item.get("author")
    if not title or not venue or not isinstance(authors, list) or not authors:
        return None
    # ORCID is the source of membership; require corroborating author identity
    # from Crossref. Never match by initials alone, or override a conflicting iD.
    matches = []
    for i, author in enumerate(authors):
        identity = str(author.get("ORCID") or "").rstrip("/").split("/")[-1]
        if identity == ORCID:
            matches.append(i)
        elif not identity and author_key(author.get("family")) == "yu" and author_key(author.get("given")) == "xing":
            matches.append(i)
    if len(matches) != 1:
        return None
    # Use actual publication date, not deposit/creation timestamps.
    dates = []
    for field in ("published", "published-print", "published-online"):
        parts = (item.get(field) or {}).get("date-parts", [])
        if parts and isinstance(parts[0], list) and parts[0]:
            values = parts[0]
            try:
                dates.append(datetime.date(values[0], values[1] if len(values) > 1 else 1,
                                           values[2] if len(values) > 2 else 1))
            except (ValueError, TypeError, IndexError):
                return None
    if not dates:
        return None
    date = min(dates)
    if date > today or date.year < 1900:
        return None
    author_html = []
    for i, author in enumerate(authors):
        family, given = plain(author.get("family")), plain(author.get("given"))
        if not family:
            return None
        initials = "".join(word[0].upper() for word in re.findall(r"[^\W\d_]+", given))
        name = html.escape(f"{family} {initials}".strip())
        author_html.append(f"<strong>{name}</strong>" if i == matches[0] else name)
    details = []
    for key in ("volume", "page", "article-number"):
        value = plain(item.get(key))
        if value and value not in details:
            details.append(value)
    if kind == "book-chapter":
        publisher = plain(item.get("publisher"))
        if publisher:
            details.insert(0, publisher)
        details.append("Book chapter")
    else:
        # Require a recognizable journal citation rather than accepting an
        # unassigned deposit as a published article.
        if not item.get("ISSN"):
            return None
    suffix = " · " + html.escape(", ".join(details)) if details else ""
    link = html.escape("https://doi.org/" + quote(doi, safe="/:().;_-"), quote=True)
    entry = (f'    <li><a class="work-title" href="{link}">{html.escape(title)}</a>\n'
             f'      <span class="authors">{", ".join(author_html)}.</span>\n'
             f'      <span class="venue"><cite>{html.escape(venue)}</cite>{suffix}</span></li>\n')
    return date, entry


def split_publications(page):
    """Fail closed unless the exact current CV publication boundary is present."""
    start = '<section aria-labelledby="publications">\n'
    end = '\n</section>\n</main>'
    if page.count(start) != 1 or page.count(end) != 1:
        raise ValueError("CV publication boundaries changed; no write")
    before, rest = page.split(start, 1)
    section, after = rest.split(end, 1)
    years = list(YEAR_SECTION.finditer(section))
    if (not years or section.count('<ol class="citations">') != len(years)
            or section.count('<section ') != len(years)
            or section.count('</section>') != len(years)
            or sorted({int(m[1]) for m in years}, reverse=True) != [int(m[1]) for m in years]
            or any(f'<h3 id="year-{m[1]}">{m[1]}</h3>' not in m[0] for m in years)):
        raise ValueError("CV publication layout changed; no write")
    return before + start, section, end + after


def update_page(page, additions):
    if not additions:
        return page
    sections = list(YEAR_SECTION.finditer(page))
    if not sections or len({m[1] for m in sections}) != len(sections):
        raise ValueError("Publication page layout changed; no write")
    for year in sorted({date.year for date, _ in additions}, reverse=True):
        entries = "".join(entry for date, entry in sorted(additions, reverse=True) if date.year == year)
        sections = list(YEAR_SECTION.finditer(page))
        existing = next((m for m in sections if int(m[1]) == year), None)
        if existing:
            anchor = '<ol class="citations">\n'
            section = existing[0]
            if section.count(anchor) != 1:
                raise ValueError("Unexpected publication list layout")
            new = section.replace(anchor, anchor + entries, 1)
            page = page[:existing.start()] + new + page[existing.end():]
        else:
            section = (f'<section class="block" aria-labelledby="year-{year}"><h3 id="year-{year}">{year}</h3>\n'
                       f'  <div><ol class="citations">\n{entries}  </ol></div>\n</section>\n')
            older = next((m for m in sections if int(m[1]) < year), None)
            if older:
                pos = older.start()
                page = page[:pos] + section + page[pos:]
            else:
                pos = sections[-1].end()
                page = page[:pos] + "\n" + section.rstrip("\n") + page[pos:]
    return page


def synchronize(page, get=fetch, today=None):
    today = today or datetime.date.today()
    prefix, section, suffix = split_publications(page)
    known = {normalize_doi(unquote(html.unescape(x))) for x in re.findall(r'href="https://doi\.org/([^"]+)"', section, flags=re.I)}
    record = get(f"https://pub.orcid.org/v3.0/{ORCID}/works")
    candidates = public_dois(record)
    additions = []
    for doi, kind in sorted(candidates.items()):
        if doi in known:
            continue
        item = get("https://api.crossref.org/works/" + quote(doi, safe="")).get("message", {})
        row = citation(doi, kind, item, today)
        if row is not None:
            additions.append(row)
        else:
            print(f"Skipped incomplete or non-matching metadata: {doi}", file=sys.stderr)
    return prefix + update_page(section, additions) + suffix, len(additions)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    path = Path(__file__).resolve().parents[1] / "cv/index.html"
    original = path.read_text(encoding="utf-8")
    updated, count = synchronize(original)
    print(f"Eligible new works: {count}")
    if args.apply and updated != original:
        tmp = path.with_suffix(".html.tmp")
        tmp.write_text(updated, encoding="utf-8")
        tmp.replace(path)


if __name__ == "__main__":
    main()
