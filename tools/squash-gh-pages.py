# SPDX-License-Identifier: Apache-2.0
# Copyright 2026 Christian Perwass
"""Collapse the ``gh-pages`` branch to a single root commit.

GitHub Pages serves the *tip* of ``gh-pages``, so its history is disposable.
Every ``mike deploy``/``mike delete`` appends a commit, which makes the clone
grow without bound.  This script rewrites ``gh-pages`` as one root commit whose
tree is byte-identical to the current tip, then force-pushes it.  ``main`` and
all tags are never touched.

Usage::

    uv run python tools/squash-gh-pages.py            # collapse + force-push
    uv run python tools/squash-gh-pages.py --dry-run  # print the new commit only
"""

from __future__ import annotations

import argparse
import subprocess


def _run(*args: str) -> str:
    proc = subprocess.run(args, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(
            f"command failed ({proc.returncode}): {' '.join(args)}\n"
            f"{proc.stderr.strip()}"
        )
    return proc.stdout.strip()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--dry-run", action="store_true", help="print commit, push nothing"
    )
    parser.add_argument("--message", default="Snapshot gh-pages")
    args = parser.parse_args(argv)

    _run("git", "fetch", "origin", "gh-pages")
    tree = _run("git", "rev-parse", "origin/gh-pages^{tree}")
    commit = _run("git", "commit-tree", tree, "-m", args.message)

    if args.dry_run:
        print(f"tree   {tree}")
        print(f"commit {commit}")
        print("(dry run: nothing pushed)")
        return 0

    _run("git", "push", "--force-with-lease", "origin", f"{commit}:refs/heads/gh-pages")
    print(f"Pushed {commit} -> gh-pages")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
