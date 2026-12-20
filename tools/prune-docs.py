# SPDX-License-Identifier: Apache-2.0
# Copyright 2026 Christian Perwass
"""Prune old documentation versions from the ``gh-pages`` branch.

``mike`` keeps every deployed version forever, so the ``gh-pages`` branch grows
without bound.  This script applies the project's retention policy:

* keep the latest stable version of each major line (``0.x``, ``1.x``, ``2.x`` …);
* keep the two most recent stable versions overall;
* keep every release candidate whose base version is newer than the newest
  stable release (the candidates for the *upcoming* release).

Everything else — older stable releases, release candidates for already-released
versions, and ``dev-*`` previews — is removed with ``mike delete``.  The
``latest`` alias is never orphaned because it always points at the newest
stable, which is always kept.

Usage::

    uv run python tools/prune-docs.py            # prune + push
    uv run python tools/prune-docs.py --dry-run  # print the plan, change nothing
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
from dataclasses import dataclass

_FINAL_RE = re.compile(r"^v(\d+)\.(\d+)\.(\d+)$")
_RC_RE = re.compile(r"^v(\d+)\.(\d+)\.(\d+)-rc(\d+)$")
_DEV_RE = re.compile(r"^dev-")


@dataclass(frozen=True, order=True)
class Version:
    major: int
    minor: int
    patch: int

    @classmethod
    def parse(cls, text: str) -> "Version":
        m = _FINAL_RE.match(text) or _RC_RE.match(text)
        if m is None:
            raise ValueError(text)
        return cls(int(m.group(1)), int(m.group(2)), int(m.group(3)))


def _run(*args: str) -> str:
    proc = subprocess.run(args, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(
            f"command failed ({proc.returncode}): {' '.join(args)}\n"
            f"{proc.stderr.strip()}"
        )
    return proc.stdout


def _load_versions() -> list[str]:
    _run("git", "fetch", "origin", "gh-pages")
    raw = _run("git", "show", "origin/gh-pages:versions.json")
    return [entry["version"] for entry in json.loads(raw)]


def _keep_set(versions: list[str]) -> set[str]:
    finals: list[tuple[Version, str]] = []
    rcs: list[tuple[Version, str]] = []
    for name in versions:
        if _DEV_RE.match(name):
            continue
        try:
            key = Version.parse(name)
        except ValueError:
            continue
        if _RC_RE.match(name):
            rcs.append((key, name))
        else:
            finals.append((key, name))

    finals.sort()
    newest = finals[-1][0] if finals else None

    keep: set[str] = set()

    # Latest stable of each major line.
    latest_by_major: dict[int, str] = {}
    for key, name in finals:
        latest_by_major[key.major] = name
    keep.update(latest_by_major.values())

    # Two most recent stable versions.
    keep.update(name for _, name in finals[-2:])

    # Release candidates for the upcoming (unreleased) version.
    if newest is not None:
        for key, name in rcs:
            if key > newest:
                keep.add(name)

    return keep


def _print_plan(keep: set[str], delete: list[str]) -> None:
    print(f"Keep ({len(keep)}):")
    for name in sorted(keep):
        print(f"  {name}")
    print(f"Delete ({len(delete)}):")
    for name in sorted(delete):
        print(f"  {name}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dry-run", action="store_true", help="print plan, change nothing"
    )
    args = parser.parse_args(argv)

    versions = _load_versions()
    keep = _keep_set(versions)
    delete = sorted(name for name in versions if name not in keep)

    _print_plan(keep, delete)
    if args.dry_run:
        return 0

    if not delete:
        print("Nothing to delete.")
        return 0

    # ``mike delete`` accepts many identifiers in one invocation, removing all
    # of them in a single commit + push — the prune step is one push no matter
    # how many versions are being removed.
    cmd = ["mike", "delete", *delete, "--push"]
    print("$ " + " ".join(cmd))
    _run(*cmd)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
