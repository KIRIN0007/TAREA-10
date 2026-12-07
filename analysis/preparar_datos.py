"""Actualiza los CSV y el catálogo web a partir de fuentes públicas."""
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import csv
import io
import json
from pathlib import Path
from random import Random
from time import sleep
from urllib.error import URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
DOTA_COMMIT = "430c71b121554f94ed1418913674b95630c6a20f"
MLBB_COMMIT = "f92d819b3cdcfaf8acdc7d29e28a3195e2a64e1b"
DOTA_SOURCE = f"https://raw.githubusercontent.com/odota/dotaconstants/{DOTA_COMMIT}/build/heroes.json"
MLBB_SOURCE = (
    "https://raw.githubusercontent.com/goncalogalante/"
    f"Mobile-Legends-2022-Heroes-Stats-Analysis/{MLBB_COMMIT}/Data/Mlbb_Heroes.csv"
)
MLBB_REFERENCE = MLBB_SOURCE.replace("raw.githubusercontent.com", "github.com").replace(
    f"/{MLBB_COMMIT}/", f"/blob/{MLBB_COMMIT}/"
)
DOTA_MEDIA = "https://cdn.akamai.steamstatic.com"
DOTA_RULES = (
    ("Support", "Apoyo"), ("Durable", "Defensivo"),
    ("Carry", "Ofensivo"), ("Nuker", "Ofensivo"),
)
MLBB_RULES = {
    "Support": "Apoyo", "Tank": "Defensivo", "Fighter": "Defensivo",
    "Mage": "Ofensivo", "Assassin": "Ofensivo", "Marksman": "Ofensivo",
}
FIELDS = ("name", "game", "roles", "target", "hp", "mana", "attack", "move_speed", "source", "image")
SEED = 42
TEST_SHARE = 0.2


def fetch(url):
    for attempt in range(3):
        try:
            request = Request(url, headers={"User-Agent": "SENATI-Tarea-10-Datos-Academicos/1.0"})
            with urlopen(request, timeout=16) as response:
                return response.read().decode("utf-8-sig")
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
            sleep(0.8 * (attempt + 1))


def dota_row(item):
    hero, target = item
    source = f"https://www.dota2.com/datafeed/herodata?hero_id={hero['id']}&language=english"
    base = json.loads(fetch(source))["result"]["data"]["heroes"][0]
    if base["id"] != hero["id"]:
        raise ValueError(f"ID diferente en la ficha de {hero['localized_name']}")
    return {
        "name": base["name_loc"], "game": "dota2", "roles": "|".join(hero["roles"]),
        "target": target, "hp": base["max_health"], "mana": base["max_mana"],
        "attack": (base["damage_min"] + base["damage_max"]) / 2,
        "move_speed": base["movement_speed"], "source": source,
        "image": DOTA_MEDIA + hero["img"].rstrip("?"),
    }


def load_dota():
    catalog = json.loads(fetch(DOTA_SOURCE))
    tagged = []
    skipped = []
    for hero in catalog.values():
        target = next((label for role, label in DOTA_RULES if role in hero["roles"]), None)
        if target is None:
            skipped.append(hero["localized_name"])
        else:
            tagged.append((hero, target))
    with ThreadPoolExecutor(max_workers=8) as pool:
        rows = list(pool.map(dota_row, tagged))
    print("Dota 2, héroes sin etiquetas seleccionadas:", ", ".join(skipped))
    return rows


def load_mlbb():
    source_rows = csv.DictReader(io.StringIO(fetch(MLBB_SOURCE)))
    rows = []
    for hero in source_rows:
        name = hero["Name"].replace("_", " ").replace("Yi Sun-Shin", "Yi Sun-shin")
        primary = hero["Primary_Role"]
        roles = "|".join(filter(None, [primary, hero["Secondary_Role"]]))
        rows.append({
            "name": name, "game": "mlbb", "roles": roles, "target": MLBB_RULES[primary],
            "hp": int(hero["Hp"]), "mana": int(hero["Mana"] or 0), "attack": int(hero["Phy_Damage"]),
            "move_speed": int(hero["Mov_Speed"]), "source": MLBB_REFERENCE, "image": "",
        })
    return rows


def make_split(rows):
    groups = defaultdict(list)
    for row in rows:
        groups[row["game"], row["target"]].append(row["name"])
    rng = Random(SEED)
    test = set()
    for (game, _), names in sorted(groups.items()):
        names.sort()
        rng.shuffle(names)
        count = max(1, round(len(names) * TEST_SHARE))
        test.update((game, name) for name in names[:count])
    return [
        {"name": row["name"], "game": row["game"],
         "split": "test" if (row["game"], row["name"]) in test else "train"}
        for row in rows
    ]


def write_csv(path, rows, fields):
    with path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=fields, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def main():
    mlbb = load_mlbb()
    dota = load_dota()
    rows = sorted(dota + mlbb, key=lambda row: (row["game"], row["name"].casefold()))
    keys = {(row["game"], row["name"]) for row in rows}
    if len(keys) != len(rows):
        raise ValueError("Hay héroes duplicados")
    for row in rows:
        if not all(isinstance(row[field], (int, float)) and row[field] >= 0 for field in FIELDS[4:8]):
            raise ValueError(f"Estadísticas no válidas para {row['name']}")
    data_dir = ROOT / "data"
    public_dir = ROOT / "public" / "data"
    data_dir.mkdir(exist_ok=True)
    public_dir.mkdir(parents=True, exist_ok=True)
    split = make_split(rows)
    write_csv(data_dir / "heroes.csv", rows, FIELDS)
    write_csv(data_dir / "split.csv", split, ("name", "game", "split"))
    (public_dir / "heroes.json").write_text(
        "[\n" + ",\n".join("  " + json.dumps(row, ensure_ascii=False) for row in rows) + "\n]\n",
        encoding="utf-8",
    )
    print("Catálogo:", dict(Counter((row["game"], row["target"]) for row in rows)))
    print("Partición:", dict(Counter((row["game"], row["split"]) for row in split)))


if __name__ == "__main__":
    main()

