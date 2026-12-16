"""Запрос уточнения и причина завершения поиска (миграция 008)."""

from __future__ import annotations

from conftest import case_values, insert_case


def test_coordinator_asks_applicant_to_clarify(db):
    user, coord, stranger = db.make_user(), db.make_user("coordinator"), db.make_user()
    db.as_user(user)
    case_id = insert_case(db, case_values(user))[0]

    db.as_user(coord)
    db.conn.execute(
        "update public.cases set status = 'needs_info', info_request = %s where id = %s",
        ["Последнее место / время; Актуальная фотография. Уточните адрес.", case_id],
    )
    db.as_user(user)
    assert "Актуальная фотография" in db.value("select info_request from public.cases where id = %s", [case_id])
    # Заявитель сам поменять запрос (и вообще заявку) не может.
    db.conn.execute("update public.cases set info_request = '' where id = %s", [case_id])
    db.as_admin()
    assert db.value("select info_request from public.cases where id = %s", [case_id]) != ""
    db.as_user(stranger)
    assert db.value("select count(*) from public.cases where id = %s", [case_id]) == 0


def test_close_reason_is_checked_and_stays_private(db):
    user, coord = db.make_user(), db.make_user("coordinator")
    db.as_user(user)
    case_id = insert_case(db, case_values(user))[0]
    db.as_user(coord)
    db.conn.execute("update public.cases set verified = true, status = 'published' where id = %s", [case_id])
    with db.raises("cases_close_reason"):
        db.conn.execute("update public.cases set status = 'closed', close_reason = 'lost' where id = %s", [case_id])
    db.conn.execute(
        "update public.cases set status = 'closed', close_reason = 'found', close_note = 'Найден у родственников' where id = %s",
        [case_id],
    )
    db.as_anon()
    assert db.value("select count(*) from public.published_cases where case_id = %s", [case_id]) == 0
    with db.raises("permission denied"):
        db.value("select close_note from public.cases where id = %s", [case_id])
