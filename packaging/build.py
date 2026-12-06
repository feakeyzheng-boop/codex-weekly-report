import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
COMMON = (
    "README.md",
    "weekly-report/SKILL.md",
    "weekly-report/agents/openai.yaml",
    "weekly-report/assets/profile.example.json",
    "weekly-report/assets/report.example.json",
    "weekly-report/references/oa.md",
    "weekly-report/scripts/oa.mjs",
)
MACOS = ("read-calendar.sh", "read-calendar.applescript")


def build(destination: Path) -> None:
    destination.mkdir(parents=True, exist_ok=True)
    for platform in ("macos", "windows"):
        with ZipFile(destination / f"weekly-report-{platform}.zip", "w", ZIP_DEFLATED) as archive:
            for name in COMMON:
                archive.write(ROOT / name, name)
            if platform == "macos":
                for name in MACOS:
                    archive.write(ROOT / "platform" / "macos" / name, f"weekly-report/scripts/{name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Build the two Weekly Report skill packages.")
    parser.add_argument("destination", type=Path)
    build(parser.parse_args().destination)
