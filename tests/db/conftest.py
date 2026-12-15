"""Общие настройки тестов базы данных.

Тесты поднимают чистую базу на обычном PostgreSQL (15+), применяют заглушку
Supabase (supabase_stub.sql), все миграции из supabase/migrations и seed.sql.
Каждый тест работает в своей транзакции, которая в конце откатывается.

Адрес сервера берётся из DATABASE_URL (нужен суперпользователь), например:
    DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres
"""

from __future__ import annotations

import json
import os
import uuid
from contextlib import contextmanager
from pathlib import Path

import psycopg
import pytest
from psycopg import sql

ROOT = Path(__file__).resolve().parents[2]
STUB = Path(__file__).with_name("supabase_stub.sql")
AUTO_EXPOSE = Path(__file__).with_name("supabase_stub_auto_expose.sql")
MIGRATIONS = sorted((ROOT / "supabase" / "migrations").glob("*.sql"))
SEED = ROOT / "supabase" / "seed.sql"

ADMIN_URL = os.environ.get(
    "DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/postgres"
)


@pytest.fixture(scope="session", params=["explicit-grants", "auto-expose"])
def database_url(request):
    """Создаёт временную базу на время тестов и удаляет её в конце.

    Все тесты идут дважды: в режиме новых проектов Supabase (права только явные)
    и старых (права на новые таблицы выдаются автоматически, защищает только RLS).
    """
    name = f"izde_test_{uuid.uuid4().hex[:8]}"
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(sql.SQL("create database {}").format(sql.Identifier(name)))
    url = psycopg.conninfo.make_conninfo(ADMIN_URL, dbname=name)
    try:
        with psycopg.connect(url, autocommit=True) as conn:
            setup = [STUB, AUTO_EXPOSE] if request.param == "auto-expose" else [STUB]
            for path in [*setup, *MIGRATIONS, SEED]:
                conn.execute(path.read_text(encoding="utf-8"))
        yield url
    finally:
        with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
            admin.execute(
                sql.SQL("drop database if exists {} with (force)").format(
                    sql.Identifier(name)
                )
            )


class Db:
    """Подключение внутри одной транзакции с переключением «от чьего имени»."""

    def __init__(self, conn: psycopg.Connection):
        self.conn = conn

    # --- кто выполняет запросы ---------------------------------------------

    def as_admin(self):
        self.conn.execute("reset role")
        self.conn.execute("select set_config('request.jwt.claims', '', true)")

    def as_anon(self):
        self._as("anon", {"role": "anon"})

    def as_user(self, user_id: str):
        self._as("authenticated", {"sub": str(user_id), "role": "authenticated"})

    def _as(self, role: str, claims: dict):
        self.conn.execute("reset role")
        self.conn.execute(
            "select set_config('request.jwt.claims', %s, true)", [json.dumps(claims)]
        )
        self.conn.execute(sql.SQL("set local role {}").format(sql.Identifier(role)))

    # --- запросы -----------------------------------------------------------

    def one(self, query, params=None):
        return self.conn.execute(query, params).fetchone()

    def all(self, query, params=None):
        return self.conn.execute(query, params).fetchall()

    def value(self, query, params=None):
        row = self.one(query, params)
        return None if row is None else row[0]

    @contextmanager
    def raises(self, match: str | None = None):
        """Ожидаем ошибку; откатываемся к точке сохранения и продолжаем тест."""
        with pytest.raises(psycopg.Error) as info:
            with self.conn.transaction():
                yield
        if match is not None:
            assert match in str(info.value), str(info.value)

    # --- подготовка данных (от имени администратора) -----------------------

    def make_user(self, role: str = "applicant") -> str:
        self.as_admin()
        uid = self.value(
            "insert into auth.users (email) values (%s) returning id",
            [f"{uuid.uuid4().hex[:10]}@example.test"],
        )
        if role != "applicant":
            self.conn.execute(
                "update public.profiles set role = %s where id = %s", [role, uid]
            )
        return str(uid)

    def case_id(self, code: str) -> str:
        self.as_admin()
        return str(self.value("select id from public.cases where code = %s", [code]))


def case_values(user_id: str, **overrides) -> dict:
    """Поля заявки, как их отправит форма из 7 шагов."""
    values = {
        "erpp_number": "DEMO-0100",
        "investigator_name": "Учебный следователь",
        "investigator_phone": "+996 000 000 000",
        "investigator_district": "Ленинский",
        "full_name": "Учебный случай Тест",
        "birth_year": 1980,
        "gender": "Не указано",
        "missing_date": "2026-12-01",
        "missing_time": "10:30",
        "place": "Учебный адрес, Бишкек",
        "destination": "Неизвестно",
        "height": "170",
        "weight": "70",
        "build": "Среднее",
        "marks": "Нет сведений",
        "clothes": "Куртка",
        "health": "Нет",
        "health_note": "Нет",
        "legal_capacity": "Нет",
        "disability_group": "Нет",
        "photo_paths": [f"{user_id}/1.jpg", f"{user_id}/2.jpg"],
        "applicant_name": "Учебный заявитель",
        "applicant_phone": "+996 000 000 000",
        "police_report_confirmed": True,
        "rules_accepted": True,
        "consent_publication": True,
    }
    values.update(overrides)
    return values


def insert_case(db: Db, values: dict):
    """INSERT ... RETURNING как это делает supabase-js (.insert().select())."""
    cols = list(values)
    query = sql.SQL(
        "insert into public.cases ({}) values ({}) "
        "returning id, code, status, verified, applicant_id, possible_match"
    ).format(
        sql.SQL(", ").join(map(sql.Identifier, cols)),
        sql.SQL(", ").join(sql.Placeholder() * len(cols)),
    )
    return db.one(query, [values[c] for c in cols])


@pytest.fixture
def db(database_url):
    with psycopg.connect(database_url) as conn:
        try:
            yield Db(conn)
        finally:
            conn.rollback()
