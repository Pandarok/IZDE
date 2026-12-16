"""Проверка прав доступа и правил базы IZDE.

Каждый тест — один сценарий из жизни приложения: кто что видит и что может
изменить. Если тест падает, значит кто-то получил доступ, которого быть не должно,
или правило (например, публикация без проверки) можно обойти.
"""

from conftest import case_values, insert_case

SENSITIVE_COLUMNS = {
    "erpp_number", "investigator_name", "investigator_phone", "investigator_district",
    "health", "health_note", "legal_capacity", "disability_group",
    "missing_phones", "social_links", "applicant_id", "applicant_name", "applicant_phone",
}


# --- Посетитель без входа ---------------------------------------------------

def test_anon_sees_only_published_cases(db):
    db.as_anon()
    codes = [r[0] for r in db.all("select code from public.published_cases")]
    assert codes == ["IZ-0039"]


def test_anon_cannot_read_cases_profiles_or_events(db):
    db.as_anon()
    for table in ("cases", "profiles", "case_events", "clarification_requests"):
        with db.raises("permission denied"):
            db.all(f"select * from public.{table}")


def test_public_table_has_no_sensitive_columns(db):
    db.as_admin()
    columns = {r[0] for r in db.all(
        "select column_name from information_schema.columns "
        "where table_schema = 'public' and table_name = 'published_cases'")}
    assert columns, "таблица published_cases не найдена"
    assert not columns & SENSITIVE_COLUMNS


def test_anon_cannot_write_published_cases(db):
    db.as_anon()
    with db.raises("permission denied"):
        db.conn.execute("delete from public.published_cases")


def test_helper_functions_do_not_leak_cases(db):
    """Служебные функции нельзя вызвать напрямую, чтобы узнать о чужих заявках."""
    uid = db.make_user()
    db.as_anon()
    with db.raises("permission denied"):
        db.value("select public.photo_in_submitted_case('demo/a-portrait.svg')")
    db.as_user(uid)
    with db.raises("does not exist"):
        db.value("select public.find_possible_match('Учебный случай А', 1954)")
    with db.raises():
        db.value("select public.cases_detect_repeat()")


# --- Заявитель ----------------------------------------------------------------

def test_applicant_cannot_publish_or_verify_own_case(db):
    uid = db.make_user()
    db.as_user(uid)
    row = insert_case(db, case_values(
        uid, status="published", verified=True, is_demo=True, code="IZ-9999"))
    _, code, status, verified, applicant_id, _ = row
    assert status == "new"
    assert verified is False
    assert str(applicant_id) == uid
    assert code == "IZ-0042"  # нумерация продолжается после учебных данных


def test_applicant_cannot_file_case_for_someone_else(db):
    uid, other = db.make_user(), db.make_user()
    db.as_user(uid)
    row = insert_case(db, case_values(uid, applicant_id=other))
    assert str(row[4]) == uid


def test_case_requires_consents(db):
    uid = db.make_user()
    db.as_user(uid)
    for field in ("police_report_confirmed", "rules_accepted", "consent_publication"):
        with db.raises("подтвердить"):
            insert_case(db, case_values(uid, **{field: False}))


def test_case_requires_two_or_three_own_photos(db):
    uid, other = db.make_user(), db.make_user()
    db.as_user(uid)
    with db.raises("2–3 фотографии"):
        insert_case(db, case_values(uid, photo_paths=[f"{uid}/1.jpg"]))
    with db.raises("2–3 фотографии"):
        insert_case(db, case_values(uid, photo_paths=[f"{uid}/{i}.jpg" for i in range(4)]))
    with db.raises("вашего аккаунта"):
        insert_case(db, case_values(uid, photo_paths=[f"{uid}/1.jpg", f"{other}/2.jpg"]))


def test_dates_are_validated(db):
    uid = db.make_user()
    db.as_user(uid)
    with db.raises("будущем"):
        insert_case(db, case_values(uid, missing_date="2999-01-01"))
    with db.raises("будущем"):
        insert_case(db, case_values(uid, birth_year=2999))
    with db.raises("раньше года рождения"):
        insert_case(db, case_values(uid, birth_year=2000, missing_date="1999-05-01"))


def test_applicant_sees_only_own_cases(db):
    uid, other = db.make_user(), db.make_user()
    db.as_user(other)
    insert_case(db, case_values(other, full_name="Чужая заявка"))
    db.as_user(uid)
    insert_case(db, case_values(uid, full_name="Моя заявка"))
    names = [r[0] for r in db.all("select full_name from public.cases")]
    assert names == ["Моя заявка"]


def test_applicant_cannot_change_submitted_case(db):
    uid = db.make_user()
    db.as_user(uid)
    case_id = insert_case(db, case_values(uid))[0]
    db.conn.execute(
        "update public.cases set status = 'published', full_name = 'Другое' where id = %s",
        [case_id])
    assert db.one("select status, full_name from public.cases where id = %s",
                  [case_id]) == ("new", "Учебный случай Тест")


def test_applicant_cannot_delete_cases(db):
    uid = db.make_user()
    db.as_user(uid)
    case_id = insert_case(db, case_values(uid))[0]
    with db.raises("permission denied"):
        db.conn.execute("delete from public.cases where id = %s", [case_id])


def test_applicant_cannot_become_coordinator(db):
    uid = db.make_user()
    db.as_user(uid)
    with db.raises("permission denied"):
        db.conn.execute("update public.profiles set role = 'coordinator' where id = %s", [uid])
    db.conn.execute("update public.profiles set full_name = 'Айгуль' where id = %s", [uid])
    assert db.one("select role, full_name from public.profiles where id = %s",
                  [uid]) == ("applicant", "Айгуль")
    assert db.value("select public.is_coordinator()") is False


def test_applicant_sees_only_own_profile(db):
    uid = db.make_user()
    db.make_user()
    db.as_user(uid)
    assert [str(r[0]) for r in db.all("select id from public.profiles")] == [uid]


def test_applicant_sees_status_history_of_own_case_only(db):
    uid = db.make_user()
    db.as_user(uid)
    case_id = insert_case(db, case_values(uid))[0]
    events = db.all("select case_id, from_status, to_status from public.case_events")
    assert events == [(case_id, None, "new")]


def test_repeat_case_is_detected_for_applicant(db):
    uid = db.make_user()
    db.as_user(uid)
    earlier = insert_case(db, case_values(uid, full_name="Учебный случай А", birth_year=1954))[0]
    match = insert_case(db, case_values(
        uid, full_name="  учебный случай а ", birth_year=1954))[5]
    assert match == earlier


def test_clarification_request_only_for_own_or_published_case(db):
    uid = db.make_user()
    db.as_user(uid)
    own = insert_case(db, case_values(uid))[0]
    db.conn.execute(
        "insert into public.clarification_requests (case_id, message) values (%s, %s)",
        [own, "Исправить рост"])
    # статус заявки при этом не меняется (в прототипе заявитель мог снять публикацию)
    assert db.value("select status from public.cases where id = %s", [own]) == "new"

    published = db.case_id("IZ-0039")
    foreign = db.case_id("IZ-0041")
    db.as_user(uid)
    db.conn.execute(
        "insert into public.clarification_requests (case_id, message) values (%s, %s)",
        [published, "Предлагаю исправление"])
    assert db.value("select count(*) from public.clarification_requests where case_id = %s", [published]) == 1
    assert db.value("select count(*) from public.cases where id = %s", [published]) == 0
    with db.raises("row-level security"):
        db.conn.execute(
            "insert into public.clarification_requests (case_id, message) values (%s, %s)",
            [foreign, "Чужая"])
    with db.raises("row-level security"):
        db.conn.execute(
            "insert into public.clarification_requests (case_id, message, resolved_at) "
            "values (%s, %s, now())", [own, "Сразу закрыт"])


# --- Координатор --------------------------------------------------------------

def test_coordinator_sees_everything(db):
    coord, uid = db.make_user("coordinator"), db.make_user()
    db.as_user(uid)
    insert_case(db, case_values(uid))
    db.as_user(coord)
    assert db.value("select count(*) from public.cases") == 6
    assert db.value("select count(*) from public.profiles") >= 2


def test_publishing_requires_verification(db):
    coord = db.make_user("coordinator")
    case_id = db.case_id("IZ-0041")
    db.as_user(coord)
    with db.raises("Публикация невозможна"):
        db.conn.execute("update public.cases set status = 'published' where id = %s", [case_id])

    db.conn.execute("update public.cases set verified = true where id = %s", [case_id])
    db.conn.execute("update public.cases set status = 'published' where id = %s", [case_id])
    assert db.one("select verified_by, published_at is not null from public.cases "
                  "where id = %s", [case_id]) == (__import__("uuid").UUID(coord), True)

    db.as_anon()
    codes = {r[0] for r in db.all("select code from public.published_cases")}
    assert codes == {"IZ-0039", "IZ-0041"}


def test_editing_published_case_sends_it_back_to_review(db):
    coord = db.make_user("coordinator")
    case_id = db.case_id("IZ-0039")
    db.as_user(coord)
    db.conn.execute("update public.cases set clothes = 'Синее пальто' where id = %s", [case_id])
    assert db.one("select status, verified from public.cases where id = %s",
                  [case_id]) == ("in_review", False)
    db.as_anon()
    assert db.all("select code from public.published_cases") == []


def test_unverifying_published_case_unpublishes_it(db):
    coord = db.make_user("coordinator")
    case_id = db.case_id("IZ-0039")
    db.as_user(coord)
    db.conn.execute("update public.cases set verified = false where id = %s", [case_id])
    assert db.value("select status from public.cases where id = %s", [case_id]) == "in_review"


def test_closing_case_removes_it_from_public_list(db):
    coord = db.make_user("coordinator")
    case_id = db.case_id("IZ-0039")
    db.as_user(coord)
    db.conn.execute("update public.cases set status = 'closed' where id = %s", [case_id])
    db.as_anon()
    assert db.all("select code from public.published_cases") == []


def test_coordinator_cannot_change_case_number_or_owner(db):
    coord, uid = db.make_user("coordinator"), db.make_user()
    case_id = db.case_id("IZ-0041")
    db.as_user(coord)
    with db.raises("не меняются"):
        db.conn.execute("update public.cases set code = 'IZ-0001' where id = %s", [case_id])
    with db.raises("не меняются"):
        db.conn.execute("update public.cases set applicant_id = %s where id = %s",
                        [uid, case_id])


def test_status_changes_are_logged(db):
    coord = db.make_user("coordinator")
    case_id = db.case_id("IZ-0040")
    db.as_user(coord)
    db.conn.execute("update public.cases set status = 'needs_info' where id = %s", [case_id])
    rows = db.all("select from_status, to_status, actor_id::text from public.case_events "
                  "where case_id = %s order by id", [case_id])
    assert rows[-1] == ("in_review", "needs_info", coord)


# --- Фото (Storage) -----------------------------------------------------------

def upload(db, bucket, name):
    db.conn.execute("insert into storage.objects (bucket_id, name) values (%s, %s)",
                    [bucket, name])


def visible(db, bucket, name):
    return db.value("select count(*) from storage.objects where bucket_id = %s and name = %s",
                    [bucket, name]) == 1


def test_applicant_uploads_only_into_own_folder(db):
    uid, other = db.make_user(), db.make_user()
    db.as_user(uid)
    upload(db, "case-photos", f"{uid}/1.jpg")
    with db.raises("row-level security"):
        upload(db, "case-photos", f"{other}/1.jpg")
    with db.raises("row-level security"):
        upload(db, "posters", "IZ-0042.png")


def test_private_photos_are_hidden_until_published(db):
    uid, stranger, coord = db.make_user(), db.make_user(), db.make_user("coordinator")
    db.as_user(uid)
    upload(db, "case-photos", f"{uid}/1.jpg")
    upload(db, "case-photos", f"{uid}/2.jpg")
    case_id = insert_case(db, case_values(uid))[0]

    for who in (stranger, None):
        db.as_user(who) if who else db.as_anon()
        assert not visible(db, "case-photos", f"{uid}/1.jpg")

    db.as_user(coord)
    assert visible(db, "case-photos", f"{uid}/1.jpg")
    db.conn.execute("update public.cases set verified = true where id = %s", [case_id])
    db.conn.execute("update public.cases set status = 'published' where id = %s", [case_id])

    db.as_anon()
    assert visible(db, "case-photos", f"{uid}/1.jpg")


def test_applicant_cannot_delete_photos_of_submitted_case(db):
    uid = db.make_user()
    db.as_user(uid)
    for name in ("1.jpg", "2.jpg", "spare.jpg"):
        upload(db, "case-photos", f"{uid}/{name}")
    insert_case(db, case_values(uid))
    db.conn.execute("delete from storage.objects where bucket_id = 'case-photos'")
    left = sorted(r[0] for r in db.all("select name from storage.objects"))
    assert left == [f"{uid}/1.jpg", f"{uid}/2.jpg"]


def test_only_coordinators_upload_posters(db):
    coord = db.make_user("coordinator")
    db.as_user(coord)
    upload(db, "posters", "IZ-0039.png")
    assert visible(db, "posters", "IZ-0039.png")


def test_only_active_poster_is_visible_to_visitors(db):
    assert db.value("select public from storage.buckets where id = 'posters'") is False
    coord = db.make_user("coordinator")
    case_id = db.case_id("IZ-0041")
    poster = "IZ-0041/00000000-0000-0000-0000-000000000001.png"
    draft = "IZ-0041/00000000-0000-0000-0000-000000000002.png"
    db.as_user(coord)
    upload(db, "posters", poster)
    upload(db, "posters", draft)

    db.as_anon()
    assert not visible(db, "posters", poster)

    db.as_user(coord)
    db.conn.execute(
        "update public.cases set status = 'published', verified = true, poster_path = %s where id = %s",
        [poster, case_id],
    )
    stranger = db.make_user()
    for visitor in (None, stranger):
        db.as_user(visitor) if visitor else db.as_anon()
        assert visible(db, "posters", poster)
        assert not visible(db, "posters", draft)

    db.as_user(coord)
    db.conn.execute("update public.cases set status = 'closed' where id = %s", [case_id])
    assert db.value("select poster_path from public.cases where id = %s", [case_id]) is None
    db.as_anon()
    assert not visible(db, "posters", poster)
