"""Local multilingual character-vector matching. Scores are not probabilities."""
from datetime import date
from difflib import SequenceMatcher
import re
import unicodedata

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

CYRILLIC = dict(zip(
    "абвгдеёжзийклмнопрстуфхцчшщъыьэюяөүң",
    ["a","b","v","g","d","e","e","j","z","i","i","k","l","m","n","o","p","r","s","t","u","f","h","ts","ch","sh","sh","","i","","e","iu","ia","o","u","n"],
))
ACTIVE = {"new", "in_review", "needs_info", "published"}
UNKNOWN = {"", "неизвестно", "нет сведений", "другой / неизвестно", "белгисиз", "маалымат жок", "unknown"}


def normalize(value, sort_words=False):
    s = unicodedata.normalize("NFKC", str(value or "")).casefold()
    s = "".join(CYRILLIC.get(ch, ch) for ch in s)
    for a, b in (("shch","sh"), ("dzh","j"), ("zh","j"), ("dj","j"), ("kh","h"), ("y","i"), ("ii","i")):
        s = s.replace(a, b)
    words = re.findall(r"[^\W_]+", s, flags=re.UNICODE)
    return " ".join(sorted(words) if sort_words else words)


def usable(value):
    return str(value or "").strip().casefold() not in UNKNOWN


def vector_scores(query, candidates):
    """Fit IDF over the selected corpus, compare character n-gram embeddings."""
    if not query or not candidates:
        return [0.0] * len(candidates)
    try:
        vectors = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), sublinear_tf=True).fit_transform(
            [query, *candidates]
        )
    except ValueError:
        return [0.0] * len(candidates)
    return cosine_similarity(vectors[0:1], vectors[1:]).ravel().tolist()


def day_difference(a, b):
    if not a or not b:
        return None
    return abs((date.fromisoformat(str(a)) - date.fromisoformat(str(b))).days)


def duplicate_matches(draft, candidates):
    query = normalize(draft["full_name"], sort_words=True)
    eligible = [
        row for row in candidates if row["status"] in ACTIVE and not row.get("is_demo")
        and abs(row["birth_year"] - draft["birth_year"]) <= 1
        and (row["birth_year"] == draft["birth_year"] or draft.get("approximate") or row.get("kind") == "quick")
    ]
    names = [normalize(row["full_name"], sort_words=True) for row in eligible]
    sims = vector_scores(query, names)
    places = vector_scores(normalize(draft.get("place")), [normalize(r.get("place")) for r in eligible])
    results = []
    for row, name, vector, place in zip(eligible, names, sims, places):
        if not name:
            continue
        # Character edit similarity catches short typos even when n-grams are sparse.
        edit = SequenceMatcher(None, query, name, autojunk=False).ratio()
        name_score = 1.0 if query == name else 0.5 * vector + 0.5 * edit
        if name_score < 0.61 or (query != name and min(len(query.split()), len(name.split())) < 2):
            continue
        days = day_difference(draft.get("missing_date"), row.get("missing_date"))
        # A different disappearance is not a duplicate incident.
        if days is not None and days > 7:
            continue
        year_score = 1.0 if row["birth_year"] == draft["birth_year"] else 0.65
        evidence = [(name_score, 0.74), (year_score, 0.16)]
        if days is not None:
            evidence.append((1 - days / 8, 0.10))
        if usable(draft.get("place")) and usable(row.get("place")):
            evidence.append((place, 0.05))
        if usable(draft.get("district")) and usable(row.get("district")):
            evidence.append((float(normalize(draft["district"]) == normalize(row["district"])), 0.05))
        score = sum(v * w for v, w in evidence) / sum(w for _, w in evidence)
        if score < 0.68:
            continue
        results.append({
            "id": row["id"], "code": row["code"], "status": row["status"],
            "full_name": row["full_name"], "birth_year": row["birth_year"],
            "missing_date": row["missing_date"], "own": row.get("own", False),
            "score": round(score, 3), "assessment": "strong_match" if score >= 0.85 else "possible_match",
        })
    return sorted(results, key=lambda item: (-item["score"], item["id"]))[:5]


def assess_signals(signals):
    name = float(signals["name_similarity"])
    diff = signals["birth_year_difference"]
    if name >= 0.90 and diff == 0 and signals["same_disappearance_day"]:
        return "strong_match"
    if name >= 0.72 and (diff == 0 or (diff == 1 and signals["approximate_birth_year"])):
        return "possible_match"
    return "weak_match"


def summarize_statistics(stats):
    """Compare completed months only; do not treat closed cases as found."""
    months = stats.get("months") or []
    completed = months[:-1]
    trend = None
    if len(completed) >= 2:
        previous, latest = completed[-2], completed[-1]
        delta = latest["total"] - previous["total"]
        trend = {"month": latest["month"], "previous_month": previous["month"], "delta": delta}
    text = f'Всего заявок: {stats["total"]}; подтверждённых обнаружений: {stats["recoveries"]}.'
    if trend:
        text += f' Изменение числа заявок за {trend["month"]} относительно {trend["previous_month"]}: {trend["delta"]:+d}.'
    return {"statistics": stats, "trend": trend, "summary": text}


def rank_sighting(sighting, candidates):
    """Coordinator-only review of text evidence, never identity or location prediction."""
    note = normalize(sighting.get("note"))
    if not note or len(note) < 6:
        return []
    eligible = [
        r for r in candidates if r["id"] != sighting["case_id"] and r["status"] in ACTIVE
        and r["missing_date"] <= sighting["seen_date"]
    ]
    texts = [
        normalize(" ".join(str(r.get(k) or "") for k in ("clothes", "marks", "build", "height")))
        for r in eligible
    ]
    scores = vector_scores(note, texts)
    location = vector_scores(normalize(sighting.get("place")), [normalize(r.get("place")) for r in eligible])
    result = []
    for r, similarity, place in zip(eligible, scores, location):
        # Location alone is not sufficient evidence to suggest a person.
        if similarity < 0.35:
            continue
        score = 0.85 * similarity + 0.15 * place
        if score >= 0.36:
            result.append({"id": r["id"], "code": r["code"], "score": round(score, 3)})
    return sorted(result, key=lambda r: (-r["score"], r["id"]))[:5]
