"""Run the csv_preflight wheel against a local UTF-8 CSV."""

import argparse
from pathlib import Path
import sys

from csv_preflight import validate_csv


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--required", action="append", metavar="COLUMN", help="Repeat for each column that must have a value.")
    parser.add_argument("--unique", action="append", metavar="COLUMN", help="Repeat for each column whose nonempty values must be unique.")
    args = parser.parse_args()
    if args.required is None and args.unique is None:
        required, unique = ["sku", "name"], ["sku"]
    else:
        required, unique = args.required or [], args.unique or []

    try:
        with args.csv.open(encoding="utf-8-sig", newline="") as file:
            issues = validate_csv(file.read(), required, unique)
    except (OSError, ValueError) as error:
        print(f"Cannot check {args.csv}: {error}", file=sys.stderr)
        return 2

    for number, column, issue, first in issues:
        if issue == "required":
            message = f"{column} needs a value"
        elif issue == "duplicate":
            message = f"{column} duplicates record {first}"
        else:
            message = "column count differs from the header"
        print(f"Record {number}: {message}")

    print(f"{len(issues)} issue(s) found." if issues else "No issues found for the selected rules.")
    return int(bool(issues))


if __name__ == "__main__":
    sys.exit(main())
