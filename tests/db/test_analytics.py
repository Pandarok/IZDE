"""Coordinator-only analytics runs under both grant configurations."""
from conftest import case_values, insert_case

REPORT = "select public.coordinator_analytics()"


def test_analytics_private(db):
    user = db.make_user()
    db.as_anon()
    with db.raises("permission denied"):
        db.value(REPORT)
    db.as_user(user)
    with db.raises("Coordinator access required"):
        db.value(REPORT)


def test_analytics_aggregates(db):
    user, coord = db.make_user(), db.make_user("coordinator")
    db.as_user(coord)
    before = db.value(REPORT)
    assert set(before) == {"today", "receivedToday", "pending", "waiting", "active", "historyDays", "days"}
    assert len(before["days"]) == 730
    db.as_user(user)
    insert_case(db, case_values(user))
    db.as_user(coord)
    after = db.value(REPORT)
    assert after["receivedToday"] == before["receivedToday"] + 1
    assert after["pending"] == before["pending"] + 1
    assert after["days"] == before["days"]


def test_only_latest_closure_and_no_demo_cases(db):
    user, coord = db.make_user(), db.make_user("coordinator")
    db.as_user(coord)
    before = db.value(REPORT)
    db.as_admin()
    today = db.value("select (now() at time zone 'Asia/Bishkek')::date")
    start = db.value("select (%s::date - 3)::timestamp at time zone 'Asia/Bishkek'", [today])
    for demo in (True, False):
        case_id = insert_case(db, case_values(user, applicant_id=user, created_at=start, is_demo=demo))[0]
        db.conn.execute("update public.cases set status='closed', close_reason='found' where id=%s", [case_id])
        db.conn.execute(
            "update public.case_events set created_at=%s::timestamptz + interval '48 hours' "
            "where case_id=%s and to_status='closed'", [start, case_id])
        db.conn.execute(
            "insert into public.case_events(case_id,to_status,created_at) "
            "values (%s,'closed',%s::timestamptz + interval '24 hours')", [case_id, start])
    db.as_user(coord)
    after = db.value(REPORT)
    assert after["days"][-3][0] == before["days"][-3][0] + 1
    assert after["days"][-2] == before["days"][-2]
    assert after["days"][-1][1:] == [before["days"][-1][1]+1, before["days"][-1][2]+1, before["days"][-1][3]+48]
