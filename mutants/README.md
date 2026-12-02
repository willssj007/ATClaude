# X-Men: Cerebro Wars

Jeu mobile perso façon Summoners War, dans l'univers des X-Men (en anglais). Usage personnel uniquement : les personnages X-Men appartiennent à Marvel, le jeu n'est pas fait pour être distribué.

## Installer sur Android

Chaque envoi qui touche `mutants/` construit l'APK et le publie dans la release **[cerebro-latest](https://github.com/willssj007/ATClaude/releases/tag/cerebro-latest)** (workflow `.github/workflows/mutants-apk.yml`). Sur le téléphone : ouvrir ce lien, télécharger le `.apk`, l'ouvrir et autoriser l'installation depuis cette source. Toutes les versions sont signées avec la même clé (`android/app/cerebro.keystore`), une nouvelle version s'installe donc par-dessus l'ancienne sans perdre la sauvegarde.

Pour essayer dans un navigateur : servir le dossier `web/` (par exemple `python3 -m http.server` dans `mutants/web`) et ouvrir `index.html`, écran en paysage.

## Le jeu

- **Combat 4 contre 4 au tour par tour** avec jauge d'attaque : la vitesse (SPD) décide qui joue. Chaque mutant a 2 ou 3 compétences (temps de recharge) ou un passif, et le premier de l'équipe donne son **bonus de leader**.
- **Mode AUTO**, vitesse x1 / x2 / x3, et **répétition automatique** d'un niveau pour farmer.
- **Éléments** : Power > Agility > Psionic > Power ; Cosmic et Shadow sont forts l'un contre l'autre.
- **Effets** : Stun, Freeze, Sleep, Silence, Burn, Bleed, Slow, Provoke, Mark, No Heal, baisses et hausses d'ATK / DEF / SPD, Shield, Counter, Immunity, Invincible, renaissance, vol de vie…
- **33 mutants à invoquer** de 1 à 5 étoiles (Wolverine, Jean Grey / Phoenix, Magneto, Professor X, Storm, Apocalypse, Cyclops, Rogue, Gambit, Nightcrawler, Psylocke, Emma Frost, Mystique, Sabretooth, Beast, Juggernaut, Mister Sinister, Colossus, Iceman, Shadowcat, Jubilee, Angel / Archangel, Bishop, Havok, Banshee, Pyro, Blob, Avalanche…), plus les Sentinelles en ennemis.
- **Cerebro** : Recruit Scan (📡, 1 à 3 étoiles) et Cerebro Scan (🔑 ou 💎, 3 à 5 étoiles, 5 étoiles garanti au bout de 40).
- **Progression** : niveaux, power-up en sacrifiant d'autres mutants, évolution jusqu'à 6 étoiles, **éveil** avec les essences X-Gene (nouvelle apparence, ex. Jean Grey → Phoenix, Angel → Archangel).
- **Équipement** façon runes : 6 emplacements, 10 sets (Fury, Swift, Rage, Vampire, Shock, Vigor, Guard…), stat principale + sous-stats, amélioration de +0 à +15.
- **Campagne** : 6 zones de 7 niveaux (Westchester, Genosha, Weapon X, Hellfire Club, Asteroid M, Age of Apocalypse) avec un boss à la fin de chacune.
- **Donjons** : Danger Room (équipement), X-Gene Lab (essences), Hellfire Vault (or et XP), 10 étages chacun.
- **Arène** contre des équipes générées, **boutique** en cristaux, sauvegarde exportable.

Les sprites pixel-art façon arcade 16 bits (squelette articulé, membres ombrés en volume, poses de garde, d'attaque, de pouvoir et de recul), les décors, les effets visuels et les sons sont générés par le code, sans image ni son externe. Les tenues des mutants sont des designs originaux (`js/data-looks.js`). Polices : Rajdhani et Inter (licence SIL OFL, dans `web/fonts/`).

## Organisation

- `web/` : le jeu (HTML/CSS/JS sans dépendance).
  - `js/data-heroes.js` : les mutants (stats, apparence, compétences).
  - `js/sprites.js` : le générateur de sprites pixel-art ; `js/data-looks.js` : les tenues ; `js/icons.js` : les icônes vectorielles de l'interface.
  - `js/battle.js` : le moteur de combat (logique seule) ; `js/battleview.js` : l'affichage, les animations et le mode auto.
  - `js/gear.js`, `js/stages.js`, `js/state.js` : équipement, niveaux et sauvegarde ; `js/ui.js` : les écrans.
- `android/` : l'appli Android, une WebView plein écran en paysage qui charge `web/` (copié dans les assets au moment du build).
