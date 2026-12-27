#!/usr/bin/env python3
"""Regression check: calculator and category counts must match the directory.

The cards in all-calculators.html are the source of truth. This checks that
the homepage and directory lists hold the same calculators in the same
categories, and that every count in the page text matches.

Usage: python3 scripts/check_counts.py
Exit code 0 = clean, 1 = problems found (also printed to stdout).
Run it whenever a calculator is added or removed.
"""
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = re.compile(r'\b(\d{2,3})(\+?) (?:(?:free|accurate|financial|India) )*(?:calculators|tools)\b', re.I)
STAT = re.compile(r'<span class="num">(\d+\+?)</span><span class="lbl">(Calculators|Categories)</span>')
CATS = re.compile(r'\bin (\d+) categories\b')


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
        return fh.read()


def main():
    problems = []
    hub = read("all-calculators.html")
    cards = {
        name: re.findall(r'class="mm-calc-card" href="([^"]+)"', body)
        for name, body in re.findall(
            r'<section class="mm-section-head" id="\w+">\s*<h2>(.*?)</h2>.*?<section class="mm-cards-grid">(.*?)</section>', hub, re.S)
    }
    links = [h for hs in cards.values() for h in hs]
    tools, cats = len(links), len(cards)
    if len(set(links)) != tools:
        problems.append("all-calculators.html: a calculator is listed twice")

    for rel in ("all-calculators.html", "index.html"):
        grid = re.search(r'<section class="mm-cat-grid">(.*?)</section>', read(rel), re.S).group(1)
        lists = {
            name: re.findall(r'<li><a href="([^"]+)"', body)
            for name, body in re.findall(r'</span>([^<]+)</h3>(.*?)</ul>', grid, re.S)
        }
        if lists != cards:
            problems.append(f"{rel}: category lists do not match the directory cards")

    pages = glob.glob(os.path.join(ROOT, "*.html")) + glob.glob(os.path.join(ROOT, "blog", "*.html"))
    for path in sorted(pages) + [os.path.join(ROOT, "llms.txt")]:
        rel = os.path.relpath(path, ROOT)
        if rel == "changelog.html":
            continue  # a dated log keeps the counts that were true at the time
        src = read(rel)
        found = [(m[0] + m[1], tools) for m in TOOLS.findall(src)]
        found += [(n, tools if label == "Calculators" else cats) for n, label in STAT.findall(src)]
        found += [(n, cats) for n in CATS.findall(src)]
        problems += [f"{rel}: says {n}, expected {want}" for n, want in found if n != str(want)]

    if problems:
        print("\n".join(problems))
        return 1
    print(f"Counts check: clean ({tools} calculators, {cats} categories).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
