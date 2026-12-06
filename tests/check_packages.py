import sys
from pathlib import Path
from zipfile import ZipFile


distribution, installation = map(Path, sys.argv[1:])
with (
    ZipFile(distribution / "weekly-report-macos.zip") as macos,
    ZipFile(distribution / "weekly-report-windows.zip") as windows,
):
    common = set(windows.namelist())
    assert common == {
        "README.md",
        "weekly-report/SKILL.md",
        "weekly-report/agents/openai.yaml",
        "weekly-report/assets/profile.example.json",
        "weekly-report/assets/report.example.json",
        "weekly-report/references/oa.md",
        "weekly-report/scripts/oa.mjs",
    }
    assert set(macos.namelist()) - common == {
        "weekly-report/scripts/read-calendar.sh",
        "weekly-report/scripts/read-calendar.applescript",
    }
    assert all(macos.read(name) == windows.read(name) for name in common)
    for name, archive in (("macos", macos), ("windows", windows)):
        assert archive.testzip() is None
        archive.extractall(installation / name)
print("Both ZIP packages extracted successfully. Shared files match byte for byte.")
