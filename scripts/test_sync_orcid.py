import datetime
import re
import unittest
from pathlib import Path
from sync_orcid import synchronize, split_publications, ORCID

PAGE = '''<main>
<section aria-labelledby="publications">
<section class="block" aria-labelledby="year-2025"><h3 id="year-2025">2025</h3>
  <div><ol class="citations">
    <li><a href="https://doi.org/10.1234/old">Curated paper</a></li>
  </ol></div>
</section>
</section>
</main>
'''

def record(doi, visibility="PUBLIC"):
    return {"group": [{"work-summary": [{"type": "journal-article", "visibility": visibility,
            "external-ids": {"external-id": [{"external-id-type": "doi",
                 "external-id-value": doi, "external-id-relationship": "self"}]}}]}]}

def response(doi):
    return {"message": {"DOI": doi, "type": "journal-article", "title": ["A & B"],
        "container-title": ["Test Journal"], "ISSN": ["1234-5678"],
        "author": [{"family": "Yu", "given": "Xing", "ORCID": "https://orcid.org/" + ORCID}],
        "published": {"date-parts": [[2026, 1, 2]]}, "volume": "1"}}

class SyncTests(unittest.TestCase):
    def test_add_and_deduplicate(self):
        def get(url):
            return record("10.1234/new") if "pub.orcid.org" in url else response("10.1234/new")
        updated, n = synchronize(PAGE, get, datetime.date(2026, 12, 10))
        self.assertEqual(n, 1)
        self.assertIn("Curated paper", updated)
        self.assertIn("A &amp; B", updated)
        self.assertIn("<strong>Yu X</strong>", updated)
        self.assertLess(updated.index("year-2026"), updated.index("year-2025"))
        self.assertEqual(synchronize(updated, get)[0], updated)
    def test_current_cv_is_preserved_outside_publications(self):
        path = Path(__file__).resolve().parents[1] / "cv/index.html"
        page = path.read_text(encoding="utf-8")
        before, publications, after = split_publications(page)
        doi = "10.1234/synthetic-test"
        def get(url):
            return record(doi) if "pub.orcid.org" in url else response(doi)
        updated, count = synchronize(page, get, datetime.date(2026, 12, 24))
        new_before, new_publications, new_after = split_publications(updated)
        self.assertEqual(count, 1)
        self.assertEqual(before, new_before)
        self.assertEqual(after, new_after)
        self.assertEqual(new_publications.count("<li>"), publications.count("<li>") + 1)
        for href in re.findall(r'href="https://doi\.org/[^"]+"', publications):
            self.assertIn(href, new_publications)
        self.assertIn("2025 - present", new_before)
        self.assertNotIn("@", new_before.split('<header class="cv-print-header">')[1].split("</header>")[0])
        self.assertEqual(synchronize(updated, get, datetime.date(2026, 12, 24)), (updated, 0))

    def test_insert_older_year_inside_publication_section(self):
        doi = "10.1234/older"
        data = response(doi)
        data["message"]["published"]["date-parts"] = [[2021, 1, 2]]
        updated, count = synchronize(PAGE, lambda url: record(doi) if "pub.orcid.org" in url else data)
        self.assertEqual(count, 1)
        self.assertIn('</section>\n<section class="block" aria-labelledby="year-2021"><h3 id="year-2021">2021</h3>', updated)
        split_publications(updated)
        self.assertEqual(synchronize(updated, lambda url: record(doi)), (updated, 0))

    def test_layout_change_fails_before_network(self):
        with self.assertRaises(ValueError):
            synchronize(PAGE.replace('aria-labelledby="publications"', 'aria-labelledby="other"'),
                        lambda url: self.fail("Unexpected network call"))

    def test_private_or_existing_no_change(self):
        for doi, visibility in [("10.1234/old", "PUBLIC"), ("10.1234/private", "PRIVATE")]:
            self.assertEqual(synchronize(PAGE, lambda url: record(doi, visibility)), (PAGE, 0))
    def test_conflicting_identity(self):
        data = response("10.1234/new")
        data["message"]["author"][0]["ORCID"] = "https://orcid.org/0000-0000-0000-0000"
        self.assertEqual(synchronize(PAGE, lambda url: record("10.1234/new") if "orcid.org" in url else data), (PAGE, 0))
    def test_failed_lookup_is_not_a_partial_update(self):
        def get(url):
            if "orcid.org" in url:
                return record("10.1234/new")
            raise OSError("network failure")
        with self.assertRaises(OSError):
            synchronize(PAGE, get)

if __name__ == "__main__":
    unittest.main()
