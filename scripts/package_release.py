"""Package an offline viewer and reproducibility evidence with stable ZIP metadata."""

import hashlib
import json
from pathlib import Path
import shutil
import zipfile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "outputs"


def package():
    version = json.loads((ROOT / "package.json").read_text())["version"]
    html = OUT / "seafloor-gaps-explorer.html"
    shutil.copyfile(ROOT / "dist/index.html", html)
    showcase = OUT / "monterey-showcase.html"
    shutil.copyfile(ROOT / "dist/monterey-showcase.html", showcase)
    archive = OUT / f"seafloor-gaps-explorer-v{version}.zip"
    files = [html, showcase, ROOT / "README.md", ROOT / "CHANGELOG.md", ROOT / "CITATION.cff"]
    files.extend(
        ROOT / name
        for name in (
            "package.json",
            "package-lock.json",
            "index.html",
            "showcase.html",
            "playwright.config.mjs",
            "AGENTS.md",
        )
    )
    for folder in (
        "analysis",
        "docs",
        "public/data",
        "outputs",
        "src",
        "scripts",
        "tests",
    ):
        for p in (ROOT / folder).rglob("*"):
            if (
                p.is_file()
                and p.suffix
                in {
                    ".npy",
                    ".csv",
                    ".txt",
                    ".json",
                    ".md",
                    ".py",
                    ".png",
                    ".webp",
                    ".avif",
                    ".mp4",
                    ".js",
                    ".css",
                    ".mjs",
                }
                and "__pycache__" not in p.parts
            ):
                files.append(p)
    with zipfile.ZipFile(archive, "w") as bundle:
        for path in sorted(set(files)):
            name = path.name if path in (html, showcase) else path.relative_to(ROOT).as_posix()
            entry = zipfile.ZipInfo(name, (2026, 12, 8, 0, 0, 0))
            entry.external_attr = 0o100644 << 16
            bundle.writestr(
                entry,
                path.read_bytes(),
                compress_type=zipfile.ZIP_STORED,
            )
    with zipfile.ZipFile(archive) as check:
        assert check.testzip() is None
    (OUT / "SHA256SUMS").write_text(
        "".join(
            f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n"
            for p in (archive, html, showcase, OUT / "walkthrough.mp4")
        )
    )
    print(archive.name, archive.stat().st_size, "bytes")


if __name__ == "__main__":
    package()
