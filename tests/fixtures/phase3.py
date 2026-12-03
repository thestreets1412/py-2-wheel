"""Trusted examples for Phase 3 wheel parity checks."""


def run(rows: str, xs: list[int]) -> tuple[str, int, bool]:
    words = rows.split()
    total = 0
    for i, word in enumerate(words, 1):
        total += i
    for n, word in zip(xs, words):
        total += n
    pair = (",".join(sorted(words)[::-1]), int("2") + total)
    label, count = pair
    result = any(xs) and all(words) and ("ก" in words) and ("z" not in rows)
    alias = xs
    alias.append(count)
    print(label, None)
    return (label, count, result)


def tick(counter: list[int]) -> int:
    counter.append(2)
    return 2


def chained(counter: list[int], lower: int) -> bool:
    return lower < 1 < tick(counter) < 10


def live(xs: list[int]) -> list[int]:
    for i, value in enumerate(xs):
        if i == 0:
            xs.append(2)
        elif i == 1:
            xs.append(value + 1)
    return xs


def conversions(text: str, pair: tuple[int, str]) -> tuple[int, float, str, bool]:
    n, label = pair
    return (int(text), float(text), str(n), bool(label))


def slices(rows: str, step: int) -> str:
    return rows[::-step]


def write_value(a: list[int], b: list[int]) -> None:
    a.append(b[-1])
