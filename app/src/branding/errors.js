import { peekingCat } from './peek.js';

export const messages = {
  400: ['주소를 다시 확인해 주세요.', 'Please check the address.'],
  403: ['접근할 수 없는 페이지예요.', 'You don’t have access to this page.'],
  404: ['페이지를 찾지 못했어요.', 'Page not found.'],
  429: ['잠시 후 다시 시도해 주세요.', 'Please try again in a moment.'],
  500: ['잠시 문제가 생겼어요.', 'Something went wrong.'],
  503: ['잠시 쉬어 가고 있어요.', 'Taking a short break.'],
  offline: ['인터넷 연결을 확인해 주세요.', 'Check your internet connection.'],
  avatar: ['방을 불러오지 못했어요.', 'Could not load the room.']
};

const open = '<circle cx="72" cy="111" r="4.4"/><circle cx="108" cy="111" r="4.4"/>';
const closed = '<path d="M65 110q6 9 13 0m24 0q6 9 13 0" stroke="#fff8ec" stroke-width="3.8" fill="none"/>';
const paws = '<g stroke="#dcd5ff" stroke-width="1.3"><ellipse cx="61" cy="151" rx="14" ry="12"/><ellipse cx="119" cy="151" rx="14" ry="12"/></g>';
function face(eyes, details = '') {
  return `<path d="M38 107Q36 84 43 65Q46 58 70 77Q89 72 110 77Q134 58 137 65Q144 84 142 107C155 169 25 169 38 107"/>
  <g fill="#fff8ec"><g class="eyes">${eyes}</g><ellipse cx="90" cy="119" rx="4" ry="2.6"/></g>${details}`;
}
const looks = {
  400: `<text x="124" y="60" font-size="29" font-weight="700" fill="#6861a9">?</text><g class="tilt">${face(open)}</g>${paws}`,
  403: `${face(closed)}<g class="cover" stroke="#756f93" stroke-width="1.4">
    <rect x="49" y="96" width="29" height="76" rx="15" transform="rotate(13 64 130)"/>
    <rect x="102" y="96" width="29" height="76" rx="15" transform="rotate(-13 116 130)"/></g>`,
  404: `<g class="search">${face(open)}<g class="lens" fill="none" stroke="#8880cd"><path d="M121 125l22 24" stroke-width="8"/><circle cx="108" cy="111" r="20" stroke-width="4"/><path d="M96 109q1-7 8-9" stroke="#fff" stroke-width="2"/></g></g>${paws}`,
  429: `<g class="wait" transform="translate(0 25)">${face('<path d="M65 108h14a7 6 0 0 1-14 0m36 0h14a7 6 0 0 1-14 0"/>')}</g>${paws}<g fill="#7770af"><circle cx="76" cy="65" r="3"/><circle cx="90" cy="65" r="3"/><circle cx="104" cy="65" r="3"/></g>`,
  500: `<g class="surprise">${face('<circle cx="72" cy="111" r="7"/><circle cx="108" cy="111" r="7"/><circle cx="72" cy="111" r="3" fill="#17151c"/><circle cx="108" cy="111" r="3" fill="#17151c"/>')}<path d="M82 58l-5-14m15 12 4-20m6 24 9-11" stroke="#8279be" stroke-width="4"/></g>${paws}`,
  503: `<g class="sleep"><ellipse cx="105" cy="121" rx="59" ry="42"/><g transform="translate(-8 48) scale(.76)">${face(closed)}</g>
    <path d="M152 116Q152 153 89 148" fill="none" stroke="#17151c" stroke-width="22"/><path d="M92 139Q135 143 145 121" stroke="#aaa3e6" stroke-width="3" fill="none"/></g><text x="94" y="68" fill="#756bb3" font-size="19" font-weight="700">z<tspan dy="-12" dx="4" font-size="24">Z</tspan></text>`,
  offline: `<path d="M2 88H178M90 1V166" stroke="#fffafd" stroke-width="5"/><path d="M107 47q1-10 11-8q8-17 19 0q13 0 11 11h-41Z" fill="#fffafd"/>
    <g transform="translate(-17 9)"><path d="M48 110Q41 94 49 69Q54 63 72 81Q89 76 108 81Q128 62 131 69Q138 88 132 110Q136 130 114 137L123 166H56L65 137Q43 130 48 110Z"/>
    <path d="M63 134Q89 145 115 134" stroke="#aba3ff" stroke-width="6" fill="none"/><path class="tail" d="M105 153Q156 159 149 130" fill="none" stroke="#17151c" stroke-width="13"/></g>`
};
export function illustration(kind) {
  if (kind === 'avatar') return peekingCat;
  return `<svg viewBox="0 0 180 180" aria-hidden="true" stroke-linecap="round" fill="#17151c">
    <defs><clipPath id="round-window"><circle cx="90" cy="90" r="88"/></clipPath></defs>
    <g clip-path="url(#round-window)"><circle cx="90" cy="90" r="88" fill="#ded7ff"/>${looks[kind]}</g>
    <path fill="#201e26" d="M0 164H180V180H0Z"/><rect x="15" y="160" width="150" height="14" rx="7" fill="#a6a2f8"/>
  </svg>`;
}
