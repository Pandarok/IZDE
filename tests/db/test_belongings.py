"""Поле «При себе имел(а)» (миграция 006)."""

from __future__ import annotations

from conftest import case_values, insert_case
from test_quick_sightings import complete, full_answers, quick_values


def test_belongings_reach_the_public_poster(db):
    user, coord = db.make_user(), db.make_user("coordinator")
    db.as_user(user)
    case_id = insert_case(db, case_values(user, belongings="Чёрная сумка, телефон"))[0]

    db.as_anon()
    assert db.value("select count(*) from public.published_cases where case_id = %s", [case_id]) == 0

    db.as_user(coord)
    db.conn.execute(
        "update public.cases set verified = true, status = 'published' where id = %s", [case_id]
    )
    db.as_anon()
    assert db.value(
        "select belongings from public.published_cases where case_id = %s", [case_id]
    ) == "Чёрная сумка, телефон"


def test_belongings_are_optional_and_limited(db):
    user = db.make_user()
    db.as_user(user)
    case_id = insert_case(db, case_values(user))[0]
    assert db.value("select belongings from public.cases where id = %s", [case_id]) == ""
    with db.raises("cases_belongings_length"):
        insert_case(db, case_values(user, full_name="Другой учебный", belongings="х" * 1001))


def test_completing_a_quick_report_keeps_belongings(db):
    user = db.make_user()
    db.as_user(user)
    case_id = insert_case(db, quick_values(user))[0]
    complete(db, case_id, full_answers(user, belongings="Рюкзак с учебниками"))
    assert db.value("select belongings from public.cases where id = %s", [case_id]) == "Рюкзак с учебниками"
