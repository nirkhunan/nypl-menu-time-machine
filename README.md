# The Menu Time Machine

An interactive scroll/slider timeline built on the New York Public Library's *What's on the Menu?* archive — the **Buttolph Collection**, 5,000+ digitized historic restaurant menus spanning the 1850s–1990s.

Drag the slider and watch the price of a cup of coffee, a sirloin steak dinner, and a lobster dinner actually move across 150 years, with each price linked to the real digitized menu scan it was transcribed from.

**[Live demo →](https://nirkhunan.github.io/nypl-menu-time-machine/)**

## What it shows

| Dish | 1850s | 1990s |
|---|---|---|
| Cup of coffee | $0.10 | $0.95 |
| Sirloin steak dinner | $0.50 | $12.47 |
| Lobster dinner | $0.25 | $21.95 |

Every number is a **decade median** computed from real `MenuItem` price records in NYPL's open dataset, not an illustration. The highlighted marker on each scan is positioned using the dataset's own `xpos`/`ypos` transcription coordinates, pointing at the actual line where that price was written.

## Data

- Source: NYPL's *What's on the Menu?* open data export (`2021-08-01`), ~17,500 menus and 1.3M priced dish entries, mirrored from `menus.nypl.org/data`. The original site and API were retired in January 2025 for infrastructure reasons; the crowdsourced dataset itself is preserved.
- Menu scans are served live from NYPL's `images.nypl.org` (still online post-retirement).
- Dish categories were built by matching `Dish.csv` name variants (e.g. all "sirloin/tenderloin/porterhouse steak" variants for **steak**, all non-sauce/bisque "lobster" variants for **lobster**, plain "Coffee" for **coffee**), then joining through `MenuItem.csv` → `MenuPage.csv` → `Menu.csv` to recover real menu dates, venues, and page images.
- The archive is unevenly digitized across its 150-year span — the 1870s in particular have almost no digitized menus. The app surfaces this honestly (a "no data this decade" note and a dashed chart segment) rather than papering over the gap.

`data/build_series.py`-style processing was run once offline against the CSV dump to produce the shipped `data/timeline_data.json`; the site itself is static and does no server-side work.

## Running locally

No build step — it's plain HTML/CSS/JS.

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Stack

Vanilla HTML/CSS/JS, one dependency-free SVG chart, no framework, no build tool. Deployable as-is to GitHub Pages.

## A note on the imagery

Menu scans are unedited historical artifacts from the 1850s–1990s and may contain outdated or offensive depictions and language typical of their era. They are shown as-is, as primary historical sources.
