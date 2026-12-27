#!/usr/bin/env python3
"""Regression check: every page must have exactly one address.

Checks that canonicals and og:url point to the page itself, that the sitemap
lists every live page once and no redirect pages, that redirect pages lead
straight to a live page, that titles are unique, and that no link uses
index.html, a redirect page or an address without .html.

Usage: python3 scripts/check_urls.py
Exit code 0 = clean, 1 = problems found (also printed to stdout).
"""
import collections
import glob
import os
import posixpath
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://moneymindtool.com/"


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
        return fh.read()


def main():
    problems = []
    paths = glob.glob(os.path.join(ROOT, "*.html")) + glob.glob(os.path.join(ROOT, "blog", "*.html"))
    src = {os.path.relpath(p, ROOT).replace(os.sep, "/"): "" for p in sorted(paths)}
    src = {rel: read(rel) for rel in src}
    url = {rel: BASE + ("" if rel == "index.html" else rel) for rel in src}
    hidden = {url[rel] for rel, s in src.items() if "noindex" in s}
    stubs = {rel for rel, s in src.items() if 'http-equiv="refresh"' in s}
    live = {url[r] for r in src if r not in stubs}
    titles = collections.defaultdict(list)

    for rel, s in src.items():
        canon = re.findall(r'<link rel="canonical" href="([^"]+)"', s)
        if rel in stubs:
            target = re.search(r'http-equiv="refresh" content="0; ?url=([^"]+)"', s)
            if not target or target.group(1) not in live or canon != [target.group(1)]:
                problems.append(f"{rel}: redirect and canonical must both name one live page")
            if "noindex" in s:
                problems.append(f"{rel}: noindex stops search engines passing the redirect on")
            continue
        if canon != [url[rel]]:
            problems.append(f"{rel}: canonical is {canon}")
        if any(u != url[rel] for u in re.findall(r'property="og:url" content="([^"]+)"', s)):
            problems.append(f"{rel}: og:url is not the canonical URL")
        titles[re.search(r"<title>(.*?)</title>", s, re.S).group(1).strip()].append(rel)
        for href in set(re.findall(r'<a\b[^>]*?href="([^"#?]+)', s)):
            if href.startswith(BASE):
                path = href[len(BASE):]
            elif re.match(r"[a-z]+:|//", href, re.I):
                continue
            else:
                path = posixpath.normpath(posixpath.join("/", posixpath.dirname(rel), href)).lstrip("/")
            if BASE + path not in live:
                problems.append(f"{rel}: links to {href}, which is not a canonical page")

    problems += [f"same title on {', '.join(r)}" for r in titles.values() if len(r) > 1]
    listed = re.findall(r"<loc>(.*?)</loc>", read("sitemap.xml"))
    problems += [f"sitemap.xml: {u} listed {n} times" for u, n in collections.Counter(listed).items() if n > 1]
    problems += [f"sitemap.xml: missing {u}" for u in sorted(live - hidden - set(listed))]
    problems += [f"sitemap.xml: {u} is not a page to index" for u in sorted(set(listed) - (live - hidden))]

    if problems:
        print("\n".join(problems))
        return 1
    print(f"URL check: clean ({len(live)} pages, {len(stubs)} redirects).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
