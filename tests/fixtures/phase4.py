"""Typed helpers, filtered collections, and recoverable input errors."""

import math as maths
from math import floor as round_down, pi


def clamp(value: int, low: int = 0, high: int = 100) -> int:
    if value < low:
        return low
    if value > high:
        return high
    return value


def run(rows: list[str], cap: int = 10) -> list[int]:
    return [parse(row, cap=cap) for row in rows if row.strip()]


def parse(row: str, cap: int = 10, fallback: int = -1) -> int:
    try:
        number = int(row)
        if number < 0:
            raise ValueError("negative")
        result = clamp(high=cap, value=round_down(maths.sqrt(number)))
    except (ValueError, OverflowError):
        return fallback
    return result


def remember(trace: list[int], value: int) -> int:
    trace.append(value)
    return value


def keyword_order(trace: list[int]) -> int:
    return clamp(high=remember(trace, 5), value=remember(trace, 8))


def uniques(values: list[int], n: int) -> set[int]:
    result = {n for n in values if n >= 0}
    result.add(n)
    return result


def frequencies(keys: list[str]) -> dict[str, int]:
    return {key: len(key) for key in keys if key}


def echo(data: bytes = b"abc") -> bytes:
    return data[::-1]


def utf8(data: bytes) -> bytes:
    try:
        return data.decode().encode()
    except UnicodeDecodeError:
        return b"bad"


def fail() -> None:
    try:
        int("invalid")
    except ValueError:
        raise


def area(radius: float) -> float:
    return pi * radius * radius


def byte_total(data: bytes) -> int:
    if not data or 255 in data:
        return 0
    return len(data) + data[0]


def decorate(word: str, prefix: str = ">") -> str:
    return prefix + word


def marker(value: None = None) -> bool:
    return value == None


class Formatter:
    def __init__(self, prefix: str = ">") -> None:
        self.prefix = prefix

    def render(self, value: str, suffix: str = "!") -> str:
        return self.prefix + value + suffix

    def default_suffix(self, value: str) -> str:
        return self.render(value=value)
