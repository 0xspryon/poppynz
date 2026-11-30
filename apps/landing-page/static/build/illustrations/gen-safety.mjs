// Generates the three hand-drawn illustrations for the optional Safety & Trust checks
// (first-aid, ece, psw) in the palette of the original site's vector set. Run: node build/illustrations/gen-safety.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const C = { dark: '#263238', blue: '#37B5FF', slate: '#455A64', skin: '#EEC1BB', skinD: '#E4897B', red: '#FF725E', peach: '#FF9A6C', g1: '#F5F5F5', g2: '#EBEBEB', g3: '#E0E0E0', teal: '#37B8AD' };

/** Standing figure, feet at y≈248, centred on x=200. `arm` = [endX, endY] of the left (prop-side) hand. */
const figure = ({ arm = [132, 108], shirt = C.blue, badge = false } = {}) => `
  <ellipse cx="150" cy="250" rx="124" ry="5" fill="${C.g2}"/>
  <circle cx="200" cy="62" r="20" fill="${C.dark}"/>
  <circle cx="221" cy="54" r="8" fill="${C.dark}"/>
  <rect x="195" y="82" width="10" height="12" fill="${C.skin}"/>
  <circle cx="201" cy="69" r="17" fill="${C.skin}"/>
  <path d="M184 66 q6 -14 20 -13 q9 1 13 8 q-8 -4 -16 -2 q-10 2 -17 7z" fill="${C.dark}"/>
  <circle cx="195" cy="70" r="1.7" fill="${C.dark}"/><circle cx="207" cy="70" r="1.7" fill="${C.dark}"/>
  <path d="M196 76 q5 4 10 0" fill="none" stroke="${C.dark}" stroke-width="1.5" stroke-linecap="round"/>
  <rect x="180" y="160" width="18" height="84" rx="7" fill="${C.slate}"/>
  <rect x="202" y="160" width="18" height="84" rx="7" fill="${C.slate}"/>
  <ellipse cx="188" cy="246" rx="14" ry="5.5" fill="${C.dark}"/><ellipse cx="212" cy="246" rx="14" ry="5.5" fill="${C.dark}"/>
  <path d="M190 92 h20 q18 0 18 18 v52 q0 8 -8 8 h-40 q-8 0 -8 -8 v-52 q0 -18 18 -18z" fill="${shirt}"/>
  <path d="M194 92 h12 l-6 9z" fill="${C.g1}"/>
  ${badge ? `<path d="M200 96 l-6 28 M200 96 l6 28" stroke="${C.dark}" stroke-width="1.4"/><rect x="191" y="122" width="18" height="24" rx="3" fill="${C.g1}"/><rect x="191" y="122" width="18" height="6" rx="3" fill="${C.blue}"/><circle cx="200" cy="135" r="3.2" fill="${C.skin}"/><rect x="195" y="140" width="10" height="2.5" rx="1.2" fill="${C.g3}"/>` : ''}
  <path d="M224 104 q12 28 4 58" fill="none" stroke="${shirt}" stroke-width="13" stroke-linecap="round"/>
  <circle cx="228" cy="164" r="7.5" fill="${C.skin}"/>
  <path d="M176 104 Q${(176 + arm[0]) / 2 - 10} ${(104 + arm[1]) / 2 + 8} ${arm[0]} ${arm[1]}" fill="none" stroke="${shirt}" stroke-width="13" stroke-linecap="round"/>
  <circle cx="${arm[0]}" cy="${arm[1]}" r="7.5" fill="${C.skin}"/>`;

const plant = (x, y) => `
  <path d="M${x + 14} ${y} q-16 -18 -6 -38 q10 14 6 38z" fill="${C.blue}"/>
  <path d="M${x + 14} ${y} q16 -14 8 -34 q-10 10 -8 34z" fill="${C.blue}" opacity=".7"/>
  <path d="M${x} ${y} h28 l-4 22 h-20z" fill="${C.g3}"/>`;

const heart = (cx, cy, s, fill) => `<path transform="translate(${cx} ${cy}) scale(${s / 24})" d="M0 9 C-12 0 -12 -12 -4 -12 C0 -12 0 -8 0 -8 C0 -8 0 -12 4 -12 C12 -12 12 0 0 9z" fill="${fill}"/>`;

const svg = (body) => `<svg width="288" height="260" viewBox="0 0 288 260" fill="none" xmlns="http://www.w3.org/2000/svg">${body}\n</svg>\n`;

const firstAid = svg(`
  ${heart(58, 46, 42, C.red)}
  <polyline points="40,46 50,46 54,37 61,56 66,44 76,44" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
  <rect x="66" y="80" width="40" height="26" rx="9" fill="none" stroke="${C.slate}" stroke-width="6"/>
  <rect x="28" y="96" width="118" height="92" rx="14" fill="${C.g1}" stroke="${C.g3}" stroke-width="3"/>
  <rect x="28" y="96" width="118" height="22" rx="14" fill="${C.g2}"/><rect x="28" y="108" width="118" height="10" fill="${C.g2}"/>
  <rect x="75" y="122" width="24" height="48" rx="4" fill="${C.red}"/>
  <rect x="63" y="134" width="48" height="24" rx="4" fill="${C.red}"/>
  ${plant(12, 226)}
  ${figure({ arm: [138, 102] })}`);

const ece = svg(`
  <rect x="44" y="188" width="56" height="56" rx="8" fill="${C.blue}"/>
  <rect x="104" y="188" width="56" height="56" rx="8" fill="${C.peach}"/>
  <rect x="74" y="132" width="56" height="56" rx="8" fill="${C.g2}"/>
  <text x="72" y="228" font-family="Hanken Grotesk, Inter, Arial, sans-serif" font-weight="800" font-size="34" text-anchor="middle" fill="#fff">A</text>
  <text x="132" y="228" font-family="Hanken Grotesk, Inter, Arial, sans-serif" font-weight="800" font-size="34" text-anchor="middle" fill="#fff">B</text>
  <text x="102" y="172" font-family="Hanken Grotesk, Inter, Arial, sans-serif" font-weight="800" font-size="34" text-anchor="middle" fill="${C.dark}">C</text>
  <path d="M96 84 q28 -8 56 0 v40 q-28 -8 -56 0z" fill="${C.g1}" stroke="${C.g3}" stroke-width="2.5"/>
  <path d="M124 80 v42" stroke="${C.g3}" stroke-width="2.5"/>
  <path d="M104 96 h12 M104 104 h12 M104 112 h8 M132 96 h12 M132 104 h12 M132 112 h8" stroke="${C.blue}" stroke-width="2.4" stroke-linecap="round"/>
  ${plant(8, 244)}
  ${figure({ arm: [150, 110], shirt: C.teal })}`);

const psw = svg(`
  <circle cx="82" cy="140" r="56" fill="${C.g2}"/>
  ${heart(82, 142, 74, C.red)}
  <polyline points="50,142 64,142 70,128 80,158 88,134 94,142 114,142" fill="none" stroke="#fff" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M158 170 q-10 -12 2 -18 q10 -2 10 8" fill="none" stroke="${C.slate}" stroke-width="6" stroke-linecap="round"/>
  <path d="M158 170 l-6 76" stroke="${C.slate}" stroke-width="6" stroke-linecap="round"/>
  ${plant(14, 244)}
  ${figure({ arm: [160, 164], shirt: C.blue, badge: true })}`);

const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'site', 'assets', 'illustrations');
for (const [name, body] of [['first-aid', firstAid], ['ece', ece], ['psw', psw]]) {
  writeFileSync(join(out, name + '.svg'), body);
  console.log('wrote', name + '.svg');
}
