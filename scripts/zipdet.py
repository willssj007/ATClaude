#!/usr/bin/env python3
"""Archive zip reproductible : mêmes fichiers, mêmes octets (ordre trié, dates fixes, aucun attribut du système).

Les dates des fichiers changent à chaque construction (copie du dépôt) : avec zip, l'archive et son empreinte (res.sha)
changeaient donc à chaque version, et Android réinstallait toutes les cartes après chaque mise à jour de l'appli.

Usage : zipdet.py DOSSIER ARCHIVE.zip [--prefix CHEMIN] [--exclude NOM]...
  --prefix : chemin ajouté devant chaque entrée (« res » : entrées « res/... »).
  --exclude : nom de fichier à laisser de côté (plusieurs fois possible).
Les fichiers .zip sont stockés tels quels (déjà compressés).
"""
import os
import sys
import zipfile

DATE = (2020, 1, 1, 0, 0, 0)


def main():
    args = sys.argv[1:]
    if len(args) < 2:
        sys.exit(__doc__)
    src, out = args[0], args[1]
    prefix, exclude = "", set()
    i = 2
    while i < len(args):
        if args[i] == "--prefix":
            prefix = args[i + 1].strip("/") + "/"
            i += 2
        elif args[i] == "--exclude":
            exclude.add(args[i + 1])
            i += 2
        else:
            sys.exit(__doc__)
    out_abs = os.path.abspath(out)
    entries = []
    for top, dirs, files in os.walk(src):
        dirs.sort()
        rel_dir = os.path.relpath(top, src).replace(os.sep, "/")
        rel_dir = "" if rel_dir == "." else rel_dir + "/"
        if rel_dir:
            entries.append((prefix + rel_dir, None))
        elif prefix:
            entries.append((prefix, None))
        for f in sorted(files):
            path = os.path.join(top, f)
            if f in exclude or os.path.abspath(path) == out_abs:
                continue
            entries.append((prefix + rel_dir + f, path))
    entries.sort(key=lambda e: e[0])
    if os.path.exists(out):
        os.remove(out)
    with zipfile.ZipFile(out, "w") as z:
        for name, path in entries:
            info = zipfile.ZipInfo(name, date_time=DATE)
            info.create_system = 3
            if path is None:
                info.external_attr = (0o40755 << 16) | 0x10
                z.writestr(info, b"")
                continue
            info.external_attr = 0o100644 << 16
            if name.endswith(".zip"):
                info.compress_type = zipfile.ZIP_STORED
                with open(path, "rb") as fh:
                    z.writestr(info, fh.read())
            else:
                info.compress_type = zipfile.ZIP_DEFLATED
                with open(path, "rb") as fh:
                    z.writestr(info, fh.read(), compresslevel=9)


if __name__ == "__main__":
    main()
