"""Trusted reference functions for differential testing."""


def quotient(a: int, b: int) -> int:
    return a // b


def remainder(a: int, b: int) -> int:
    return a % b


def fraction(a: int, b: int) -> float:
    return a / b


def float_div(a: float, b: float) -> float:
    return a / b


def arithmetic(a: float, b: float) -> float:
    return abs(-a) * b + (+b - a)


def integer_ops(a: int, b: int) -> int:
    return abs(a - b) * (a + b)


def negative(a: int) -> int:
    return -a


def lazy(a: int, b: int, flag: bool) -> bool:
    return not flag or b != 0 and a // b >= 0


def indexed(xs: list[float], i: int) -> float:
    return xs[i]


def smallest(a: float, b: float) -> float:
    return min(a, b)


def largest(xs: list[float]) -> float:
    return max(xs)


def smallest_list(xs: list[float]) -> float:
    return min(xs)


def largest_pair(a: float, b: float) -> float:
    return max(a, b)


def aggregate(xs: list[int], flags: list[bool]) -> int:
    return sum(xs) + len(flags) - sum(flags)


def scan(start: int, stop: int, step: int) -> int:
    count = 0
    for i in range(start, stop, step):
        if i == 3:
            break
        if i % 2 != 0:
            continue
        count += 1
    return count


def while_sum(n: int) -> int:
    total = 0
    while n > 0:
        total += n
        n -= 1
    return total


def last(existing: int, nums: list[int]) -> int:
    for existing in nums:
        nums = []
    return existing


def choose(a: list[int], b: list[int], flag: bool) -> list[int]:
    if flag:
        a = b
    return a


def forwarded(a: list[int], b: list[int]) -> list[int]:
    return choose(a, b, True)


def make_list(n: int) -> list[int]:
    return [n, n + 1]


def first(f_first: int) -> int:
    return make_list(f_first)[0]


def make_flags() -> list[bool]:
    return []


def reverse_signs(xs: list[float]) -> list[float]:
    return [-xs[-1], +xs[0]]


def nothing(value: None) -> None:
    if value == None:
        return


def count_ranges(n: int) -> int:
    total = 0
    for i in range(n):
        for j in range(i, n):
            total += 1
    return total

def greet(name: str) -> str:
    return "Hi, " + name

def text_size(name: str) -> int:
    return len(greet(name))

def ordered(a: str, b: str) -> bool:
    return a <= b
