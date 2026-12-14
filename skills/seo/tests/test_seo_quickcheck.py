"""Offline unit tests for seo_quickcheck.py using a local HTTP fixture server."""
from __future__ import annotations

import http.server
import sys
import threading
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import seo_quickcheck  # noqa: E402


GOOD_HTML = """<!doctype html>
<html lang="nl">
<head>
  <title>Cloud analytics voor teams | Voorbeeld</title>
  <meta name="description" content="Snelle webanalyse en rapportage zonder cookies voor moderne productteams.">
  <link rel="canonical" href="{base}/">
  <script type="application/ld+json">{{"@context":"https://schema.org","@type":"Organization","name":"Voorbeeld"}}</script>
</head>
<body>
  <svg><title>Logo icoon</title></svg>
  <h1>Cloud analytics voor teams</h1>
  <a href="/contact">Contact</a>
  <img src="/hero.webp" alt="Productoverzicht">
</body>
</html>"""

BAD_HTML = """<!doctype html>
<html>
<head>
  <meta name="robots" content="noindex, nofollow">
  <link rel="canonical" href="https://other.example/a">
  <link rel="canonical" href="https://other.example/b">
  <script type="application/ld+json">{"@type":"FAQPage","mainEntity":[]}</script>
  <script type="application/ld+json">{broken json</script>
</head>
<body><img src="/x.png"></body>
</html>"""

ROBOTS_BAD = """User-agent: *
Allow: /
User-agent: OAI-SearchBot
Disallow: /
Sitemap: {base}/sitemap.xml
"""

SITEMAP_UNIFORM = """<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>{base}/</loc><lastmod>2026-12-12</lastmod></url>
  <url><loc>{base}/a</loc><lastmod>2026-12-12</lastmod></url>
  <url><loc>{base}/b</loc><lastmod>2026-12-12</lastmod></url>
  <url><loc>{base}/c</loc><lastmod>2026-12-12</lastmod></url>
  <url><loc>{base}/d</loc><lastmod>2026-12-12</lastmod></url>
</urlset>"""


SITEMAP_INDEX = """<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
{children}
</sitemapindex>"""


def sitemap_urlset(base: str, prefix: str, count: int, varied_lastmod: bool) -> str:
    rows = "\n".join(
        f"  <url><loc>{base}/{prefix}{i}</loc><lastmod>2026-12-{(i % 9) + 1:02d}</lastmod></url>"
        if varied_lastmod
        else f"  <url><loc>{base}/{prefix}{i}</loc><lastmod>2026-12-12</lastmod></url>"
        for i in range(count)
    )
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{rows}\n</urlset>'


class FixtureHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002
        return

    def do_GET(self):  # noqa: N802
        base = f"http://127.0.0.1:{self.server.server_port}"
        self.server.hits.append(self.path)
        if self.path == "/index-one.xml":
            self._send(200, "application/xml", SITEMAP_INDEX.format(children=f"  <sitemap><loc>{base}/child-30.xml</loc></sitemap>"))
            return
        if self.path == "/child-30.xml":
            self._send(200, "application/xml", sitemap_urlset(base, "p", 30, varied_lastmod=True))
            return
        if self.path == "/index-uniform.xml":
            self._send(200, "application/xml", SITEMAP_INDEX.format(children=f"  <sitemap><loc>{base}/child-uniform.xml</loc></sitemap>"))
            return
        if self.path == "/child-uniform.xml":
            self._send(200, "application/xml", sitemap_urlset(base, "u", 6, varied_lastmod=False))
            return
        if self.path == "/index-many.xml":
            kids = "\n".join(f"  <sitemap><loc>{base}/many-{i}.xml</loc></sitemap>" for i in range(12))
            self._send(200, "application/xml", SITEMAP_INDEX.format(children=kids))
            return
        if self.path.startswith("/many-"):
            self._send(200, "application/xml", sitemap_urlset(base, "m", 2, varied_lastmod=True))
            return
        if self.path == "/index-private-child.xml":
            port = self.server.server_port
            self._send(200, "application/xml", SITEMAP_INDEX.format(children=f"  <sitemap><loc>http://localhost:{port}/child-30.xml</loc></sitemap>"))
            return
        if self.path == "/index-partial.xml":
            kids = f"  <sitemap><loc>{base}/child-30.xml</loc></sitemap>\n  <sitemap><loc>{base}/gone.xml</loc></sitemap>"
            self._send(200, "application/xml", SITEMAP_INDEX.format(children=kids))
            return
        if self.path == "/index-dead.xml":
            self._send(200, "application/xml", SITEMAP_INDEX.format(children=f"  <sitemap><loc>{base}/gone.xml</loc></sitemap>"))
            return
        if self.path == "/":
            self._send(200, "text/html; charset=utf-8", GOOD_HTML.format(base=base))
        elif self.path == "/bad":
            self._send(200, "text/html; charset=utf-8", BAD_HTML)
        elif self.path == "/robots.txt":
            self._send(200, "text/plain", ROBOTS_BAD.format(base=base))
        elif self.path == "/sitemap.xml":
            self._send(200, "application/xml", SITEMAP_UNIFORM.format(base=base))
        else:
            self._send(404, "text/plain", "not found")

    def _send(self, code: int, ctype: str, body: str) -> None:
        raw = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


class SeoQuickcheckTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FixtureHandler)
        cls.server.hits = []
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def test_private_host_blocked_by_default(self):
        rep = seo_quickcheck.run_check(f"{self.base}/", check_hosts=False, timeout=3.0, allow_private=False)
        codes = {f["code"] for f in rep["findings"]}
        self.assertIn("fetch_error", codes)

    def test_good_page_ignores_svg_title_and_flags_blocked_oai_bot_and_uniform_lastmod(self):
        rep = seo_quickcheck.run_check(f"{self.base}/", check_hosts=False, timeout=3.0, allow_private=True)
        self.assertEqual(rep["page"]["titles"], ["Cloud analytics voor teams | Voorbeeld"])
        self.assertEqual(rep["page"]["h1s"], ["Cloud analytics voor teams"])
        self.assertEqual(rep["page"]["jsonld_types"], ["Organization"])
        self.assertEqual(rep["page"]["img_missing_alt"], 0)
        codes = {f["code"] for f in rep["findings"]}
        self.assertIn("search_bot_blocked", codes)
        self.assertIn("uniform_lastmod", codes)
        self.assertNotIn("title_missing", codes)
        self.assertNotIn("canonical_missing", codes)

    def test_bad_page_detects_noindex_multiple_canonicals_deprecated_and_invalid_jsonld(self):
        rep = seo_quickcheck.run_check(f"{self.base}/bad", check_hosts=False, timeout=3.0, allow_private=True)
        codes = {f["code"] for f in rep["findings"]}
        self.assertTrue({"noindex_present", "canonical_multiple", "title_missing", "meta_description_missing", "h1_missing_raw", "jsonld_invalid", "deprecated_schema"}.issubset(codes))

    def test_split_host_and_redirect_chain_findings(self):
        fake = {
            "page": {"error": None, "status": 200, "final_url": "https://example.com/", "headers": {}, "robots_meta": [], "canonicals": ["https://example.com/"], "titles": ["Example"], "descriptions": ["Desc"], "h1s": ["H1"], "jsonld_invalid": 0, "jsonld_types": []},
            "robots": {"status": "ok", "blocked_search_bots": []},
            "sitemap": {"status": "ok", "uniform_lastmod_smell": False},
            "host_variants": {
                "status": "checked",
                "variants": [
                    {"start": "http://example.com/", "hops": 2, "final_url": "https://www.example.com/", "final_status": 200},
                    {"start": "https://example.com/", "hops": 0, "final_url": "https://example.com/", "final_status": 200},
                ],
            },
        }
        codes = {f["code"] for f in seo_quickcheck.build_findings(fake)}
        self.assertIn("split_canonical_host", codes)
        self.assertIn("redirect_chain", codes)

    @staticmethod
    def _fake_report(variants, sitemap=None):
        return {
            "page": {"error": None, "status": 200, "final_url": "https://example.com/", "headers": {}, "robots_meta": [], "canonicals": ["https://example.com/"], "titles": ["Example"], "descriptions": ["Desc"], "h1s": ["H1"], "jsonld_invalid": 0, "jsonld_types": []},
            "robots": {"status": "ok", "blocked_search_bots": []},
            "sitemap": sitemap or {"status": "ok", "uniform_lastmod_smell": False},
            "host_variants": {"status": "checked", "variants": variants},
        }

    def test_root_url_without_trailing_slash_is_not_a_split_host(self):
        # 308 Location without trailing slash and the direct root URL are the same page.
        rep = self._fake_report([
            {"start": "http://polpohire.com/", "hops": 1, "final_url": "https://polpohire.com", "final_status": 200},
            {"start": "https://polpohire.com/", "hops": 0, "final_url": "https://polpohire.com/", "final_status": 200},
        ])
        codes = {f["code"] for f in seo_quickcheck.build_findings(rep)}
        self.assertNotIn("split_canonical_host", codes)

    def test_host_comparison_ignores_case_and_default_port_but_not_host(self):
        same = self._fake_report([
            {"start": "a", "hops": 0, "final_url": "HTTPS://Example.COM:443/", "final_status": 200},
            {"start": "b", "hops": 0, "final_url": "https://example.com", "final_status": 200},
        ])
        self.assertNotIn("split_canonical_host", {f["code"] for f in seo_quickcheck.build_findings(same)})
        different = self._fake_report([
            {"start": "a", "hops": 0, "final_url": "https://example.com", "final_status": 200},
            {"start": "b", "hops": 0, "final_url": "https://www.example.com/", "final_status": 200},
        ])
        self.assertIn("split_canonical_host", {f["code"] for f in seo_quickcheck.build_findings(different)})

    def test_sitemap_index_is_followed_and_real_urls_are_counted(self):
        sm = seo_quickcheck.audit_sitemap([f"{self.base}/index-one.xml"], self.base, 3.0, True)
        self.assertEqual(sm["status"], "ok")
        self.assertEqual(sm["kind"], "sitemapindex")
        self.assertEqual(sm["entry_count"], 30)
        self.assertEqual(sm["child_sitemaps"], 1)
        self.assertEqual(sm["children_fetched"], 1)
        self.assertEqual(sm["lastmod_count"], 30)
        self.assertFalse(sm["uniform_lastmod_smell"])

    def test_sitemap_index_uniform_lastmod_is_judged_on_child_urls(self):
        sm = seo_quickcheck.audit_sitemap([f"{self.base}/index-uniform.xml"], self.base, 3.0, True)
        self.assertEqual(sm["entry_count"], 6)
        self.assertTrue(sm["uniform_lastmod_smell"])

    def test_sitemap_index_child_fetches_are_capped(self):
        self.server.hits.clear()
        sm = seo_quickcheck.audit_sitemap([f"{self.base}/index-many.xml"], self.base, 3.0, True)
        self.assertEqual(sm["child_sitemaps"], 12)
        self.assertEqual(sm["children_fetched"], seo_quickcheck.MAX_SITEMAP_CHILDREN)
        self.assertEqual(sm["entry_count"], 2 * seo_quickcheck.MAX_SITEMAP_CHILDREN)
        self.assertEqual(len([h for h in self.server.hits if h.startswith("/many-")]), seo_quickcheck.MAX_SITEMAP_CHILDREN)

    def test_sitemap_index_children_obey_private_host_guard(self):
        # Only "localhost" counts as private, so the index on 127.0.0.1 is fetched
        # and its child on localhost must be refused by the guard.
        self.server.hits.clear()
        original = seo_quickcheck.is_private_host
        seo_quickcheck.is_private_host = lambda host: host == "localhost"
        try:
            sm = seo_quickcheck.audit_sitemap([f"{self.base}/index-private-child.xml"], self.base, 3.0, False)
        finally:
            seo_quickcheck.is_private_host = original
        self.assertIn("/index-private-child.xml", self.server.hits)
        self.assertNotIn("/child-30.xml", self.server.hits)
        self.assertEqual(len(sm["children_failed"]), 1)
        self.assertTrue(sm["children_failed"][0].startswith("http://localhost:"))
        self.assertEqual(sm["children_fetched"], 0)
        self.assertEqual(sm["status"], "index_children_unreachable")

    def test_sitemap_index_with_unreachable_children_is_flagged(self):
        sm = seo_quickcheck.audit_sitemap([f"{self.base}/index-dead.xml"], self.base, 3.0, True)
        self.assertEqual(sm["status"], "index_children_unreachable")
        self.assertEqual(sm["entry_count"], 0)
        codes = {f["code"] for f in seo_quickcheck.build_findings(self._fake_report([], sitemap=sm))}
        self.assertIn("sitemap_issue", codes)

    def test_sitemap_index_partial_failure_is_reported(self):
        sm = seo_quickcheck.audit_sitemap([f"{self.base}/index-partial.xml"], self.base, 3.0, True)
        self.assertEqual(sm["status"], "ok")
        self.assertEqual(sm["entry_count"], 30)
        self.assertEqual(len(sm["children_failed"]), 1)
        codes = {f["code"] for f in seo_quickcheck.build_findings(self._fake_report([], sitemap=sm))}
        self.assertIn("sitemap_partial", codes)

    def test_sitemap_index_over_cap_is_reported(self):
        sm = seo_quickcheck.audit_sitemap([f"{self.base}/index-many.xml"], self.base, 3.0, True)
        codes = {f["code"] for f in seo_quickcheck.build_findings(self._fake_report([], sitemap=sm))}
        self.assertIn("sitemap_partial", codes)

    def test_complete_sitemap_index_has_no_partial_finding(self):
        sm = seo_quickcheck.audit_sitemap([f"{self.base}/index-one.xml"], self.base, 3.0, True)
        codes = {f["code"] for f in seo_quickcheck.build_findings(self._fake_report([], sitemap=sm))}
        self.assertNotIn("sitemap_partial", codes)


if __name__ == "__main__":
    unittest.main()
