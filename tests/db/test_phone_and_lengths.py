"""Формат телефона в профиле и длина имён (миграция 007)."""

from __future__ import annotations

from conftest import case_values, insert_case


def test_profile_phone_must_be_kyrgyz_format(db):
    user = db.make_user()
    db.as_user(user)
    for bad in ["0555123456", "+996 555 123 45", "+996 555 123 4567", "1" * 40, "+7 555 123 456"]:
        with db.raises("profiles_phone_format"):
            db.conn.execute("update public.profiles set phone = %s where id = %s", [bad, user])
    db.conn.execute("update public.profiles set phone = %s where id = %s", ["+996 555 123 456", user])
    db.conn.execute("update public.profiles set phone = null where id = %s", [user])
    assert db.value("select phone from public.profiles where id = %s", [user]) is None


def test_name_lengths_are_limited(db):
    user = db.make_user()
    db.as_user(user)
    with db.raises("profiles_full_name_length"):
        db.conn.execute("update public.profiles set full_name = %s where id = %s", ["Я" * 101, user])
    db.conn.execute("update public.profiles set full_name = %s where id = %s", ["Я" * 100, user])
    with db.raises("cases_full_name_length"):
        insert_case(db, case_values(user, full_name="Ы" * 151))
    insert_case(db, case_values(user, full_name="Ы" * 150))
