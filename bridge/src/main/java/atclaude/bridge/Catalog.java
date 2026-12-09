package atclaude.bridge;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import forge.card.CardRules;
import forge.card.CardSplitType;
import forge.card.ColorSet;
import forge.card.ICardFace;
import forge.card.mana.ManaCost;
import forge.deck.CardPool;
import forge.deck.Deck;
import forge.deck.DeckFormat;
import forge.deck.DeckProxy;
import forge.deck.DeckSection;
import forge.deck.DeckgenUtil;
import forge.game.GameType;
import forge.item.PaperCard;
import forge.model.FModel;
import forge.util.CardTranslation;
import forge.util.storage.IStorage;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Base de cartes et decks : recherche en français et en anglais, decks enregistrés, import de listes.
 * Les cartes et leurs traductions viennent de Forge ; l'index de recherche est construit au premier usage.
 */
final class Catalog {
    /** Repère de niveau d'une classe dans le texte de Forge (« //Level_2// »), avec son retour à la ligne. */
    static final java.util.regex.Pattern LEVEL_MARK = java.util.regex.Pattern.compile("(?m)^//Level_\\d+//\\R?|\\\\n//Level_\\d+//");


    private static final int DEFAULT_LIMIT = 60;
    private static final Pattern DECK_LINE = Pattern.compile("^(\\d+)\\s*x?\\s+(.+)$");
    private static final Pattern MOXFIELD_ID = Pattern.compile("moxfield\\.com/decks/([A-Za-z0-9_-]+)");
    private static final Map<String, String> SECTIONS = new HashMap<>();

    static {
        for (final String s : List.of("commander", "commanders", "commandant", "commandants")) {
            SECTIONS.put(s, "commander");
        }
        for (final String s : List.of("deck", "main", "mainboard", "maindeck", "main deck", "deck principal")) {
            SECTIONS.put(s, "main");
        }
        for (final String s : List.of("sideboard", "side", "réserve", "reserve", "maybeboard", "considering")) {
            SECTIONS.put(s, "side");
        }
    }

    /** Une carte de l'index de recherche, avec ses textes déjà normalisés. */
    record Entry(PaperCard card, String nameEn, String nameFr, String searchName, String searchText,
                         String typeEn, int cmc, String identity, boolean commanderLegal, boolean canBeCommander) { }

    private volatile List<Entry> index;
    /** Nom français (et nom de chaque autre face) normalisé → nom anglais de la carte dans Forge. */
    private volatile Map<String, String> frenchToEnglish;

    // ------------------------------------------------------------------ recherche

    /** Carte perso créée, modifiée ou supprimée : l'index de recherche sera refait à la prochaine recherche. */
    void invalidateIndex() {
        synchronized (this) {
            index = null;
            frenchToEnglish = null;
        }
    }

    /** Noms français → anglais de l'index (refait au besoin : une carte perso enregistrée l'efface entre-temps). */
    private Map<String, String> frenchToEnglish() {
        for (int i = 0; i < 3; i++) {
            index();
            final Map<String, String> fr = frenchToEnglish;
            if (fr != null) {
                return fr;
            }
        }
        return java.util.Collections.emptyMap();
    }

    /** Toutes les cartes de la recherche (pour les synergies : thèmes, commandants semblables). */
    List<Entry> entries() {
        return index();
    }

    /** L'identité d'une carte tient-elle dans celle du commandant (« » : incolore) ? */
    static boolean inIdentity(final String card, final String commander) {
        return colorsMatch(card, commander.isEmpty() ? "C" : commander, "identity");
    }

    private List<Entry> index() {
        List<Entry> result = index;
        if (result != null) {
            return result;
        }
        synchronized (this) {
            if (index != null) {
                return index;
            }
            final Predicate<PaperCard> legal = DeckFormat.Commander.isLegalCardPredicate();
            final Predicate<PaperCard> commander = DeckFormat.Commander.isLegalCommanderPredicate();
            final List<Entry> list = new ArrayList<>();
            final Map<String, String> fr = new HashMap<>();
            for (final PaperCard pc : FModel.getMagicDb().getCommonCards().getUniqueCards()) {
                // Carte perso supprimée pendant cette session : Forge la garde jusqu'au prochain lancement.
                if (CustomCards.isDeleted(pc.getName()) || CustomCards.isToken(pc.getName())) {
                    continue;
                }
                // Versions rééquilibrées d'Arena (« A-… ») : pas des cartes papier, elles doublaient l'original.
                if (pc.getName().startsWith("A-") && FModel.getMagicDb().getCommonCards().getCard(pc.getName().substring(2)) != null) {
                    continue;
                }
                final CardRules rules = pc.getRules();
                final String nameEn = rules.getName();
                final String nameFr = translated(nameEn);
                final ManaCost cost = rules.getManaCost();
                // Toutes les faces (recto et verso, deux moitiés, aventure) : on trouve une carte par chacun de ses noms.
                final StringBuilder names = new StringBuilder(normalize(nameEn)).append('\n').append(normalize(nameFr));
                final StringBuilder texts = new StringBuilder();
                final StringBuilder types = new StringBuilder();
                // Une carte à une seule face n'a pas de liste de faces : son texte est celui de sa face principale.
                final List<ICardFace> all = faces(rules).isEmpty() && rules.getMainPart() != null ? List.of(rules.getMainPart()) : faces(rules);
                for (final ICardFace face : all) {
                    final String faceFr = translated(face.getName());
                    names.append('\n').append(normalize(face.getName())).append('\n').append(normalize(faceFr));
                    texts.append(normalize(face.getOracleText())).append('\n')
                            .append(normalize(CardTranslation.getTranslatedOracle(face.getName()))).append('\n');
                    types.append(face.getType().toString().toLowerCase(Locale.ROOT)).append(" // ");
                    if (face != rules.getMainPart()) {
                        fr.putIfAbsent(normalize(face.getName()), nameEn);
                        fr.putIfAbsent(normalize(faceFr), nameEn);
                    }
                }
                list.add(new Entry(pc, nameEn, nameFr, names.toString(), texts.toString(),
                        types.length() > 0 ? types.toString() : rules.getType().toString().toLowerCase(Locale.ROOT),
                        cost == null ? 0 : cost.getCMC(),
                        GameSerializer.colors(rules.getColorIdentity()),
                        legal.test(pc), commander.test(pc)));
                if (!nameFr.equals(nameEn)) {
                    fr.put(normalize(nameFr), nameEn);
                }
            }
            // Cartes perso créées pendant cette session : dans la base de Forge, pas encore dans ses cartes « uniques ».
            final java.util.Set<String> seen = new java.util.HashSet<>();
            list.forEach(e -> seen.add(e.nameEn()));
            for (final String name : CustomCards.names()) {
                if (CustomCards.isToken(name)) {
                    continue; // un jeton n'est pas une carte : ni dans la recherche, ni dans les decks
                }
                final PaperCard pc = FModel.getMagicDb().getCommonCards().getCard(name);
                if (pc != null && seen.add(name)) {
                    final CardRules rules = pc.getRules();
                    final ManaCost cost = rules.getManaCost();
                    list.add(new Entry(pc, name, name, normalize(name), normalize(rules.getOracleText()),
                            rules.getType().toString().toLowerCase(Locale.ROOT), cost == null ? 0 : cost.getCMC(),
                            GameSerializer.colors(rules.getColorIdentity()), legal.test(pc), commander.test(pc)));
                }
            }
            list.sort(Comparator.comparing(Entry::nameFr, String.CASE_INSENSITIVE_ORDER));
            frenchToEnglish = fr;
            index = list;
            return list;
        }
    }

    JsonElement search(final JsonObject q) {
        final String text = normalize(str(q, "text"));
        final boolean inText = bool(q, "inText");
        final String[] words = text.isEmpty() ? new String[0] : text.trim().split("\\s+");
        // « piocher » trouve « piochez », « créatures » trouve « créature » (la fin des mots tapés ne compte pas).
        final String[] stems = new String[words.length];
        for (int i = 0; i < words.length; i++) {
            stems[i] = stem(words[i]);
        }
        final String colors = upper(q, "colors");
        final String colorMode = str(q, "colorMode").isEmpty() ? "any" : str(q, "colorMode");
        final List<String> types = new ArrayList<>();
        // any : un des types choisis ; all : tous à la fois (Créature et Enchantement) ; exact : ces types de carte et pas d'autre.
        final String typeMode = str(q, "typeMode").isEmpty() ? "any" : str(q, "typeMode");
        if (q.has("types")) {
            for (final JsonElement t : q.getAsJsonArray("types")) {
                types.add(t.getAsString().toLowerCase(Locale.ROOT));
            }
        }
        final int cmcMin = q.has("cmcMin") ? q.get("cmcMin").getAsInt() : -1;
        final int cmcMax = q.has("cmcMax") ? q.get("cmcMax").getAsInt() : -1;
        final boolean commanderLegal = bool(q, "commanderLegal");
        final boolean commandersOnly = bool(q, "commandersOnly");
        // Cartes perso (Atelier) seulement.
        final boolean customOnly = bool(q, "custom");
        // Type de créature (anglais, celui de Forge : « Elf ») ; les changelins ont tous les types.
        final String creatureType = str(q, "creatureType").trim();
        final int offset = q.has("offset") ? q.get("offset").getAsInt() : 0;
        final int limit = q.has("limit") ? q.get("limit").getAsInt() : DEFAULT_LIMIT;
        // Extension : les cartes imprimées dans ce set, montrées avec leur impression de ce set.
        final String setCode = str(q, "set");
        // « @id » : une extension perso (Atelier), ses cartes dans l'ordre de leur numéro.
        final String customSet = setCode.startsWith("@") ? setCode.substring(1) : null;
        final java.util.Set<String> inSet = setCode.isEmpty() || customSet != null ? null : namesInSet(setCode);
        // Mode Planeswalker : seulement les cartes de la collection (et les terrains de base) ; ownedInfo : toutes les
        // cartes, avec le nombre d'exemplaires possédés (cartes manquantes, à acheter avec des jetons).
        final boolean onlyOwned = bool(q, "owned");
        final Map<String, Integer> owned = onlyOwned || bool(q, "ownedInfo") ? Career.owned() : null;

        final List<Entry> matches = new ArrayList<>();
        // Les cartes qui passent les filtres mais pas le texte : on y cherche les noms approchants (faute de frappe).
        final List<Entry> others = new ArrayList<>();
        final Map<String, String> aliases = text.isEmpty() ? Map.of() : Reprints.altNameIndex();
        for (final Entry e : index()) {
            if (inSet != null && !inSet.contains(e.nameEn())) continue;
            if (customSet != null && !customSet.equals(CustomCards.setOf(e.nameEn())) && Reprints.inSet(customSet, e.nameEn()) == null) continue;
            if (onlyOwned && !owned.containsKey(e.nameEn()) && !Career.isBasic(e.card())) continue;
            if (owned != null && e.card().getRules().isCustom()) continue; // cartes perso : Sandbox seulement
            if (commanderLegal && !e.commanderLegal()) continue;
            if (commandersOnly && !e.canBeCommander()) continue;
            if (customOnly && !e.card().getRules().isCustom()) continue;
            if (!creatureType.isEmpty() && !hasCreatureType(e.card(), creatureType)) continue;
            if (cmcMin >= 0 && e.cmc() < cmcMin) continue;
            if (cmcMax >= 0 && e.cmc() > cmcMax) continue;
            if (!types.isEmpty() && !typesMatch(e.typeEn(), types, typeMode)) continue;
            if (!colors.isEmpty() && !colorsMatch(e.identity(), colors, colorMode)) continue;
            if (!text.isEmpty()) {
                // Le nom contient ce qui est tapé, ou chaque mot est dans un nom (dans n'importe quel ordre) ; avec « Dans le
                // texte », chaque mot peut aussi être dans le texte de la carte.
                // L'autre nom d'une réimpression (« Hérauts de Shredder ») trouve aussi la carte.
                final String alias = aliases.get(e.nameEn());
                final String names = alias == null ? e.searchName() : e.searchName() + "\n" + alias;
                boolean hit = names.contains(text);
                if (!hit) {
                    hit = true;
                    for (final String w : stems) {
                        if (!names.contains(w) && !(inText && e.searchText().contains(w))) {
                            hit = false;
                            break;
                        }
                    }
                }
                if (!hit) {
                    others.add(e);
                    continue;
                }
            }
            matches.add(e);
        }
        // Rien trouvé : les noms les plus proches de ce qui est tapé (« lightnig bolt » → Lightning Bolt).
        final boolean fuzzy = matches.isEmpty() && text.replaceAll("[^\\p{L}]", "").length() >= 3;
        final Map<Entry, Integer> distance = fuzzy ? nearNames(others, words) : null;
        if (fuzzy) {
            matches.addAll(distance.keySet());
        }
        // Ordre « les plus jouées » : les cartes des préconstruits Commander (les staples) d'abord ; avec un texte, les noms
        // qui commencent par lui restent devant.
        final Map<String, Integer> pop = bool(q, "popular") && customSet == null ? Precons.popularity() : null;
        // Ordre « Conseillées » du deck builder : les cartes conseillées pour le commandant (EDHREC ou synergies), celles
        // déjà dans le deck après les autres ; puis les plus jouées.
        final Map<String, Recommend.Rec> rec = q.has("recommend") && customSet == null ? Recommend.scores(this, strings(q, "recommend")) : null;
        final java.util.Set<String> inDeck = rec == null ? java.util.Set.of() : new java.util.HashSet<>(strings(q, "deck"));
        if (rec != null && !fuzzy) {
            final Map<String, Integer> p = Precons.popularity();
            Comparator<Entry> byRec = Comparator.comparingInt((Entry e) -> inDeck.contains(e.nameEn()) ? 1 : 0);
            byRec = byRec.thenComparingDouble((Entry e) -> {
                final Recommend.Rec r = rec.get(e.nameEn());
                return r == null ? 0 : -r.score;
            }).thenComparingInt((Entry e) -> -p.getOrDefault(e.nameEn(), 0));
            // Avec un texte : le nom exact d'abord, puis les cartes dont le nom contient le texte, puis celles qui ne l'ont
            // que dans leur texte ; dans chaque groupe, les conseillées d'abord (« gobelin » : Matrone gobeline en tête).
            final Comparator<Entry> byRank = Comparator.comparingInt((Entry e) -> rank(e, text, stems, aliases.get(e.nameEn())));
            matches.sort(text.isEmpty() ? byRec : Comparator.comparingInt((Entry e) -> {
                final int r = rank(e, text, stems, aliases.get(e.nameEn()));
                return r == 0 ? 0 : r <= 4 ? 1 : 2;
            }).thenComparing(byRec).thenComparing(byRank));
        } else if (fuzzy) {
            final Comparator<Entry> byDistance = Comparator.comparingInt(distance::get);
            matches.sort(pop == null ? byDistance.thenComparing(Entry::nameFr, String.CASE_INSENSITIVE_ORDER)
                    : byDistance.thenComparingInt((Entry e) -> -pop.getOrDefault(e.nameEn(), 0)));
        } else if (customSet != null && text.isEmpty()) {
            matches.sort(Comparator.comparingInt((Entry e) -> CustomCards.numberIn(customSet, e.nameEn())));
        } else if (pop != null) {
            final Comparator<Entry> byPop = Comparator.comparingInt((Entry e) -> -pop.getOrDefault(e.nameEn(), 0));
            matches.sort(text.isEmpty() ? byPop : Comparator.comparingInt((Entry e) -> rank(e, text, stems, aliases.get(e.nameEn()))).thenComparing(byPop));
        } else if (!text.isEmpty()) {
            // Les noms qui commencent par le texte cherché passent devant, puis ceux qui ont tous les mots, puis le texte.
            matches.sort(Comparator.comparingInt((Entry e) -> rank(e, text, stems, aliases.get(e.nameEn()))));
        }
        final JsonObject result = new JsonObject();
        result.addProperty("total", matches.size());
        if (fuzzy && !matches.isEmpty()) {
            result.addProperty("fuzzy", true);
        }
        final JsonArray cards = new JsonArray();
        for (int i = offset; i < Math.min(matches.size(), offset + limit); i++) {
            PaperCard pc = matches.get(i).card();
            if (inSet != null) {
                final PaperCard print = FModel.getMagicDb().getCommonCards().getCard(pc.getName(), setCode);
                pc = print != null ? print : pc;
            } else if (customSet != null && !customSet.equals(CustomCards.setOf(pc.getName()))) {
                // Extension perso : une carte officielle y est sa réimpression.
                final PaperCard print = Reprints.inSet(customSet, pc.getName());
                pc = print != null ? print : pc;
            } else if (!text.isEmpty() && aliases.containsKey(pc.getName()) && !nameMatches(matches.get(i), text, stems)) {
                // Trouvée par l'autre nom d'une réimpression (« Hérauts de Shredder ») : montrée sous ce nom-là.
                final PaperCard print = Reprints.byAltName(pc.getName(), text, stems);
                pc = print != null ? print : pc;
            }
            final JsonObject card = paperJson(pc);
            if (owned != null) {
                card.addProperty("owned", Career.isBasic(pc) ? -1 : owned.getOrDefault(pc.getName(), 0));
            }
            if (pop != null && pop.getOrDefault(pc.getName(), 0) > 0) {
                card.addProperty("precons", pop.get(pc.getName()));
            }
            final Recommend.Rec r = rec == null ? null : rec.get(pc.getName());
            if (r != null) {
                card.addProperty("rec", r.label);
                card.addProperty("recTitle", r.title);
            }
            cards.add(card);
        }
        result.add("cards", cards);
        return result;
    }

    private final Map<String, java.util.Set<String>> setNames = new java.util.concurrent.ConcurrentHashMap<>();

    private java.util.Set<String> namesInSet(final String code) {
        return setNames.computeIfAbsent(code, c -> {
            final java.util.Set<String> names = new java.util.HashSet<>();
            final forge.card.CardEdition ed = FModel.getMagicDb().getEditions().get(c);
            if (ed != null) {
                for (final forge.card.CardEdition.EditionEntry entry : ed.getAllCardsInSet()) {
                    names.add(entry.name());
                }
            }
            return names;
        });
    }

    /**
     * Pertinence d'une carte trouvée : le nom exact, le nom qui commence par le texte, un mot du nom qui commence par lui,
     * le nom qui le contient, tous les mots dans le nom (dans n'importe quel ordre), puis le texte de la carte.
     */
    /** Le texte tapé correspond-il aux noms de la carte elle-même (pas seulement à l'autre nom d'une réimpression) ? */
    private static boolean nameMatches(final Entry e, final String text, final String[] stems) {
        if (e.searchName().contains(text)) {
            return true;
        }
        for (final String w : stems) {
            if (!e.searchName().contains(w)) {
                return false;
            }
        }
        return true;
    }

    private static int rank(final Entry e, final String text, final String[] stems, final String alias) {
        final String en = normalize(e.nameEn());
        final String fr = normalize(e.nameFr());
        // Autre nom d'une réimpression (une ligne par réimpression) : compté comme un nom de la carte.
        final java.util.List<String> alts = alias == null ? java.util.List.of() : java.util.List.of(alias.split("\n"));
        if (en.equals(text) || fr.equals(text) || alts.contains(text)) return 0;
        if (en.startsWith(text) || fr.startsWith(text) || alts.stream().anyMatch(a -> a.startsWith(text))) return 1;
        final String names = alias == null ? e.searchName() : e.searchName() + "\n" + alias;
        if (wordStarts(names, text)) return 2;
        if (names.contains(text)) return 3;
        for (final String w : stems) {
            if (!names.contains(w)) {
                return 5;
            }
        }
        return 4;
    }

    /** Un mot de ces noms commence-t-il par ce texte (« ring » dans « sol ring ») ? */
    private static boolean wordStarts(final String names, final String text) {
        for (int i = names.indexOf(text); i >= 0; i = names.indexOf(text, i + 1)) {
            if (i == 0 || !Character.isLetterOrDigit(names.charAt(i - 1))) {
                return true;
            }
        }
        return false;
    }

    /** La fin d'un mot tapé (≥ 5 lettres) : « piocher » → « pioch », « créatures » → « creatur », « cartes » → « cart ». */
    static String stem(final String w) {
        if (w.length() < 5) {
            return w;
        }
        String s = w.replaceAll("[sx]$", "");
        s = s.replaceAll("(ent|er|ez|ee|es|e)$", "");
        return s.length() >= 4 ? s : w;
    }

    /**
     * Les cartes dont un nom ressemble à ce qui est tapé : chaque mot tapé (3 lettres ou plus) est un mot du nom à une ou
     * deux fautes près (lettre en trop, en moins, changée ou inversée), ou le début d'un mot du nom. Carte → total des fautes.
     */
    private static Map<Entry, Integer> nearNames(final List<Entry> pool, final String[] words) {
        final List<String> typed = new ArrayList<>();
        for (final String w : words) {
            final String clean = w.replaceAll("[^\\p{L}\\p{N}]", "");
            if (clean.length() >= 3) {
                typed.add(clean);
            }
        }
        final Map<Entry, Integer> out = new java.util.LinkedHashMap<>();
        if (typed.isEmpty()) {
            return out;
        }
        // Les mots de chaque nom sont lus sur place (ni découpage ni expression régulière) : des dizaines de milliers de
        // noms à chaque frappe.
        for (final Entry e : pool) {
            final String names = e.searchName();
            final int len = names.length();
            int best = Integer.MAX_VALUE;
            for (int lineStart = 0; lineStart <= len; ) {
                int lineEnd = names.indexOf('\n', lineStart);
                if (lineEnd < 0) {
                    lineEnd = len;
                }
                int total = 0;
                for (final String w : typed) {
                    final int allowed = w.length() <= 3 ? 0 : w.length() <= 5 ? 1 : 2;
                    int min = Integer.MAX_VALUE;
                    for (int i = lineStart; i < lineEnd && min > 0; ) {
                        while (i < lineEnd && !Character.isLetterOrDigit(names.charAt(i))) {
                            i++;
                        }
                        int j = i;
                        while (j < lineEnd && Character.isLetterOrDigit(names.charAt(j))) {
                            j++;
                        }
                        if (j > i) {
                            if (j - i >= w.length() && names.startsWith(w, i)) {
                                min = 0;
                            } else if (Math.abs(j - i - w.length()) <= allowed) {
                                min = Math.min(min, typos(w, names, i, j, allowed));
                            }
                        }
                        i = j;
                    }
                    if (min > allowed) {
                        total = Integer.MAX_VALUE;
                        break;
                    }
                    total += min;
                }
                best = Math.min(best, total);
                lineStart = lineEnd + 1;
            }
            if (best != Integer.MAX_VALUE) {
                out.put(e, best);
            }
        }
        return out;
    }

    /** Nombre de fautes entre deux mots (lettre en trop, en moins, changée, deux lettres inversées), au plus max + 1. */
    static int typos(final String a, final String b, final int max) {
        return typos(a, b, 0, b.length(), max);
    }

    /** Comme {@link #typos(String, String, int)}, avec le mot b lu entre from et to (sans le recopier). */
    static int typos(final String a, final String text, final int from, final int to, final int max) {
        final int n = a.length();
        final int m = to - from;
        int[] prev2 = new int[m + 1];
        int[] prev = new int[m + 1];
        int[] cur = new int[m + 1];
        for (int j = 0; j <= m; j++) {
            prev[j] = j;
        }
        for (int i = 1; i <= n; i++) {
            cur[0] = i;
            int rowMin = cur[0];
            for (int j = 1; j <= m; j++) {
                final int cost = a.charAt(i - 1) == text.charAt(from + j - 1) ? 0 : 1;
                int v = Math.min(Math.min(prev[j] + 1, cur[j - 1] + 1), prev[j - 1] + cost);
                if (i > 1 && j > 1 && a.charAt(i - 1) == text.charAt(from + j - 2) && a.charAt(i - 2) == text.charAt(from + j - 1)) {
                    v = Math.min(v, prev2[j - 2] + 1);
                }
                cur[j] = v;
                rowMin = Math.min(rowMin, v);
            }
            if (rowMin > max) {
                return max + 1;
            }
            final int[] t = prev2;
            prev2 = prev;
            prev = cur;
            cur = t;
        }
        return Math.min(prev[m], max + 1);
    }

    /** Types de carte (pas les supertypes comme « légendaire ») : ceux que « exactement ces types » compare. */
    private static final java.util.Set<String> CARD_TYPES = java.util.Set.of("creature", "instant", "sorcery", "artifact", "enchantment",
            "planeswalker", "land", "battle", "kindred", "tribal");

    /**
     * Les types d'une carte (« legendary enchantment creature - god », en minuscules) comparés aux types choisis.
     * any : au moins un ; all : tous (une créature-enchantement pour Créature + Enchantement) ; exact : exactement ces
     * types de carte (un supertype choisi, comme Légendaire, est exigé ; sinon il ne compte pas).
     */
    static boolean typesMatch(final String typeLine, final List<String> wanted, final String mode) {
        final int dash = typeLine.indexOf(" - ");
        final java.util.Set<String> have = new java.util.HashSet<>(java.util.Arrays.asList((dash < 0 ? typeLine : typeLine.substring(0, dash)).trim().split("\\s+")));
        switch (mode) {
            case "all":
                return have.containsAll(wanted);
            case "exact":
                if (!have.containsAll(wanted)) {
                    return false;
                }
                for (final String t : have) {
                    if (CARD_TYPES.contains(t) && !wanted.contains(t)) {
                        return false;
                    }
                }
                return true;
            default:
                for (final String t : wanted) {
                    if (have.contains(t)) {
                        return true;
                    }
                }
                return false;
        }
    }

    /** any : partage une couleur ; identity : tient dans ces couleurs ; exact : exactement ces couleurs. */
    private static boolean colorsMatch(final String identity, final String wanted, final String mode) {
        final boolean wantsColorless = wanted.contains("C");
        final String colored = wanted.replace("C", "");
        switch (mode) {
            case "identity":
                for (final char c : identity.toCharArray()) {
                    if (colored.indexOf(c) < 0) return false;
                }
                return true;
            case "exact":
                if (identity.isEmpty()) return wantsColorless && colored.isEmpty();
                if (identity.length() != colored.length()) return false;
                for (final char c : colored.toCharArray()) {
                    if (identity.indexOf(c) < 0) return false;
                }
                return true;
            default:
                if (identity.isEmpty()) return wantsColorless;
                for (final char c : colored.toCharArray()) {
                    if (identity.indexOf(c) >= 0) return true;
                }
                return false;
        }
    }

    JsonElement cardInfo(final String name) {
        final PaperCard pc = resolve(name);
        if (pc == null) {
            throw new IllegalArgumentException("Carte inconnue : " + name);
        }
        final JsonObject o = paperJson(pc);
        final JsonArray prints = new JsonArray();
        for (final PaperCard p : FModel.getMagicDb().getCommonCards().getAllCards(pc.getName())) {
            final JsonObject print = new JsonObject();
            print.addProperty("set", p.getEdition());
            print.addProperty("number", p.getCollectorNumber());
            print.addProperty("image", p.getImageKey(false));
            prints.add(print);
        }
        o.add("prints", prints);
        return o;
    }

    static JsonObject paperJson(final PaperCard pc) {
        final CardRules rules = pc.getRules();
        final ICardFace main = rules.getMainPart();
        final String nameEn = rules.getName();
        final JsonObject o = new JsonObject();
        o.addProperty("name", nameEn);
        o.addProperty("nameFr", translated(nameEn));
        final ManaCost cost = rules.getManaCost();
        o.addProperty("cost", cost == null || cost.isNoCost() ? "" : cost.toString());
        o.addProperty("cmc", cost == null ? 0 : cost.getCMC());
        final String typeEn = rules.getType().toString();
        final CardSplitType split = rules.getSplitType();
        final ICardFace other = rules.getOtherPart();
        // Pièce perso (deux portes) : affichée comme une carte à deux faces, la première porte devant, l'autre au verso.
        final boolean customSplit = split == CardSplitType.Split && main != null && other != null && (rules.isCustom() || CustomCards.isCustom(nameEn));
        if (customSplit) {
            // Le nom affiché : la première porte (le nom de la carte reste « Porte A // Porte B » pour les decks).
            o.addProperty("nameFr", main.getName());
            o.addProperty("cost", main.getManaCost() == null || main.getManaCost().isNoCost() ? "" : main.getManaCost().toString());
            o.addProperty("cmc", main.getManaCost() == null ? 0 : main.getManaCost().getCMC());
        }
        if (split == CardSplitType.Split && main != null && other != null && !customSplit) {
            // Carte scindée (Feu // Glace) : les deux moitiés, chacune avec son coût, son type et son texte traduits.
            final String t1 = faceType(main);
            final String t2 = faceType(other);
            o.addProperty("typeLine", t1.equals(t2) ? t1 : t1 + " // " + t2);
            o.addProperty("typeEn", typeEn);
            o.addProperty("text", halfText(main, true) + "\n\n" + halfText(other, true));
            o.addProperty("textEn", halfText(main, false) + "\n\n" + halfText(other, false));
        } else {
            o.addProperty("typeLine", main != null ? faceType(main) : typeEn);
            o.addProperty("typeEn", typeEn);
            String text = main != null ? faceText(main, split == CardSplitType.Modal, true) : rules.getOracleText();
            String textEn = main != null ? main.getOracleText() : rules.getOracleText();
            if (other != null && SECONDARY_SPELLS.contains(split)) {
                // Aventure (et cousines) : le sort imprimé dans la même carte, sous le texte principal.
                text = (text.trim().isEmpty() ? "" : text + "\n\n") + halfText(other, true, rules.isCustom());
                textEn = (textEn.trim().isEmpty() ? "" : textEn + "\n\n") + halfText(other, false, rules.isCustom());
            }
            // Terrain de base : son rappel de mana en français (« ({T} : Ajoutez {W}.) »).
            final java.util.regex.Matcher basic = Reprints.BASIC_REMINDER.matcher(text.trim());
            // Classe : les repères « //Level_2// » du texte de Forge n'ont rien à faire à l'écran.
            o.addProperty("text", basic.matches() ? "({T} : Ajoutez " + basic.group(1) + ".)" : LEVEL_MARK.matcher(text).replaceAll(""));
            o.addProperty("textEn", LEVEL_MARK.matcher(textEn).replaceAll(""));
        }
        // Véhicule, vaisseau spatial : leur force et leur endurance sont imprimées, même s'ils ne sont pas encore des créatures.
        if (main != null && (rules.getType().isCreature() || rules.getType().hasSubtype("Vehicle") || rules.getType().hasSubtype("Spacecraft"))) {
            o.addProperty("power", main.getPower());
            o.addProperty("toughness", main.getToughness());
        }
        if (main != null && rules.getType().isPlaneswalker()) {
            o.addProperty("loyalty", main.getInitialLoyalty());
        }
        if (main != null && rules.getType().isBattle() && main.getDefense() != null) {
            o.addProperty("defense", main.getDefense());
        }
        if (other != null && (CardSplitType.DUAL_FACED_CARDS.contains(split) || split == CardSplitType.Flip || customSplit)) {
            // Recto verso (transformables, modales, fusion) et cartes retournables : l'autre face, à part.
            o.add("back", faceJson(rules, other, split == CardSplitType.Flip ? "" : pc.getImageKey(true)));
        }
        o.addProperty("colors", GameSerializer.colors(rules.getColor()));
        o.addProperty("identity", GameSerializer.colors(rules.getColorIdentity()));
        o.addProperty("image", pc.getImageKey(false));
        o.addProperty("set", pc.getEdition());
        // Impression précise (édition, numéro d'illustration) : gardée dans le deck, choisie dans le deck builder.
        o.addProperty("art", pc.getArtIndex());
        o.addProperty("number", pc.getCollectorNumber());
        o.addProperty("exactArt", ArtChoices.isChosen(pc.getCardImageKey()));
        o.addProperty("rarity", pc.getRarity() == null ? "" : pc.getRarity().name());
        o.addProperty("land", rules.getType().isLand());
        o.addProperty("creature", rules.getType().isCreature());
        o.addProperty("canBeCommander", DeckFormat.Commander.isLegalCommanderPredicate().test(pc));
        o.addProperty("commanderLegal", DeckFormat.Commander.isLegalCardPredicate().test(pc));
        o.addProperty("basic", rules.getType().isBasicLand());
        if (rules.isCustom() || CustomCards.isCustom(nameEn)) {
            // Carte perso : cadre dessiné avec son illustration (pas d'image Scryfall), type en français.
            o.addProperty("custom", true);
            o.addProperty("image", "");
            CustomCards.addDisplay(o, rules);
            o.addProperty("typeLine", CustomCards.typeLine(rules.getType(), o.get("lang").getAsString()));
            final String art = CustomCards.artKey(nameEn);
            if (art != null) {
                o.addProperty("customArt", art);
            }
            final String frame = CustomCards.frameKey(nameEn);
            if (frame != null) {
                o.addProperty("customFrame", frame);
            }
            if (o.has("back") && o.get("back").isJsonObject()) {
                CustomCards.addBackDisplay(o.getAsJsonObject("back"), o, rules, nameEn);
            }
        }
        if (Reprints.EDITION.equals(pc.getEdition())) {
            // Réimpression de l'Atelier (carte officielle ou carte perso) : le cadre dessiné avec son illustration (la clé
            // de l'impression sert au choix de l'illustration dans le deck builder). Supprimée entre-temps : l'image de
            // l'impression par défaut.
            o.addProperty("printImage", pc.getImageKey(false));
            final JsonObject rp = Reprints.of(pc);
            if (rp != null) {
                Reprints.addDisplay(o, rp);
            } else if (!o.has("custom")) {
                final PaperCard def = FModel.getMagicDb().getCommonCards().getCard(nameEn);
                o.addProperty("image", def == null ? "" : def.getImageKey(false));
            }
        }
        return o;
    }

    private static volatile Map<CardRules, String> tokenScripts;

    /** Un jeton perso ajouté ou changé : la liste des jetons (triche, aperçus) se refait. */
    static void forgetTokenScripts() {
        tokenScripts = null;
    }

    /** Aperçu d'un jeton (liste des jetons de la triche) : nom, type, texte, force et endurance, image ; null si ce n'en est pas un. */
    static JsonObject tokenJson(final CardRules rules) {
        Map<CardRules, String> scripts = tokenScripts;
        final forge.token.TokenDb db = FModel.getMagicDb().getAllTokens();
        if (scripts == null) {
            scripts = new java.util.IdentityHashMap<>();
            for (final Map.Entry<String, CardRules> e : db.getRules().entrySet()) {
                scripts.putIfAbsent(e.getValue(), e.getKey());
            }
            tokenScripts = scripts;
        }
        if (!scripts.containsKey(rules)) {
            return null;
        }
        final ICardFace main = rules.getMainPart();
        final JsonObject o = new JsonObject();
        final String name = rules.getName().replaceAll("\\s*Token$", "");
        o.addProperty("name", name);
        o.addProperty("nameFr", translated(name));
        o.addProperty("cost", "");
        final String typeEn = rules.getType().toString();
        final String typeFr = CardTranslation.getTranslatedType(rules.getName(), typeEn);
        o.addProperty("typeLine", typeFr == null || typeFr.isEmpty() ? typeEn : typeFr);
        o.addProperty("text", rules.getOracleText());
        if (main != null && rules.getType().isCreature()) {
            o.addProperty("power", main.getPower());
            o.addProperty("toughness", main.getToughness());
        }
        o.addProperty("colors", GameSerializer.colors(rules.getColor()));
        try {
            final String script = scripts.get(rules);
            final forge.item.PaperToken token = script == null ? null : db.getToken(script);
            if (token != null) {
                o.addProperty("image", token.getImageKey(false));
            }
        } catch (final RuntimeException e) {
            // jeton sans impression connue : le cadre dessiné suffit
        }
        return o;
    }

    /** Sous-types d'artefacts des jetons (Trésor, Indice…) : leur nom imprimé en français. */
    private static final Map<String, String> TOKEN_ARTIFACTS = Map.ofEntries(
            Map.entry("Treasure", "Trésor"), Map.entry("Food", "Nourriture"), Map.entry("Clue", "Indice"),
            Map.entry("Blood", "Sang"), Map.entry("Gold", "Or"), Map.entry("Map", "Carte"), Map.entry("Powerstone", "Lithoforce"),
            Map.entry("Shard", "Éclat"), Map.entry("Junk", "Bric-à-brac"), Map.entry("Incubator", "Incubateur"),
            Map.entry("Equipment", "Équipement"), Map.entry("Vehicle", "Véhicule"), Map.entry("Role", "Rôle"),
            Map.entry("Aura", "Aura"), Map.entry("Mutagen", "Mutagène"), Map.entry("Lander", "Atterrisseur"));

    private static final String[][] COLOR_WORDS = {
        {"W", "blanc", "blanche", "white"}, {"U", "bleu", "bleue", "blue"}, {"B", "noir", "noire", "black"},
        {"R", "rouge", "rouge", "red"}, {"G", "vert", "verte", "green"}};

    private static volatile JsonArray tokenList;

    /**
     * Tous les jetons de Forge pour « Créer des jetons » de l'Atelier (lapin, trésor…) : [script, libellé, texte
     * français après « créez un jeton », texte anglais, mots-clés en anglais]. Les jetons perso n'y sont pas.
     */
    static JsonArray tokenList() {
        JsonArray list = tokenList;
        if (list != null) {
            return list;
        }
        final List<String[]> rows = new ArrayList<>();
        for (final Map.Entry<String, CardRules> e : FModel.getMagicDb().getAllTokens().getRules().entrySet()) {
            if (e.getKey().startsWith("atelier_")) {
                continue;
            }
            try {
                final String[] row = tokenRow(e.getKey(), e.getValue());
                if (row != null) {
                    rows.add(row);
                }
            } catch (final RuntimeException ex) {
                // jeton illisible : on le passe
            }
        }
        rows.sort(Comparator.comparing((String[] r) -> normalize(r[1])).thenComparing(r -> r[0]));
        list = new JsonArray();
        for (final String[] r : rows) {
            final JsonArray a = new JsonArray();
            for (final String x : r) {
                a.add(x);
            }
            list.add(a);
        }
        tokenList = list;
        return list;
    }

    private static String[] tokenRow(final String script, final CardRules rules) {
        final forge.card.CardType type = rules.getType();
        final ICardFace main = rules.getMainPart();
        final String name = rules.getName().replaceAll("\\s*Token$", "").trim();
        final String colors = GameSerializer.colors(rules.getColor());
        final List<String> masc = new ArrayList<>();
        final List<String> fem = new ArrayList<>();
        final List<String> en = new ArrayList<>();
        for (final String[] c : COLOR_WORDS) {
            if (colors.indexOf(c[0].charAt(0)) >= 0) {
                masc.add(c[1]);
                fem.add(c[2]);
                en.add(c[3]);
            }
        }
        final String colorM = masc.isEmpty() ? "incolore" : String.join(" et ", masc);
        final String colorF = fem.isEmpty() ? "incolore" : String.join(" et ", fem);
        final String colorEn = en.isEmpty() ? "colorless" : String.join(" and ", en);
        // Mots-clés simples (vol, célérité…) ; une autre capacité est signalée, le jeton agrandi la montre.
        final List<String> kwFr = new ArrayList<>();
        final List<String> kwEn = new ArrayList<>();
        boolean other = false;
        final String oracle = rules.getOracleText() == null ? "" : rules.getOracleText().replace("\\n", "\n");
        for (final String line : oracle.split("\n")) {
            final String l = line.replaceAll("\\([^)]*\\)", "").trim();
            if (l.isEmpty()) {
                continue;
            }
            for (final String part : l.split(",\\s*")) {
                final String fr = CustomCards.keywordFr(part);
                if (fr != null) {
                    kwFr.add(fr.toLowerCase(Locale.ROOT));
                    kwEn.add(part.trim().toLowerCase(Locale.ROOT));
                } else {
                    other = true;
                }
            }
        }
        final String withFr = kwFr.isEmpty() ? "" : " avec " + joinFr(kwFr.stream().map(Catalog::withArticle).toList());
        final String extra = other ? " (avec une capacité)" : "";
        if (type.isCreature() && main != null) {
            final List<String> subs = new ArrayList<>(type.getCreatureTypes());
            final List<String> subsFr = new ArrayList<>();
            for (final String sub : subs) {
                String fr = French.creatureType(sub);
                if (fr == null) {
                    fr = French.creatureTypeFr(sub);
                }
                subsFr.add(fr == null ? sub : fr);
            }
            final String pt = main.getPower() + "/" + main.getToughness();
            final String typesFr = String.join(" et ", subsFr);
            final String named = subs.isEmpty() || String.join(" ", subs).equals(name) ? "" : name + ", ";
            final boolean artifact = type.isArtifact();
            final String label = named + (typesFr.isEmpty() ? "Créature" : typesFr) + " " + pt + " " + colorM
                    + (kwFr.isEmpty() ? "" : ", " + String.join(", ", kwFr)) + extra;
            final String fr = (named.isEmpty() ? "" : name + ", ") + "de créature" + (artifact ? "-artefact" : "") + " " + pt + " "
                    + colorF + (typesFr.isEmpty() ? "" : " " + typesFr) + withFr;
            final String enText = (named.isEmpty() ? "" : name + ", ") + pt + " " + colorEn + (subs.isEmpty() ? "" : " " + String.join(" ", subs))
                    + (artifact ? " artifact" : "") + " creature";
            return new String[] {script, label, fr, enText, String.join(" and ", kwEn)};
        }
        // Trésor, Indice, Nourriture… : le nom du sous-type.
        final List<String> subs = new ArrayList<>();
        for (final String sub : type.getSubtypes()) {
            subs.add(sub);
        }
        final String sub = subs.isEmpty() ? name : String.join(" ", subs);
        final String subFr = subs.isEmpty() ? name : String.join(" ", subs.stream().map(x -> TOKEN_ARTIFACTS.getOrDefault(x, x)).toList());
        final String kind = type.isArtifact() ? "artefact" : type.isEnchantment() ? "enchantement" : type.isLand() ? "terrain" : "";
        final boolean namedOnly = !sub.equals(name);
        final List<String> notes = new ArrayList<>();
        if (!kind.isEmpty()) {
            notes.add(kind);
        }
        if (other) {
            notes.add("avec une capacité");
        }
        final String label = (namedOnly ? name + ", " : "") + subFr + (colors.isEmpty() ? "" : " " + colorM)
                + (kwFr.isEmpty() ? "" : ", " + String.join(", ", kwFr)) + (notes.isEmpty() ? "" : " (" + String.join(", ", notes) + ")");
        final String fr = (namedOnly ? name + ", " : "") + subFr + withFr;
        return new String[] {script, label, fr, (namedOnly ? name + ", " : "") + sub, String.join(" and ", kwEn)};
    }

    /** Mots-clés féminins (« avec la menace ») ; les autres prennent « le », ou « l' » devant une voyelle. */
    private static final java.util.Set<String> KW_FEMININE = java.util.Set.of("menace", "célérité", "portée", "vigilance",
            "double initiative", "défense talismanique", "parade", "protection", "toxicité", "flash", "résistance");

    private static String withArticle(final String k) {
        if (k.matches("^[aeiouyhéèêàâîïôûAEIOUYHÉ].*")) {
            return "l'" + k;
        }
        return (KW_FEMININE.contains(k) ? "la " : "le ") + k;
    }

    private static String joinFr(final List<String> words) {
        if (words.size() < 2) {
            return String.join("", words);
        }
        return String.join(", ", words.subList(0, words.size() - 1)) + " et " + words.get(words.size() - 1);
    }

    /** Parties d'une carte imprimées sur la carte elle-même, à lire avec le texte principal. */
    private static final java.util.EnumSet<CardSplitType> SECONDARY_SPELLS = java.util.EnumSet.of(
            CardSplitType.Adventure, CardSplitType.Omen, CardSplitType.Prepare);

    /** Les faces d'une carte qui en a plusieurs (recto et verso, deux moitiés, aventure) ; vide sinon. */
    private static List<ICardFace> faces(final CardRules rules) {
        final List<ICardFace> list = new ArrayList<>(2);
        if (rules.getOtherPart() != null && rules.getMainPart() != null) {
            list.add(rules.getMainPart());
            list.add(rules.getOtherPart());
        }
        return list;
    }

    /**
     * Traduction d'une face, null si elle manque ou est décalée dans le fichier de Forge (quelques moitiés de cartes
     * scindées ont leur texte à la place du type : « Glace|Engagez le permanent ciblé.|Piochez une carte. »).
     */
    private static String frenchType(final ICardFace face) {
        final String fr = CardTranslation.getTranslatedType(face.getName(), "");
        return fr == null || fr.isEmpty() || fr.endsWith(".") ? null : fr.replace(" : - ", " : ");
    }

    private static String faceType(final ICardFace face) {
        final String fr = frenchType(face);
        return fr == null ? face.getType().toString() : fr;
    }

    /**
     * Texte d'une face. modal : face d'une carte modale, dont la traduction de Forge reprend à la fin deux lignes de
     * l'autre face (son type et son coût, ou sa capacité de mana) ; on les retire quand le texte anglais en a deux de moins.
     */
    private static String faceText(final ICardFace face, final boolean modal, final boolean french) {
        if (!french || frenchType(face) == null) {
            return face.getOracleText();
        }
        final String fr = CardTranslation.getTranslatedOracle(face.getName());
        if (fr == null || fr.isEmpty()) {
            return face.getOracleText();
        }
        if (modal) {
            final int english = face.getOracleText().split("(\\\\n|\\r?\\n)+").length;
            final List<Integer> starts = new ArrayList<>();
            final Matcher m = Pattern.compile("(?m)^\\s*\\S").matcher(fr);
            while (m.find()) {
                starts.add(m.start());
            }
            if (starts.size() == english + 2) {
                return fr.substring(0, starts.get(english)).stripTrailing();
            }
        }
        return fr;
    }

    /** « Nom {coût} — type » puis le texte d'une moitié ou d'un sort d'aventure. */
    private static String halfText(final ICardFace face, final boolean french) {
        return halfText(face, french, CustomCards.frontOf(face.getName()) != null);
    }

    /** custom : le sort d'une carte perso (aventure, carte préparée), son type en français comme sur les cartes perso. */
    private static String halfText(final ICardFace face, final boolean french, final boolean custom) {
        final ManaCost cost = face.getManaCost();
        return (french ? translated(face.getName()) : face.getName())
                + (cost == null || cost.isNoCost() ? "" : " " + cost)
                + " — " + (french ? (custom ? CustomCards.typeLine(face.getType()) : faceType(face)) : face.getType().toString())
                + "\n" + faceText(face, false, french);
    }

    /** Une face seule (le verso d'une carte recto verso), avec son image ("" : cadre dessiné). */
    private static JsonObject faceJson(final CardRules rules, final ICardFace face, final String image) {
        final JsonObject o = new JsonObject();
        o.addProperty("name", face.getName());
        o.addProperty("nameFr", translated(face.getName()));
        final ManaCost cost = face.getManaCost();
        o.addProperty("cost", cost == null || cost.isNoCost() ? "" : cost.toString());
        o.addProperty("typeLine", faceType(face));
        o.addProperty("typeEn", face.getType().toString());
        o.addProperty("text", faceText(face, rules.getSplitType() == CardSplitType.Modal, true));
        o.addProperty("textEn", face.getOracleText());
        if (face.getType().isCreature()) {
            o.addProperty("power", face.getPower());
            o.addProperty("toughness", face.getToughness());
        }
        if (face.getType().isPlaneswalker()) {
            o.addProperty("loyalty", face.getInitialLoyalty());
        }
        o.addProperty("colors", GameSerializer.colors(face.getColor()));
        o.addProperty("image", image);
        return o;
    }

    static String translated(final String name) {
        final String fr = CardTranslation.getTranslatedName(name);
        return fr == null || fr.isEmpty() ? name : fr;
    }

    /** Séparateur des deux faces dans les listes : « // » (Forge, Archidekt), « / » (Moxfield) ou « /// ». */
    private static final Pattern FACE_SEPARATOR = Pattern.compile("\\s+/{1,3}\\s+");

    /**
     * Trouve une carte par son nom anglais ou français, avec ou sans accents, ou par celui de l'une de ses faces :
     * « Emeria's Call / Emeria, Shattered Skyclave » (export Moxfield), « Agadeem's Awakening // Agadeem, the
     * Undercrypt », ou la face arrière seule (« Insectile Aberration »).
     */
    private static boolean hasCreatureType(final PaperCard pc, final String type) {
        final CardRules rules = pc.getRules();
        final List<ICardFace> all = new ArrayList<>(2);
        if (rules.getMainPart() != null) {
            all.add(rules.getMainPart());
        }
        if (rules.getOtherPart() != null) {
            all.add(rules.getOtherPart());
        }
        for (final ICardFace face : all) {
            if (face.getType() != null && face.getType().isCreature() && face.getType().hasCreatureType(type)) {
                return true;
            }
            for (final String k : face.getKeywords()) {
                if ("Changeling".equals(k)) {
                    return true;
                }
            }
        }
        return false;
    }

    /** Types de créature de Forge (types perso compris), avec leur nom français quand Forge en a un : pour la recherche. */
    JsonArray creatureTypes() {
        final JsonArray out = new JsonArray();
        final forge.util.Localizer loc = forge.util.Localizer.getInstance();
        for (final String en : new java.util.TreeSet<>(forge.card.CardType.Constant.CREATURE_TYPES)) {
            final JsonObject o = new JsonObject();
            o.addProperty("en", en);
            String fr = French.creatureType(en);
            if (fr == null) {
                fr = French.creatureTypeFr(en);
            }
            if (fr == null) {
                final String key = "lbl" + en.replaceAll("[^A-Za-z0-9]", "");
                final String t = loc.getMessageorUseDefault(key, "");
                fr = t == null || t.isEmpty() || t.startsWith("lbl") ? en : t;
            }
            o.addProperty("fr", fr);
            out.add(o);
        }
        return out;
    }

    /** Nom anglais de la carte officielle qui s'appelle {@code name} en français (sans casse ni accents), ou null. */
    String officialFrench(final String name) {
        final String en = frenchToEnglish().get(normalize(name));
        if (en == null) {
            return null;
        }
        final CardRules r = FModel.getMagicDb().getCommonCards().getRules(en, false);
        return r != null && !r.isCustom() ? en : null;
    }

    PaperCard resolve(final String rawName) {
        final String name = rawName == null ? "" : rawName.trim();
        if (name.isEmpty()) {
            return null;
        }
        PaperCard pc = lookup(name);
        if (pc == null) {
            final String[] faces = FACE_SEPARATOR.split(name);
            for (int i = 0; pc == null && faces.length > 1 && i < faces.length; i++) {
                pc = lookup(faces[i]);
            }
        }
        return pc;
    }

    private PaperCard lookup(final String name) {
        PaperCard pc = tryCard(name);
        if (pc == null) {
            final String english = frenchToEnglish().get(normalize(name));
            if (english != null) {
                pc = tryCard(english);
            }
        }
        if (pc == null) {
            // Dernier essai : comparaison sans casse ni accents sur les noms anglais.
            final String wanted = normalize(name);
            for (final Entry e : index()) {
                if (normalize(e.nameEn()).equals(wanted)) {
                    return e.card();
                }
            }
        }
        return pc;
    }

    private static PaperCard tryCard(final String name) {
        try {
            return FModel.getMagicDb().getCommonCards().getCard(name);
        } catch (final RuntimeException e) {
            return null;
        }
    }

    // ------------------------------------------------------------------ decks

    private static IStorage<Deck> storage(final String format) {
        return "constructed".equals(format) ? FModel.getDecks().getConstructed() : FModel.getDecks().getCommander();
    }

    JsonElement listDecks() {
        final JsonObject result = new JsonObject();
        final JsonArray mine = new JsonArray();
        for (final String format : List.of("commander", "constructed")) {
            for (final Deck d : storage(format)) {
                final JsonObject o = new JsonObject();
                o.addProperty("key", format + ":" + d.getName());
                o.addProperty("name", d.getName());
                o.addProperty("format", format);
                o.addProperty("count", d.getAllCardsInASinglePool(true, false).countAll());
                o.addProperty("identity", identity(d));
                final JsonArray commanders = new JsonArray();
                if (d.has(DeckSection.Commander)) {
                    for (final Map.Entry<PaperCard, Integer> e : d.get(DeckSection.Commander)) {
                        commanders.add(translated(e.getKey().getName()));
                    }
                    if (d.get(DeckSection.Commander).countAll() > 0) {
                        addDeckImage(o, d.get(DeckSection.Commander).toFlatList().get(0));
                    }
                }
                o.add("commanders", commanders);
                mine.add(o);
            }
        }
        result.add("decks", mine);
        result.add("precons", precons());
        return result;
    }

    /**
     * Image d'une tuile de deck : celle du commandant. Un commandant perso n'a pas d'image de carte : son illustration
     * de l'Atelier (s'il en a une) la remplace, recadrée autrement par l'interface (clé « custom: »).
     */
    static void addDeckImage(final JsonObject o, final PaperCard commander) {
        final String name = commander.getName();
        if (commander.getRules().isCustom() || CustomCards.isCustom(name)) {
            final String art = CustomCards.artKey(name);
            if (art != null) {
                o.addProperty("image", art);
            }
            return;
        }
        o.addProperty("image", commander.getImageKey(false));
    }

    private JsonArray preconCache;

    /** Préconstruits Commander, avec leur commandant (nom et image) pour reconnaître chaque deck. Calculé une fois. */
    private synchronized JsonArray precons() {
        if (preconCache != null) {
            return preconCache;
        }
        final JsonArray precons = new JsonArray();
        for (final JsonElement e : preconListing()) {
            final JsonObject o = e.getAsJsonObject().deepCopy();
            if (o.has("commandersEn")) {
                // Les noms français relus maintenant (les textes français des cartes récentes arrivent après coup).
                final JsonArray commanders = new JsonArray();
                for (final JsonElement n : o.getAsJsonArray("commandersEn")) {
                    commanders.add(translated(n.getAsString()));
                }
                o.remove("commandersEn");
                o.add("commanders", commanders);
            }
            precons.add(o);
        }
        preconCache = precons;
        return precons;
    }

    /**
     * Les préconstruits pour la liste des decks (couleurs, commandants en anglais, image) : livrés avec l'appli ou gardés
     * sur l'appareil avec l'analyse des préconstruits (voir {@link Precons}), sinon calculés (chaque deck est lu).
     */
    static JsonArray preconListing() {
        final JsonArray kept = Precons.listing();
        if (kept != null) {
            return kept;
        }
        final JsonArray precons = new JsonArray();
        for (final DeckProxy proxy : DeckProxy.getAllCommanderPreconDecks()) {
            final JsonObject o = new JsonObject();
            o.addProperty("key", "precon:" + proxy.getName());
            o.addProperty("name", proxy.getName());
            o.addProperty("format", "commander");
            o.addProperty("identity", GameSerializer.colors(proxy.getColorIdentity()));
            try {
                final Deck d = proxy.getDeck();
                if (d != null && d.has(DeckSection.Commander) && d.get(DeckSection.Commander).countAll() > 0) {
                    final JsonArray commanders = new JsonArray();
                    for (final Map.Entry<PaperCard, Integer> e : d.get(DeckSection.Commander)) {
                        commanders.add(e.getKey().getName());
                    }
                    o.add("commandersEn", commanders);
                    addDeckImage(o, d.get(DeckSection.Commander).toFlatList().get(0));
                }
            } catch (final RuntimeException e) {
                // Deck illisible : la tuile reste sans illustration.
            }
            precons.add(o);
        }
        Precons.saveListing(precons);
        return precons;
    }

    // ------------------------------------------------------------------ decks aléatoires préparés d'avance

    /**
     * Decks Commander aléatoires générés d'avance, en fond : Forge passe toute la base de cartes au crible pour chacun
     * (une demi-seconde sur ordinateur, plusieurs sur téléphone), et une partie à quatre en demande quatre. La partie
     * démarre ainsi tout de suite ; la réserve se reconstitue un peu après, pendant que l'on joue.
     */
    private static final int RANDOM_POOL = 4;
    /** Une partie est-elle en cours (réglé par le pont) ? La réserve de decks attend alors la fin. */
    volatile java.util.function.BooleanSupplier inMatch = () -> false;
    private final java.util.concurrent.ConcurrentLinkedQueue<Deck> randomPool = new java.util.concurrent.ConcurrentLinkedQueue<>();
    private final java.util.concurrent.atomic.AtomicBoolean refilling = new java.util.concurrent.atomic.AtomicBoolean();
    private final java.util.concurrent.ScheduledExecutorService deckMaker = java.util.concurrent.Executors.newSingleThreadScheduledExecutor(r -> {
        final Thread t = new Thread(r, "atclaude-decks");
        t.setDaemon(true);
        t.setPriority(Thread.MIN_PRIORITY);
        return t;
    });

    /** Un deck Commander aléatoire : de la réserve s'il y en a, sinon généré tout de suite. */
    Deck randomCommander() {
        final Deck deck = randomPool.poll();
        refillRandomPool(20);
        return deck != null ? deck : DeckgenUtil.generateCommanderDeck(true, GameType.Commander);
    }

    /** Complète la réserve de decks aléatoires, dans delaySeconds secondes (0 : tout de suite). */
    void refillRandomPool(final int delaySeconds) {
        refillRandomPool(delaySeconds, RANDOM_POOL);
    }

    /**
     * Complète la réserve jusqu'à target decks. Au démarrage : un seul tout de suite (la première partie rapide), les
     * autres une minute plus tard, quand l'appli n'a plus rien d'autre à préparer (chaque deck coûte plusieurs secondes
     * de calcul sur un téléphone).
     */
    void refillRandomPool(final int delaySeconds, final int target) {
        if (!refilling.compareAndSet(false, true)) {
            return;
        }
        deckMaker.schedule(() -> {
            try {
                while (randomPool.size() < target && ForgeRuntime.isReady()) {
                    if (inMatch.getAsBoolean()) {
                        // Pendant une partie, le processeur va à l'IA et à l'affichage : la réserve attend la fin.
                        deckMaker.schedule(() -> refillRandomPool(0, target), 20, java.util.concurrent.TimeUnit.SECONDS);
                        return;
                    }
                    randomPool.add(DeckgenUtil.generateCommanderDeck(true, GameType.Commander));
                }
            } catch (final RuntimeException e) {
                e.printStackTrace();
            } finally {
                refilling.set(false);
                if (target < RANDOM_POOL) {
                    refillRandomPool(60, RANDOM_POOL);
                }
            }
        }, delaySeconds, java.util.concurrent.TimeUnit.SECONDS);
    }

    /** Clé « commander:Nom », « constructed:Nom », « precon:Nom » ou « random ». */
    Deck deckFromKey(final String key) {
        if ("random".equals(key)) {
            return randomCommander();
        }
        if ("randomConstructed".equals(key)) {
            return DeckgenUtil.getRandomColorDeck(true);
        }
        final int colon = key.indexOf(':');
        if (colon < 0) {
            throw new IllegalArgumentException("Deck inconnu : " + key);
        }
        final String kind = key.substring(0, colon);
        final String name = key.substring(colon + 1);
        if ("career".equals(kind)) {
            return Career.deck(this, name);
        }
        if ("precon".equals(kind)) {
            for (final DeckProxy proxy : DeckProxy.getAllCommanderPreconDecks()) {
                if (proxy.getName().equals(name)) {
                    return proxy.getDeck();
                }
            }
            throw new IllegalArgumentException("Deck préconstruit introuvable : " + name);
        }
        final Deck deck = storage(kind).get(name);
        if (deck == null) {
            throw new IllegalArgumentException("Deck introuvable : " + name);
        }
        return deck;
    }

    JsonElement loadDeck(final String key) {
        final Deck deck = deckFromKey(key);
        final String format = key.startsWith("constructed:") ? "constructed" : "commander";
        return deckJson(deck, format);
    }

    JsonElement randomCommanderDeck() {
        return deckJson(randomCommander(), "commander");
    }

    static JsonObject deckJson(final Deck deck, final String format) {
        final JsonObject o = new JsonObject();
        o.addProperty("name", deck.getName());
        o.addProperty("format", format);
        final JsonObject sections = new JsonObject();
        sections.add("commander", sectionJson(deck.has(DeckSection.Commander) ? deck.get(DeckSection.Commander) : null));
        sections.add("main", sectionJson(deck.getMain()));
        sections.add("side", sectionJson(deck.has(DeckSection.Sideboard) ? deck.get(DeckSection.Sideboard) : null));
        o.add("sections", sections);
        return o;
    }

    private static JsonArray sectionJson(final CardPool pool) {
        final JsonArray list = new JsonArray();
        if (pool == null) {
            return list;
        }
        final Map<String, Integer> counts = new LinkedHashMap<>();
        final Map<String, PaperCard> cards = new HashMap<>();
        for (final Map.Entry<PaperCard, Integer> e : pool) {
            final String name = e.getKey().getName();
            counts.merge(name, e.getValue(), Integer::sum);
            cards.putIfAbsent(name, e.getKey());
        }
        for (final Map.Entry<String, Integer> e : counts.entrySet()) {
            final JsonObject line = new JsonObject();
            line.addProperty("count", e.getValue());
            line.add("card", paperJson(cards.get(e.getKey())));
            list.add(line);
        }
        return list;
    }

    /** Construit un deck Forge depuis le JSON de l'interface. Les cartes inconnues sont signalées. */
    Deck deckFromJson(final JsonObject json, final List<String> unknown) {
        final Deck deck = new Deck(str(json, "name").isEmpty() ? "Sans nom" : str(json, "name"));
        final JsonObject sections = json.getAsJsonObject("sections");
        for (final String key : List.of("commander", "main", "side")) {
            if (sections == null || !sections.has(key)) {
                continue;
            }
            final DeckSection section = switch (key) {
                case "commander" -> DeckSection.Commander;
                case "side" -> DeckSection.Sideboard;
                default -> DeckSection.Main;
            };
            for (final JsonElement e : sections.getAsJsonArray(key)) {
                final JsonObject line = e.getAsJsonObject();
                final String name = line.has("name") ? line.get("name").getAsString()
                        : line.getAsJsonObject("card").get("name").getAsString();
                final int count = line.has("count") ? line.get("count").getAsInt() : 1;
                final PaperCard pc = printing(line, name);
                if (pc == null) {
                    unknown.add(name);
                    continue;
                }
                deck.getOrCreate(section).add(pc, count);
            }
        }
        return deck;
    }

    /** L'impression demandée par une ligne de deck (édition et illustration de sa carte), sinon celle par défaut. */
    private PaperCard printing(final JsonObject line, final String name) {
        final JsonObject card = line.has("card") && line.get("card").isJsonObject() ? line.getAsJsonObject("card") : null;
        if (card != null && card.has("set") && !card.get("set").isJsonNull()) {
            final String set = card.get("set").getAsString();
            final int art = card.has("art") ? card.get("art").getAsInt() : 0;
            final PaperCard exact = art > 0 ? FModel.getMagicDb().getCommonCards().getCard(name, set, art)
                    : FModel.getMagicDb().getCommonCards().getCard(name, set);
            if (exact != null) {
                return exact;
            }
        }
        return resolve(name);
    }

    /** Toutes les impressions d'une carte, les plus récentes d'abord, pour choisir son illustration. */
    JsonElement prints(final String rawName) {
        final PaperCard pc = resolve(rawName);
        if (pc == null) {
            throw new IllegalArgumentException("Carte inconnue : " + rawName);
        }
        final forge.card.CardEdition.Collection editions = FModel.getMagicDb().getEditions();
        final List<PaperCard> all = new ArrayList<>(FModel.getMagicDb().getCommonCards().getAllCards(pc.getName()));
        final Map<String, java.util.Date> dates = new HashMap<>();
        for (final PaperCard p : all) {
            final forge.card.CardEdition ed = editions.get(p.getEdition());
            dates.put(p.getEdition(), ed == null || ed.getDate() == null ? new java.util.Date(0) : ed.getDate());
        }
        // Les réimpressions de l'Atelier d'abord, puis les plus récentes.
        all.removeIf(p -> Reprints.EDITION.equals(p.getEdition()) && Reprints.of(p) == null);
        all.sort(Comparator.comparing((PaperCard p) -> !Reprints.EDITION.equals(p.getEdition()))
                .thenComparing(Comparator.comparing((PaperCard p) -> dates.get(p.getEdition())).reversed())
                .thenComparing(PaperCard::getArtIndex));
        final JsonArray list = new JsonArray();
        for (final PaperCard p : all) {
            final JsonObject o = paperJson(p);
            final forge.card.CardEdition ed = editions.get(p.getEdition());
            o.addProperty("setName", ed == null ? p.getEdition() : ed.getName());
            if ("USER".equals(p.getEdition())) {
                // La carte perso elle-même (à côté de ses réimpressions).
                o.addProperty("setName", "Carte perso (Atelier)");
                o.addProperty("setLabel", "Atelier");
            }
            if (o.has("reprint")) {
                // Réimpression : son extension perso (ou l'Atelier), son code.
                final JsonObject cs = o.has("cset") ? o.getAsJsonObject("cset") : null;
                o.addProperty("setName", cs != null ? cs.get("name").getAsString() + " (Atelier)" : "Réimpression de l'Atelier");
                o.addProperty("setLabel", cs != null ? cs.get("code").getAsString() : "Atelier");
            }
            o.addProperty("year", ed == null || ed.getDate() == null ? "" : String.valueOf(1900 + ed.getDate().getYear()));
            list.add(o);
        }
        final JsonObject result = new JsonObject();
        result.addProperty("name", pc.getName());
        result.add("prints", list);
        return result;
    }

    private volatile JsonArray editionList;

    /** Extensions qui ont des cartes, les plus récentes d'abord (filtre de la recherche). */
    JsonElement editions() {
        JsonArray list = editionList;
        if (list != null) {
            return list;
        }
        final List<forge.card.CardEdition> eds = new ArrayList<>();
        for (final forge.card.CardEdition ed : FModel.getMagicDb().getEditions()) {
            if (ed.getType() != forge.card.CardEdition.Type.CUSTOM_SET && !ed.getAllCardsInSet().isEmpty()) {
                eds.add(ed);
            }
        }
        eds.sort(Comparator.comparing((forge.card.CardEdition ed) -> ed.getDate() == null ? new java.util.Date(0) : ed.getDate()).reversed());
        list = new JsonArray();
        for (final forge.card.CardEdition ed : eds) {
            final JsonObject o = new JsonObject();
            o.addProperty("code", ed.getCode());
            o.addProperty("name", ed.getName());
            o.addProperty("year", ed.getDate() == null ? "" : String.valueOf(1900 + ed.getDate().getYear()));
            o.addProperty("type", ed.getType().name());
            o.addProperty("count", ed.getAllCardsInSet().size());
            list.add(o);
        }
        editionList = list;
        return list;
    }

    JsonElement saveDeck(final JsonObject json) {
        final List<String> unknown = new ArrayList<>();
        final Deck deck = deckFromJson(json, unknown);
        if (!unknown.isEmpty()) {
            throw new IllegalArgumentException("Cartes inconnues : " + String.join(", ", unknown));
        }
        final String format = str(json, "format").isEmpty() ? "commander" : str(json, "format");
        final String previous = str(json, "previousName");
        final IStorage<Deck> storage = storage(format);
        if (!previous.isEmpty() && !previous.equals(deck.getName()) && storage.contains(previous)) {
            storage.delete(previous);
        }
        storage.add(deck);
        final JsonObject o = new JsonObject();
        o.addProperty("key", format + ":" + deck.getName());
        return o;
    }

    void deleteDeck(final String key) {
        final int colon = key.indexOf(':');
        if (colon < 0 || key.startsWith("precon:")) {
            throw new IllegalArgumentException("Ce deck ne peut pas être supprimé.");
        }
        storage(key.substring(0, colon)).delete(key.substring(colon + 1));
    }

    JsonElement validate(final JsonObject json) {
        final List<String> unknown = new ArrayList<>();
        final Deck deck = deckFromJson(json, unknown);
        final String format = str(json, "format").isEmpty() ? "commander" : str(json, "format");
        final JsonObject o = new JsonObject();
        final JsonArray problems = new JsonArray();
        if (!unknown.isEmpty()) {
            problems.add("Cartes inconnues : " + String.join(", ", unknown));
        }
        final DeckFormat deckFormat = "constructed".equals(format) ? DeckFormat.Constructed : DeckFormat.Commander;
        final String problem = deckFormat.getDeckConformanceProblem(deck);
        if (problem != null) {
            problems.add(problem);
        }
        if (bool(json, "career")) {
            final List<String> lack = Career.missing(deck);
            if (!lack.isEmpty()) {
                problems.add("Cartes absentes de ta collection : " + String.join(", ", lack.subList(0, Math.min(15, lack.size()))) + (lack.size() > 15 ? "…" : ""));
            }
        }
        o.add("problems", problems);
        o.addProperty("count", deck.getAllCardsInASinglePool(true, false).countAll());
        o.addProperty("identity", identity(deck));
        return o;
    }

    /** Analyse d'un deck (bracket, puissance, rôles des cartes) : le deck en cours d'édition ou un deck par sa clé. */
    JsonElement analyze(final JsonObject m) {
        final Deck deck;
        final boolean commander;
        if (m.has("deck") && m.get("deck").isJsonObject()) {
            final JsonObject json = m.getAsJsonObject("deck");
            deck = deckFromJson(json, new ArrayList<>());
            commander = !"constructed".equals(str(json, "format"));
        } else {
            final String key = str(m, "key");
            if (key.isEmpty() || key.startsWith("random")) {
                throw new IllegalArgumentException("Deck aléatoire : rien à analyser avant la partie.");
            }
            deck = deckFromKey(key);
            commander = !key.startsWith("constructed:");
        }
        return DeckAnalyzer.analyze(deck, commander);
    }

    /** Résumés déjà calculés : clé du deck → (contenu, résumé). */
    private final Map<String, Object[]> summaries = new java.util.concurrent.ConcurrentHashMap<>();

    /** Bracket et puissance de plusieurs decks (tuiles, salon). Les decks inchangés ne sont pas réanalysés. */
    JsonElement deckSummaries(final JsonArray keys) {
        final JsonObject out = new JsonObject();
        for (final JsonElement e : keys) {
            final String key = e.getAsString();
            if (key.startsWith("random")) {
                continue;
            }
            try {
                final Deck deck = deckFromKey(key);
                final List<String> lines = new ArrayList<>();
                for (final Map.Entry<PaperCard, Integer> c : deck.getAllCardsInASinglePool(true, false)) {
                    lines.add(c.getKey().getName() + "×" + c.getValue());
                }
                java.util.Collections.sort(lines);
                final String signature = String.join("|", lines);
                final Object[] hit = summaries.get(key);
                if (hit != null && hit[0].equals(signature)) {
                    out.add(key, (JsonObject) hit[1]);
                    continue;
                }
                final JsonObject a = DeckAnalyzer.analyze(deck, !key.startsWith("constructed:"));
                final JsonObject summary = new JsonObject();
                summary.add("bracket", a.getAsJsonObject("bracket").deepCopy());
                summary.getAsJsonObject("bracket").remove("reasons");
                summary.add("power", a.getAsJsonObject("power").deepCopy());
                summary.getAsJsonObject("power").remove("factors");
                summaries.put(key, new Object[]{signature, summary});
                out.add(key, summary);
            } catch (final RuntimeException ex) {
                // deck illisible ou supprimé entre-temps : pas de pastille
            }
        }
        return out;
    }

    /** Identité de couleur d'un deck : union des identités de ses cartes, commandant compris. */
    static String identity(final Deck deck) {
        int mask = 0;
        for (final Map.Entry<PaperCard, Integer> e : deck.getAllCardsInASinglePool(true, false)) {
            mask |= e.getKey().getRules().getColorIdentity().getColor();
        }
        return GameSerializer.colors(ColorSet.fromMask(mask));
    }

    // ------------------------------------------------------------------ import

    /** Lit une liste au format texte (Moxfield, Arena, Archidekt…) et renvoie un deck au format de l'interface. */
    JsonElement parseDeckText(final String text, final String name) {
        final Map<String, Map<String, Integer>> sections = new LinkedHashMap<>();
        sections.put("commander", new LinkedHashMap<>());
        sections.put("main", new LinkedHashMap<>());
        sections.put("side", new LinkedHashMap<>());
        final JsonArray unknown = new JsonArray();
        final Map<String, PaperCard> prints = new HashMap<>();
        String section = "main";
        String deckName = name;
        boolean blankAfterMain = false;
        for (final String raw : text.split("\\R")) {
            String line = raw.trim();
            if (line.isEmpty()) {
                // Export Moxfield « MTGA » : le commandant arrive seul après une ligne vide.
                blankAfterMain = !sections.get("main").isEmpty();
                continue;
            }
            if (line.startsWith("#") || line.startsWith("//")) {
                continue;
            }
            if (line.toLowerCase(Locale.ROOT).startsWith("name ")) {
                deckName = line.substring(5).trim();
                continue;
            }
            final String header = line.replaceAll("\\s*\\(\\d+\\)\\s*$", "").replaceAll(":$", "").trim().toLowerCase(Locale.ROOT);
            if (SECTIONS.containsKey(header)) {
                section = SECTIONS.get(header);
                blankAfterMain = false;
                continue;
            }
            String target = section;
            if (line.startsWith("SB:")) {
                target = "side";
                line = line.substring(3).trim();
            }
            final Matcher m = DECK_LINE.matcher(line);
            if (!m.matches()) {
                unknown.add(line);
                continue;
            }
            final boolean commanderTag = line.contains("*CMDR*");
            final String cardName = cleanName(m.group(2));
            final PaperCard base = resolve(cardName);
            if (base == null) {
                unknown.add(line);
                continue;
            }
            if (commanderTag) {
                target = "commander";
            }
            // L'impression indiquée (« (CMM) 400 ») : la bonne illustration, pas la plus récente.
            final PaperCard pc = printingOf(base, m.group(2));
            final String key = pc.getName() + PRINT_SEP + pc.getEdition() + PRINT_SEP + pc.getArtIndex();
            prints.put(key, pc);
            sections.get(target).merge(key, Integer.parseInt(m.group(1)), Integer::sum);
            if (blankAfterMain && target.equals("main")) {
                blankAfterMain = false;
            }
        }
        // Sans section Commandant, une dernière ligne seule et légendaire après un blanc est le commandant (export MTGA).
        if (sections.get("commander").isEmpty()) {
            guessCommander(text, sections, prints);
        }
        // Le deck prend le nom de son commandant (des deux, avec un partenaire).
        final List<String> commanders = new ArrayList<>();
        for (final String key : sections.get("commander").keySet()) {
            commanders.add(translated(prints.get(key).getName()));
        }
        if (!commanders.isEmpty()) {
            deckName = String.join(" & ", commanders);
        }
        final JsonObject deck = new JsonObject();
        deck.addProperty("name", deckName == null || deckName.isEmpty() ? "Deck importé" : deckName);
        deck.addProperty("format", "commander");
        final JsonObject out = new JsonObject();
        for (final Map.Entry<String, Map<String, Integer>> s : sections.entrySet()) {
            final JsonArray list = new JsonArray();
            for (final Map.Entry<String, Integer> e : s.getValue().entrySet()) {
                final JsonObject line = new JsonObject();
                line.addProperty("count", e.getValue());
                line.add("card", paperJson(prints.get(e.getKey())));
                list.add(line);
            }
            out.add(s.getKey(), list);
        }
        deck.add("sections", out);
        final JsonObject result = new JsonObject();
        result.add("deck", deck);
        result.add("unknown", unknown);
        return result;
    }

    private void guessCommander(final String text, final Map<String, Map<String, Integer>> sections, final Map<String, PaperCard> prints) {
        final String[] blocks = text.trim().split("\\R\\s*\\R");
        if (blocks.length < 2) {
            return;
        }
        final String last = blocks[blocks.length - 1].trim();
        final String[] lines = last.split("\\R");
        if (lines.length > 2) {
            return;
        }
        final List<String> names = new ArrayList<>();
        for (final String l : lines) {
            final Matcher m = DECK_LINE.matcher(l.trim());
            if (!m.matches() || !"1".equals(m.group(1))) {
                return;
            }
            final PaperCard base = resolve(cleanName(m.group(2)));
            if (base == null || !DeckFormat.Commander.isLegalCommanderPredicate().test(base)) {
                return;
            }
            final PaperCard pc = printingOf(base, m.group(2));
            final String key = pc.getName() + PRINT_SEP + pc.getEdition() + PRINT_SEP + pc.getArtIndex();
            prints.put(key, pc);
            names.add(key);
        }
        for (final String n : names) {
            final Map<String, Integer> main = sections.get("main");
            final Integer count = main.get(n);
            if (count != null) {
                if (count <= 1) main.remove(n); else main.put(n, count - 1);
            }
            sections.get("commander").put(n, 1);
        }
    }

    private static final String PRINT_SEP = "\u0001";
    /** « Sol Ring (CMM) 400 *F* » : édition (code Scryfall) et numéro de collection. */
    private static final Pattern PRINT = Pattern.compile("\\(([A-Za-z0-9]{2,6})\\)(?:\\s+([0-9A-Za-z★†\\-]+))?");
    private static volatile Map<String, String> editionCodes;

    /** Code d'édition de Forge pour un code Scryfall, Forge ou un alias (« cmm », « PLST »...). */
    private static String editionCode(final String code) {
        Map<String, String> codes = editionCodes;
        if (codes == null) {
            codes = new HashMap<>();
            final Iterable<forge.card.CardEdition> editions = FModel.getMagicDb().getEditions();
            // Par ordre de priorité : code de Forge, code Scryfall, puis anciens codes et alias.
            for (final forge.card.CardEdition ed : editions) {
                codes.put(ed.getCode().toLowerCase(Locale.ROOT), ed.getCode());
            }
            for (final forge.card.CardEdition ed : editions) {
                try {
                    codes.putIfAbsent(ed.getScryfallCode(), ed.getCode());
                } catch (final RuntimeException e) {
                    // édition sans code Scryfall
                }
            }
            for (final forge.card.CardEdition ed : editions) {
                for (final String c : new String[]{ed.getCode2(), ed.getAlias()}) {
                    if (c != null && !c.isEmpty()) {
                        codes.putIfAbsent(c.toLowerCase(Locale.ROOT), ed.getCode());
                    }
                }
            }
            editionCodes = codes;
        }
        return codes.get(code.toLowerCase(Locale.ROOT));
    }

    /** L'impression d'une carte désignée dans une ligne de liste (édition, numéro), sinon celle par défaut. */
    private static PaperCard printingOf(final PaperCard base, final String text) {
        final Matcher m = PRINT.matcher(text);
        if (!m.find()) {
            return base;
        }
        final String set = editionCode(m.group(1));
        if (set == null) {
            return base;
        }
        final forge.card.CardDb db = FModel.getMagicDb().getCommonCards();
        // CardDb rend une autre impression quand celle-ci manque : on ne garde que la bonne édition.
        PaperCard exact = m.group(2) == null ? null : db.getCard(base.getName(), set, m.group(2));
        if (exact == null || !set.equals(exact.getEdition()) || !m.group(2).equalsIgnoreCase(exact.getCollectorNumber())) {
            exact = db.getCard(base.getName(), set);
        }
        if (exact == null || !exact.getName().equals(base.getName()) || !set.equals(exact.getEdition())) {
            return base;
        }
        try {
            // Illustration voulue : les images (françaises comprises) suivront cette impression précise.
            ArtChoices.choose(exact.getImageKey(false));
        } catch (final RuntimeException e) {
            // impression sans clé d'image : la carte reste importée
        }
        return exact;
    }

    /** « Sol Ring (C21) 263 *F* » devient « Sol Ring ». */
    private static String cleanName(final String text) {
        String name = text;
        final int paren = name.indexOf(" (");
        if (paren > 0) {
            name = name.substring(0, paren);
        }
        name = name.replaceAll("\\s+\\*[^*]*\\*", "").replaceAll("\\s+\\[[^]]*]", "");
        return name.trim();
    }

    /**
     * Récupère un deck public Moxfield. Moxfield n'a pas d'API publique officielle : ce lien peut être
     * refusé à tout moment, l'import par texte reste la solution de secours.
     */
    JsonElement fetchMoxfield(final String url) {
        final Matcher m = MOXFIELD_ID.matcher(url);
        if (!m.find()) {
            throw new IllegalArgumentException("Lien Moxfield non reconnu (attendu : https://www.moxfield.com/decks/...)");
        }
        final String id = m.group(1);
        IOException last = null;
        for (final String api : List.of(Moxfield.API + "v3/decks/all/", Moxfield.API + "v2/decks/all/")) {
            try {
                final JsonObject root = JsonParser.parseString(Moxfield.get(api + id)).getAsJsonObject();
                return parseDeckText(moxfieldToText(root), root.has("name") ? root.get("name").getAsString() : "Deck Moxfield");
            } catch (final IOException e) {
                last = e;
            }
        }
        throw new IllegalStateException("Moxfield a refusé la demande (" + (last == null ? "?" : last.getMessage())
                + "). Sur Moxfield : Exporter > Copier en texte, puis colle la liste ici.");
    }

    private static String moxfieldToText(final JsonObject root) {
        final StringBuilder sb = new StringBuilder();
        final JsonObject boards = root.has("boards") ? root.getAsJsonObject("boards") : root;
        // Section Moxfield, puis titre de section du format texte.
        final String[][] sections = {
            {"commanders", "Commander"}, {"mainboard", "Deck"}, {"companions", "Sideboard"}, {"sideboard", "Sideboard"},
        };
        for (final String[] board : sections) {
            if (!boards.has(board[0]) || !boards.get(board[0]).isJsonObject()) {
                continue;
            }
            JsonObject cards = boards.getAsJsonObject(board[0]);
            if (cards.has("cards") && cards.get("cards").isJsonObject()) {
                cards = cards.getAsJsonObject("cards");
            }
            sb.append(board[1]).append('\n');
            for (final Map.Entry<String, JsonElement> e : cards.entrySet()) {
                final JsonObject entry = e.getValue().getAsJsonObject();
                final int quantity = entry.has("quantity") ? entry.get("quantity").getAsInt() : 1;
                final JsonObject card = entry.has("card") && entry.get("card").isJsonObject() ? entry.getAsJsonObject("card") : null;
                final String name = card != null ? card.get("name").getAsString() : e.getKey();
                sb.append(quantity).append(' ').append(name);
                // L'impression choisie sur Moxfield (édition Scryfall, numéro de collection).
                if (card != null && card.has("set") && card.get("set").isJsonPrimitive()) {
                    sb.append(" (").append(card.get("set").getAsString().toUpperCase(Locale.ROOT)).append(')');
                    if (card.has("cn") && card.get("cn").isJsonPrimitive()) {
                        sb.append(' ').append(card.get("cn").getAsString());
                    }
                }
                sb.append('\n');
            }
        }
        return sb.toString();
    }

    // ------------------------------------------------------------------ outils

    static String normalize(final String s) {
        if (s == null) {
            return "";
        }
        // Texte tout en ASCII (la plupart des noms et textes anglais) : ni accent ni apostrophe typographique à traiter.
        boolean ascii = true;
        for (int i = 0, n = s.length(); i < n; i++) {
            if (s.charAt(i) >= 0x80) {
                ascii = false;
                break;
            }
        }
        if (ascii) {
            return s.toLowerCase(Locale.ROOT).trim();
        }
        // Lettres latines (é, ç, œ, ł…) et apostrophe typographique : chaque caractère par une table faite une fois.
        boolean latin = true;
        for (int i = 0, n = s.length(); i < n; i++) {
            final char c = s.charAt(i);
            if (c >= LATIN.length && c != '’') {
                latin = false;
                break;
            }
        }
        if (latin) {
            final StringBuilder sb = new StringBuilder(s.length());
            for (int i = 0, n = s.length(); i < n; i++) {
                final char c = s.charAt(i);
                sb.append(c == '’' ? "'" : LATIN[c]);
            }
            return sb.toString().trim();
        }
        // Sinon : lettres décomposées, accents (marques combinantes, \p{M}) retirés un à un, sans expression régulière.
        final String decomposed = Normalizer.normalize(s, Normalizer.Form.NFD);
        final StringBuilder sb = new StringBuilder(decomposed.length());
        for (int i = 0, n = decomposed.length(); i < n; ) {
            final int cp = decomposed.codePointAt(i);
            final int type = Character.getType(cp);
            if (type != Character.NON_SPACING_MARK && type != Character.COMBINING_SPACING_MARK && type != Character.ENCLOSING_MARK) {
                sb.appendCodePoint(cp);
            }
            i += Character.charCount(cp);
        }
        return sb.toString().toLowerCase(Locale.ROOT).replace('’', '\'').trim();
    }

    /** Chaque caractère latin (jusqu'à U+017F) tel que {@link #normalize} l'écrit : sans accent, en minuscule. */
    private static final String[] LATIN = new String[0x180];

    static {
        for (char c = 0; c < LATIN.length; c++) {
            final String decomposed = Normalizer.normalize(String.valueOf(c), Normalizer.Form.NFD);
            final StringBuilder sb = new StringBuilder();
            for (int i = 0; i < decomposed.length(); i++) {
                final int type = Character.getType(decomposed.charAt(i));
                if (type != Character.NON_SPACING_MARK && type != Character.COMBINING_SPACING_MARK && type != Character.ENCLOSING_MARK) {
                    sb.append(decomposed.charAt(i));
                }
            }
            LATIN[c] = sb.toString().toLowerCase(Locale.ROOT);
        }
    }

    /** Un tableau de textes de la requête (vide s'il manque). */
    private static List<String> strings(final JsonObject o, final String key) {
        final List<String> out = new ArrayList<>();
        if (o.has(key) && o.get(key).isJsonArray()) {
            for (final JsonElement e : o.getAsJsonArray(key)) {
                if (e.isJsonPrimitive()) {
                    out.add(e.getAsString());
                }
            }
        }
        return out;
    }

    private static String str(final JsonObject o, final String key) {
        return o != null && o.has(key) && !o.get(key).isJsonNull() ? o.get(key).getAsString() : "";
    }

    private static String upper(final JsonObject o, final String key) {
        if (o == null || !o.has(key)) {
            return "";
        }
        final JsonElement e = o.get(key);
        if (e.isJsonArray()) {
            final StringBuilder sb = new StringBuilder();
            for (final JsonElement c : e.getAsJsonArray()) {
                sb.append(c.getAsString());
            }
            return sb.toString().toUpperCase(Locale.ROOT);
        }
        return e.getAsString().toUpperCase(Locale.ROOT);
    }

    private static boolean bool(final JsonObject o, final String key) {
        return o != null && o.has(key) && o.get(key).getAsBoolean();
    }
}
