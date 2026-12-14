#!/usr/bin/env python3
"""Deterministic, stdlib-only HTTP SEO quickcheck.

Measures raw HTTP source signals only (host canonicalization, headers, meta,
canonical, H1, JSON-LD types, robots.txt, and sitemap). Never executes JS and
never fabricates rankings, traffic, or Core Web Vitals.
"""
from __future__ import annotations

import argparse
import datetime as dt
import ipaddress
import json
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from typing import Any

USER_AGENT = "SEOQuickcheck/1.0 (+raw-http-audit)"
MAX_BODY_BYTES = 2_000_000
MAX_SITEMAP_CHILDREN = 10
SEARCH_BOTS = ("*", "googlebot", "bingbot", "oai-searchbot", "perplexitybot", "claude-searchbot")
TRAINING_BOTS = ("gptbot", "claudebot", "google-extended")
DEPRECATED_SCHEMA = {"FAQPage", "HowTo"}
LIMITATIONS = [
    "Raw HTTP source only; client-side JS content, JS-injected JSON-LD, and visual layout are not measured.",
    "No Google Search Console indexation, rankings, real-user Core Web Vitals, or conversion metrics measured.",
    "Use browser devtools or headless Chrome Lighthouse for rendered DOM and lab Core Web Vitals.",
]


def is_private_host(hostname: str) -> bool:
    if not hostname or hostname.lower() in ("localhost", "localhost.localdomain"):
        return True
    try:
        ip = ipaddress.ip_address(hostname.strip("[]"))
        return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast
    except ValueError:
        pass
    try:
        infos = socket.getaddrinfo(hostname, None, type=socket.SOCK_STREAM)
    except OSError:
        return False
    for _, _, _, _, sockaddr in infos:
        ip = ipaddress.ip_address(sockaddr[0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            return True
    return False


def validate_url(url: str, allow_private: bool) -> str | None:
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return "invalid scheme or missing hostname"
    if parsed.username or parsed.password:
        return "credentials in URL are not allowed"
    if not allow_private and is_private_host(parsed.hostname):
        return f"blocked private or loopback host: {parsed.hostname}"
    return None


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch_once(url: str, timeout: float, allow_private: bool, method: str = "GET") -> dict[str, Any]:
    err = validate_url(url, allow_private)
    if err:
        return {"url": url, "status": None, "headers": {}, "body": b"", "error": err}
    opener = urllib.request.build_opener(_NoRedirect)
    req = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
    try:
        with opener.open(req, timeout=timeout) as resp:
            body = b"" if method == "HEAD" else resp.read(MAX_BODY_BYTES)
            headers = {k.lower(): v for k, v in resp.headers.items()}
            return {"url": url, "status": resp.status, "headers": headers, "body": body, "error": None}
    except urllib.error.HTTPError as exc:
        headers = {k.lower(): v for k, v in exc.headers.items()} if exc.headers else {}
        body = b"" if method == "HEAD" else exc.read(MAX_BODY_BYTES)
        return {"url": url, "status": exc.code, "headers": headers, "body": body, "error": None}
    except Exception as exc:  # noqa: BLE001
        return {"url": url, "status": None, "headers": {}, "body": b"", "error": str(exc)}


def trace_url(url: str, timeout: float, allow_private: bool, max_hops: int = 5) -> dict[str, Any]:
    hops: list[dict[str, Any]] = []
    cur = url
    seen: set[str] = set()
    for _ in range(max_hops + 1):
        if cur in seen:
            return {"hops": hops, "final": None, "error": f"redirect loop at {cur}"}
        seen.add(cur)
        res = fetch_once(cur, timeout, allow_private, method="GET")
        loc = res["headers"].get("location")
        hops.append({"url": cur, "status": res["status"], "location": loc, "error": res["error"]})
        if res["error"] or res["status"] not in (301, 302, 303, 307, 308) or not loc:
            return {"hops": hops, "final": res, "error": res["error"]}
        cur = urllib.parse.urljoin(cur, loc)
    return {"hops": hops, "final": None, "error": f"exceeded max redirect hops ({max_hops})"}


def origin_key(url: str) -> str:
    """Scheme + host + non-default port, lowercased. Path and query are ignored.

    "Split host" is about which origin serves the page, so `https://x.com` and
    `https://x.com/` (a 308 Location without trailing slash) are the same origin.
    """
    parsed = urllib.parse.urlsplit(url)
    scheme = parsed.scheme.lower()
    host = (parsed.hostname or "").lower()
    try:
        port = parsed.port
    except ValueError:
        port = None
    default = {"http": 80, "https": 443}.get(scheme)
    suffix = f":{port}" if port and port != default else ""
    return f"{scheme}://{host}{suffix}"


def check_host_variants(target_url: str, timeout: float, allow_private: bool) -> dict[str, Any]:
    parsed = urllib.parse.urlsplit(target_url)
    host = (parsed.hostname or "").lower()
    if not host or "." not in host:
        return {"status": "skipped", "reason": "non-domain host", "variants": []}
    try:
        ipaddress.ip_address(host.strip("[]"))
        return {"status": "skipped", "reason": "ip host", "variants": []}
    except ValueError:
        pass
    apex = host[4:] if host.startswith("www.") else host
    path = parsed.path or "/"
    port = f":{parsed.port}" if parsed.port else ""
    variants = [
        f"http://{apex}{port}{path}",
        f"http://www.{apex}{port}{path}",
        f"https://{apex}{port}{path}",
        f"https://www.{apex}{port}{path}",
    ]
    results = []
    for v in variants:
        tr = trace_url(v, timeout, allow_private, max_hops=5)
        final_url = tr["final"]["url"] if tr["final"] else None
        final_status = tr["final"]["status"] if tr["final"] else None
        results.append({
            "start": v,
            "hops": max(0, len(tr["hops"]) - 1),
            "chain": [(h["status"], h["url"]) for h in tr["hops"]],
            "final_url": final_url,
            "final_status": final_status,
            "error": tr["error"],
        })
    return {"status": "checked", "variants": results}


def _collect_schema_types(node: Any, out: set[str]) -> None:
    if isinstance(node, dict):
        kind = node.get("@type")
        if isinstance(kind, str):
            out.add(kind)
        elif isinstance(kind, list):
            out.update(str(k) for k in kind if isinstance(k, str))
        for val in node.values():
            _collect_schema_types(val, out)
    elif isinstance(node, list):
        for item in node:
            _collect_schema_types(item, out)


class PageSourceParser(HTMLParser):
    def __init__(self, base_url: str) -> None:
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self.base_host = (urllib.parse.urlsplit(base_url).hostname or "").lower()
        self.html_lang: str | None = None
        self.titles: list[str] = []
        self.descriptions: list[str] = []
        self.robots_meta: list[str] = []
        self.canonicals: list[str] = []
        self.h1s: list[str] = []
        self.internal_links = 0
        self.external_links = 0
        self.img_total = 0
        self.img_missing_alt = 0
        self.jsonld_types: set[str] = set()
        self.jsonld_invalid = 0
        self._svg_depth = 0
        self._capture: str | None = None
        self._buf: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        a = {k.lower(): (v or "") for k, v in attrs}
        t = tag.lower()
        if t == "html" and self.html_lang is None:
            self.html_lang = a.get("lang") or None
        elif t == "svg":
            self._svg_depth += 1
        elif t == "title" and self._svg_depth == 0:
            self._capture, self._buf = "title", []
        elif t == "h1":
            self._capture, self._buf = "h1", []
        elif t == "script" and "ld+json" in a.get("type", "").lower():
            self._capture, self._buf = "jsonld", []
        elif t == "meta":
            name = a.get("name", "").lower()
            if name == "description":
                self.descriptions.append(a.get("content", "").strip())
            elif name in ("robots", "googlebot"):
                self.robots_meta.append(f"{name}:{a.get('content', '').strip()}")
        elif t == "link" and "canonical" in a.get("rel", "").lower().split():
            href = a.get("href", "").strip()
            if href:
                self.canonicals.append(urllib.parse.urljoin(self.base_url, href))
        elif t == "a" and a.get("href"):
            href = a["href"].strip()
            if not href.startswith(("#", "mailto:", "tel:", "javascript:")):
                resolved = urllib.parse.urlsplit(urllib.parse.urljoin(self.base_url, href))
                if (resolved.hostname or "").lower() == self.base_host:
                    self.internal_links += 1
                else:
                    self.external_links += 1
        elif t == "img":
            self.img_total += 1
            if "alt" not in a or not a["alt"].strip():
                self.img_missing_alt += 1

    def handle_data(self, data: str) -> None:
        if self._capture:
            self._buf.append(data)

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t == "svg" and self._svg_depth > 0:
            self._svg_depth -= 1
        elif t == "title" and self._capture == "title":
            self.titles.append(" ".join("".join(self._buf).split()))
            self._capture = None
        elif t == "h1" and self._capture == "h1":
            txt = " ".join("".join(self._buf).split())
            if txt:
                self.h1s.append(txt)
            self._capture = None
        elif t == "script" and self._capture == "jsonld":
            raw = "".join(self._buf).strip()
            self._capture = None
            if raw:
                try:
                    _collect_schema_types(json.loads(raw), self.jsonld_types)
                except json.JSONDecodeError:
                    self.jsonld_invalid += 1


def parse_robots(text: str) -> dict[str, Any]:
    rules: dict[str, list[tuple[str, str]]] = {}
    sitemaps: list[str] = []
    agents: list[str] = []
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line or ":" not in line:
            continue
        key, val = (p.strip() for p in line.split(":", 1))
        kl = key.lower()
        if kl == "user-agent":
            agents = [val.lower()] if not agents or rules.get(agents[-1]) else agents + [val.lower()]
            rules.setdefault(val.lower(), [])
        elif kl in ("disallow", "allow") and agents:
            for ag in agents:
                rules.setdefault(ag, []).append((kl, val))
        elif kl == "sitemap" and val:
            sitemaps.append(val)
    blocked_search = [b for b in SEARCH_BOTS if ("disallow", "/") in rules.get(b, [])]
    blocked_training = [b for b in TRAINING_BOTS if ("disallow", "/") in rules.get(b, [])]
    return {"sitemaps": sitemaps, "blocked_search_bots": blocked_search, "blocked_training_bots": blocked_training}


def _sitemap_children(root: ET.Element) -> list[str]:
    out = []
    for sm in root:
        if sm.tag.split("}")[-1].lower() != "sitemap":
            continue
        for el in sm:
            if el.tag.split("}")[-1].lower() == "loc" and el.text and el.text.strip():
                out.append(el.text.strip())
    return out


def _urlset_entries(root: ET.Element) -> tuple[list[str], list[str]]:
    locs: list[str] = []
    lastmods: list[str] = []
    for el in root.iter():
        name = el.tag.split("}")[-1].lower()
        if name == "loc" and el.text:
            locs.append(el.text.strip())
        elif name == "lastmod" and el.text:
            lastmods.append(el.text.strip())
    return locs, lastmods


def audit_sitemap(candidates: list[str], origin: str, timeout: float, allow_private: bool) -> dict[str, Any]:
    urls_to_try = candidates or [f"{origin}/sitemap_index.xml", f"{origin}/sitemap-index.xml", f"{origin}/sitemap.xml"]
    for sm_url in urls_to_try[:3]:
        tr = trace_url(sm_url, timeout, allow_private, max_hops=3)
        final = tr["final"]
        if not final or final["status"] != 200 or not final["body"]:
            continue
        try:
            root = ET.fromstring(final["body"])
        except ET.ParseError as exc:
            return {"url": sm_url, "status": "invalid_xml", "error": str(exc)}
        tag = root.tag.split("}")[-1].lower()
        result: dict[str, Any] = {"url": final["url"], "status": "ok", "kind": tag}
        if tag == "sitemapindex":
            children = _sitemap_children(root)
            locs: list[str] = []
            lastmods: list[str] = []
            fetched = 0
            failed: list[str] = []
            for child_url in children[:MAX_SITEMAP_CHILDREN]:
                ctr = trace_url(child_url, timeout, allow_private, max_hops=3)
                cfinal = ctr["final"]
                if not cfinal or cfinal["status"] != 200 or not cfinal["body"]:
                    failed.append(child_url)
                    continue
                try:
                    croot = ET.fromstring(cfinal["body"])
                except ET.ParseError:
                    failed.append(child_url)
                    continue
                if croot.tag.split("}")[-1].lower() != "urlset":
                    failed.append(child_url)  # nested indexes are not followed
                    continue
                fetched += 1
                c_locs, c_lastmods = _urlset_entries(croot)
                locs.extend(c_locs)
                lastmods.extend(c_lastmods)
            result.update({
                "child_sitemaps": len(children),
                "children_fetched": fetched,
                "children_failed": failed,
                "children_skipped_over_cap": max(0, len(children) - MAX_SITEMAP_CHILDREN),
            })
            if children and fetched == 0:
                result["status"] = "index_children_unreachable"
        else:
            locs, lastmods = _urlset_entries(root)
        result.update({
            "entry_count": len(locs),
            "lastmod_count": len(lastmods),
            "uniform_lastmod_smell": len(lastmods) >= 5 and len(set(lastmods)) == 1,
        })
        return result
    return {"url": urls_to_try[0], "status": "missing", "entry_count": 0}


def build_findings(report: dict[str, Any]) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    page = report["page"]
    robots = report["robots"]
    sm = report["sitemap"]
    hosts = report["host_variants"]

    if page.get("error"):
        out.append({"severity": "critical", "stage": "crawl", "code": "fetch_error", "message": page["error"]})
        return out
    if page["status"] != 200:
        out.append({"severity": "critical", "stage": "crawl", "code": "non_200", "message": f"HTTP {page['status']}"})
    if hosts.get("status") == "checked":
        ok_finals = {origin_key(v["final_url"]) for v in hosts["variants"] if v["final_status"] == 200 and v["final_url"]}
        if len(ok_finals) > 1:
            out.append({"severity": "high", "stage": "crawl", "code": "split_canonical_host", "message": f"Multiple hosts serve 200: {sorted(ok_finals)}"})
        chains = [v["start"] for v in hosts["variants"] if v["hops"] > 1]
        if chains:
            out.append({"severity": "medium", "stage": "crawl", "code": "redirect_chain", "message": f">1 redirect hop from: {', '.join(chains)}"})
    if robots.get("blocked_search_bots"):
        out.append({"severity": "critical", "stage": "crawl", "code": "search_bot_blocked", "message": f"robots.txt disallows /: {', '.join(robots['blocked_search_bots'])}"})
    x_robots = page["headers"].get("x-robots-tag", "")
    if "noindex" in x_robots.lower() or any("noindex" in m.lower() for m in page["robots_meta"]):
        out.append({"severity": "critical", "stage": "index", "code": "noindex_present", "message": f"noindex detected (header={x_robots!r}, meta={page['robots_meta']})"})
    if len(page["canonicals"]) == 0:
        out.append({"severity": "high", "stage": "index", "code": "canonical_missing", "message": "No rel=canonical in raw HTML"})
    elif len(page["canonicals"]) > 1:
        out.append({"severity": "high", "stage": "index", "code": "canonical_multiple", "message": f"Multiple canonicals: {page['canonicals']}"})
    elif page["canonicals"][0].rstrip("/") != page["final_url"].rstrip("/"):
        out.append({"severity": "medium", "stage": "index", "code": "canonical_mismatch", "message": f"Canonical {page['canonicals'][0]} != final {page['final_url']}"})
    if sm.get("status") != "ok":
        out.append({"severity": "medium", "stage": "index", "code": "sitemap_issue", "message": f"Sitemap status: {sm.get('status')}"})
    else:
        failed = sm.get("children_failed") or []
        skipped = sm.get("children_skipped_over_cap") or 0
        if failed or skipped:
            out.append({"severity": "low", "stage": "index", "code": "sitemap_partial", "message": f"Sitemap index only partly read ({len(failed)} child sitemap(s) failed, {skipped} skipped over the {MAX_SITEMAP_CHILDREN}-child cap); URL count and lastmod cover a subset"})
        if sm.get("uniform_lastmod_smell"):
            out.append({"severity": "low", "stage": "index", "code": "uniform_lastmod", "message": "All sitemap URLs share one identical lastmod timestamp"})
    if not page["titles"]:
        out.append({"severity": "high", "stage": "rank", "code": "title_missing", "message": "Missing <title> in raw HTML"})
    elif len(page["titles"][0]) > 65:
        out.append({"severity": "low", "stage": "rank", "code": "title_long", "message": f"Title is {len(page['titles'][0])} chars (>65)"})
    if not page["descriptions"]:
        out.append({"severity": "medium", "stage": "rank", "code": "meta_description_missing", "message": "Missing meta description in raw HTML"})
    if len(page["h1s"]) == 0:
        out.append({"severity": "medium", "stage": "rank", "code": "h1_missing_raw", "message": "No <h1> in raw HTML (verify rendered DOM if client-rendered)"})
    if page["jsonld_invalid"]:
        out.append({"severity": "high", "stage": "rank", "code": "jsonld_invalid", "message": f"{page['jsonld_invalid']} malformed JSON-LD block(s)"})
    dep = sorted(set(page["jsonld_types"]) & DEPRECATED_SCHEMA)
    if dep:
        out.append({"severity": "info", "stage": "rank", "code": "deprecated_schema", "message": f"Retired Google rich-result schema present: {', '.join(dep)}"})
    return out


def _parse_page(final: dict[str, Any], hops: int) -> dict[str, Any]:
    html = final["body"].decode("utf-8", errors="replace")
    parser = PageSourceParser(final["url"])
    parser.feed(html)
    headers = {k: final["headers"][k] for k in ("x-robots-tag", "content-language", "content-type") if k in final["headers"]}
    return {
        "status": final["status"],
        "final_url": final["url"],
        "hops": hops,
        "headers": headers,
        "html_lang": parser.html_lang,
        "titles": parser.titles,
        "descriptions": parser.descriptions,
        "robots_meta": parser.robots_meta,
        "canonicals": parser.canonicals,
        "h1s": parser.h1s,
        "internal_links": parser.internal_links,
        "external_links": parser.external_links,
        "img_total": parser.img_total,
        "img_missing_alt": parser.img_missing_alt,
        "jsonld_types": sorted(parser.jsonld_types),
        "jsonld_invalid": parser.jsonld_invalid,
        "error": None,
    }


def _audit_robots(origin: str, timeout: float, allow_private: bool) -> dict[str, Any]:
    rb = fetch_once(f"{origin}/robots.txt", timeout, allow_private)
    if rb["status"] == 200 and rb["body"]:
        return {"status": "ok", "url": f"{origin}/robots.txt", **parse_robots(rb["body"].decode("utf-8", errors="replace"))}
    status = f"http_{rb['status']}" if rb["status"] else "error"
    return {"status": status, "sitemaps": [], "blocked_search_bots": [], "blocked_training_bots": []}


def run_check(url: str, check_hosts: bool, timeout: float, allow_private: bool) -> dict[str, Any]:
    fetched_at = dt.datetime.now(dt.timezone.utc).isoformat()
    tr = trace_url(url, timeout, allow_private)
    final = tr["final"]
    if tr["error"] or not final:
        page_data: dict[str, Any] = {"error": tr["error"] or "no response", "status": None, "final_url": url}
        robots_data: dict[str, Any] = {"status": "skipped"}
        sitemap_data: dict[str, Any] = {"status": "skipped"}
        host_data: dict[str, Any] = {"status": "skipped"}
    else:
        page_data = _parse_page(final, max(0, len(tr["hops"]) - 1))
        sp = urllib.parse.urlsplit(final["url"])
        origin = f"{sp.scheme}://{sp.netloc}"
        robots_data = _audit_robots(origin, timeout, allow_private)
        sitemap_data = audit_sitemap(robots_data.get("sitemaps", []), origin, timeout, allow_private)
        host_data = check_host_variants(final["url"], timeout, allow_private) if check_hosts else {"status": "skipped", "variants": []}

    report = {
        "fetched_at": fetched_at,
        "target_url": url,
        "raw_html_only": True,
        "page": page_data,
        "host_variants": host_data,
        "robots": robots_data,
        "sitemap": sitemap_data,
        "limitations": LIMITATIONS,
    }
    report["findings"] = build_findings(report)
    return report


def _sitemap_note(sm: dict[str, Any]) -> str:
    if sm.get("kind") != "sitemapindex":
        return ""
    return f", from {sm.get('children_fetched', 0)}/{sm.get('child_sitemaps', 0)} child sitemaps"


def format_human(rep: dict[str, Any]) -> str:
    p = rep["page"]
    lines = [
        f"SEO Quickcheck (raw HTTP) | {rep['fetched_at']}",
        f"URL: {p.get('final_url')} | HTTP {p.get('status')} | hops: {p.get('hops', '-')}",
    ]
    if p.get("error"):
        lines.append(f"ERROR: {p['error']}")
    else:
        title = p["titles"][0] if p["titles"] else "(missing)"
        desc = p["descriptions"][0] if p["descriptions"] else "(missing)"
        lines.extend([
            f"Title ({len(title) if p['titles'] else 0}): {title}",
            f"Meta desc ({len(desc) if p['descriptions'] else 0}): {desc[:120]}",
            f"Canonical: {p['canonicals'] or '(missing)'} | H1s: {len(p['h1s'])} | Lang: {p['html_lang']}",
            f"JSON-LD types: {', '.join(p['jsonld_types']) or '(none in raw HTML)'} | Links (int/ext): {p['internal_links']}/{p['external_links']} | Imgs missing alt: {p['img_missing_alt']}/{p['img_total']}",
            f"Robots: {rep['robots'].get('status')} | Blocked search bots: {rep['robots'].get('blocked_search_bots') or 'none'} | Sitemap: {rep['sitemap'].get('status')} ({rep['sitemap'].get('entry_count', 0)} entries{_sitemap_note(rep['sitemap'])})",
        ])
    lines.append(f"Findings ({len(rep['findings'])}):")
    for f in rep["findings"]:
        lines.append(f"  [{f['severity'].upper()}][{f['stage']}] {f['code']}: {f['message']}")
    lines.append("Note: raw HTTP source only; verify JS-rendered DOM/schema and CWV in a real browser.")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Deterministic stdlib-only raw HTTP SEO quickcheck.")
    parser.add_argument("url", help="Target http(s) URL to audit.")
    parser.add_argument("--check-hosts", action="store_true", help="Probe http/https x apex/www canonical host redirects.")
    parser.add_argument("--json", action="store_true", help="Output structured JSON.")
    parser.add_argument("--timeout", type=float, default=10.0, help="Per-request timeout in seconds.")
    parser.add_argument("--allow-private", action="store_true", help="Allow loopback/private hosts (for local testing only).")
    args = parser.parse_args(argv)

    rep = run_check(args.url, check_hosts=args.check_hosts, timeout=args.timeout, allow_private=args.allow_private)
    print(json.dumps(rep, indent=2, ensure_ascii=False) if args.json else format_human(rep))
    return 1 if rep["page"].get("error") else 0


if __name__ == "__main__":
    sys.exit(main())
