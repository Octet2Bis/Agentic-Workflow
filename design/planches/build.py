#!/usr/bin/env python3
"""Assemble planche.html et refonte.html d'une planche.

Usage : python3 build.py <dossier-planche>

Le balisage des composants (commun/composants.html) et des écrans refaits
(commun/refonte.html) est le même pour toutes les planches. Une planche
n'apporte que tokens.css, planche.css, hero.html, fondations.html et
planche.json (polices, titres, textes) : c'est ce qui prouve qu'une app peut
être refaite à partir des seuls composants.
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent


def head(cfg, title):
    return f"""<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="{cfg['fonts']}" rel="stylesheet">
<link rel="stylesheet" href="tokens.css">
<link rel="stylesheet" href="../commun/mise-en-page.css">
<link rel="stylesheet" href="planche.css">
</head>
<body class="planche-{cfg['id']}">
<div class="sheet">
"""


def fill(text, values):
    out = re.sub(r"\{\{((?:h2|p|r)_\w+)\}\}", lambda m: values[m.group(1)], text)
    left = re.findall(r"\{\{(?:h2|p|r)_\w+\}\}", out)
    if left:
        raise SystemExit(f"champs non remplis : {left}")
    return out


def build(folder):
    d = ROOT / folder
    cfg = json.loads((d / "planche.json").read_text())
    vals = {}
    for n, c in cfg["claims"].items():
        vals[f"h2_{n}"], vals[f"p_{n}"] = c["h2"], c["p"]
    comp = fill((ROOT / "commun/composants.html").read_text(), vals)
    planche = (
        head(cfg, f"Planche {cfg['nom']}")
        + '<div class="page">\n\n'
        + (d / "hero.html").read_text() + "\n"
        + (d / "fondations.html").read_text() + "\n"
        + comp
        + f'<footer class="foot"><span class="label">{cfg["pied"]}</span>'
        + '<span class="label">tokens.css · planche.css · check.mjs</span></footer>\n'
        + "</div>\n</div>\n</body>\n</html>\n"
    )
    (d / "planche.html").write_text(planche)
    r = cfg["refonte"]
    rvals = {"r_" + k: v for k, v in r.items()}
    refonte = (
        head(cfg, f"Refonte {cfg['nom']}")
        + '<div class="page page--refonte">\n\n'
        + fill((ROOT / "commun/refonte.html").read_text(), rvals)
        + "\n</div>\n</div>\n</body>\n</html>\n"
    )
    (d / "refonte.html").write_text(refonte)
    print(f"{folder} : planche.html, refonte.html")


if __name__ == "__main__":
    for f in sys.argv[1:] or ["riso"]:
        build(f)
