// Contrôleur principal : chargement de Forge, navigation entre les écrans, cycle d'une partie.

import {AccountScreen, loadProfile, onProfile, syncNow} from './account.js';
import {initAudio, refreshAudio, setMusicMode} from './audio.js';
import {bridge} from './bridge.js';
import {hideZoom, reloadImages, showZoom} from './cards.js';
import {DuelScreen, forgetCareer, isPlaneswalker, loadCareer, manaAmount, onCareer, wildcardsHtml} from './career.js';
import {Decks} from './decks.js';
import {closeAllForgeDialogs, closeForgeDialog, confirmBox, customBox, handleForgeDialog} from './dialogs.js';
import {Game} from './game.js';
import * as gauntlet from './gauntlet.js';
import {Lobby} from './lobby.js';
import {SearchPanel} from './search.js';
import {enhanceSelects} from './select.js';
import {checkUpdates, watchUpdates, whatsNew} from './updates.js';
import {icon} from './icons.js';
import {ReplayScreen} from './replay.js';
import {StatsScreen} from './stats.js';
import {openLedger} from './ledger.js';
import {deviceInfo, detectDevice, ecoOn, forgetSlow, mark, reportText} from './perf.js';
import {rehydrate} from './statediff.js';
import {announceUnlocks, appearanceHtml, applyThemes, livePreviews, themeClicked} from './themes.js';
import {announceTrophy, Trophies} from './trophies.js';
import {$, $$, avatarHtml, debounce, el, esc, prefs, toast} from './util.js';

const screens = {};
let current = 'home';
let game = null;
let inMatch = false;
let lastSetup = null;
let decksCache = null;
let ready = false;

/** Écrans réservés à un mode : le Sandbox a ses salons, le Planeswalker ses duels et ses boosters. */
const SANDBOX_ONLY = ['lobby', 'limited'];
const PLANESWALKER_ONLY = ['duel', 'boosters'];

/**
 * Écran chargé à la première visite (l'Atelier et son générateur de scripts, la boutique et ses boosters en 3D font
 * près de la moitié du code de l'interface) : le démarrage n'a plus à les lire. Ils se préparent ensuite en tâche de fond.
 */
function lazyScreen(name, load) {
  let instance = null;
  let loading = null;
  const get = () => {
    if (!loading) {
      loading = load().then((s) => {
        instance = s;
        return s;
      }).catch((e) => {
        loading = null;
        throw e;
      });
    }
    return loading;
  };
  return {
    lazy: true,
    preload: () => get().catch(() => {}),
    ready: () => get().catch(() => null),
    get instance() {
      return instance;
    },
    show() {
      get().then((s) => {
        if (current === name) {
          s.show();
        }
      }).catch(e => toast(e.message, {error: true}));
    },
  };
}

function showScreen(name) {
  if (isPlaneswalker() && SANDBOX_ONLY.includes(name)) {
    name = 'duel';
  } else if (!isPlaneswalker() && PLANESWALKER_ONLY.includes(name)) {
    name = 'home';
  }
  current = name;
  // Téléphone et tablette : portrait permis sur les écrans des decks, des cartes et de l'Atelier, paysage partout ailleurs.
  bridge.orientation(name === 'decks' || name === 'cards' || name === 'atelier' ? 'any' : 'landscape');
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
  $$('#nav button').forEach(b => b.classList.toggle('active', b.dataset.screen === name));
  document.body.classList.toggle('in-game', name === 'game');
  // Replay : plein écran comme une partie, mais sans les raccourcis clavier de la partie en cours.
  document.body.classList.toggle('in-replay', name === 'replay');
  if (name !== 'replay' && screens.replay) {
    screens.replay.stop();
  }
  setMusicMode(name === 'game' ? 'match' : 'menus');
  $('#resume-game').classList.toggle('hidden', !inMatch || name === 'game' || name === 'replay');
  const screen = screens[name];
  if (screen && screen.show) {
    screen.show();
  }
  sendPresence();
}

/** Ordinateur : l'écran et le mode en cours, pour la présence Discord (la partie, elle, est suivie par le moteur). */
function sendPresence() {
  if (!bridge.android && !bridge.ios) {
    bridge.send('presence', {screen: current, mode: isPlaneswalker() ? 'planeswalker' : 'sandbox', enabled: !!prefs.get('discordPresence')});
  }
}

/** Mode de jeu : navigation, mana affiché, écrans. */
/** Bords estompés de la barre d'écrans quand des icônes dépassent (prêt après le démarrage). */
let navHint = () => {};

function applyMode() {
  const pw = isPlaneswalker();
  document.body.classList.toggle('mode-pw', pw);
  $$('#nav [data-mode-only]').forEach(b => b.classList.toggle('hidden', b.dataset.modeOnly !== (pw ? 'planeswalker' : 'sandbox')));
  const cards = $('#nav [data-screen="cards"] span');
  if (cards) {
    cards.textContent = pw ? 'Collection' : 'Cartes';
  }
  $('#mana-chip').classList.toggle('hidden', !pw);
  if (pw && ready) {
    loadCareer().catch(() => {});
  }
  setTimeout(() => navHint(), 50);
}

function setMode(mode) {
  if (prefs.get('mode') === mode) {
    return;
  }
  prefs.set('mode', mode);
  decksCache = null;
  screens.decks.deck = null;
  screens.cards.reset();
  applyMode();
  showScreen('home');
}

async function getDecks(force = false) {
  if (!decksCache || force) {
    decksCache = await bridge.request('listDecks');
  }
  return decksCache;
}

// ------------------------------------------------------------------ parties

async function startMatch(setup) {
  const running = inMatch && !(game && game.state && game.state.game && game.state.game.gameOver);
  if (running && !(await confirmBox('Nouvelle partie ?', 'La partie en cours sera abandonnée.', {yes: 'Nouvelle partie', danger: true}))) {
    return;
  }
  lastSetup = setup;
  closeAllForgeDialogs();
  if (game) {
    game.destroy();
  }
  game = newGame(() => startMatch(lastSetup));
  inMatch = true;
  showScreen('game');
  try {
    await bridge.request('startMatch', {setup});
    bridge.send('settings', {settings: matchSettings()});
    prefetchImages();
  } catch (e) {
    inMatch = false;
    toast(e.message, {title: 'Impossible de lancer la partie', error: true, duration: 8000});
    showScreen('lobby');
  }
}

/**
 * « Essayer en partie » (Atelier) : une partie de la Sandbox avec le dernier deck joué contre une IA, la carte perso
 * arrive dans ma main une fois les mulligans faits.
 */
async function tryCard(name) {
  if (!name) {
    return;
  }
  if (isPlaneswalker()) {
    toast('L\'essai en partie se fait dans la Sandbox (change de mode depuis l\'accueil).', {title: 'Atelier'});
    return;
  }
  const decks = await getDecks(true).catch(() => ({decks: []}));
  const last = prefs.get('lastSetup');
  const mine = last && last.players && last.players.find(p => !p.ai);
  const format = last && last.format || 'commander';
  const known = (decks.decks || []).some(d => mine && d.key === mine.deckKey) || (decks.precons || []).some(d => mine && d.key === mine.deckKey);
  const deckKey = known ? mine.deckKey : format === 'commander' ? 'random' : 'randomConstructed';
  toast(`« ${name} » arrive dans ta main après les mulligans.`, {title: 'Essai en partie'});
  startMatch({format, tryCards: [name], players: [{name: (mine && mine.name) || screens.lobby.playerName || 'Moi', ai: false, deckKey},
    {name: 'IA 1', ai: true, deckKey: format === 'commander' ? 'random' : 'randomConstructed', profile: ''}]});
}


/** Écran de partie. Duel de carrière : « Duel suivant » ramène à l'écran Duel, avec le nouvel adversaire. */
function newGame(rematch) {
  return new Game($('#screen-game'), {
    onExit: leaveMatch,
    onRematch: () => (game && game.career ? leaveMatch().then(() => showScreen('duel'))
      : lastSetup && lastSetup.gauntlet ? leaveMatch().then(() => nextGauntletRound()) : rematch()),
    onMenu: () => showScreen('home'),
    onRewind: rewindMatch,
    // Le replay de la partie finie est le plus récent (gardé avant l'écran de fin).
    onReplay: async () => {
      try {
        const [latest] = await bridge.request('replays');
        if (latest) {
          showScreen('replay');
          screens.replay.open(latest.id);
        }
      } catch (e) {
        toast(e.message, {error: true});
      }
    },
  });
}

/** Gros texte (Réglages) : un attribut sur la racine, que les feuilles de styles suivent. */
function applyBigText() {
  document.documentElement.toggleAttribute('data-bigtext', !!prefs.get('bigText'));
}

/**
 * Texte français des cartes récentes : le pont cherche sur Scryfall les impressions françaises qui manquent à Forge
 * (au plus une fois par jour, sauf `force`), en tâche de fond.
 */
async function refreshFrenchCards(force = false) {
  if (!prefs.get('frenchCards') && !force) {
    return null;
  }
  try {
    return await bridge.request('frenchCards', {refresh: true, force});
  } catch (e) {
    return null;
  }
}

/** « 378 cartes, 3 éditions, 2 decks préconstruits » : ce qu'apporte un paquet de données de Forge. */
function dataSummary(p) {
  const n = (k, one, many) => (p[k] ? `${p[k]} ${p[k] > 1 ? many : one}` : '');
  return [n('cards', 'carte', 'cartes'), n('editions', 'édition', 'éditions'), n('precons', 'deck préconstruit', 'decks préconstruits')]
    .filter(Boolean).join(', ');
}

function dataDay(iso) {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d) ? d.toLocaleDateString('fr-FR') : '';
}

/** Réglages : les cartes de Forge utilisées, le paquet qui attend le prochain lancement, la dernière vérification. */
function dataStatusText(st) {
  if (!st.supported) {
    return 'Indisponible avec ces ressources (version de développement).';
  }
  const bits = [];
  if (st.active) {
    const eds = (st.active.editionNames || []).slice(0, 3).join(', ');
    bits.push(`Cartes de Forge du ${dataDay(st.active.forgeDate)} : ${dataSummary(st.active) || 'corrections'} de plus que l'appli${eds ? ` (${eds}${st.active.editions > 3 ? '…' : ''})` : ''}.`);
  } else {
    bits.push(`Cartes de Forge du ${dataDay(st.baseDate)}, celles de l'appli.`);
  }
  if (st.pending) {
    bits.push(`Téléchargées : les cartes de Forge du ${dataDay(st.pending.forgeDate)}${dataSummary(st.pending) ? ` (${dataSummary(st.pending)})` : ''}, au prochain démarrage${st.canRestart ? '' : bridge.ios ? ' (ferme l\'appli en la balayant vers le haut dans le sélecteur d\'apps, puis rouvre-la)' : ''}.`);
  } else if (st.status) {
    bits.push(st.status);
  }
  if (st.at) {
    bits.push(`Dernière vérification à ${new Date(st.at).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}.`);
  }
  return bits.join(' ');
}

/** Relance l'appli pour que les nouvelles cartes préparées servent (Android, Windows). */
function restartForData() {
  if (inMatch) {
    toast('Termine d\'abord la partie en cours.', {title: 'Redémarrage'});
    return;
  }
  $('#loading').classList.remove('hidden');
  bridge.request('restartApp').catch((e) => {
    $('#loading').classList.add('hidden');
    toast(e.message || String(e), {title: 'Redémarrage impossible', error: true});
  });
}

/**
 * Nouvelles cartes de Forge (paquet publié chaque jour) : annonce celles arrivées avec ce lancement, puis vérifie s'il y
 * en a d'autres, en tâche de fond. Le paquet trouvé est préparé pour le lancement suivant : le chargement n'attend jamais.
 */
async function checkForgeData() {
  let st = null;
  try {
    st = await bridge.request('dataUpdate');
  } catch (e) {
    return;
  }
  if (st && st.announce && st.active && !inMatch) {
    const decks = (st.active.preconNames || []).map((n) => n.replace(/\s*\[[^\]]*\]/g, '')).slice(0, 4).join(', ');
    toast(`${dataSummary(st.active)} de Forge du ${dataDay(st.active.forgeDate)}${decks ? ` (decks : ${decks})` : ''}.`,
      {title: 'Nouvelles cartes', duration: 7000});
  }
  setTimeout(() => bridge.request('dataUpdate', {check: true}).catch(() => {}), 20000);
}

/** Gauntlet : la manche suivante tout de suite, ou l'écran de la Gauntlet si la série est finie. */
async function nextGauntletRound() {
  const g = gauntlet.current();
  if (g && !g.over) {
    startMatch(gauntlet.setupFor(g, screens.lobby.playerName));
    return;
  }
  showScreen('limited');
  const screen = await screens.limited.ready();
  if (screen && screen.openGauntlet) {
    screen.openGauntlet();
  }
}

/** Sandbox : la partie reprend au moment calme précédent (le moteur garde les dernières photos de la partie). */
async function rewindMatch() {
  if (!await confirmBox('Revenir en arrière ?', 'La partie reprend au moment calme précédent (le début de la phase d\'avant, à peu près). Ce qui s\'est passé depuis est oublié.',
    {yes: 'Revenir en arrière'})) {
    return;
  }
  closeAllForgeDialogs();
  if (game) {
    game.destroy();
  }
  game = newGame(() => startMatch(lastSetup || prefs.get('lastSetup')));
  game.pauseUntilResumed('Retour en arrière…');
  inMatch = true;
  showScreen('game');
  try {
    await bridge.request('rewind');
    bridge.send('settings', {settings: matchSettings()});
  } catch (e) {
    toast(e.message, {title: 'Retour en arrière', error: true, duration: 6000});
    // La partie en cours continue : on la réaffiche.
    bridge.send('state');
    game.resumed();
  }
}

/**
 * Partie bloquée (le moteur ne bouge plus) : elle reprend au dernier moment calme enregistré, sans revenir plus loin
 * en arrière (le mode Planeswalker y a droit aussi : ce n'est pas un retour en arrière choisi).
 */
async function unstickMatch() {
  closeAllForgeDialogs();
  if (game) {
    game.destroy();
  }
  game = newGame(() => startMatch(lastSetup || prefs.get('lastSetup')));
  game.pauseUntilResumed('Reprise au dernier moment calme…');
  inMatch = true;
  showScreen('game');
  try {
    await bridge.request('unstick');
    bridge.send('settings', {settings: matchSettings()});
  } catch (e) {
    toast(e.message, {title: 'Reprise impossible', error: true, duration: 8000});
    bridge.send('state', {full: true});
    game.resumed();
  }
}

/** Reprend la partie sauvegardée (l'application avait été fermée en pleine partie). */
async function resumeSaved() {
  closeAllForgeDialogs();
  if (game) {
    game.destroy();
  }
  game = newGame(() => startMatch(lastSetup || prefs.get('lastSetup')));
  game.pauseUntilResumed('Reprise de la partie sauvegardée…');
  inMatch = true;
  showScreen('game');
  try {
    await bridge.request('resumeSaved');
    bridge.send('settings', {settings: matchSettings()});
    prefetchImages();
  } catch (e) {
    inMatch = false;
    toast(e.message, {title: 'Impossible de reprendre la partie', error: true, duration: 8000});
    showScreen('home');
  }
}

/** Images du deck téléchargées d'avance (une à la fois, derrière celles que l'écran demande). */
function prefetchImages() {
  if (prefs.get('images')) {
    bridge.send('prefetchImages', {lang: prefs.get('imageLang')});
  }
}

/** Quitte la partie (abandon si elle n'est pas finie), puis va à l'écran `to` (rien avec null). */
async function leaveMatch(to = 'home') {
  inMatch = false;
  closeAllForgeDialogs();
  try {
    await bridge.request('leaveMatch');
  } catch (e) {
    // la partie était déjà terminée
  }
  if (game) {
    game.destroy();
    game = null;
  }
  if (to) {
    showScreen(to);
  }
}

function playDeck(deckKey) {
  if (isPlaneswalker()) {
    screens.duel.useDeck(deckKey);
    showScreen('duel');
    return;
  }
  const format = deckKey.startsWith('constructed:') ? 'constructed' : 'commander';
  const lobby = screens.lobby;
  lobby.format = format;
  lobby.seats = [{name: 'Moi', ai: false, deckKey}, {name: 'IA 1', ai: true, deckKey: format === 'commander' ? 'random' : 'randomConstructed'}];
  lobby.count = 2;
  showScreen('lobby');
}

// ------------------------------------------------------------------ écrans simples

function homeScreen() {
  const root = $('#screen-home');
  return {
    async show() {
      const pw = isPlaneswalker();
      const [decks, saved, c, profile] = await Promise.all([
        ready && !pw ? getDecks() : {decks: [], precons: []},
        ready && !inMatch ? bridge.request('savedGame').catch(() => null) : null,
        ready && pw ? loadCareer(true).catch(() => null) : null,
        ready ? loadProfile().catch(() => null) : null,
      ]);
      // Premier pas : tant que le compte n'est pas relié (et que le conseil n'a pas été écarté), dire à quoi il sert.
      const tip = profile && !profile.linked && !prefs.get('tipAccountDone') ? `<div class="panel home-tip">
          ${icon('portrait', 'tile-ic')}<div><b>Retrouve tes decks sur tous tes appareils</b>
          <p class="muted small">Relie ton compte GitHub (deux minutes, une seule fois) : tes decks, tes trophées, tes cartes perso et ta partie en cours te suivent du téléphone à l'ordinateur, et sont sauvegardés si tu changes d'appareil.</p>
          <div class="actions"><button class="btn small gold" data-go="account">Relier mon compte</button><button class="btn small" data-tip-done>Plus tard</button></div></div>
        </div>` : '';
      const modes = `<div class="mode-pick" role="radiogroup" aria-label="Mode de jeu">
          <button class="mode-card${pw ? '' : ' on'}" data-mode="sandbox" role="radio" aria-checked="${!pw}">${icon('chest', 'mode-ic')}
            <span><b>Sandbox</b><span class="muted small">Tout est ouvert : toutes les cartes et les préconstruits, salons, mulligans à régler, triche.</span></span></button>
          <button class="mode-card${pw ? ' on' : ''}" data-mode="planeswalker" role="radio" aria-checked="${pw}">${icon('spark', 'mode-ic')}
            <span><b>Planeswalker</b><span class="muted small">Ta carrière : un deck tiré au hasard, des duels, des cartes, du mana et des boosters à gagner.</span></span></button>
        </div>`;
      const career = c && c.started ? `<div class="pw-stats home-stats">${manaAmount(c.mana, 'chip')}
          <span class="chip-stat">${icon('swords')}<b>${c.wins}</b> victoire${c.wins > 1 ? 's' : ''}</span>
          <span class="chip-stat">${icon('crown')}série <b>${c.streak}</b></span>
          <span class="chip-stat">${icon('booster')}<b>${(c.boosters || []).length}</b> booster${(c.boosters || []).length > 1 ? 's' : ''}</span>
          <span class="chip-stat">${icon('book')}<b>${c.unique}</b> cartes</span></div>` : '';
      const actions = pw ? `
            ${inMatch ? '<button class="btn gold" data-go="game">Reprendre la partie</button>' : ''}
            <button class="btn gold" data-go="duel">${icon('swords')} ${c && c.started ? 'Duel' : 'Commencer ma carrière'}</button>
            <button class="btn primary" data-go="boosters">${icon('booster')} Boutique</button>
            <button class="btn" data-go="decks">Mes decks</button>` : `
            ${inMatch ? '<button class="btn gold" data-go="game">Reprendre la partie</button>' : ''}
            <button class="btn gold" data-go="quick">${icon('swords')} Partie rapide</button>
            <button class="btn primary" data-go="lobby">Créer un salon</button>
            <button class="btn" data-go="decks">Mes decks</button>`;
      const tiles = pw ? `
          <div class="tile panel" data-go="duel">${icon('swords', 'tile-ic')}<h3>Duel</h3><p class="muted">Un adversaire à la fois : 200 mana, des cartes et un booster par victoire.</p></div>
          <div class="tile panel" data-go="boosters">${icon('booster', 'tile-ic')}<h3>Boutique</h3><p class="muted">Ouvre tes boosters, achètes-en de n'importe quelle extension, et des apparences mythiques.</p></div>
          <div class="tile panel" data-go="decks">${icon('cards', 'tile-ic')}<h3>Decks</h3><p class="muted">Construis tes decks avec les cartes de ta collection.</p></div>
          <div class="tile panel" data-go="cards">${icon('book', 'tile-ic')}<h3>Collection</h3><p class="muted">${c && c.started ? `${c.unique} cartes différentes, ${c.cards} au total.` : 'Les cartes que tu possèdes.'}</p></div>`
        : `
          <div class="tile panel" data-go="lobby">${icon('swords', 'tile-ic')}<h3>Jouer</h3><p class="muted">1 à 3 adversaires IA, Commander ou Construit.</p></div>
          <div class="tile panel" data-go="decks">${icon('cards', 'tile-ic')}<h3>Decks</h3><p class="muted">${decks.decks.length} deck(s) perso · ${decks.precons.length} préconstruits Commander.</p></div>
          <div class="tile panel" data-go="cards">${icon('book', 'tile-ic')}<h3>Cartes</h3><p class="muted">Cherche parmi toutes les cartes, en français ou en anglais.</p></div>
          <div class="tile panel" data-go="limited">${icon('booster', 'tile-ic')}<h3>Limité et défis</h3><p class="muted">Scellé et draft contre l'IA (extensions, cubes ou les tiennes), Gauntlet en cinq manches et énigmes.</p></div>`;
      root.innerHTML = `<div class="page">
        ${saved ? savedGameHtml(saved) : ''}
        ${tip}
        <div class="hero">
          <span class="glow" aria-hidden="true"></span>
          <h1>Arcane Table</h1>
          <p>Magic: The Gathering contre l'IA, avec le moteur de règles Forge : toutes les cartes, en français, et un deck builder pensé pour le Commander.</p>
          ${modes}
          ${career}
          <div class="actions">${actions}</div>
        </div>
        <div class="tiles">${tiles}
          <div class="tile panel" data-go="stats">${icon('banner', 'tile-ic')}<h3>Statistiques</h3><p class="muted">Victoires, decks les plus joués, records de blessures...</p></div>
          <div class="tile panel" data-go="trophies">${icon('chalice', 'tile-ic')}<h3>Trophées et défis</h3><p class="muted">Succès de Forge, et défis qui débloquent des apparences.</p></div>
          <div class="tile panel" data-go="settings">${icon('gear', 'tile-ic')}<h3>Réglages</h3><p class="muted">Apparence, priorité, images, musique, sons.</p></div>
        </div>
      </div>`;
      root.onclick = (e) => {
        if (e.target.closest('[data-tip-done]')) {
          prefs.set('tipAccountDone', true);
          root.querySelector('.home-tip')?.remove();
          return;
        }
        const mode = e.target.closest('[data-mode]');
        if (mode) {
          setMode(mode.dataset.mode);
          return;
        }
        const go = e.target.closest('[data-go]');
        if (!go) {
          return;
        }
        if (go.dataset.go === 'quick') {
          quickMatch();
        } else if (go.dataset.go === 'resumeSaved') {
          resumeSaved();
        } else if (go.dataset.go === 'dropSaved') {
          confirmBox('Abandonner la partie sauvegardée ?', saved && saved.career ? 'Le duel ne pourra plus être repris (ton adversaire t\'attendra toujours dans Duel).' : 'Elle ne pourra plus être reprise.', {yes: 'Abandonner', danger: true}).then(async (yes) => {
            if (yes) {
              await bridge.request('deleteSaved').catch(() => {});
              screens.home.show();
            }
          });
        } else {
          showScreen(go.dataset.go);
        }
      };
    },
  };
}

function savedGameHtml(s) {
  const when = s.savedAt ? new Date(s.savedAt) : null;
  const ago = when ? Math.max(0, Math.round((Date.now() - when.getTime()) / 60000)) : null;
  const agoText = ago === null ? '' : ago < 1 ? 'à l\'instant' : ago < 60 ? `il y a ${ago} min` : ago < 1440 ? `il y a ${Math.round(ago / 60)} h` : `le ${when.toLocaleDateString('fr-FR')}`;
  const players = (s.players || []).map(p => `${esc(p.name)} <b>${p.lost ? icon('skull') : Number(p.life) || 0}</b>`).join(' · ');
  return `<div class="saved-game panel">
    <div class="sg-icon">${icon('hourglass')}</div>
    <div class="sg-info"><b>${s.career ? 'Duel Planeswalker sauvegardé' : 'Partie en cours sauvegardée'}</b>
      <div class="muted small">${s.format === 'constructed' ? 'Construit' : 'Commander'} · tour ${Number(s.turn) || 1}${s.active ? ` (${esc(s.active)})` : ''} · ${agoText}</div>
      <div class="small">${players}</div></div>
    <div class="sg-actions"><button class="btn small" data-go="dropSaved">Abandonner</button><button class="btn gold" data-go="resumeSaved">▶ Reprendre</button></div>
  </div>`;
}

const NAV_ICONS = {home: 'castle', lobby: 'swords', duel: 'swords', decks: 'cards', cards: 'book', boosters: 'booster', stats: 'banner', trophies: 'chalice', settings: 'gear', atelier: 'anvil'};

async function quickMatch() {
  if (isPlaneswalker()) {
    showScreen('duel');
    return;
  }
  const setup = prefs.get('lastSetup');
  if (setup) {
    startMatch(setup);
    return;
  }
  const decks = await getDecks();
  const mine = decks.decks.find(d => d.format === 'commander');
  const myDeck = mine ? mine.key : (decks.precons[0] ? decks.precons[0].key : 'random');
  startMatch({format: 'commander', players: [{name: 'Moi', ai: false, deckKey: myDeck}, {name: 'IA 1', ai: true, deckKey: 'random'}]});
}

function cardsScreen() {
  const root = $('#screen-cards');
  let panel = null;
  return {
    show() {
      // Mode Planeswalker : la collection (cartes possédées) ; mode Sandbox : toutes les cartes.
      const pw = isPlaneswalker();
      if (!panel) {
        root.innerHTML = `<div class="page cards-page"><div class="cards-head"><h1>${pw ? 'Collection' : 'Cartes'}</h1>${pw ? '<span class="cards-wc"></span>' : ''}</div><div class="browser"></div></div>`;
        const box = root.querySelector('.browser');
        panel = new SearchPanel(box, {onPick: (card) => showZoom(card, legalityHtml(card)), owned: pw});
        if (pw) {
          loadCareer().then(c => {
            const wc = root.querySelector('.cards-wc');
            if (wc) {
              wc.innerHTML = wildcardsHtml(c.wildcards);
            }
          }).catch(() => {});
        }
        panel.search(true);
      } else if (pw) {
        panel.search(true); // de nouvelles cartes ont pu arriver (duel, booster)
      }
    },
    reset() {
      panel = null;
    },
  };
}

function legalityHtml(card) {
  const bits = [];
  bits.push(card.commanderLegal ? '✓ Légale en Commander' : '✗ Non légale en Commander');
  if (card.canBeCommander) {
    bits.push('♛ Peut être commandant');
  }
  if (card.set) {
    bits.push('Édition : ' + card.set);
  }
  if (card.owned !== undefined) {
    bits.push(card.owned < 0 ? 'Terrain de base : illimité' : `Dans ta collection : ${card.owned} exemplaire${card.owned > 1 ? 's' : ''}`);
  }
  return `<div class="muted small" style="margin-top:12px">${bits.map(esc).join('<br>')}</div>`;
}

function settingsScreen() {
  const root = $('#screen-settings');
  return {
    show() {
      const row = (key, title, text) => `<div class="row"><div><b>${title}</b><p class="muted small">${text}</p></div>
        <input type="checkbox" data-pref="${key}" ${prefs.get(key) ? 'checked' : ''}></div>`;
      root.innerHTML = `<div class="page settings">
        <h1>Réglages</h1>
        <div class="appearance"><p class="muted small">Apparences…</p></div>
        <h2 style="margin-top:26px">Jeu</h2>
        ${row('images', 'Images des cartes', 'Télécharge les images depuis Scryfall et les garde en cache sur l\'appareil.')}
        <div class="row"><div><b>Langue des images</b><p class="muted small">En français quand Scryfall a une impression française de la carte, sinon en anglais.</p></div>
          <select data-pref-select="imageLang" aria-label="Langue des images"><option value="fr">Français</option><option value="en">Anglais</option></select></div>
        ${row('frenchCards', 'Texte français des cartes récentes', 'Les cartes plus récentes que les traductions de Forge prennent le nom, le type et le texte de leur impression française (Scryfall), vérifiés une fois par jour.')}
        <div class="row fr-cards"><div><p class="muted small fr-status">…</p></div><button class="btn small" data-fr-refresh>Mettre à jour maintenant</button></div>
        <div class="row data-cards"><div><b>Nouvelles cartes de Forge</b><p class="muted small">Les cartes, éditions et decks préconstruits ajoutés à Forge depuis cette version de l'appli : vérifiés à chaque lancement et téléchargés en arrière-plan. Ils servent au démarrage suivant de l'appli${bridge.android ? ' (elle se relance d\'elle-même quand on y revient après dix minutes, hors partie)' : ''}.</p><p class="muted small data-status">…</p></div>
          <div class="data-actions"><button class="btn small gold hidden" data-data-restart>Redémarrer maintenant</button><button class="btn small" data-data-check>Vérifier maintenant</button></div></div>
        ${row('animations', 'Animations', 'Déplacements de cartes, bannières de tour, effets de points de vie.')}
        ${row('musicOn', 'Musique d\'ambiance', 'Musiques douces, médiévales et féeriques, dans les menus et en partie.')}
        <div class="row"><div><b>Volume de la musique</b></div><input type="range" min="0" max="100" data-pref-range="musicVolume"></div>
        ${row('sfxOn', 'Effets sonores', 'Cartes engagées, sorts, terrains, boutons...')}
        <div class="row"><div><b>Volume des effets</b></div><input type="range" min="0" max="100" data-pref-range="sfxVolume"></div>
        ${row('holdPriority', 'Garder la priorité par défaut', 'Après avoir lancé un sort, s\'arrêter pour pouvoir y répondre soi-même.')}
        ${row('autoPass', 'Passer automatiquement', 'Ne pas s\'arrêter sur le tour adverse quand aucune action n\'est possible.')}
        ${bridge.android || bridge.ios ? '' : row('discordPresence', 'Montrer ma partie sur Discord', 'Si Discord est ouvert sur cet ordinateur, ton profil affiche ton mode, ton deck, tes points de vie et le tour.')}
        <h2 style="margin-top:26px">Atelier</h2>
        ${row('atelierFit', 'Seulement ce qui va avec la carte', 'L\'Atelier ne propose que les déclencheurs, effets, nombres X, conditions et mots-clés qui s\'appliquent au type de la carte (pas « X est la force de cette carte » sur un équipement, ni « quand elle attaque » sur un enchantement). Décoche pour tout voir.')}
        <div class="row"><div><b>Langue des nouvelles cartes</b><p class="muted small">La langue d'une carte perso, d'un jeton ou d'une réimpression qu'on crée dans l'Atelier (chaque carte peut ensuite changer la sienne).</p></div>
          <select data-pref-select="atelierLang" aria-label="Langue des nouvelles cartes de l'Atelier"><option value="fr">Français</option><option value="en">Anglais</option></select></div>
        <h2 style="margin-top:26px">Lisibilité</h2>
        ${row('bigText', 'Gros texte', 'Agrandit les textes à lire : cartes agrandies, journal, pile, consignes de la partie, fenêtres, menus et notes.')}
        <h2 style="margin-top:26px">Performance</h2>
        <div class="row"><div><b>Mode économie</b><p class="muted small">Coupe les décors animés, les flous derrière les fenêtres, les halos qui clignotent et le glissement des cartes d'une place à l'autre, pour garder le jeu fluide. En automatique, il s'active sur un appareil lent. <span class="eco-status"></span></p></div>
          <select data-pref-select="eco" aria-label="Mode économie"><option value="auto">Automatique</option><option value="on">Toujours</option><option value="off">Jamais</option></select></div>
        <div class="row"><div><b>Réflexion de l'IA</b><p class="muted small">Le temps maximal que l'IA prend pour chaque décision. Plus court, la partie avance plus vite ; plus long, elle joue un peu mieux sur les plateaux compliqués. Le nom de l'adversaire indique « réfléchit… » pendant ce temps.</p></div>
          <select data-pref-select="aiTimeout" aria-label="Réflexion de l'IA"><option value="2">Rapide (2 s)</option><option value="4">Normale (4 s)</option><option value="8">Longue (8 s)</option></select></div>
        <div class="row"><div><b>Relevé de performance</b><p class="muted small">Le démarrage étape par étape, la fluidité de la dernière partie et le temps de chargement des images : à copier dans un message si quelque chose rame.</p></div>
          <button class="btn small" data-perf-report>Voir le relevé</button></div>
        <h2 style="margin-top:26px"><span data-a>À</span> propos</h2>
        <p class="muted">Arcane Table utilise le moteur <b>Forge</b> (règles, IA, base de cartes et traductions françaises), sous licence GPL-3.0. Images de cartes : Scryfall. Musiques, bruitages, icônes et illustrations des apparences : composés, synthétisés et dessinés pour Arcane Table.</p>
        <p class="muted small">Arcane Table n'est ni produit ni approuvé par Wizards of the Coast. Magic: The Gathering est une marque de Wizards of the Coast LLC.</p>
        <p class="muted small version"></p>
        <h2 style="margin-top:26px">Mises à jour</h2>
        ${row('autoUpdate', 'Chercher les mises à jour automatiquement', bridge.ios ? 'Prévenir quand une nouvelle version est publiée (sur iPhone et iPad, elle se réinstalle avec ton outil d\'installation).'
          : 'Prévenir quand une nouvelle version est publiée, et l\'installer en un toucher (tes decks, ton compte et tes cartes perso restent).')}
        <button class="btn" data-update-check>Vérifier maintenant</button>
      </div>`;
      root.querySelectorAll('[data-pref-select]').forEach(sel => {
        sel.value = prefs.get(sel.dataset.prefSelect);
        sel.addEventListener('change', () => {
          prefs.set(sel.dataset.prefSelect, sel.value);
          if (sel.dataset.prefSelect === 'imageLang') {
            reloadImages();
          }
          if (sel.dataset.prefSelect === 'aiTimeout' && inMatch) {
            bridge.send('settings', {settings: {aiTimeout: Number(sel.value)}});
          }
          if (sel.dataset.prefSelect === 'eco') {
            if (sel.value === 'auto') {
              forgetSlow();
            }
            applyThemes();
            ecoStatus();
          }
        });
      });
      const ecoStatus = () => {
        const node = root.querySelector('.eco-status');
        const d = deviceInfo();
        if (node) {
          node.textContent = `Actuellement ${ecoOn() ? 'actif' : 'inactif'}${prefs.get('eco') === 'auto' ? (d.slow ? ' : appareil lent détecté.' : ' : appareil assez rapide.') : '.'}`;
        }
      };
      ecoStatus();
      root.querySelectorAll('[data-pref-range]').forEach(r => {
        r.value = Math.round(Number(prefs.get(r.dataset.prefRange)) * 100);
        r.addEventListener('input', () => {
          prefs.set(r.dataset.prefRange, Number(r.value) / 100);
          refreshAudio();
        });
      });
      root.querySelectorAll('[data-pref]').forEach(i => i.addEventListener('change', () => {
        prefs.set(i.dataset.pref, i.checked);
        refreshAudio();
        if (i.dataset.pref === 'animations') {
          applyThemes();
        }
        if (inMatch && (i.dataset.pref === 'holdPriority' || i.dataset.pref === 'autoPass')) {
          bridge.send('settings', {settings: {[i.dataset.pref]: i.checked}});
        }
        if (i.dataset.pref === 'discordPresence') {
          sendPresence();
        }
        if (i.dataset.pref === 'bigText') {
          applyBigText();
        }
        if (i.dataset.pref === 'frenchCards' && i.checked) {
          refreshFrenchCards(true);
        }
      }));
      bridge.request('hello').then(h => {
        root.querySelector('.version').textContent = `${h.appVersion ? `${h.channel === 'test' ? 'AT TEST' : 'Arcane Table'} ${h.appVersion} · ` : ''}Version de Forge : ${h.version}`;
      });
      appearanceHtml().then((html) => {
        root.querySelector('.appearance').innerHTML = html;
        livePreviews(root.querySelector('.appearance'));
      });
      const frStatus = (st) => {
        const node = root.querySelector('.fr-status');
        if (node && st) {
          node.textContent = `${st.cards} carte${st.cards > 1 ? 's' : ''} traduite${st.cards > 1 ? 's' : ''} depuis Scryfall${st.at ? `, dernière vérification le ${new Date(st.at).toLocaleDateString('fr-FR')}` : ''}.${st.running || st.status ? ` ${st.status}` : ''}`;
        }
      };
      bridge.request('frenchCards').then(frStatus).catch(() => {});
      this.frStatus = frStatus;
      const dataStatus = (st) => {
        const node = root.querySelector('.data-status');
        if (node && st) {
          node.textContent = dataStatusText(st);
          const restart = root.querySelector('[data-data-restart]');
          if (restart) {
            restart.classList.toggle('hidden', !(st.pending && st.canRestart));
          }
        }
      };
      bridge.request('dataUpdate').then(dataStatus).catch(() => {});
      this.dataStatus = dataStatus;
      root.onclick = (e) => {
        if (e.target.closest('[data-update-check]')) {
          checkUpdates();
          return;
        }
        if (e.target.closest('[data-fr-refresh]')) {
          refreshFrenchCards(true).then(frStatus);
          return;
        }
        if (e.target.closest('[data-data-check]')) {
          bridge.request('dataUpdate', {check: true}).then(dataStatus).catch(() => {});
          return;
        }
        if (e.target.closest('[data-data-restart]')) {
          restartForData();
          return;
        }
        if (e.target.closest('[data-perf-report]')) {
          perfReport();
          return;
        }
        if (e.target.closest('[data-a]') && isPlaneswalker()) {
          openLedger();
          return;
        }
        themeClicked(e.target);
      };
    },
  };
}

/** Réglages de la partie envoyés au moteur à chaque début de partie. */
function matchSettings() {
  return {holdPriority: prefs.get('holdPriority'), autoPass: prefs.get('autoPass'), aiTimeout: Number(prefs.get('aiTimeout')) || 4};
}

/** Relevé de performance (Réglages) : le texte, et un bouton pour le copier. */
async function perfReport() {
  const text = await reportText();
  customBox('Relevé de performance', (body, footer, close) => {
    const area = el('<textarea rows="18" readonly class="perf-report"></textarea>');
    area.value = text;
    body.appendChild(el('<p class="muted small">Rien de personnel dedans : seulement l\'appareil, la version et les mesures. Copie-le et colle-le dans ton message.</p>'));
    body.appendChild(area);
    const copy = el('<button class="btn gold">Copier</button>');
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(text);
      } catch (e) {
        area.select();
        document.execCommand('copy');
      }
      toast('Relevé copié.');
    });
    const done = el('<button class="btn">Fermer</button>');
    done.addEventListener('click', close);
    footer.append(done, copy);
  });
}

// ------------------------------------------------------------------ démarrage

function setLoading(text, percent) {
  $('#loading-text').textContent = text;
  if (percent >= 0) {
    $('#loading-bar').style.width = Math.max(5, percent) + '%';
  }
}

/** Après une synchronisation : decks et réglages ont pu changer. */
function afterSync(r) {
  decksCache = null;
  if (r && r.customChanged) {
    screens.cards.reset(); // cartes perso venues d'un autre appareil
  }
  forgetCareer();
  applyMode();
  refreshAudio();
  applyThemes();
  applyBigText();
  // L'écran ouvert ne se redessine que si la synchro a apporté quelque chose (sinon une liste qu'on fait défiler
  // remonterait toute seule en haut, à chaque synchro automatique).
  const changed = r && (r.decksAdded || r.decksRemoved || r.customChanged || r.saveImported || r.statsChange || r.prefsChanged);
  if (changed && current !== 'game' && current !== 'account' && screens[current] && screens[current].show) {
    screens[current].show();
  }
}

function onReady(hello) {
  if (ready) {
    return;
  }
  ready = true;
  mark('Moteur prêt, accueil affiché');
  // Appareil lent ? Mesuré une fois l'accueil affiché (mode économie automatique).
  detectDevice(applyThemes);
  applyMode();
  loadProfile().then(() => syncNow({auto: true, onDone: afterSync}));
  // Une nouvelle version publiée ? Un peu après le lancement, pour ne pas ralentir l'arrivée sur l'accueil.
  setTimeout(() => {
    if (!inMatch) {
      checkUpdates({auto: true});
    }
  }, 4000);
  watchUpdates(() => !inMatch);
  // L'Atelier et la boutique se préparent quand l'appli n'a rien d'autre à faire (premier affichage instantané).
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1));
  setTimeout(() => idle(() => {
    screens.atelier.preload();
    screens.boosters.preload();
  }), 8000);
  // Texte français des cartes récentes : vérifié en tâche de fond, au plus une fois par jour.
  setTimeout(() => refreshFrenchCards(false), 20000);
  // Nouvelles cartes de Forge : l'annonce de celles de ce lancement, puis la recherche d'un nouveau paquet.
  setTimeout(checkForgeData, 6000);
  if (!(hello && hello.inMatch)) {
    whatsNew(hello && hello.appVersion);
  }
  checkUnlocks();
  $('#loading').classList.add('hidden');
  if (autotest) {
    autotest.then(m => m.runAutotest());
  }
  screens.lobby.setProfiles(hello && hello.aiProfiles);
  if (hello && hello.inMatch) {
    inMatch = true;
    game = newGame(() => startMatch(lastSetup || prefs.get('lastSetup')));
    showScreen('game');
  } else {
    showScreen(current === 'game' ? 'home' : current);
  }
}

async function hello() {
  try {
    const h = await bridge.request('hello');
    // AT TEST : un badge pour ne pas confondre avec l'appli publiée.
    document.body.classList.toggle('channel-test', h.channel === 'test');
    if (h.ready) {
      onReady(h);
    } else {
      setLoading(h.status || 'Chargement de Forge…', -1);
    }
  } catch (e) {
    setLoading('Le moteur ne répond pas : ' + e.message, -1);
  }
}

/** Apparences débloquées par la dernière partie ou le dernier trophée (les deux arrivent ensemble). */
const checkUnlocks = debounce(() => announceUnlocks().catch(() => {}), 1500);

// Essai automatique (simulateur iPhone) : chargé dès le départ, pour noter aussi les requêtes du démarrage.
const autotest = /[?&]autotest=1\b/.test(location.search) ? import('./autotest.js').then((m) => {
  m.watchErrors();
  return m;
}) : null;

function init() {
  mark('Interface chargée');
  if (bridge.ios) {
    // iPhone : règles propres à iOS (appui long, voir app.css). Une sélection qui démarre hors d'un champ de saisie
    // (doigt encore posé quand la carte s'agrandit) est annulée.
    document.documentElement.classList.add('ios');
    document.addEventListener('selectstart', (e) => {
      if (!(e.target instanceof Element && e.target.closest('input, textarea, [contenteditable="true"]'))) {
        e.preventDefault();
      }
    });
  }
  applyThemes();
  applyBigText();
  initAudio();
  enhanceSelects();
  screens.home = homeScreen();
  screens.lobby = new Lobby($('#screen-lobby'), {onStart: startMatch, getDecks: () => getDecks(true)});
  screens.decks = new Decks($('#screen-decks'), {onPlay: playDeck, onChanged: () => {
    decksCache = null;
  }});
  screens.cards = cardsScreen();
  screens.duel = new DuelScreen($('#screen-duel'), {onStart: startMatch, onBoosters: () => showScreen('boosters'), playerName: () => screens.lobby.playerName,
    duelRunning: () => inMatch && !!(game && game.career), endDuel: () => leaveMatch(null)});
  screens.boosters = lazyScreen('boosters', () => import('./boosters.js').then(m => new m.BoostersScreen($('#screen-boosters'), {onDuel: () => showScreen('duel')})));
  screens.settings = settingsScreen();
  screens.trophies = new Trophies($('#screen-trophies'));
  let atelierSync = null;
  screens.atelier = lazyScreen('atelier', () => import('./atelier.js').then(m => new m.Atelier($('#screen-atelier'), {onChanged: () => {
    // Une carte perso créée ou supprimée : les listes de decks et la recherche se refont.
    decksCache = null;
    screens.cards.reset();
    // Et elle part sur le compte GitHub quelques secondes après (une seule synchro pour plusieurs changements).
    clearTimeout(atelierSync);
    atelierSync = setTimeout(() => syncNow({auto: true, onDone: afterSync}), 4000);
  }, onTry: tryCard})));
  screens.limited = lazyScreen('limited', () => import('./limited.js').then(m => new m.LimitedScreen($('#screen-limited'),
    {onStart: startMatch, getDecks: () => getDecks(true), playerName: () => screens.lobby.playerName})));
  screens.replay = new ReplayScreen($('#screen-replay'), {onClose: () => showScreen('stats')});
  screens.stats = new StatsScreen($('#screen-stats'), {onWatch: (id) => {
    showScreen('replay');
    screens.replay.open(id);
  }});
  screens.account = new AccountScreen($('#screen-account'), {onSynced: afterSync});
  onProfile((p) => {
    $('#profile-btn').innerHTML = `${avatarHtml(p.name, p.avatar, 28, p.photo)}<span>${esc(p.name)}</span>${p.linked ? '<i title="Synchronisé">⟳</i>' : ''}`;
    screens.lobby.playerName = p.name;
  });

  $('#profile-btn').addEventListener('click', () => ready && showScreen('account'));
  $('#mana-chip').addEventListener('click', () => ready && showScreen('boosters'));
  onCareer((c) => {
    $('#mana-chip').innerHTML = c.started ? manaAmount(c.mana) : `${icon('spark')}<b>Carrière</b>`;
    document.querySelectorAll('.cards-wc, .builder-wc').forEach(n => {
      n.innerHTML = wildcardsHtml(c.wildcards);
    });
  });
  for (const b of $$('#nav button')) {
    b.innerHTML = `${icon(NAV_ICONS[b.dataset.screen])}<span>${b.textContent}</span>`;
    b.title = b.textContent;
  }
  applyMode();
  // Barre d'écrans plus large que l'écran (téléphone en portrait) : bords estompés tant qu'il reste des icônes à voir.
  const nav = $('#nav');
  navHint = () => {
    const more = nav.scrollWidth - nav.clientWidth;
    nav.classList.toggle('more-left', more > 2 && nav.scrollLeft > 2);
    nav.classList.toggle('more-right', more > 2 && nav.scrollLeft < more - 2);
  };
  nav.addEventListener('scroll', navHint, {passive: true});
  window.addEventListener('resize', navHint);
  setTimeout(navHint, 300);
  $('#nav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-screen]');
    if (b && ready) {
      showScreen(b.dataset.screen);
    }
  });
  $('#resume-game').addEventListener('click', () => showScreen('game'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideZoom();
    }
    // Application Windows : F11 passe la fenêtre en plein écran (un navigateur garde cette touche pour lui).
    if (e.key === 'F11' && !bridge.android && document.fullscreenEnabled) {
      e.preventDefault();
      (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
    }
  });

  bridge.on('connection', (m) => {
    if (m.connected) {
      hello();
    } else if (!ready) {
      setLoading('Connexion au moteur perdue, nouvel essai…', -1);
    } else {
      toast('Connexion au moteur perdue.', {error: true});
    }
  });
  bridge.on('loading', (m) => setLoading(m.text || 'Chargement…', m.percent));
  bridge.on('ready', () => hello());
  bridge.on('fatal', (m) => setLoading(m.message, -1));
  let fullAskedAt = 0;
  bridge.on('state', (raw) => {
    if (!inMatch) {
      return;
    }
    // Les cartes inchangées arrivent par leur seul numéro ; une photo manquée : on demande une photo complète.
    const s = rehydrate(raw);
    if (!s) {
      if (Date.now() - fullAskedAt > 400) {
        fullAskedAt = Date.now();
        bridge.send('state', {full: true});
      }
      return;
    }
    if (game) {
      game.setState(s);
    }
  });
  bridge.on('dialog', (d) => handleForgeDialog(d));
  bridge.on('frenchCards', (m) => {
    if (screens.settings && screens.settings.frStatus) {
      screens.settings.frStatus(m.status);
    }
  });
  bridge.on('dataUpdate', (m) => {
    if (screens.settings && screens.settings.dataStatus) {
      screens.settings.dataStatus(m.status);
    }
    const p = m.status && m.status.staged && m.status.pending;
    if (p && !inMatch) {
      const can = m.status.canRestart;
      toast(`${dataSummary(p) || 'Des corrections'} de Forge du ${dataDay(p.forgeDate)} : ${can ? 'redémarre l\'appli pour les avoir (le temps d\'un démarrage).' : 'là au prochain démarrage de l\'appli.'}`,
        {title: 'Nouvelles cartes téléchargées', duration: can ? 12000 : 6000, action: can ? {label: 'Redémarrer maintenant', run: restartForData} : null});
    }
  });
  bridge.on('dialogClosed', (m) => closeForgeDialog(m.id));
  bridge.on('notice', (m) => toast(m.message, {title: m.title}));
  bridge.on('error', (m) => toast(m.message, {title: 'Erreur', error: true, duration: 6000}));
  bridge.on('gameOver', (m) => {
    // Gauntlet : la manche jouée est notée (gagnée, perdue ou à rejouer).
    const g = lastSetup && lastSetup.gauntlet ? gauntlet.record(lastSetup, m) : null;
    if (game) {
      game.gameOver(g ? {...m, gauntlet: g} : m);
    }
    // Trophées et decks à jour sur les autres appareils.
    setTimeout(() => syncNow({auto: true, onDone: afterSync}), 1500);
  });
  bridge.on('careerReward', (m) => {
    forgetCareer();
    loadCareer().catch(() => {});
    if (game) {
      game.setReward(m.reward);
    } else if (m.reward && !m.reward.won) {
      toast('Duel perdu : ta série repart de zéro.', {title: 'Planeswalker'});
    }
    checkUnlocks();
  });
  bridge.on('trophy', (m) => {
    announceTrophy(m);
    checkUnlocks();
  });
  bridge.on('statsChanged', () => {
    checkUnlocks();
    if (current === 'stats') {
      screens.stats.show();
    }
  });
  bridge.on('resumed', () => game && game.resumed());
  bridge.on('aiThinking', (m) => game && game.aiThinking(m));
  bridge.on('gameStuck', (m) => game && game.showStuck(m, unstickMatch));
  bridge.on('openUrl', (m) => bridge.openUrl(m.url));
  bridge.on('incorrectAction', () => {
    const p = document.querySelector('.table .actions');
    if (p) {
      p.classList.remove('shake');
      void p.offsetWidth;
      p.classList.add('shake');
    }
  });

  // Bouton retour d'Android : ferme ce qui est ouvert ; renvoie false pour mettre l'application en arrière-plan.
  window.__atBack = () => {
    if (hideZoom()) {
      return true;
    }
    const box = document.querySelector('#dialogs .modal-back:last-child');
    if (box && !box.dataset.forge) {
      box.remove();
      return true;
    }
    if (current === 'game') {
      if (game && game.closeOverlays()) {
        return true;
      }
      return false;
    }
    if (current !== 'home') {
      showScreen('home');
      return true;
    }
    return false;
  };

  bridge.connect();
}

init();
