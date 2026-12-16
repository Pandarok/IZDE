"""Быстрая заявка, дополнение анкеты, район и «Я видел(а)» (миграция 005)."""

from __future__ import annotations

from conftest import case_values, insert_case


def quick_values(user_id: str, **overrides) -> dict:
    """Поля быстрой заявки, как их отправит приложение: остальное пусто."""
    values = case_values(
        user_id,
        kind="quick",
        erpp_number="",
        investigator_name="",
        investigator_phone="",
        investigator_district="",
        gender="",
        clothes="",
        applicant_name="",
        photo_paths=[],
        consent_publication=False,
        district="Октябрьский",
    )
    values.update(overrides)
    return values


def full_answers(user_id: str, **overrides) -> dict:
    """Ответы подробной анкеты для complete_case (как JSON из приложения)."""
    values = {
        k: v
        for k, v in case_values(user_id).items()
        if k not in ("police_report_confirmed", "rules_accepted")
    }
    values["birth_year"] = str(values["birth_year"])
    values["district"] = "Октябрьский"
    values.update(overrides)
    return values


def complete(db, case_id: str, answers: dict):
    from psycopg.types.json import Jsonb

    db.conn.execute("select public.complete_case(%s, %s)", [case_id, Jsonb(answers)])


# --- Быстрая заявка -----------------------------------------------------------


def test_quick_case_needs_only_the_basics(db):
    user = db.make_user()
    db.as_user(user)
    row = insert_case(db, quick_values(user))
    assert row[2] == "new"
    assert db.value("select kind from public.cases where id = %s", [row[0]]) == "quick"


def test_quick_case_still_checks_police_rules_and_contacts(db):
    user, other = db.make_user(), db.make_user()
    db.as_user(user)
    with db.raises("заявление в милицию и правила"):
        insert_case(db, quick_values(user, police_report_confirmed=False))
    with db.raises("кого ищем"):
        insert_case(db, quick_values(user, place="  "))
    with db.raises("кого ищем"):
        insert_case(db, quick_values(user, applicant_phone=""))
    with db.raises("Не больше 3"):
        insert_case(db, quick_values(user, photo_paths=[f"{user}/{i}.jpg" for i in range(4)]))
    with db.raises("из вашего аккаунта"):
        insert_case(db, quick_values(user, photo_paths=[f"{other}/1.jpg"]))
    with db.raises("cases_district"):
        insert_case(db, quick_values(user, district="Нарын"))


def test_full_case_rules_are_unchanged(db):
    user = db.make_user()
    db.as_user(user)
    with db.raises("2–3 фотографии"):
        insert_case(db, case_values(user, photo_paths=[f"{user}/1.jpg"]))
    with db.raises("согласие на публикацию"):
        insert_case(db, case_values(user, consent_publication=False))


def test_quick_case_cannot_be_published(db):
    user, coord = db.make_user(), db.make_user("coordinator")
    db.as_user(user)
    case_id = insert_case(db, quick_values(user, photo_paths=[f"{user}/1.jpg", f"{user}/2.jpg"]))[0]
    db.as_user(coord)
    with db.raises("быстрая заявка"):
        db.conn.execute(
            "update public.cases set verified = true, status = 'published' where id = %s",
            [case_id],
        )


# --- Дополнение анкеты ---------------------------------------------------------


def test_owner_completes_quick_case_and_it_can_be_published(db):
    user, coord = db.make_user(), db.make_user("coordinator")
    db.as_user(user)
    case_id = insert_case(db, quick_values(user))[0]
    complete(db, case_id, full_answers(user))

    kind, photos, consent, district = db.one(
        "select kind, photo_paths, consent_publication, district from public.cases where id = %s",
        [case_id],
    )
    assert (kind, consent, district) == ("full", True, "Октябрьский")
    assert photos == [f"{user}/1.jpg", f"{user}/2.jpg"]

    db.as_user(coord)
    db.conn.execute(
        "update public.cases set verified = true, status = 'published' where id = %s", [case_id]
    )
    db.as_anon()
    assert db.value(
        "select district from public.published_cases where case_id = %s", [case_id]
    ) == "Октябрьский"


def test_only_owner_completes_once(db):
    user, stranger, coord = db.make_user(), db.make_user(), db.make_user("coordinator")
    db.as_user(user)
    case_id = insert_case(db, quick_values(user))[0]

    for someone in (stranger, coord):
        db.as_user(someone)
        with db.raises("Заявка не найдена"):
            complete(db, case_id, full_answers(someone))
    db.as_anon()
    with db.raises("permission denied"):
        complete(db, case_id, full_answers(user))

    db.as_user(user)
    complete(db, case_id, full_answers(user))
    with db.raises("уже заполнена"):
        complete(db, case_id, full_answers(user))

    full_id = insert_case(db, case_values(user, full_name="Другой учебный случай"))[0]
    with db.raises("уже заполнена"):
        complete(db, full_id, full_answers(user))


def test_completion_checks_the_answers(db):
    user, other = db.make_user(), db.make_user()
    db.as_user(user)
    case_id = insert_case(db, quick_values(user))[0]
    with db.raises("2–3 фотографии"):
        complete(db, case_id, full_answers(user, photo_paths=[f"{user}/1.jpg"]))
    with db.raises("из вашего аккаунта"):
        complete(db, case_id, full_answers(user, photo_paths=[f"{other}/1.jpg", f"{other}/2.jpg"]))
    with db.raises("согласие"):
        complete(db, case_id, full_answers(user, consent_publication=False))
    with db.raises("обязательные поля"):
        complete(db, case_id, full_answers(user, erpp_number=" "))
    with db.raises("в будущем"):
        complete(db, case_id, full_answers(user, missing_date="2999-01-01"))
    assert db.value("select kind from public.cases where id = %s", [case_id]) == "quick"


def test_completion_after_clarification_goes_back_to_review(db):
    user, coord = db.make_user(), db.make_user("coordinator")
    db.as_user(user)
    case_id = insert_case(db, quick_values(user))[0]
    db.as_user(coord)
    db.conn.execute("update public.cases set status = 'needs_info' where id = %s", [case_id])
    db.as_user(user)
    complete(db, case_id, full_answers(user))
    assert db.value("select status from public.cases where id = %s", [case_id]) == "in_review"

    db.as_user(coord)
    db.conn.execute("update public.cases set status = 'closed' where id = %s", [case_id])
    db.as_user(user)
    other_id = insert_case(db, quick_values(user, full_name="Ещё один учебный"))[0]
    db.as_user(coord)
    db.conn.execute("update public.cases set status = 'rejected' where id = %s", [other_id])
    db.as_user(user)
    with db.raises("нельзя дополнить"):
        complete(db, other_id, full_answers(user))


def test_repeat_case_is_found_when_quick_case_is_completed(db):
    user = db.make_user()
    db.as_user(user)
    earlier = insert_case(db, quick_values(user, full_name="Учебный случай А", birth_year=1954))[0]
    case_id = insert_case(db, quick_values(user, full_name="Пока неизвестно", birth_year=1980))[0]
    complete(db, case_id, full_answers(user, full_name="Учебный случай А", birth_year="1954"))
    assert db.value("select possible_match from public.cases where id = %s", [case_id]) == earlier


# --- «Я видел(а)» -------------------------------------------------------------


def report(db, case_id: str, **overrides):
    values = {
        "case_id": case_id,
        "seen_date": "2026-12-14",
        "seen_time": "17:20",
        "place": "Учебный адрес, остановка",
        "note": "Был в тёмной куртке",
        "contact_phone": "+996 000 000 000",
    }
    values.update(overrides)
    cols = ", ".join(values)
    marks = ", ".join(["%s"] * len(values))
    return db.value(
        f"insert into public.sightings ({cols}) values ({marks}) returning id", list(values.values())
    )


def test_sighting_reaches_coordinator_only(db):
    reporter, stranger, coord = db.make_user(), db.make_user(), db.make_user("coordinator")
    published = db.case_id("IZ-0039")

    db.as_user(reporter)
    sid = report(db, published)
    assert db.value("select count(*) from public.sightings") == 1

    db.as_user(stranger)
    assert db.value("select count(*) from public.sightings") == 0

    db.as_anon()
    with db.raises("permission denied"):
        db.value("select count(*) from public.sightings")
    with db.raises("permission denied"):
        report(db, published)

    db.as_user(coord)
    assert db.value("select place from public.sightings where id = %s", [sid]) == "Учебный адрес, остановка"
    db.conn.execute("update public.sightings set handled_at = now() where id = %s", [sid])
    assert str(db.value("select handled_by from public.sightings where id = %s", [sid])) == coord


def test_sighting_rules(db):
    reporter = db.make_user()
    published, unpublished = db.case_id("IZ-0039"), db.case_id("IZ-0040")
    db.as_user(reporter)
    with db.raises("row-level security"):
        report(db, unpublished)
    with db.raises("row-level security"):
        report(db, published, seen_date="2999-01-01")
    with db.raises("sightings_contact_phone_check"):
        report(db, published, contact_phone="позвоните мне")
    with db.raises("permission denied"):
        report(db, published, handled_at="2026-12-14 18:00+06")

    sid = report(db, published)
    # Политика UPDATE только для координатора: у автора запрос не меняет ни одной строки.
    db.conn.execute("update public.sightings set handled_at = now() where id = %s", [sid])
    assert db.value("select handled_at from public.sightings where id = %s", [sid]) is None
