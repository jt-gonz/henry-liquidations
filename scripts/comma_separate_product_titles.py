#!/usr/bin/env python3
"""
Rewrites live product titles that separate a set's pieces with dashes so
they use commas instead:

    "Reclining Sofa- Reclining Loveseat- Reclining Chair"
 -> "Reclining Sofa, Reclining Loveseat, Reclining Chair"

Only the `name` column changes. Slugs (and so every product URL) are left
alone. Bare dashes with no spaces around them ("Sofa-Power Reclining") are
only treated as separators on bundle products, so hyphenated words in
single-piece titles ("Dual-Sided") are kept. See scripts/title_format.py.

Dry run by default: prints every title it would change and writes nothing.

Usage:
    npx dotenvx run -- python3 scripts/comma_separate_product_titles.py
    npx dotenvx run -- python3 scripts/comma_separate_product_titles.py --apply
"""

import os
import sys

from title_format import comma_separate_pieces


def fetch_all_products(supabase, page=1000):
    rows, offset = [], 0
    while True:
        resp = (
            supabase.table("products")
            .select("id, name, bundle_component_ids")
            .order("id")
            .range(offset, offset + page - 1)
            .execute()
        )
        rows.extend(resp.data)
        if len(resp.data) < page:
            return rows
        offset += page


def main():
    apply = "--apply" in sys.argv[1:]

    from supabase import create_client

    url = os.getenv("PUBLIC_SUPABASE_URL")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        print("Error: need PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Run with:")
        print("  npx dotenvx run -- python3 scripts/comma_separate_product_titles.py")
        sys.exit(1)

    supabase = create_client(url, key)
    products = fetch_all_products(supabase)

    changes = []
    for p in products:
        new_name = comma_separate_pieces(p["name"], bool(p.get("bundle_component_ids")))
        if new_name != p["name"]:
            changes.append((p["id"], p["name"], new_name))

    print(f"{len(changes)} of {len(products)} product titles to update")
    for _, old, new in changes:
        print(f"  {old!r}\n    -> {new!r}")

    if not apply:
        print("\nDry run, nothing written. Re-run with --apply to save these titles.")
        return

    failed = 0
    for pid, _, new in changes:
        try:
            supabase.table("products").update({"name": new}).eq("id", pid).execute()
        except Exception as e:
            failed += 1
            print(f"  FAILED {pid}: {e}")
    print(f"\nUpdated {len(changes) - failed} titles ({failed} failed).")


if __name__ == "__main__":
    main()
