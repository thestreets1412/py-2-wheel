class Inspector:
    def __init__(self, threshold: float) -> None:
        self.threshold = threshold

    @classmethod
    def from_percent(cls, percent: float) -> "Inspector":
        return cls(percent / 100.0)

    @staticmethod
    def valid_score(score: float) -> bool:
        return score >= 0.0 and score <= 1.0

    def is_defect(self, score: float) -> bool:
        return score >= self.threshold

    def set_threshold(self, threshold: float) -> None:
        self.threshold = threshold
