import datetime
import unittest
from sync_orcid import synchronize, ORCID

PAGE = '''<main>
<section class="block" aria-labelledby="year-2025"><h2 id="year-2025">2025</h2>
  <div><ol class="citations">
    <li><a href="https://doi.org/10.1234/old">Curated paper</a></li>
  </ol></div>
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
