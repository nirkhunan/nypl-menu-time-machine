"""
Rebuilds data/timeline_data.json from the raw NYPL "What's on the Menu?" CSV export.

Not run as part of the site (the site is static and ships the generated JSON).
Re-run this only if you want to regenerate the dataset.

Requires the raw dump's Menu.csv, MenuPage.csv, MenuItem.csv, Dish.csv in the
working directory. Get them from:
  https://s3.amazonaws.com/menusdata.nypl.org/gzips/2021_08_01_07_01_17_data.tgz
(mirrored via https://clickhouse.com/docs/getting-started/example-datasets/menus;
the original menus.nypl.org/data page was retired in Jan 2025 along with the API).
"""

import pandas as pd
import re
import json

menu = pd.read_csv("Menu.csv", dtype={"id": "Int64"}, low_memory=False)
menu["year"] = pd.to_datetime(menu["date"], errors="coerce").dt.year
menu = menu[(menu["year"] >= 1850) & (menu["year"] <= 1999)]

page = pd.read_csv("MenuPage.csv", dtype={"id": "Int64", "menu_id": "Int64"})
page = page.rename(columns={"uuid": "page_uuid"})
item = pd.read_csv(
    "MenuItem.csv",
    dtype={"id": "Int64", "menu_page_id": "Int64", "dish_id": "Int64"},
    usecols=["id", "menu_page_id", "price", "high_price", "dish_id", "xpos", "ypos"],
)
dish = pd.read_csv("Dish.csv", dtype={"id": "Int64"})
dish["name_l"] = dish["name"].astype(str).str.lower()

page_menu = page.merge(
    menu[["id", "year", "name", "sponsor", "place", "date", "venue"]],
    left_on="menu_id", right_on="id", suffixes=("_page", "_menu"),
)

# Category definitions: broad enough to pool many decades of menu-writing
# conventions for the same dish, narrow enough to exclude different dishes
# that happen to share a word (fish "steaks", lobster bisque/sauce/ice cream).
STEAK_INCLUDE = re.compile(r"\b(sirloin|tenderloin|porterhouse|beefsteak|rib steak|club steak|delmonico steak|strip steak|shell steak)\b")
STEAK_EXCLUDE = re.compile(r"hamburg|salisbury|minute steak|swiss steak|cube steak|halibut|salmon|fish|tartare|chopped|sauce\b")
LOBSTER_EXCLUDE = re.compile(r"sauce|bisque|ice cream|candy|omelet|soup|chowder|croquette")

steak_ids = dish[dish["name_l"].str.contains(STEAK_INCLUDE, regex=True) & ~dish["name_l"].str.contains(STEAK_EXCLUDE, regex=True)]["id"].tolist()
lobster_ids = dish[dish["name_l"].str.contains("lobster") & ~dish["name_l"].str.contains(LOBSTER_EXCLUDE, regex=True)]["id"].tolist()
coffee_ids = [96]  # plain "Coffee" alone already spans 1850s-1990s with ~1,000+ priced occurrences

CATEGORIES = {
    "coffee": {"dish_ids": coffee_ids, "label": "Cup of Coffee"},
    "steak": {"dish_ids": steak_ids, "label": "Sirloin Steak Dinner"},
    "lobster": {"dish_ids": lobster_ids, "label": "Lobster Dinner"},
}

DECADES = list(range(1850, 2000, 10))

result = {}

for cat, cfg in CATEGORIES.items():
    sub = item[item["dish_id"].isin(cfg["dish_ids"])].copy()
    sub = sub[(sub["price"] > 0) & (sub["price"].notna())]
    joined = sub.merge(page_menu, left_on="menu_page_id", right_on="id_page")
    joined["decade"] = (joined["year"] // 10 * 10).astype(int)

    points = []
    for dec in DECADES:
        rows = joined[joined["decade"] == dec]
        if len(rows) == 0:
            points.append({"decade": dec, "count": 0, "median": None, "example": None})
            continue
        med = float(rows["price"].median())
        # representative menu for this decade: whichever priced occurrence is
        # closest to the decade's median, so the scan shown matches the number shown
        rows_valid = rows[rows["image_id"].notna()]
        if len(rows_valid) == 0:
            rows_valid = rows
        rows_valid = rows_valid.copy()
        rows_valid["dist"] = (rows_valid["price"] - med).abs()
        best = rows_valid.sort_values("dist").iloc[0]
        example = {
            "menu_id": int(best["menu_id"]),
            "menu_name": (best["name"] if isinstance(best["name"], str) else "") or "",
            "sponsor": (best["sponsor"] if isinstance(best["sponsor"], str) else "") or "",
            "venue": (best["venue"] if isinstance(best["venue"], str) else "") or "",
            "place": (best["place"] if isinstance(best["place"], str) else "") or "",
            "date": best["date"],
            "price": float(best["price"]),
            "image_id": str(int(best["image_id"])) if pd.notna(best["image_id"]) else None,
            "page_id": int(best["id_page"]),
            "full_width": float(best["full_width"]) if pd.notna(best["full_width"]) else None,
            "full_height": float(best["full_height"]) if pd.notna(best["full_height"]) else None,
            "xpos": float(best["xpos"]) if pd.notna(best["xpos"]) else None,
            "ypos": float(best["ypos"]) if pd.notna(best["ypos"]) else None,
            "page_uuid": best["page_uuid"] if pd.notna(best["page_uuid"]) else None,
        }
        points.append({
            "decade": dec,
            "count": int(len(rows)),
            "median": round(med, 2),
            "min": round(float(rows["price"].min()), 2),
            "max": round(float(rows["price"].max()), 2),
            "example": example,
        })

    result[cat] = {"label": cfg["label"], "points": points}

with open("timeline_data.json", "w") as f:
    json.dump(result, f, indent=2)

print("Wrote timeline_data.json — copy it into data/ to update the site.")
