"""Small synthetic smoke benchmark, not a real-world accuracy estimate."""
from sklearn.metrics import precision_score, recall_score, f1_score

from .model import duplicate_matches

DRAFT = dict(full_name="Асанов Азамат", birth_year=2000, missing_date="2026-12-15",
             place="Бишкек вокзал", district="Ленинский")
LABELS = [
    ("Асанов Азамат", 2000, "2026-12-15", 1),
    ("Azamat Asanov", 2000, "2026-12-15", 1),
    ("Асанов Азамт", 2000, "2026-12-15", 1),
    ("Азамат Асанов", 2000, "2026-12-15", 1),
    ("Асанов Азаматбек", 2000, "2026-12-15", 0),  # intentionally ambiguous
    ("Петров Сергей", 2000, "2026-12-15", 0),
    ("Асанов Азамат", 1980, "2026-12-15", 0),
    ("Асанов Азамат", 2000, "2026-09-01", 0),
]
rows = [
    dict(id=str(i), code=f"DEMO-{i}", status="published", is_demo=False,
         full_name=name, birth_year=year, missing_date=day, place=DRAFT["place"], district=DRAFT["district"])
    for i, (name, year, day, _) in enumerate(LABELS)
]
expected = [label for _, _, _, label in LABELS]
matches = {r["id"] for r in duplicate_matches(DRAFT, rows)}
predictions = [int(row["id"] in matches) for row in rows]
baseline = [
    int(row["full_name"].casefold() == DRAFT["full_name"].casefold()
        and row["birth_year"] == DRAFT["birth_year"] and row["missing_date"] == DRAFT["missing_date"])
    for row in rows
]
for name, pred in [("Exact match", baseline), ("TF-IDF hybrid", predictions)]:
    print(f"{name}: precision={precision_score(expected,pred,zero_division=0):.3f} "
          f"recall={recall_score(expected,pred,zero_division=0):.3f} "
          f"F1={f1_score(expected,pred,zero_division=0):.3f}")
print(f"Synthetic cases: {len(rows)}; not production accuracy.")
