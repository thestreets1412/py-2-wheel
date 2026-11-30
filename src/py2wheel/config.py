"""Project naming rules shared by generated metadata and Rust source."""
import keyword
import re

PYO3_VERSION = "0.27.2"
MATURIN_VERSION = "1.16.0"
WHEEL_PYTHON_MIN = "3.10"


def module_name(value: str) -> str:
    if (not re.fullmatch(r"[a-z][a-z0-9_]{0,63}", value) or value.endswith("_") or keyword.iskeyword(value)
            or value in {"con", "prn", "aux", "nul", "clock$", "deps", "examples", "build", "incremental"}
            or re.fullmatch(r"(com|lpt)[0-9]", value)):
        raise ValueError(f"invalid module name: {value!r} (use a lowercase ASCII identifier ending in a letter or digit)")
    return value
