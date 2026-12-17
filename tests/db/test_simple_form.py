"""Анкета без регистрации: новые поля и анонимный заявитель (миграция 009)."""

from __future__ import annotations

from conftest import case_values, insert_case


def test_new_fields_are_saved_and_stay_private(db):
    user, coord = db.make_user(), db.make_user("coordinator")
    db.as_user(user)
    values = case_values(user)
    values.update(
        missing_address="ул. Учебная, 1",
        peculiarities="Хромает на левую ногу",
        extra_info="Последние дни был грустный",
        health_flags=["medical", "disoriented"],
    )
    case_id = insert_case(db, values)[0]
    row = db.conn.execute(
        "select peculiarities, health_flags from public.cases where id = %s", [case_id]
    ).fetchone()
    assert row == ("Хромает на левую ногу", ["medical", "disoriented"])

    db.as_user(coord)
    db.conn.execute("update public.cases set verified = true, status = 'published' where id = %s", [case_id])
    db.as_anon()
    cols = {r[0] for r in db.conn.execute(
        "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'published_cases'"
    ).fetchall()}
    assert not cols & {"missing_address", "peculiarities", "extra_info"}


def test_health_flags_are_checked(db):
    user = db.make_user()
    db.as_user(user)
    values = case_values(user)
    values["health_flags"] = ["mental", "unknown"]
    with db.raises("cases_health_flags"):
        insert_case(db, values)
