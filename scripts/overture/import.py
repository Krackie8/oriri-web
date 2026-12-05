"""Overture import: Dubai's fitting places from the latest Overture release, into the sweep door's intake queue.

    python -I scripts/overture/import.py --base "$SWEEP_BASE" [--release 2026-11-18.0] [--dry-run]

- Reads the public Overture Places Parquet on S3 (anonymous, us-west-2) with DuckDB, inside the Dubai box
  55.05,24.95 to 55.45,25.35, for the categories in categories.json, confidence >= 0.5, not closed, with a website.
- Posts them in batches of 500 to $SWEEP_BASE/intake and prints the total inserted. The door upserts by Overture id,
  so a re-run is harmless and nothing is recorded here.
- Sends no Authorization header, unless SWEEP_TOKEN is set in the environment (the GitHub Action): in the cloud task
  the network proxy adds it. Never prints the token.
- Websites go as Overture has them (often http://): the door upgrades http to https (Ruling R6).
- --base must be https. A network failure (unreachable, refused, timed out) ends the run with a plain message.
- --dry-run reads S3 and prints the Dubai row count, posting nothing. Any run that finds no rows fails, so a changed
  schema or an unreachable bucket never passes quietly.

Needs only the standard library and duckdb (pip install duckdb==2.0.1).
"""

import argparse
import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
STAC = "https://stac.overturemaps.org/catalog.json"
BUCKET = "s3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*"
# Dubai: west, south, east, north.
BOX = (55.05, 24.95, 55.45, 25.35)
MIN_CONFIDENCE = 0.5
BATCH = 500
USER_AGENT = "oriri-overture-import/1"

# The door's limits (supabase/functions/admin/sweepIntake.ts parseImport): a row it would refuse refuses the whole batch.
MAX_NAME = 200
MAX_URL = 500
MAX_ID = 100
WEBSITE_RE = re.compile(r"^https?://\S+$", re.IGNORECASE)
RELEASE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}\.\d+$")
CLOSED = {"permanently_closed", "temporarily_closed", "closed"}


def load_categories(path=HERE / "categories.json"):
    """{overture category: [slug hints]}"""
    return json.loads(pathlib.Path(path).read_text(encoding="utf-8"))["categories"]


def check_release(release):
    if not isinstance(release, str) or not RELEASE_RE.match(release):
        raise ValueError(f"not an Overture release id: {release!r}")
    return release


def latest_release(catalog):
    """The latest release id from the STAC catalogue: its `latest` field, else the child link marked latest."""
    if isinstance(catalog.get("latest"), str):
        return check_release(catalog["latest"])
    for link in catalog.get("links", []):
        if link.get("rel") == "child" and link.get("latest") is True:
            return check_release(str(link.get("title", "")).split(" ")[0])
    raise ValueError("the STAC catalogue names no latest release")


def first_website(websites):
    for w in websites or []:
        if isinstance(w, str):
            w = w.strip()
            if w and len(w) <= MAX_URL and WEBSITE_RE.match(w):
                return w
    return None


def build_rows(records, categories, min_confidence=MIN_CONFIDENCE):
    """The places the door's intake takes, from plain records:
    {id, name, websites, lat, lng, category, confidence, operating_status}.

    Kept: not closed (Overture leaves operating_status empty for almost every place, so empty counts as open), a usable
    website, a listed category, confidence >= 0.5, and every field within the door's limits.
    """
    out = []
    for r in records:
        if r.get("operating_status") in CLOSED:
            continue
        if r.get("category") not in categories:
            continue
        conf = r.get("confidence")
        if not isinstance(conf, (int, float)) or not (min_confidence <= conf <= 1):
            continue
        site = first_website(r.get("websites"))
        if site is None:
            continue
        oid = r.get("id")
        name = (r.get("name") or "").strip()
        if not isinstance(oid, str) or not oid or len(oid) > MAX_ID or not name or len(name) > MAX_NAME:
            continue
        lat, lng = r.get("lat"), r.get("lng")
        if not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)) or not (-90 <= lat <= 90 and -180 <= lng <= 180):
            continue
        out.append({
            "overtureId": oid,
            "name": name,
            "website": site,
            "lat": float(lat),
            "lng": float(lng),
            "category": r["category"],
            "confidence": float(conf),
        })
    return out


def batches(n, size=BATCH):
    """The batch sizes for n rows: batches(1200) == [500, 500, 200]."""
    return [min(size, n - i) for i in range(0, n, size)]


def chunks(rows, size=BATCH):
    out, at = [], 0
    for n in batches(len(rows), size):
        out.append(rows[at:at + n])
        at += n
    return out


def headers(env):
    h = {"Content-Type": "application/json", "User-Agent": USER_AGENT}
    token = env.get("SWEEP_TOKEN")
    if token:
        h["Authorization"] = f"Bearer {token}"
    return h


def unreachable(what, e):
    """A plain message for a network failure (no route, refused, timed out), never a traceback."""
    reason = getattr(e, "reason", None) or e
    return f"Couldn't reach {what}: {reason}. Nothing more was posted; try again later."


def get_json(url, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{url} answered {e.code}.") from None
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise SystemExit(unreachable(url, e)) from None


def query_records(release, categories):
    """Dubai's candidate places from the release, as plain records for build_rows. Filters again in Python."""
    import duckdb  # only needed for a real read; the tests don't import it

    con = duckdb.connect()
    con.execute("INSTALL httpfs")
    con.execute("LOAD httpfs")
    con.execute("SET s3_region='us-west-2'")
    west, south, east, north = BOX
    src = BUCKET.format(release=check_release(release))
    # The point's position is its bbox (xmin = xmax for a point), so no spatial extension is needed.
    sql = f"""
        select id, names.primary as name, websites, (bbox.ymin + bbox.ymax) / 2 as lat, (bbox.xmin + bbox.xmax) / 2 as lng,
               taxonomy.primary as category, confidence, operating_status
        from read_parquet('{src}', hive_partitioning = 1)
        where bbox.xmin >= ? and bbox.xmax <= ? and bbox.ymin >= ? and bbox.ymax <= ?
          and taxonomy.primary in (select unnest(?::varchar[]))
          and confidence >= ?
          and len(websites) > 0
          and (operating_status is null or operating_status = 'open')
        order by id
    """
    cur = con.execute(sql, [west, east, south, north, sorted(categories), MIN_CONFIDENCE])
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, row)) for row in cur.fetchall()]


def post_batch(base, rows, env, timeout=60):
    body = json.dumps({"places": rows}).encode("utf-8")
    req = urllib.request.Request(f"{base}/intake", data=body, headers=headers(env), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            data = json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:300]
        raise SystemExit(f"The door answered {e.code}: {detail}") from None
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise SystemExit(unreachable("the door", e)) from None
    n = data.get("inserted")
    if not isinstance(n, int):
        raise SystemExit(f"The door gave no count: {json.dumps(data)[:300]}")
    return n


def main(argv=None, env=None):
    env = os.environ if env is None else env
    p = argparse.ArgumentParser(description="Import Dubai's fitting Overture places into the intake queue.")
    p.add_argument("--base", required=True, help="the door's https base URL, ending in /admin/sweep ($SWEEP_BASE)")
    p.add_argument("--release", help="an Overture release id such as 2026-11-18.0 (default: the latest)")
    p.add_argument("--dry-run", action="store_true", help="read and count only; post nothing")
    a = p.parse_args(argv)

    base = a.base.strip().rstrip("/")
    # https only: the token goes with every post, so it never travels in the clear. The scheme is lower-cased.
    if not re.match(r"^https://\S+$", base, re.IGNORECASE):
        raise SystemExit("--base must be the door's https:// URL (is SWEEP_BASE set?)")
    base = "https://" + base[len("https://"):]
    release = check_release(a.release) if a.release else latest_release(get_json(STAC))
    categories = load_categories()
    print(f"Overture release {release}")

    rows = build_rows(query_records(release, categories), categories)
    counts = {}
    for r in rows:
        counts[r["category"]] = counts.get(r["category"], 0) + 1
    print(f"Dubai rows: {len(rows)}")
    for cat in sorted(counts):
        print(f"  {cat}: {counts[cat]}")
    if not rows:
        raise SystemExit("No rows: the bucket, the schema or the categories have changed. Nothing was posted.")
    if a.dry_run:
        print("Dry run: nothing posted.")
        return 0

    inserted = 0
    for i, chunk in enumerate(chunks(rows), 1):
        n = post_batch(base, chunk, env)
        inserted += n
        print(f"  batch {i}: {len(chunk)} sent, {n} inserted")
    print(f"Inserted: {inserted} (of {len(rows)} sent; the rest were already queued or known)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
