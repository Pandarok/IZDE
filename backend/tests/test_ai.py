"""Offline tests using synthetic records and a mocked Supabase HTTP service."""
import unittest

import httpx
from fastapi.testclient import TestClient

from backend.main import app, database, Supabase
from backend.model import duplicate_matches, rank_sighting, summarize_statistics, assess_signals


def record(id, name, **changes):
    return {
        "id": id, "code": f"IZ-{id}", "full_name": name, "status": "published",
        "birth_year": 2000, "missing_date": "2026-12-15", "place": "Бишкек вокзал",
        "district": "Ленинский", "is_demo": False, **changes,
    }


DRAFT = {
    "full_name": "Асанов Азамат", "birth_year": 2000,
    "missing_date": "2026-12-15", "place": "Бишкек вокзал", "district": "Ленинский",
}


class ModelTests(unittest.TestCase):
    def test_transliteration_and_typo(self):
        matches = duplicate_matches(DRAFT, [
            record("1", "Azamat Asanov"), record("2", "Асанов Азамт"),
            record("3", "Петров Сергей"),
        ])
        self.assertEqual([r["id"] for r in matches], ["1", "2"])

    def test_reuse_only_active_same_incident(self):
        rows = [
            record("1", DRAFT["full_name"], status="closed"),
            record("2", DRAFT["full_name"], missing_date="2026-09-01"),
            record("3", DRAFT["full_name"], birth_year=1980),
            record("4", DRAFT["full_name"], is_demo=True),
        ]
        self.assertEqual(duplicate_matches(DRAFT, rows), [])

    def test_year_tolerance_for_approximate_age_only(self):
        rows = [record("1", DRAFT["full_name"], birth_year=2001)]
        self.assertEqual(duplicate_matches(DRAFT, rows), [])
        self.assertEqual(duplicate_matches({**DRAFT, "approximate": True}, rows)[0]["id"], "1")

    def test_statistics_excludes_incomplete_current_month(self):
        result = summarize_statistics({
            "total": 12, "recoveries": 1, "statuses": {"closed": 4},
            "months": [{"month": "2026-09", "total": 3}, {"month": "2026-10", "total": 7},
                       {"month": "2026-11", "total": 2}],
        })
        self.assertEqual(result["trend"]["delta"], 4)
        self.assertIn("подтверждённых обнаружений: 1", result["summary"])

    def test_sighting_uses_description_not_location_alone(self):
        sighting = {"case_id": "1", "seen_date": "2026-12-16", "place": "Бишкек вокзал",
                    "note": "чёрная куртка красный рюкзак"}
        rows = [
            record("1", "A", clothes=sighting["note"]),
            record("2", "B", clothes=sighting["note"]),
            record("3", "C", clothes="Белые брюки"),
            record("4", "D", clothes=sighting["note"], missing_date="2026-12-17"),
        ]
        self.assertEqual([r["id"] for r in rank_sighting(sighting, rows)], ["2"])
        self.assertEqual(rank_sighting({**sighting, "note": ""}, rows), [])

    def test_assessment_never_confirms_identity(self):
        signals = dict(name_similarity=1.0, birth_year_difference=0,
                       approximate_birth_year=False, same_disappearance_day=False)
        self.assertEqual(assess_signals(signals), "possible_match")


class ApiTests(unittest.TestCase):
    user_id = "c95c7090-9f0e-46a6-ab89-988c60b64bec"

    def setUp(self):
        self.requests = []
        self.role = "applicant"
        self.quota = True
        self.client = TestClient(app)
        self.token = "user-jwt"

        def handler(request):
            self.requests.append(request)
            self.assertEqual(request.headers["authorization"], f"Bearer {self.token}")
            self.assertEqual(request.headers["apikey"], "publishable")
            path = request.url.path
            if path == "/auth/v1/user":
                return httpx.Response(200, json={"id": self.user_id})
            if path.endswith("/consume_case_gemini_quota"):
                return httpx.Response(200, json=self.quota)
            if path.endswith("/cases"):
                self.assertEqual(request.url.params.get("applicant_id"), "eq." + self.user_id)
                self.assertNotIn("applicant_phone", request.url.params["select"])
                return httpx.Response(200, json=[record("1", "Асанов Азамат", kind="full", status="new")])
            if path.endswith("/published_cases"):
                row = record("2", "Azamat Asanov")
                row["case_id"] = row.pop("id")
                return httpx.Response(200, json=[row])
            if path.endswith("/profiles"):
                return httpx.Response(200, json=[{"role": self.role}])
            if path.endswith("/coordinator_case_statistics"):
                stats = {"total": 0, "recoveries": 0, "months": []}
                return httpx.Response(200, json=stats if self.role == "coordinator" else None)
            return httpx.Response(500)

        self.transport = httpx.Client(base_url="https://example.test", transport=httpx.MockTransport(handler))

        def dependency():
            db = Supabase(self.transport, self.token, "publishable")
            db.authorize()
            return db

        app.dependency_overrides[database] = dependency

    def tearDown(self):
        app.dependency_overrides.clear()
        self.transport.close()

    def test_duplicate_returns_only_visible_summary(self):
        response = self.client.post("/ai/check-duplicate", json=DRAFT)
        self.assertEqual(response.status_code, 200, response.text)
        matches = response.json()["matches"]
        self.assertEqual({r["id"] for r in matches}, {"1", "2"})
        self.assertTrue(matches[0]["own"])
        self.assertNotIn("place", matches[0])
        self.assertEqual(response.headers["cache-control"], "no-store")

    def test_quota_prevents_database_scan(self):
        self.quota = False
        response = self.client.post("/ai/check-duplicate", json=DRAFT)
        self.assertEqual(response.status_code, 429)
        self.assertEqual(len(self.requests), 2)

    def test_statistics_and_sighting_are_coordinator_only(self):
        self.assertEqual(self.client.get("/ai/statistics").status_code, 403)
        self.assertEqual(self.client.post("/ai/match-sighting", json={"sighting_id": 1}).status_code, 403)
        self.role = "coordinator"
        self.assertEqual(self.client.get("/ai/statistics").status_code, 200)

    def test_anonymous_request_denied(self):
        app.dependency_overrides.clear()
        response = self.client.post("/ai/check-duplicate", json=DRAFT)
        self.assertEqual(response.status_code, 401)

    def test_invalid_payload_does_not_echo_personal_data(self):
        response = self.client.post("/ai/check-duplicate", json={**DRAFT, "full_name": "SENSITIVE" * 100})
        self.assertEqual(response.status_code, 422)
        self.assertNotIn("SENSITIVE", response.text)


if __name__ == "__main__":
    unittest.main()
