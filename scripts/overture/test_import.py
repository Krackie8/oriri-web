"""Tests for the Overture import (no network). Run: python -I -m pytest scripts/overture -q"""

import importlib.util
import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("overture_import", HERE / "import.py")
imp = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(imp)

CATEGORIES = {"yoga_studio": ["yoga", "hotclass"], "spa": ["spaday", "massage", "sauna"]}


def record(**over):
    base = {
        "id": "08f2a1b2c3d4e5f6",
        "name": "Calm Yoga Studio",
        "websites": ["http://www.calmyoga.example/"],
        "lat": 25.08,
        "lng": 55.14,
        "category": "yoga_studio",
        "confidence": 0.82,
        "operating_status": "open",
    }
    base.update(over)
    return base


def test_build_rows_keeps_only_the_open_listed_confident_place_with_a_website():
    fixture = [
        record(id="keep"),
        record(id="closed", operating_status="permanently_closed"),
        record(id="nosite", websites=[]),
        record(id="unsure", confidence=0.49),
    ]
    rows = imp.build_rows(fixture, CATEGORIES)
    assert [r["overtureId"] for r in rows] == ["keep"]
    assert rows[0] == {
        "overtureId": "keep",
        "name": "Calm Yoga Studio",
        "website": "http://www.calmyoga.example/",  # sent as Overture has it: the door upgrades http (R6)
        "lat": 25.08,
        "lng": 55.14,
        "category": "yoga_studio",
        "confidence": 0.82,
    }


def test_build_rows_drops_an_unlisted_category_and_keeps_an_unknown_status():
    rows = imp.build_rows(
        [record(id="cafe", category="steakhouse"), record(id="nostatus", operating_status=None),
         record(id="temp", operating_status="temporarily_closed")],
        CATEGORIES,
    )
    # Overture leaves operating_status empty for almost every place; empty means "not known to be closed".
    assert [r["overtureId"] for r in rows] == ["nostatus"]


def test_build_rows_takes_the_first_usable_website_and_skips_what_the_door_would_refuse():
    rows = imp.build_rows(
        [
            record(id="second", websites=["", "not a link", "https://second.example"]),
            record(id="noname", name="  "),
            record(id="longname", name="x" * 201),
            record(id="spaced", websites=["https://bad example.com"]),
            record(id="boundary", confidence=0.5),
        ],
        CATEGORIES,
    )
    assert [(r["overtureId"], r["website"]) for r in rows] == [
        ("second", "https://second.example"),
        ("boundary", "http://www.calmyoga.example/"),
    ]


def test_batches_splits_into_fives_hundreds():
    assert imp.batches(1200) == [500, 500, 200]
    assert imp.batches(500) == [500]
    assert imp.batches(0) == []


def test_chunks_follow_the_batch_sizes():
    rows = list(range(1001))
    assert [len(c) for c in imp.chunks(rows)] == [500, 500, 1]


def test_auth_header_only_when_the_token_is_set():
    assert "Authorization" not in imp.headers({})
    assert "Authorization" not in imp.headers({"SWEEP_TOKEN": ""})
    assert imp.headers({"SWEEP_TOKEN": "t0k"})["Authorization"] == "Bearer t0k"


def test_release_id_is_checked_before_it_goes_into_a_path():
    assert imp.check_release("2026-11-18.0") == "2026-11-18.0"
    for bad in ["../x", "2026-11-18", "latest", "2026-11-18.0/*"]:
        try:
            imp.check_release(bad)
        except ValueError:
            continue
        raise AssertionError(f"{bad} passed")


def test_latest_release_from_the_catalog():
    cat = {"latest": "2026-11-18.0", "links": []}
    assert imp.latest_release(cat) == "2026-11-18.0"
    cat = {"links": [{"rel": "child", "title": "2026-10-21.0 Overture Release"},
                     {"rel": "child", "title": "2026-11-18.0 Overture Release", "latest": True}]}
    assert imp.latest_release(cat) == "2026-11-18.0"


def test_categories_file_lists_the_spec_categories_with_known_slugs():
    data = json.loads((HERE / "categories.json").read_text(encoding="utf-8"))
    cats = data["categories"]
    slugs = {"yoga", "hotclass", "reformer", "strength", "swim", "sauna", "spaday", "massage", "bowl", "brunch", "lunch", "juice"}
    assert {"yoga_studio", "pilates_studio", "gym", "swimming_pool", "spa", "cafe"} <= set(cats)
    for name, hints in cats.items():
        assert hints and set(hints) <= slugs, name


def _fails_plainly(argv, monkeypatch=None):
    import pytest

    with pytest.raises(SystemExit) as e:
        imp.main(argv, env={})
    assert e.value.code not in (0, None)
    assert isinstance(e.value.code, str)
    return e.value.code


def test_main_refuses_a_base_that_is_not_https(monkeypatch):
    # Nothing is read or posted: the base is checked before any network call.
    monkeypatch.setattr(imp, "get_json", lambda *a, **k: (_ for _ in ()).throw(AssertionError("no network")))
    for base in ["http://door.example.test/admin/sweep", "ftp://door.example.test", "door.example.test", "", "HTTP://x.test"]:
        msg = _fails_plainly(["--base", base, "--release", "2026-11-18.0"])
        assert "https" in msg


def test_main_accepts_an_upper_case_https_base(monkeypatch):
    seen = {}
    monkeypatch.setattr(imp, "query_records", lambda release, cats: [record()])
    monkeypatch.setattr(imp, "load_categories", lambda: CATEGORIES)

    def fake_post(base, rows, env, timeout=60):
        seen["base"] = base
        return len(rows)

    monkeypatch.setattr(imp, "post_batch", fake_post)
    assert imp.main(["--base", "HTTPS://door.example.test/admin/sweep/", "--release", "2026-11-18.0"], env={}) == 0
    assert seen["base"] == "https://door.example.test/admin/sweep"


def test_an_unreachable_catalogue_fails_with_a_plain_message(monkeypatch):
    import urllib.error

    def boom(*a, **k):
        raise urllib.error.URLError("no route to host")

    monkeypatch.setattr(imp.urllib.request, "urlopen", boom)
    msg = _fails_plainly(["--base", "https://door.example.test/admin/sweep"])
    assert "Couldn't reach" in msg and "Traceback" not in msg


def test_a_door_timeout_fails_with_a_plain_message(monkeypatch):
    def slow(*a, **k):
        raise TimeoutError("timed out")

    monkeypatch.setattr(imp.urllib.request, "urlopen", slow)
    import pytest

    with pytest.raises(SystemExit) as e:
        imp.post_batch("https://door.example.test/admin/sweep", [{"overtureId": "x"}], {})
    assert isinstance(e.value.code, str) and "Couldn't reach" in e.value.code


def test_a_door_url_error_fails_with_a_plain_message(monkeypatch):
    import urllib.error

    def refused(*a, **k):
        raise urllib.error.URLError(ConnectionRefusedError("refused"))

    monkeypatch.setattr(imp.urllib.request, "urlopen", refused)
    import pytest

    with pytest.raises(SystemExit) as e:
        imp.post_batch("https://door.example.test/admin/sweep", [{"overtureId": "x"}], {})
    assert isinstance(e.value.code, str) and "Couldn't reach" in e.value.code
