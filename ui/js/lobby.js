// Salon : préparation d'une partie contre 1 à 3 IA.

import {bracketBadgeHtml} from './analysis.js';
import {bridge} from './bridge.js';
import {confirmBox} from './dialogs.js';
import {icon} from './icons.js';
import {artOnly, esc, el, prefs, toast, avatarHtml, ownPhotoUrl} from './util.js';

const PROFILE_LABELS = {Default: 'Équilibrée', Cautious: 'Prudente', Reckless: 'Agressive', Experimental: 'Expérimentale',
  'Random (Every Match)': 'Au hasard', 'Random (Every Game)': 'Au hasard (chaque partie)'};
/** Niveaux de l'IA : valeur, nom, effet (aide). */
export const LEVELS = [['facile', 'Facile', '25 % de points de vie en moins'], ['normal', 'Normal', 'l\'IA de Forge, rapide'],
  ['difficile', 'Difficile', 'pioche bien dosée en terrains, et simule la suite avant de jouer (réfléchit plus longtemps)'],
  ['expert', 'Expert', 'comme Difficile, avec 25 % de points de vie en plus']];
const MULLIGANS = [['null', 'Normal'], ['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['-1', '∞']];
/** Machinations de l'Archenemy : 20 tirées au hasard dans un produit officiel, ou parmi toutes. */
const SCHEME_SETS = [['all', 'Toutes'], ['OARC', 'Archenemy (2010)'], ['OE01', 'Nicol Bolas (2017)']];
// Code, nom court (bouton), nom complet (aide).
const PLANE_SETS = [['all', 'Tous', 'tous les plans de Magic'], ['HOP', '2009', 'Planechase (2009)'], ['PC2', '2012', 'Planechase 2012'],
  ['PCA', 'Anthology', 'Planechase Anthology'], ['MOC', 'Machines', 'L\'invasion des machines Commander']];

function mulliganHelp(free, count) {
  if (free === null) {
    return count > 2 ? 'Règle officielle : le premier mulligan est gratuit, chaque suivant coûte une carte.'
      : 'Règle officielle : chaque mulligan coûte une carte (on pioche 7, on en remet sous la bibliothèque).';
  }
  if (free === -1) {
    return 'Mulligans illimités : on garde toujours 7 cartes. Vaut pour tous les joueurs, IA comprises.';
  }
  if (free === 0) {
    return 'Aucun mulligan gratuit : chaque mulligan coûte une carte, même à plusieurs. Vaut pour tous les joueurs.';
  }
  return `${free === 1 ? 'Le premier mulligan est gratuit' : `Les ${free} premiers mulligans sont gratuits`} (on garde 7 cartes), puis chacun coûte une carte. Vaut pour tous les joueurs.`;
}

export class Lobby {
  constructor(root, {onStart, getDecks}) {
    this.root = root;
    this.onStart = onStart;
    this.getDecks = getDecks;
    this.profiles = [];
    const last = prefs.get('lastSetup');
    this.format = last && last.format || 'commander';
    this.count = last && last.players ? last.players.length : 2;
    this.seats = last && last.players ? last.players : null;
    // Mulligans gratuits : absent = règle de Forge, -1 = illimités.
    this.mulligans = last && typeof last.mulligans === 'number' ? last.mulligans : null;
    // Variante Archenemy : la place de l'Archenemy (0 : moi), la série de machinations.
    this.variant = last && typeof last.archenemy === 'number' ? 'archenemy' : last && last.planechase ? 'planechase'
      : last && last.players && last.players.some(p => typeof p.team === 'number') ? 'teams' : 'none';
    // 2 contre 2 : la place de mon allié (les deux autres forment l'équipe adverse).
    const allyAt = last && last.players ? last.players.findIndex((p, i) => i > 0 && p.team === 0) : -1;
    this.ally = allyAt > 0 ? allyAt : 1;
    this.archenemy = last && typeof last.archenemy === 'number' ? last.archenemy : 1;
    this.schemes = last && last.schemes || 'all';
    // Planechase : la série de plans de chaque paquet planaire.
    this.planes = last && last.planechase || 'all';
  }

  setProfiles(list) {
    this.profiles = list || [];
  }

  async show() {
    const decks = await this.getDecks();
    this.decks = decks;
    if (!this.seats) {
      this.seats = [{name: this.playerName || 'Moi', ai: false, deckKey: this.defaultDeck(true)}, {name: 'IA 1', ai: true, deckKey: 'random'}];
    }
    this.render();
  }

  defaultDeck(human) {
    const mine = (this.decks.decks || []).filter(d => d.format === this.format);
    if (human && mine.length) {
      return mine[0].key;
    }
    if (this.format === 'commander' && this.decks.precons && this.decks.precons.length) {
      return human ? this.decks.precons[0].key : 'random';
    }
    return this.format === 'commander' ? 'random' : 'randomConstructed';
  }

  deckOptions(selected) {
    const mine = (this.decks.decks || []).filter(d => d.format === this.format);
    const opt = (key, label) => `<option value="${esc(key)}"${key === selected ? ' selected' : ''}>${esc(label)}</option>`;
    let html = '';
    if (this.format === 'commander') {
      html += opt('random', '✦ Deck aléatoire (généré par Forge)');
    } else {
      html += opt('randomConstructed', '✦ Deck aléatoire (généré par Forge)');
    }
    if (mine.length) {
      html += `<optgroup label="Mes decks">${mine.map(d => opt(d.key, d.name + (d.commanders && d.commanders.length ? ' — ' + d.commanders.join(' & ') : ''))).join('')}</optgroup>`;
    }
    if (this.format === 'commander' && this.decks.precons) {
      html += `<optgroup label="Préconstruits Commander (${this.decks.precons.length})">${this.decks.precons.map(d => opt(d.key, d.name)).join('')}</optgroup>`;
    }
    return html;
  }

  render() {
    if (this.variant === 'archenemy' || this.variant === 'teams') {
      this.count = 4; // l'Archenemy contre une équipe de trois ; deux équipes de deux
    }
    while (this.seats.length < this.count) {
      const n = this.seats.length;
      this.seats.push({name: 'IA ' + n, ai: true, deckKey: this.defaultDeck(false), profile: '', level: 'normal'});
    }
    this.seats.length = this.count;
    const profiles = this.profiles.length ? this.profiles : ['Default'];
    const arch = this.variant === 'archenemy';
    const planar = this.variant === 'planechase';
    const duo = this.variant === 'teams';
    if (duo && (this.ally < 1 || this.ally > 3)) {
      this.ally = 1;
    }
    const mate = i => i === 0 || i === this.ally;
    const seatHtml = this.seats.map((s, i) => `<div class="seat${arch && i === this.archenemy ? ' archenemy' : ''}${duo ? (mate(i) ? ' team-a' : ' team-b') : ''}" data-i="${i}">
      ${arch ? `<span class="seat-role">${i === this.archenemy ? `${icon('horns')} Archenemy` : `${icon('shield')} Équipe`}</span>` : ''}
      ${duo ? `<span class="seat-role">${mate(i) ? `${icon('shield')} Mon équipe` : `${icon('swords')} Adversaires`}</span>` : ''}
      ${avatarHtml(s.name, i, 44, s.ai ? '' : ownPhotoUrl())}
      <div class="fields${s.ai ? ' ai' : ''}">
        <input type="text" data-f="name" value="${esc(s.name)}" maxlength="24" placeholder="Nom">
        ${s.ai ? `<select data-f="level" title="Niveau de l'IA">${LEVELS.map(([v, label]) => `<option value="${v}"${v === (s.level || 'normal') ? ' selected' : ''}>${label}</option>`).join('')}</select>
          <select data-f="profile" title="Style de jeu">${profiles.map(p => `<option value="${esc(p)}"${p === s.profile ? ' selected' : ''}>${esc(PROFILE_LABELS[p] || p)}</option>`).join('')}</select>`
          : '<div class="muted small" style="align-self:center">Vous</div>'}
        <div class="deck-line"><select data-f="deckKey" title="Deck">${this.deckOptions(s.deckKey)}</select><span class="seat-bk"></span></div>
      </div>
    </div>`).join('');
    this.root.innerHTML = `<div class="page">
      <h1>Créer un salon</h1>
      <p class="muted">Partie locale contre l'IA de Forge. Toutes les règles sont appliquées par le moteur Forge.</p>
      <div class="lobby">
        <div class="box panel">
          <div class="field"><span>Format</span>
            <div class="seg" data-seg="format">
              <button data-v="commander" class="${this.format === 'commander' ? 'on' : ''}">Commander</button>
              <button data-v="constructed" class="${this.format === 'constructed' ? 'on' : ''}">Construit</button>
            </div>
            <div class="muted small">${this.format === 'commander' ? '100 cartes, 40 points de vie, blessures de commandant.' : '60 cartes, 20 points de vie.'}</div>
          </div>
          <div class="field"><span>Variante</span>
            <div class="seg" data-seg="variant">
              <button data-v="none" class="${arch || planar || duo ? '' : 'on'}">Aucune</button>
              <button data-v="archenemy" class="${arch ? 'on' : ''}">${icon('horns')} Archenemy</button>
              <button data-v="planechase" class="${planar ? 'on' : ''}">${icon('dice')} Planechase</button>
              <button data-v="teams" class="${duo ? 'on' : ''}">${icon('shield')} 2 contre 2</button>
            </div>
            <div class="muted small">${arch ? `L'Archenemy (${this.format === 'commander' ? '60' : '40'} points de vie) joue en premier et met une machination à exécution au début de chacun de ses tours ; les trois autres font équipe contre lui et ne peuvent attaquer que lui.`
              : planar ? 'Chaque joueur a un paquet planaire de 10 plans (2 phénomènes au plus). Le plan ouvert change les règles pour tout le monde. Pendant ta phase principale, pile vide, tu peux lancer le dé planaire : gratuit la première fois du tour, puis {1} de plus à chaque lancer. Planeswalker : on change de plan ; chaos : l\'effet de chaos du plan se déclenche.'
              : duo ? 'Ton allié et toi contre deux IA. Chacun garde ses points de vie et son deck ; on n\'attaque que l\'équipe adverse. Les tours alternent entre les équipes ; l\'équipe dont les deux joueurs sont éliminés perd.'
              : 'Archenemy : un joueur contre une équipe de trois, avec ses machinations. Planechase : on voyage de plan en plan avec le dé planaire. 2 contre 2 : deux équipes de deux.'}</div>
          </div>
          ${planar ? `<div class="field"><span>Plans</span>
            <div class="seg" data-seg="planes">
              ${PLANE_SETS.map(([v, label]) => `<button data-v="${v}" class="${this.planes === v ? 'on' : ''}">${label}</button>`).join('')}
            </div>
            <div class="muted small">10 cartes différentes par joueur, mélangées, tirées ${this.planes === 'all' ? 'parmi tous les plans de Magic' : `de ${(PLANE_SETS.find(x => x[0] === this.planes) || PLANE_SETS[0])[2]}`}.</div>
          </div>` : ''}
          ${arch ? `<div class="field"><span>Archenemy</span>
            <div class="seg" data-seg="archenemy">
              ${this.seats.map((s, i) => `<button data-v="${i}" class="${i === this.archenemy ? 'on' : ''}">${esc(s.name || (s.ai ? 'IA ' + i : 'Moi'))}</button>`).join('')}
            </div>
          </div>
          <div class="field"><span>Machinations</span>
            <div class="seg" data-seg="schemes">
              ${SCHEME_SETS.map(([v, label]) => `<button data-v="${v}" class="${this.schemes === v ? 'on' : ''}">${label}</button>`).join('')}
            </div>
            <div class="muted small">20 machinations différentes, mélangées, tirées ${this.schemes === 'all' ? 'parmi toutes celles de Magic' : `de ${SCHEME_SETS.find(x => x[0] === this.schemes)[1]}`}.</div>
          </div>` : duo ? `<div class="field"><span>Mon allié</span>
            <div class="seg" data-seg="ally">
              ${this.seats.slice(1).map((s, k) => `<button data-v="${k + 1}" class="${k + 1 === this.ally ? 'on' : ''}">${esc(s.name || 'IA ' + (k + 1))}</button>`).join('')}
            </div>
          </div>` : `<div class="field"><span>Joueurs</span>
            <div class="seg" data-seg="count">
              ${[2, 3, 4].map(n => `<button data-v="${n}" class="${this.count === n ? 'on' : ''}">${n}</button>`).join('')}
            </div>
            <div class="muted small">Vous + ${this.count - 1} IA${this.count > 2 ? ', chacun pour soi' : ''}.</div>
          </div>`}
          <div class="field"><span>Mulligans gratuits</span>
            <div class="seg" data-seg="mulligans">
              ${MULLIGANS.map(([v, label]) => `<button data-v="${v}" class="${String(this.mulligans) === v ? 'on' : ''}">${label}</button>`).join('')}
            </div>
            <div class="muted small">${mulliganHelp(this.mulligans, this.count)}</div>
          </div>
          <button class="btn gold" data-start style="width:100%;min-height:48px;font-size:16px;margin-top:6px">▶ Lancer la partie</button>
          <p class="muted small" style="margin-top:12px">Astuce : les decks préconstruits Commander de Forge sont prêts à jouer. Crée les tiens dans l'onglet Decks, ou importe-les depuis Moxfield.</p>
        </div>
        <div class="box panel">
          <h3>Places</h3>
          <p class="muted small lobby-levels">Niveau de chaque IA : ${LEVELS.map(([, label, help]) => `<b>${label}</b> (${help})`).join(', ')}. À côté du niveau, son style de jeu (équilibré, prudent, agressif…).</p>
          ${seatHtml}
        </div>
      </div>
    </div>`;

    this.root.querySelectorAll('[data-seg]').forEach(seg => seg.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) {
        return;
      }
      if (seg.dataset.seg === 'format') {
        this.format = b.dataset.v;
        this.seats.forEach((s, i) => {
          s.deckKey = this.defaultDeck(i === 0);
        });
      } else if (seg.dataset.seg === 'mulligans') {
        this.mulligans = b.dataset.v === 'null' ? null : Number(b.dataset.v);
      } else if (seg.dataset.seg === 'variant') {
        this.variant = b.dataset.v;
      } else if (seg.dataset.seg === 'archenemy') {
        this.archenemy = Number(b.dataset.v);
      } else if (seg.dataset.seg === 'schemes') {
        this.schemes = b.dataset.v;
      } else if (seg.dataset.seg === 'planes') {
        this.planes = b.dataset.v;
      } else if (seg.dataset.seg === 'ally') {
        this.ally = Number(b.dataset.v);
      } else {
        this.count = Number(b.dataset.v);
      }
      this.render();
    }));
    this.root.querySelectorAll('.seat').forEach(node => {
      const seat = this.seats[Number(node.dataset.i)];
      node.querySelectorAll('[data-f]').forEach(input => input.addEventListener('change', () => {
        seat[input.dataset.f] = input.value;
        if (input.dataset.f === 'deckKey') {
          this.seatArt(node, seat.deckKey);
          this.seatBadges();
        }
      }));
      this.seatArt(node, seat.deckKey);
    });
    this.root.querySelector('[data-start]').addEventListener('click', () => this.start());
    this.seatBadges();
  }

  /** Bracket et puissance du deck de chaque place : pour composer une table équilibrée. */
  async seatBadges() {
    const nodes = [...this.root.querySelectorAll('.seat')];
    const keys = this.seats.map(s => s.deckKey).filter(k => k && !k.startsWith('random'));
    nodes.forEach((n, i) => {
      const k = this.seats[i] && this.seats[i].deckKey;
      n.querySelector('.seat-bk').innerHTML = !k || k.startsWith('random') ? '<span class="muted small">bracket inconnu</span>' : '';
    });
    if (!keys.length) {
      return;
    }
    try {
      const sums = await bridge.request('deckSummaries', {keys: [...new Set(keys)]});
      nodes.forEach((n, i) => {
        const sum = this.seats[i] && sums[this.seats[i].deckKey];
        if (sum && n.isConnected) {
          n.querySelector('.seat-bk').innerHTML = bracketBadgeHtml(sum);
        }
      });
    } catch (e) {
      // pas de pastille
    }
  }

  /** Illustration du commandant du deck choisi, en fond de la place. */
  seatArt(node, key) {
    const all = [...((this.decks && this.decks.decks) || []), ...((this.decks && this.decks.precons) || [])];
    const deck = all.find(d => d.key === key);
    node.classList.remove('has-art', 'art-only');
    node.style.removeProperty('--seat-art');
    if (!deck || !deck.image || !prefs.get('images')) {
      return;
    }
    const url = bridge.imageUrl(deck.image, prefs.get('imageLang'));
    const img = new Image();
    img.onload = () => {
      node.style.setProperty('--seat-art', `url("${url}")`);
      node.classList.add('has-art', ...(artOnly(deck.image) ? ['art-only'] : []));
    };
    img.src = url;
  }

  async start() {
    const target = this.format === 'commander' ? 100 : 60;
    const short = this.seats.map(s => (this.decks.decks || []).find(d => d.key === s.deckKey)).filter(d => d && d.count < target);
    if (short.length && !await confirmBox('Deck incomplet',
      short.map(d => `« ${d.name} » ne contient que ${d.count} cartes sur ${target} : le joueur risque de perdre en piochant dans une bibliothèque vide.`).join('\n'),
      {yes: 'Jouer quand même'})) {
      return;
    }
    const setup = {
      format: this.format,
      players: this.seats.map(s => ({name: s.name.trim() || (s.ai ? 'IA' : 'Moi'), ai: s.ai, deckKey: s.deckKey, profile: s.ai ? s.profile || '' : '',
        ...(s.ai ? {level: s.level || 'normal'} : {})})),
    };
    if (this.variant === 'teams') {
      setup.players.forEach((p, i) => {
        p.team = i === 0 || i === this.ally ? 0 : 1;
      });
    }
    if (this.mulligans !== null) {
      setup.mulligans = this.mulligans;
    }
    if (this.variant === 'archenemy') {
      setup.archenemy = Math.min(this.archenemy, setup.players.length - 1);
      setup.schemes = this.schemes;
    } else if (this.variant === 'planechase') {
      setup.planechase = this.planes || 'all';
    }
    const names = new Set(setup.players.map(p => p.name));
    if (names.size !== setup.players.length) {
      toast('Donne un nom différent à chaque joueur.', {error: true});
      return;
    }
    prefs.set('lastSetup', setup);
    this.onStart(setup);
  }
}
