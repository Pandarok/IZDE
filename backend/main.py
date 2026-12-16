"""FastAPI bridge to Supabase. All database calls use the requesting user's token."""
from datetime import date
import os
from typing import Literal
from uuid import UUID

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import httpx
from pydantic import BaseModel, Field, field_validator

from .model import assess_signals, duplicate_matches, rank_sighting, summarize_statistics

load_dotenv()
app = FastAPI(title="IZDE AI", version="1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv("AI_CORS_ORIGINS", "http://localhost:8080,http://127.0.0.1:8080,http://localhost:8081,http://127.0.0.1:8081").split(",") if origin.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)
bearer = HTTPBearer(auto_error=False)
MODEL = "char-tfidf-v1"
ACTIVE_FILTER = "in.(new,in_review,needs_info,published)"


@app.middleware("http")
async def no_cache(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid_request(_request: Request, _exc: RequestValidationError):
    return JSONResponse(status_code=422, content={"detail": "invalid_request"})


class Draft(BaseModel):
    full_name: str = Field(min_length=3, max_length=200)
    birth_year: int = Field(ge=1900, le=date.today().year)
    approximate: bool = False
    missing_date: date | None = None
    place: str = Field(default="", max_length=500)
    district: str = Field(default="", max_length=100)

    @field_validator("full_name")
    @classmethod
    def valid_name(cls, value):
        if len(value.strip()) < 3 or not any(c.isalpha() for c in value):
            raise ValueError("name required")
        return value.strip()


class Analysis(BaseModel):
    kind: Literal["duplicate", "statistics", "search"]
    caseId: UUID | None = None
    targetId: UUID | None = None
    demo: bool = False


class SightingRequest(BaseModel):
    sighting_id: int = Field(gt=0)


class Supabase:
    def __init__(self, client, token, key):
        self.client = client
        self.headers = {"Authorization": f"Bearer {token}", "apikey": key}
        self.user_id = None

    def request(self, method, path, **kwargs):
        try:
            response = self.client.request(method, path, headers=self.headers, **kwargs)
        except httpx.HTTPError:
            raise HTTPException(503, "database_unavailable") from None
        if response.status_code in (401, 403):
            raise HTTPException(403, "access_denied")
        if not response.is_success:
            raise HTTPException(503, "database_unavailable")
        try:
            return response.json()
        except ValueError:
            raise HTTPException(503, "database_unavailable") from None

    def authorize(self):
        try:
            user = self.request("GET", "/auth/v1/user")
            self.user_id = str(UUID(user["id"]))
        except (KeyError, ValueError, TypeError):
            raise HTTPException(401, "sign_in_required") from None
        except HTTPException as exc:
            if exc.status_code == 403:
                raise HTTPException(401, "sign_in_required") from None
            raise

    def rpc(self, name, **args):
        return self.request("POST", "/rest/v1/rpc/" + name, json=args)

    def rows(self, table, params):
        # Bound CPU, memory and DB reads; never silently claim success from a partial list.
        rows = []
        while len(rows) < 10000:
            page = self.request("GET", "/rest/v1/" + table, params={**params, "limit": 500, "offset": len(rows)})
            rows.extend(page)
            if len(page) < 500:
                return rows
        raise HTTPException(503, "candidate_limit")

    def quota(self):
        # Existing serialized per-account quota; legacy name retained for migration compatibility.
        if self.rpc("consume_case_gemini_quota") is not True:
            raise HTTPException(429, "analysis_limit")

    def coordinator(self):
        profiles = self.rows("profiles", {"select": "role", "id": "eq." + self.user_id})
        if not profiles or profiles[0]["role"] != "coordinator":
            raise HTTPException(403, "coordinator_required")


def database(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if credentials is None:
        raise HTTPException(401, "sign_in_required")
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_KEY", "")
    if not url or not key:
        raise HTTPException(503, "backend_not_configured")
    # Never use a service-role key. The user's own JWT is required for each RLS query.
    with httpx.Client(base_url=url, timeout=8.0, follow_redirects=False) as client:
        db = Supabase(client, credentials.credentials, key)
        db.authorize()
        yield db


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL}


@app.post("/ai/check-duplicate")
def check_duplicate(draft: Draft, db: Supabase = Depends(database)):
    db.quota()
    columns = "code,full_name,birth_year,missing_date,place,district,is_demo"
    filters = {"birth_year": f"gte.{draft.birth_year - 1}", "and": f"(birth_year.lte.{draft.birth_year + 1})", "is_demo": "eq.false"}
    own = db.rows("cases", {
        **filters, "select": "id,status,kind," + columns, "order": "id.asc",
        "applicant_id": "eq." + db.user_id, "status": ACTIVE_FILTER,
    })
    public = db.rows("published_cases", {
        **filters, "select": "case_id," + columns, "order": "case_id.asc",
    })
    candidates = {r["case_id"]: {**r, "id": r["case_id"], "status": "published"} for r in public}
    candidates.update({r["id"]: {**r, "own": True} for r in own})
    return {"matches": duplicate_matches(draft.model_dump(mode="json"), list(candidates.values())), "model": MODEL}


@app.get("/ai/statistics")
def statistics(demo: bool = False, db: Supabase = Depends(database)):
    db.coordinator()
    stats = db.rpc("coordinator_case_statistics", p_demo=demo)
    if stats is None:
        raise HTTPException(403, "coordinator_required")
    return summarize_statistics(stats)


@app.post("/ai/analyze")
def analyze(body: Analysis, db: Supabase = Depends(database)):
    db.quota()
    if body.kind == "statistics":
        return {**statistics(body.demo, db), "kind": body.kind, "model": MODEL}
    if body.caseId is None:
        raise HTTPException(422, "case_required")
    if body.kind == "duplicate":
        if body.targetId is None:
            raise HTTPException(422, "target_required")
        signals = db.rpc("case_gemini_duplicate_signals", p_case=str(body.caseId), p_target=str(body.targetId))
        if not signals:
            raise HTTPException(404, "analysis_unavailable")
        return {"kind": body.kind, "assessment": assess_signals(signals), "model": MODEL}
    db.coordinator()
    areas = db.rpc("case_search_evidence", p_case=str(body.caseId))
    if not areas:
        raise HTTPException(403, "coordinator_required")
    area = areas[0]
    if not area["radius_km"] or area["sample_size"] < 5:
        raise HTTPException(422, "insufficient_data")
    # Existing historical SQL cohort, not a live location prediction.
    return {"kind": body.kind, "model": MODEL, "landmark": None,
            "sample_size": area["sample_size"], "radius_km": area["radius_km"]}


@app.post("/ai/match-sighting")
def match_sighting(body: SightingRequest, db: Supabase = Depends(database)):
    db.coordinator()
    db.quota()
    sightings = db.rows("sightings", {"select": "case_id,seen_date,place,note", "id": "eq." + str(body.sighting_id)})
    if not sightings:
        raise HTTPException(404, "sighting_unavailable")
    sighting = sightings[0]
    source = db.rows("cases", {"select": "is_demo", "id": "eq." + sighting["case_id"]})
    if not source:
        raise HTTPException(404, "case_unavailable")
    cases = db.rows("cases", {
        "select": "id,code,status,missing_date,place,clothes,marks,build,height", "order": "id.asc",
        "status": ACTIVE_FILTER, "is_demo": "eq." + str(source[0]["is_demo"]).lower(),
        "missing_date": "lte." + sighting["seen_date"],
    })
    return {"matches": rank_sighting(sighting, cases), "model": MODEL}
