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


class FixtureHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002
        return

    def do_GET(self):  # noqa: N802
        base = f"http://127.0.0.1:{self.server.server_port}"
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


if __name__ == "__main__":
    unittest.main()
