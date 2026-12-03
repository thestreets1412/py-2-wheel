from math import sqrt


def reading(raw: str, fallback: int = -1) -> int:
    try:
        value = int(raw.strip())
        if value < 0:
            raise ValueError("negative reading")
        return int(sqrt(value))
    except (ValueError, OverflowError):
        return fallback
