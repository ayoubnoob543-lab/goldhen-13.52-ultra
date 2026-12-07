#!/usr/bin/env python3
"""Fail the Pages build if a G2All AppCache resource is missing or mismatched."""
from pathlib import Path
from urllib.parse import urlsplit
import sys

ROOT = Path(__file__).resolve().parents[1]
G2ALL = ROOT / "g2all"
MANIFESTS = ("505.manifest", "700.manifest", "900.manifest", "css.manifest", "slopkit.manifest")
errors = []
checked = 0

for name in MANIFESTS:
    manifest = G2ALL / name
    if not manifest.is_file():
        errors.append(f"missing manifest: {manifest.relative_to(ROOT)}")
        continue
    section = ""
    for raw in manifest.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or line == "CACHE MANIFEST":
            continue
        if line.endswith(":") and line[:-1] in {"CACHE", "NETWORK", "FALLBACK"}:
            section = line[:-1]
            continue
        if section != "CACHE" or line == "*":
            continue
        path = urlsplit(line.replace(chr(92), "/")).path
        if not path or path.startswith(("http://", "https://", "data:")):
            continue
        target = (manifest.parent / path).resolve()
        try:
            target.relative_to(ROOT.resolve())
        except ValueError:
            errors.append(f"{name}: path escapes site root: {line}")
            continue
        checked += 1
        if not target.is_file():
            errors.append(f"{name}: missing cache resource: {line}")

# The 13.52 launcher must stay offline-first: no per-launch cache-busting fetch.
launcher = (G2ALL / "index.html").read_text(encoding="utf-8")
if "fetch(manifestName" in launcher or "?cb=" in launcher:
    errors.append("launcher still forces a network request on every start")
cache_page = (G2ALL / "cacheslopkit.html").read_text(encoding="utf-8")
if "fetch(manifestName" in cache_page or "?cb=" in cache_page:
    errors.append("cache installer still makes a cache-busting manifest request")

slopkit_manifest = (G2ALL / "slopkit.manifest").read_text(encoding="utf-8")
if "revision 20" not in slopkit_manifest:
    errors.append("slopkit cache revision was not bumped for the offline-first launcher")
if "slopkit\\jb.js?v=22" not in slopkit_manifest:
    errors.append("slopkit manifest does not cache the corrected jb.js?v=22 launcher")

required = {
    "g2all/goldhen_2.4b18.14.bin": 298776,
    "g2all/slopkit/patches/1352.bin": 632,
}
for rel, expected_size in required.items():
    path = ROOT / rel
    if not path.is_file():
        errors.append(f"missing required 13.52 asset: {rel}")
    elif path.stat().st_size != expected_size:
        errors.append(f"wrong size for {rel}: {path.stat().st_size}, expected {expected_size}")

if errors:
    print("G2All verification FAILED:")
    for error in errors:
        print(f" - {error}")
    sys.exit(1)

print(f"G2All verification OK: {len(MANIFESTS)} manifests, {checked} cache resources, 13.52 payload and patch sizes.")
