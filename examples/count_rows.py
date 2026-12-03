"""Count nonempty rows in first-seen order."""


def count_rows(rows: list[str]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for row in rows:
        key = row.strip()
        if not key:
            continue
        counts[key] = counts.get(key, 0) + 1
    return counts
