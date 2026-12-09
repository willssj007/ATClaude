#!/usr/bin/env bash
# Prépare les ressources Forge embarquées dans l'application (Android, Windows) :
# copie le strict nécessaire depuis forge-gui/res, compresse les scripts de cartes,
# répare la traduction française, puis produit res.zip.
#
# Usage : scripts/package-res.sh FORGE_RES_DIR DOSSIER_SORTIE [FICHIER_ZIP]
set -euo pipefail

SRC="$(cd "$1" && pwd)"
OUT="$2"
ZIP="${3:-}"
HERE="$(cd "$(dirname "$0")" && pwd)"

rm -rf "$OUT"
mkdir -p "$OUT/res"

# Dossiers lus par le moteur, l'IA et les decks préconstruits. Pas de deckgendecks : les matrices des decks générés
# « d'après les cartes » ne servent pas (DECKGEN_CARDBASED désactivé, voir ForgeRuntime).
for dir in ai blockdata cube defaults editions effects formats lists setlookup tokenscripts; do
  cp -r "$SRC/$dir" "$OUT/res/$dir"
done
# Énigmes (puzzles) et classements des cartes pour le draft et le scellé contre l'IA (les cubes ne servent pas).
cp -r "$SRC/puzzle" "$OUT/res/puzzle"
mkdir -p "$OUT/res/draft"
cp -r "$SRC/draft/rankings" "$OUT/res/draft/rankings"
mkdir -p "$OUT/res/quest"
for dir in commanderprecons precons themes; do
  cp -r "$SRC/quest/$dir" "$OUT/res/quest/$dir"
done
cp "$SRC/quest/booster-prices.txt" "$OUT/res/quest/" 2>/dev/null || true
for f in "$SRC"/*.txt; do
  cp "$f" "$OUT/res/"
done

# Pas de sons ni de musiques de Forge : ceux de l'application sont dans ui/snd (tools/audio). Le dossier reste,
# vide, pour Forge qui y cherche ses jeux de sons.
mkdir -p "$OUT/res/sound"

# Langues : anglais (référence) et français.
mkdir -p "$OUT/res/languages"
cp "$SRC/languages/en-US.properties" "$SRC/languages/fr-FR.properties" "$SRC/languages/cardnames-fr-FR.txt" "$OUT/res/languages/"
python3 "$HERE/fix-french.py" "$OUT/res"

# Scripts de cartes : Forge sait les lire dans une archive cardsfolder.zip, bien plus rapide à installer
# que des dizaines de milliers de petits fichiers.
mkdir -p "$OUT/res/cardsfolder"
# Archive reproductible (ordre et dates fixes) : mêmes scripts, mêmes octets, d'une construction à l'autre.
python3 "$HERE/zipdet.py" "$SRC/cardsfolder" "$OUT/res/cardsfolder/cardsfolder.zip" --exclude cardsfolder.zip

# D'où viennent ces ressources (commit de Forge, date, empreinte du contenu) : les mises à jour de données publiées
# chaque jour (.github/workflows/forge-data.yml) ne s'appliquent qu'à la base de cartes pour laquelle elles sont faites.
FORGE_COMMIT="$(git -C "$SRC" rev-parse HEAD 2>/dev/null || cat "$HERE/../forge.commit")"
FORGE_DATE="$(git -C "$SRC" log -1 --format=%cI 2>/dev/null || true)"
python3 "$HERE/res-id.py" "$OUT" "$FORGE_COMMIT" "$FORGE_DATE"

# L'analyse des préconstruits (plus d'une minute sur iPhone) faite ici une fois pour toutes, avec le moteur de l'appli
# quand il est déjà compilé (mvn install) : l'appareil la reprend telle quelle. NO_BAKE=1 pour s'en passer.
JAR="$HERE/../desktop/target/desktop-0.1.0.jar"
if [ -f "$JAR" ] && [ -z "${NO_BAKE:-}" ]; then
  java -Xmx2g -cp "$JAR:$(dirname "$JAR")/lib/*" atclaude.bridge.Bake "$OUT" 2>&1 | grep -a "^Analyse des pr" \
    || echo "Analyse des préconstruits non précalculée : elle sera faite sur l'appareil."
fi

if [ -n "$ZIP" ]; then
  rm -f "$ZIP"
  mkdir -p "$(dirname "$ZIP")"
  ZIP_ABS="$(cd "$(dirname "$ZIP")" && pwd)/$(basename "$ZIP")"
  # Reproductible (ordre et dates fixes), les fichiers déjà compressés stockés tels quels : des cartes inchangées
  # donnent la même archive, donc la même empreinte, et Android ne réinstalle rien.
  python3 "$HERE/zipdet.py" "$OUT/res" "$ZIP_ABS" --prefix res
  # Empreinte du contenu, à côté de l'archive : Android ne réinstalle les ressources que si elle change (et non à
  # chaque mise à jour de l'application, dont la plupart ne touchent que l'interface ou le pont).
  if command -v sha256sum > /dev/null; then sha256sum "$ZIP_ABS"; else shasum -a 256 "$ZIP_ABS"; fi | cut -c1-64 > "$(dirname "$ZIP_ABS")/res.sha"
  echo "Ressources : $(du -sh "$ZIP_ABS" | cut -f1) dans $ZIP_ABS"
fi
echo "Ressources prêtes dans $OUT"
