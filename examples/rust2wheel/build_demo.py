"""Build the trusted local Rust example into dist/ using the repo's toolchain."""
from pathlib import Path

from py2wheel.build.rust import build_rust


def main() -> None:
    example = Path(__file__).resolve().parent
    source = (example / "add.rs").read_text(encoding="utf8")
    print(build_rust(source, "demo", example.parents[1] / "dist"))


if __name__ == "__main__":
    main()
