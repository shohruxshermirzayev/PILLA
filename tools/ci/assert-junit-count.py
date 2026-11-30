"""Test sonidan himoya (pytest uchun; Vitest uchun: assert-test-count.mjs).

pytest'ning JUnit hisobotini o'qiydi: o'tgan testlar soni chegaradan kam bo'lsa yoki birorta test
yiqilgan bo'lsa, xato bilan chiqadi. O'tkazib yuborilgan testlar "o'tgan" hisoblanmaydi.

Ishlatish: python tools/ci/assert-junit-count.py <hisobot.xml> <eng kam son> [nom]
"""

import sys
import xml.etree.ElementTree as ET  # noqa: S405 - hisobotni o'zimizning pytest yaratadi


def main() -> int:
    if len(sys.argv) < 3 or not sys.argv[2].isdigit():
        print("Ishlatish: python tools/ci/assert-junit-count.py <hisobot.xml> <eng kam son> [nom]")
        return 2
    path, minimum = sys.argv[1], int(sys.argv[2])
    label = sys.argv[3] if len(sys.argv) > 3 else "testlar"
    try:
        root = ET.parse(path).getroot()  # noqa: S314
    except (OSError, ET.ParseError) as error:
        print(f"::error title=Test sonidan himoya::{label}: hisobot o'qilmadi ({path}): {error}")
        return 1
    suites = [root] if root.tag == "testsuite" else list(root.iter("testsuite"))
    total = sum(int(suite.get("tests", 0)) for suite in suites)
    failed = sum(int(suite.get("failures", 0)) + int(suite.get("errors", 0)) for suite in suites)
    skipped = sum(int(suite.get("skipped", 0)) for suite in suites)
    passed = total - failed - skipped
    summary = f"{label}: o'tdi {passed}, yiqildi {failed}, o'tkazib yuborildi {skipped}, chegara {minimum}"
    if failed > 0 or passed < minimum:
        print(f"::error title=Test sonidan himoya::{summary}")
        return 1
    print(f"::notice title=Test soni::{summary}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
