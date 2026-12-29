const sketches = [
  ['#fff1dc', '#ec7957', `
    <path d="M80 270 Q190 228 410 270" stroke="#efb478" fill="none"/>
    <path d="M132 215 Q108 92 130 78 L197 124 Q245 110 280 124 L346 81 Q370 179 344 222 Q310 281 215 270 Q157 267 132 215Z" fill="#ffbe80"/>
    <path d="M168 184 q14 16 29 -2 M275 181 q15 16 27 -1 M222 205 q10 14 21 0 q12 11 21 -2 M161 210 l-64 -6 M159 226 l-56 10 M316 206 l57 -8 M316 220 l61 8" stroke="#6e413b" fill="none"/>
    <path d="M232 189 l18 -1 -9 10Z" fill="#6e413b" stroke="#6e413b"/>`],
  ['#222c57', '#fff0af', `
    <path d="M259 64 A102 102 0 1 0 354 217 Q205 228 259 64Z" fill="#ffdf89"/>
    <path d="M314 57 v55 M290 84 h49 M108 126 v37 M88 144 h40 M362 148 v31 M346 164 h34"/>
    <path d="M57 294 Q95 252 135 278 Q160 216 224 273 Q271 252 287 296Z" fill="#b8b4fb" stroke="#b8b4fb"/>`],
  ['#dbf1e5', '#428263', `
    <path d="M242 307 Q256 248 238 150 M243 271 Q172 268 142 213 Q219 211 243 271 M247 238 Q284 174 348 186 Q322 235 247 238" fill="#83bf86"/>
    <path d="M210 95 C155 33 108 147 180 159 C127 214 237 246 239 178 C288 240 358 149 291 131 C343 78 248 35 250 94 C239 26 169 54 210 95Z" fill="#fff9f0" stroke="#fff9f0"/>
    <circle cx="236" cy="132" r="38" fill="#ffbf40" stroke="#ffbf40"/>
    <path d="M220 132 q14 19 31 -2" fill="none" stroke="#a26430"/>`]
];

export function demoArt(index: number): Buffer {
  const [paper, ink, shapes] = sketches[index % sketches.length];
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360" width="480" height="360">
    <rect width="480" height="360" fill="${paper}"/>
    <g stroke="${ink}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">${shapes}</g>
  </svg>`);
}
