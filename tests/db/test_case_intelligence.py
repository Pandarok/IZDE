import pytest
from conftest import case_values, insert_case

DISTRICT = "Ленинский"
NAME = "Александрова Наталья Викторовна"
VARIANT = "Наталия   Викторовна Александрова"


def test_duplicate_visibility_and_fuzzy_matching(db):
    coordinator = db.make_user("coordinator")
    owner = db.make_user()
    reporter = db.make_user()
    db.as_user(owner)
    older = insert_case(db, case_values(owner, full_name=NAME))[0]
    db.as_user(reporter)
    newer = insert_case(db, case_values(reporter, full_name=VARIANT))
    assert newer[5] is None
    assert db.one("select * from public.case_match(%s)", [newer[0]]) is None
    assert db.all("select public.coordinator_repeat_cases(array[%s]::uuid[])", [newer[0]]) == []

    db.as_user(coordinator)
    assert db.value("select id from public.case_match(%s)", [newer[0]]) == older
    assert db.value("select public.coordinator_repeat_cases(array[%s]::uuid[])", [newer[0]]) == newer[0]

    db.conn.execute("update public.cases set status = 'published', verified = true where id = %s", [older])
    db.as_user(reporter)
    assert db.one("select id, can_reopen from public.case_match(%s)", [newer[0]]) == (older, False)
    with db.raises("нельзя возобновить"):
        db.value("select public.request_case_reopen(%s, %s)", [newer[0], older])
    with db.raises("permission denied"):
        db.value("select public.normalized_case_name(%s)", [NAME])

    db.as_anon()
    with db.raises("permission denied"):
        db.value("select id from public.case_match(%s)", [newer[0]])


def test_only_coordinator_can_reopen_an_older_case_after_request(db):
    coordinator = db.make_user("coordinator")
    reporter = db.make_user()
    stranger = db.make_user()
    db.as_user(reporter)
    older = insert_case(db, case_values(reporter, full_name=NAME))[0]
    db.as_user(coordinator)
    db.conn.execute(
        "update public.cases set status = 'closed', verified = true, poster_path = 'old.png' where id = %s",
        [older],
    )
    db.as_user(reporter)
    newer = insert_case(db, case_values(
        reporter, full_name=VARIANT, missing_date="2026-12-02", place="Парк", district=DISTRICT,
    ))[0]
    assert db.one("select id, can_reopen from public.case_match(%s)", [newer]) == (older, True)
    for _ in range(2):
        db.value("select public.request_case_reopen(%s, %s)", [newer, older])
    assert db.value("select state from public.case_reopen_requests") == "pending"
    with db.raises("permission denied"):
        db.conn.execute("update public.case_reopen_requests set state = 'approved'")
    with db.raises("доступно координатору"):
        db.value("select public.review_case_reopen(%s, true)", [newer])
    db.as_user(stranger)
    assert db.all("select * from public.case_reopen_requests") == []

    db.as_user(coordinator)
    assert db.value("select status from public.cases where id = %s", [older]) == "closed"
    db.value("select public.review_case_reopen(%s, true)", [newer])
    assert db.one(
        "select status, verified, consent_publication, poster_path, place, district from public.cases where id = %s",
        [older],
    ) == ("in_review", False, False, None, "Парк", DISTRICT)
    assert db.value("select status from public.cases where id = %s", [newer]) == "new"
    assert db.one(
        "select from_status, to_status from public.case_events where case_id = %s order by id desc limit 1", [older],
    ) == ("closed", "in_review")
    with db.raises("уже обработан"):
        db.value("select public.review_case_reopen(%s, true)", [newer])

    db.as_user(reporter)
    assert db.value("select state from public.case_reopen_requests") == "approved"


def test_request_dismissal_leaves_earlier_report_closed(db):
    coordinator = db.make_user("coordinator")
    reporter = db.make_user()
    db.as_user(reporter)
    older = insert_case(db, case_values(reporter, full_name=NAME))[0]
    newer = insert_case(db, case_values(reporter, full_name=NAME, missing_date="2026-12-02"))[0]
    db.as_user(coordinator)
    db.conn.execute("update public.cases set status = 'closed' where id = %s", [older])
    db.as_user(reporter)
    db.value("select public.request_case_reopen(%s, %s)", [newer, older])
    db.as_user(coordinator)
    db.value("select public.review_case_reopen(%s, false)", [newer])
    assert db.value("select status from public.cases where id = %s", [older]) == "closed"
    assert db.value("select state from public.case_reopen_requests") == "dismissed"


def test_search_estimate_and_statistics_use_confirmed_recoveries(db):
    coordinator = db.make_user("coordinator")
    reporter = db.make_user()
    db.as_user(reporter)
    current = insert_case(db, case_values(reporter, district=DISTRICT))[0]
    records = [
        insert_case(db, case_values(reporter, district=district, missing_date="2025-01-01", birth_year=year))[0]
        for district, year in [(DISTRICT, 1980)] * 5 + [("Октябрьский", 1980), (DISTRICT, 1950)]
    ]
    recovery = """select public.record_case_recovery(
        %s, '2025-01-01', '2025-01-03', 42.87, 74.60, 42.88, 74.60, %s)"""
    with db.raises("доступно координатору"):
        db.value(recovery, [records[0], "Парк"])
    assert db.all("select * from public.case_search_suggestion(%s)", [current]) == []
    assert db.all("select * from public.case_search_evidence(%s)", [current]) == []
    assert db.value("select public.coordinator_case_statistics(false)") is None
    db.as_user(coordinator)
    with db.raises("должен быть завершён"):
        db.value(recovery, [records[0], "Парк"])
    for n, report in enumerate(records):
        db.conn.execute("update public.cases set status = 'closed' where id = %s", [report])
        db.value(recovery, [report, "Парк" if n < 3 else f"Остановка {n}"])
        if n == 3:
            assert db.one("select * from public.case_search_suggestion(%s)", [current]) == (4, None, None)

    assert db.one("select * from public.case_search_suggestion(%s)", [current]) == (5, 2, ["Парк"])
    assert db.one("select * from public.case_search_evidence(%s)", [current]) == (5, 2, ["Парк"], [3])
    statistics = db.value("select public.coordinator_case_statistics(false)")
    assert statistics["total"] == 8
    assert statistics["statuses"] == {"new": 1, "closed": 7}
    assert statistics["recoveries"] == 7
    assert statistics["median_days"] == 2
    assert len(statistics["months"]) == 6
    assert sum(row["total"] for row in statistics["months"]) == 8
    assert statistics["districts"][0] == {"district": DISTRICT, "total": 7}
    db.as_user(reporter)
    assert db.all("select * from public.case_recoveries") == []


def test_gemini_duplicate_signals_follow_existing_match_visibility(db):
    coordinator = db.make_user("coordinator")
    owner = db.make_user()
    applicant = db.make_user()
    db.as_user(owner)
    older = insert_case(db, case_values(owner, full_name=NAME, district=DISTRICT))[0]
    db.as_user(applicant)
    source = insert_case(db, case_values(applicant, full_name=VARIANT, district=DISTRICT))[0]
    signal_sql = "select public.case_gemini_duplicate_signals(%s, %s)"
    assert db.value(signal_sql, [source, older]) is None
    db.as_user(coordinator)
    signals = db.value(signal_sql, [source, older])
    assert set(signals) == {
        "name_similarity", "birth_year_difference", "approximate_birth_year",
        "same_disappearance_day", "same_last_seen_district",
    }
    assert 0.72 <= signals["name_similarity"] <= 1
    assert signals["birth_year_difference"] == 0
    assert signals["same_last_seen_district"] is True
    assert db.value(signal_sql, [source, source]) is None
    db.conn.execute("update public.cases set status = 'published', verified = true where id = %s", [older])
    db.as_user(applicant)
    assert db.value(signal_sql, [source, older]) == signals
    db.as_anon()
    with db.raises("permission denied"):
        db.value(signal_sql, [source, older])


def test_gemini_quota_is_limited_per_account(db):
    applicant = db.make_user()
    other = db.make_user()
    quota_sql = "select public.consume_case_gemini_quota()"
    db.as_user(applicant)
    assert all(db.value(quota_sql) is True for _ in range(20))
    assert db.value(quota_sql) is False
    with db.raises("permission denied"):
        db.value("select calls from public.case_gemini_quota")
    db.as_user(other)
    assert db.value(quota_sql) is True
    db.as_admin()
    db.conn.execute(
        "update public.case_gemini_quota set window_start = window_start - interval '1 hour' where user_id = %s",
        [applicant],
    )
    db.as_user(applicant)
    assert db.value(quota_sql) is True


@pytest.mark.parametrize("first,second", [
    ("Асанов Айбек", "Asanov Aibek"),
    ("Өмүрбеков Үсөн", "Омурбеков Усон"),
    ("Жылдыз Токтогулова", "Zhyldyz Toktogulova"),
])
def test_name_variants_normalize_equally(db, first, second):
    sql = "select public.normalized_case_name(%s) = public.normalized_case_name(%s)"
    assert db.value(sql, [first, second]) is True
