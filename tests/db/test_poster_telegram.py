"""Редактор ориентировки и уведомление в Telegram (миграция 010)."""

from __future__ import annotations

import json

from conftest import case_values, insert_case

# Заглушки Supabase Vault и pg_net: в обычном PostgreSQL их нет.
FAKE_VAULT_NET = """
create schema if not exists vault;
create table vault.decrypted_secrets (name text, decrypted_secret text);
create schema if not exists net;
create table net.calls (url text, body jsonb);
create function net.http_post(url text, body jsonb) returns bigint language sql as
  $$ insert into net.calls values (url, body); select 1::bigint $$;
"""


def test_coordinator_saves_poster_text(db):
    user, coord = db.make_user(), db.make_user("coordinator")
    db.as_user(user)
    case_id = insert_case(db, case_values(user))[0]
    text = {"clothes": "куртка чёрного цвета", "photos": ["a.jpg"]}
    db.as_user(coord)
    db.conn.execute("update public.cases set poster_text = %s where id = %s", [json.dumps(text), case_id])
    assert db.value("select poster_text->>'clothes' from public.cases where id = %s", [case_id]) == "куртка чёрного цвета"
    with db.raises("cases_poster_text"):
        db.conn.execute("update public.cases set poster_text = '[]' where id = %s", [case_id])


def test_no_telegram_config_does_not_block_case(db):
    user = db.make_user()
    db.as_user(user)
    assert insert_case(db, case_values(user))[0]


def test_new_case_notifies_telegram(db):
    db.as_admin()
    db.conn.execute(FAKE_VAULT_NET)
    db.conn.execute(
        "insert into vault.decrypted_secrets values ('telegram_bot_token', '123:abc'), "
        "('telegram_chat_id', '-1001'), ('polaris_site_url', 'https://example.org/')"
    )
    coord = db.make_user("coordinator")
    db.conn.execute("update public.profiles set telegram_chat_id = 555 where id = %s", [coord])
    user = db.make_user()
    db.as_user(user)
    case_id, code = insert_case(db, case_values(user, district="Октябрьский", health_flags=["medical"]))[:2]
    db.as_admin()
    calls = db.conn.execute("select url, body from net.calls order by body->>'chat_id'").fetchall()
    assert [c[1]["chat_id"] for c in calls] == ["-1001", "555"]
    assert calls[0][0] == "https://api.telegram.org/bot123:abc/sendMessage"
    msg = calls[0][1]["text"]
    assert code in msg and "Октябрьский" in msg and "срочная помощь" in msg
    assert f"https://example.org/review/{case_id}" in msg
    assert "Учебный случай" not in msg  # имени пропавшего в сообщении нет


def test_telegram_failure_does_not_block_case(db):
    db.as_admin()
    db.conn.execute(FAKE_VAULT_NET)
    db.conn.execute("insert into vault.decrypted_secrets values ('telegram_bot_token', 'x'), ('telegram_chat_id', '1')")
    db.conn.execute("create or replace function net.http_post(url text, body jsonb) returns bigint language plpgsql as $$ begin raise exception 'offline'; end $$")
    user = db.make_user()
    db.as_user(user)
    assert insert_case(db, case_values(user))[0]
