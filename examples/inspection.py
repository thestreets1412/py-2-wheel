"""Industrial inspection kernels used by the offline installation example."""


def count_defects(scores: list[float], threshold: float) -> int:
    count: int = 0
    for score in scores:
        if score >= threshold:
            count += 1
    return count


def receive_scores(scores: list[float], threshold: float) -> None:
    """Measure the call and argument conversion for the same signature."""
    return None


def defect_band(count: int) -> int:
    if count == 0:
        return 0
    elif count < 5:
        return 1
    else:
        return 2


def batch_band(scores: list[float], threshold: float) -> int:
    return defect_band(count_defects(scores, threshold))
