"""
Shared product-title formatting for the catalog import scripts.

The AMPTAB catalog separates the pieces of a set with dashes, spaced
inconsistently: "Reclining Sofa- Reclining Loveseat- Reclining Chair",
"Power Reclining Sofa-Power Reclining Loveseat". The storefront lists them
comma-separated instead: "Reclining Sofa, Reclining Loveseat, Reclining Chair".
"""

import re

# A dash with whitespace on at least one side is always a separator.
_SPACED_DASH_RE = re.compile(r"\s+-\s*|\s*-\s+")
# A bare dash between two words ("Sofa-Power") is a separator only in a
# bundle name, where we know the title lists several pieces. Elsewhere it
# is far more likely a real hyphenated word ("Dual-Sided", "2-Door").
_BARE_DASH_RE = re.compile(r"(?<=[A-Za-z])-(?=[A-Z])")


def comma_separate_pieces(name, is_bundle=False):
    """Return `name` with its piece-separating dashes turned into commas."""
    if not name:
        return name
    out = _SPACED_DASH_RE.sub(", ", name)
    if is_bundle:
        out = _BARE_DASH_RE.sub(", ", out)
    # Tidy up anything the swap leaves behind ("Sofa, , Chair", trailing ",").
    out = re.sub(r"(,\s*)+,", ",", out)
    out = re.sub(r"\s{2,}", " ", out)
    return out.strip(" ,")
