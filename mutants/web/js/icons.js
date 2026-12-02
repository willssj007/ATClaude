'use strict';
// Inline SVG icon set (24x24). G.svg(name, cls) returns markup.
(function () {
  const P = {
    gold: '<circle cx="12" cy="12" r="9.5" fill="#f5b81c"/><circle cx="12" cy="12" r="7" fill="#ffd54a" stroke="#c98a0a" stroke-width="1.4"/><path d="M10 8.5h4M10 15.5h4M12 7v10" stroke="#a8700a" stroke-width="1.8" stroke-linecap="round"/>',
    crystal: '<path d="M12 2.5 20 9l-8 12.5L4 9z" fill="#4ad8ff"/><path d="M12 2.5 16 9l-4 12.5L8 9z" fill="#a8f0ff"/><path d="M4 9h16" stroke="#1a8ac8" stroke-width="1.2"/>',
    key: '<circle cx="8" cy="12" r="4.6" fill="none" stroke="#ffcf4a" stroke-width="2.6"/><path d="M12.4 12H21M18 12v3.5M15.5 12v2.5" stroke="#ffcf4a" stroke-width="2.6" stroke-linecap="round"/>',
    signal: '<circle cx="12" cy="17" r="2.2" fill="#7ad8ff"/><path d="M7.5 12.5a6.4 6.4 0 0 1 9 0M4.5 9.5a10.6 10.6 0 0 1 15 0" fill="none" stroke="#7ad8ff" stroke-width="2.2" stroke-linecap="round"/>',
    dna: '<path d="M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12" fill="none" stroke="#5aff9a" stroke-width="2" stroke-linecap="round"/><path d="M8.5 7h7M8.5 17h7M10 12h4" stroke="#5aff9a" stroke-width="1.6"/>',
    xp: '<path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill="#8ae0ff"/>',
    back: '<path d="M15 4.5 7.5 12l7.5 7.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>',
    map: '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 4v13.5M15 6.5V20" stroke="currentColor" stroke-width="2"/>',
    tower: '<path d="M5 21V8l3-2V3h2v2h4V3h2v3l3 2v13z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10 21v-5h4v5" stroke="currentColor" stroke-width="2"/>',
    trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    cerebro: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="12" cy="12" rx="9" ry="3.6" fill="none" stroke="currentColor" stroke-width="1.6"/><ellipse cx="12" cy="12" rx="3.6" ry="9" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
    users: '<circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15.5 4.8a3.4 3.4 0 0 1 0 6.4M18 14.5a6.3 6.3 0 0 1 3.5 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    shield: '<path d="M12 2.5 20 5.5v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10v-6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 6v12" stroke="currentColor" stroke-width="1.6"/>',
    bag: '<path d="M5 8h14l-1 13H6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 10V6a3 3 0 0 1 6 0v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    cog: '<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    swords: '<path d="M4 4l9 9M20 4l-9 9M3 17l4 4M21 17l-4 4M6 15l3 3M18 15l-3 3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M4 4h3.5M4 4v3.5M20 4h-3.5M20 4v3.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
    pause: '<rect x="6" y="4.5" width="4" height="15" rx="1.2" fill="currentColor"/><rect x="14" y="4.5" width="4" height="15" rx="1.2" fill="currentColor"/>',
    auto: '<path d="M20 12a8 8 0 1 1-2.4-5.7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M20 4v4.5h-4.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 9v6l5-3z" fill="currentColor"/>',
    fast: '<path d="M3 5.5v13l8-6.5zM12 5.5v13l8-6.5z" fill="currentColor"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    star: '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="currentColor"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4.5h-4.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    gift: '<rect x="3.5" y="9" width="17" height="11.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.5 9h19M12 9v11.5M12 9c-2-4-6-4-6-1.5S10 9 12 9c2 0 6 1 6-1.5S14 5 12 9" fill="none" stroke="currentColor" stroke-width="2"/>',
    crown: '<path d="M3 18 4.5 7l5 4.5L12 5l2.5 6.5 5-4.5L21 18z" fill="currentColor"/>',
    sound: '<path d="M4 9.5h4L13 5v14l-5-4.5H4z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    save: '<path d="M5 3.5h11l3.5 3.5v13.5H5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 3.5v5h7v-5M8 20.5v-6h8v6" fill="none" stroke="currentColor" stroke-width="2"/>',
    // elements
    power: '<path d="M12 2.5c1 3.5 5.5 5.5 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.5 1.4-4 2.5-5 .2 1.8 1 2.8 2 3.3C11 8.5 11 5 12 2.5z" fill="currentColor"/>',
    agility: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    psionic: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="3.4" fill="currentColor"/>',
    cosmic: '<path d="M12 2l2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3z" fill="currentColor"/>',
    shadow: '<path d="M15.5 3a9 9 0 1 0 5.5 13.5A7.5 7.5 0 0 1 15.5 3z" fill="currentColor"/>',
  };
  G.svg = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ''}</svg>`;
  G.elIcon = (el, cls = '') => `<span class="elic el-${el} ${cls}" title="${G.ELEMENTS[el].name}">${G.svg(el)}</span>`;
})();
