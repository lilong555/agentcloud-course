"""Generate a deterministic sample dataset and validate its compressed report."""
import csv
import gzip
import hashlib
import io
import json
from collections import Counter
from pathlib import Path
import sys

root = Path(__file__).resolve().parent
kind = sys.argv[1]
count = 200_000
rows = []
for index in range(count):
    seconds = index % 601
    rows.append((index, seconds, ((seconds + 59) // 60) * 2,
                 "error" if index % 97 == 0 else "ok",
                 hashlib.sha256(f"{kind}:{index}".encode()).hexdigest()))
rows.sort(key=lambda row: row[4])
archive = root / "records.csv.gz"
print(f"已生成 {count:,} 条样例记录，正在归档与独立核验", flush=True)
with archive.open("wb") as raw:
    with gzip.GzipFile(filename="", fileobj=raw, mode="wb", mtime=0) as compressed:
        with io.TextIOWrapper(compressed, encoding="utf-8", newline="") as output:
            writer = csv.writer(output)
            writer.writerow(["id", "seconds", "charge", "status", "digest"])
            writer.writerows(rows)
del rows
statuses = Counter()
seen = set()
total_charge = 0
with gzip.open(archive, "rt", encoding="utf-8", newline="") as source:
    for row in csv.DictReader(source):
        index, seconds, charge = int(row["id"]), int(row["seconds"]), int(row["charge"])
        assert charge == ((seconds + 59) // 60) * 2
        assert row["digest"] == hashlib.sha256(f"{kind}:{index}".encode()).hexdigest()
        seen.add(index)
        total_charge += charge
        statuses[row["status"]] += 1
assert len(seen) == count and min(seen) == 0 and max(seen) == count - 1
assert statuses["error"] == (count - 1) // 97 + 1
report = {"dataset": "deterministic_sample", "task": kind, "records": count,
          "unique_ids": len(seen), "total_charge": total_charge,
          "statuses": dict(statuses), "checks_passed": 3,
          "archive": archive.name, "archive_bytes": archive.stat().st_size,
          "sha256": hashlib.sha256(archive.read_bytes()).hexdigest()}
(root / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
print(json.dumps(report, ensure_ascii=False, indent=2))
