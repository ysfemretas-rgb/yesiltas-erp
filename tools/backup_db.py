#!/usr/bin/env python3
"""Read-only logical PostgreSQL dump. No restore, no remote upload, no credential storage."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

def run(args, env, stdout=None):
    subprocess.run(args, env=env, stdout=stdout, check=True, stdin=subprocess.DEVNULL)

def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--output", required=True, type=Path)
    args = p.parse_args()
    env = os.environ.copy()
    for key in ("PGHOST", "PGDATABASE", "PGUSER"):
        if not env.get(key):
            p.error(f"{key} gerekli (bağlantı değerlerini komut satırına yazmayın)")
    if env.get("PGSSLMODE") != "verify-full":
        p.error("PGSSLMODE=verify-full ve geçerli CA (gerekirse PGSSLROOTCERT) gerekli")
    if env.get("PGPASSWORD"):
        p.error("PGPASSWORD yerine erişimi kısıtlanmış PGPASSFILE kullanın")
    for program in ("pg_dump", "pg_restore"):
        if not shutil.which(program):
            p.error(f"{program} PATH üzerinde bulunamadı")
    os.umask(0o077)
    root = args.output.resolve()
    root.mkdir(parents=True, exist_ok=True)
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    dest = root / ("yesiltas-db-" + stamp)
    work = Path(tempfile.mkdtemp(prefix=".incomplete-", dir=root))
    try:
        dump = work / "database.dump"
        run(["pg_dump", "--format=custom", "--no-password", "--file", str(dump)], env)
        if dump.stat().st_size == 0:
            raise RuntimeError("Boş arşiv")
        with (work / "archive-list.txt").open("wb") as out:
            run(["pg_restore", "--list", str(dump)], env, stdout=out)
        # Veriyi ve TOC'yi aç; hedef veritabanına bağlantı kurmadan tüm arşivi oku.
        run(["pg_restore", "--file", os.devnull, str(dump)], env)
        manifest = {
            "created_utc": stamp, "format": "pg_dump custom",
            "file": dump.name, "size_bytes": dump.stat().st_size,
            "sha256": sha256(dump), "archive_read_verified": True,
            "restore_tested": False,
            "excludes": ["Storage object bytes", "cluster-wide roles/globals", "external provider configuration"]
        }
        (work / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        work.rename(dest)
        print(f"Arşiv okuma kontrolü başarılı: {dest}")
        print("Geri yükleme testi yapılmadı; arşiv hassas işletme verisi içerir.")
    except BaseException:
        shutil.rmtree(work, ignore_errors=True)
        raise

if __name__ == "__main__":
    main()
