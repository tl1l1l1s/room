/* 색은 sRGB HEX로 적고 혼합은 선형 RGB에서 한다 (envmix.ts).
   화면에 그대로 보여야 하는 색은 AgX 톤 매핑을 거꾸로 풀어 쓴다 (agx.ts). */

export const SLOTS = ['dawn', 'morning', 'day', 'sunset', 'dusk', 'night', 'midnight'] as const;
export type Slot = typeof SLOTS[number];
export type Hex4 = [string, string, string, string];

export interface TimePal {
  /** 위에서 지평선까지 0%, 35%, 70%, 100% */ sky: Hex4;
  amb: string;
  win: string;
  /** 밤과 심야에는 달빛 */ sun: string;
  shadow: string;
  /** [직사광, 창빛, 환경광], 맑은 낮 = 1 */ I: [number, number, number];
  /** [아래, 위] */ lit: [number, number];
  dayness: number;
}

export const TIME: Record<Slot, TimePal> = {
  dawn: { sky: ['#696D98', '#9697BC', '#C2AECA', '#E5C0C5'], amb: '#A7A6CA', win: '#C5C7E5', sun: '#F5D4BF', shadow: '#777C98', I: [0.05, 0.40, 0.38], lit: [0.05, 0.15], dayness: 0.3 },
  morning: { sky: ['#97BDE0', '#BBD5E9', '#E1E7E9', '#F7E3CB'], amb: '#DAE0EB', win: '#E8EBF0', sun: '#F9DFB9', shadow: '#A8B1C1', I: [0.65, 0.85, 0.80], lit: [0, 0.05], dayness: 0.85 },
  day: { sky: ['#7DAFDF', '#97C3E7', '#BED9EC', '#E2EBF1'], amb: '#E1E7EE', win: '#EBF1F7', sun: '#FAF0DF', shadow: '#AFB8C7', I: [1, 1, 1], lit: [0, 0.05], dayness: 1 },
  sunset: { sky: ['#786FA0', '#A087B0', '#DA9997', '#F3B583'], amb: '#B29FAB', win: '#E1B09D', sun: '#F3AD73', shadow: '#7C728F', I: [0.80, 0.62, 0.58], lit: [0.10, 0.25], dayness: 0.6 },
  dusk: { sky: ['#394C78', '#576897', '#8185AA', '#B6A0B7'], amb: '#898DB2', win: '#A0ACD9', sun: '#A0ACD9', shadow: '#616686', I: [0, 0.35, 0.38], lit: [0.25, 0.45], dayness: 0.25 },
  night: { sky: ['#131E3B', '#1C2C4E', '#2A3D65', '#46577E'], amb: '#707CA2', win: '#899AC5', sun: '#B3C7F4', shadow: '#47506D', I: [0, 0.18, 0.24], lit: [0.20, 0.40], dayness: 0.08 },
  midnight: { sky: ['#0B1225', '#141F37', '#1E2B48', '#323E5C'], amb: '#4E597C', win: '#6779A0', sun: '#99AED9', shadow: '#353D52', I: [0, 0.10, 0.16], lit: [0.05, 0.15], dayness: 0 }
};

/* 적어 둔 시간대(anchor)는 그대로 쓰고, 나머지는 맑은 날의 색에서 만든다 */
export type WxKind = 'overcast' | 'rain' | 'snow';
export interface WxPal { sky: string[]; amb: string; win: string; shadow: string }
export interface WxRule {
  anchors: Partial<Record<Slot, WxPal>>;
  /** lum: 밝기 비율 [낮, 밤] */ desat: number; tint: string; tintAmt: number; lum: [number, number];
  direct: number; winK: number; ambK: number;
  hazeMore: number; veil: number;
}
export const WEATHER: Record<WxKind, WxRule> = {
  overcast: {
    anchors: { day: { sky: ['#8D9AAA', '#A3AFBD', '#BCC5CF', '#D5DAE0'], amb: '#C4CCD7', win: '#D1DAE3', shadow: '#959FAE' } },
    desat: 0.62, tint: '#A3AFBD', tintAmt: 0.3, lum: [0.86, 1.12], direct: 0.05, winK: 0.78, ambK: 0.86, hazeMore: 0.12, veil: 0.85
  },
  rain: {
    anchors: {
      day: { sky: ['#78889A', '#96A5B4', '#BAC5CC'], amb: '#B0BCC9', win: '#C0CFDB', shadow: '#7D8B9B' },
      night: { sky: ['#142134', '#1F384D', '#3D566B'], amb: '#596B7E', win: '#70899E', shadow: '#354252' }
    },
    desat: 0.7, tint: '#7F93A8', tintAmt: 0.42, lum: [0.74, 1.0], direct: 0.03, winK: 0.72, ambK: 0.8, hazeMore: 0.28, veil: 1
  },
  snow: {
    anchors: {
      day: { sky: ['#A4B0C5', '#C4CEDF', '#E0E5ED'], amb: '#D0D9E6', win: '#DDE7F2', shadow: '#A8B3C8' },
      dusk: { sky: ['#4D5E87', '#768BB8', '#A9B9D8'], amb: '#8996B6', win: '#A2B5DC', shadow: '#596481' }
    },
    desat: 0.55, tint: '#9FB0D2', tintAmt: 0.42, lum: [0.95, 1.5], direct: 0.06, winK: 0.88, ambK: 0.92, hazeMore: 0.2, veil: 0.9
  }
};

export const LOCAL = {
  lamp: '#F6CD9D',
  heater: '#F29A5F',
  indirect: '#F5DCB9',
  screen: '#DEE8F5',
  /** [낮, 밤] */
  lampK: [0.3, 0.16] as [number, number], indirectK: 0.08, heaterK: 0.22, screenK: [0.55, 1.5] as [number, number],
  flashK: 1.25, flash: '#DCE9FF'
};

export const SUN = {
  k: 3.2,
  /** 고도(도): 뜨고 질 때, 한낮 [겨울, 여름] */ elLow: 9, elHigh: [46, 54] as [number, number],
  /** 방위(도, 창의 정면에서 오른쪽으로): [아침, 저녁] */ az: [60, 28] as [number, number],
  moonK: 0.2, moonEl: 30, moonAz: 13,
  soft: 0.018,
  cloudDip: 0.3
};

export const LEVEL = { room: 0.45, bounce: 0.4 };

export const EXPOSURE = {
  base: -0.05,
  dayUp: 0.05, cloudyUp: 0.25,
  trim: { dawn: 0.5, morning: 0, day: 0, sunset: 0.3, dusk: 0.7, night: 0.6, midnight: 0.65 } as Record<Slot, number>,
  rain: 0.06, snow: -0.04
};

export const CITY = {
  lights: ['#EBC99E', '#F2DAB6', '#E5BD92', '#D6D8D5'],
  /** [명암 대비, 채도] */ far: [0.38, 0.5] as [number, number], mid: [0.68, 0.8] as [number, number],
  seed: 20261222,
  /** 초 [짧게, 길게] */ blink: [40, 360] as [number, number]
};

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASON: Record<Season, { leaf: [string, string, string]; bloom: [string, string]; density: number; bloomAmt: number }> = {
  spring: { leaf: ['#89AC7F', '#89AC7F', '#A9C491'], bloom: ['#EBC6CE', '#F4E0E6'], density: 0.55, bloomAmt: 1 },
  summer: { leaf: ['#416956', '#5A8967', '#7BA675'], bloom: ['#7BA675', '#7BA675'], density: 1, bloomAmt: 0 },
  autumn: { leaf: ['#A06250', '#C28558', '#CFA55C'], bloom: ['#85916B', '#85916B'], density: 0.7, bloomAmt: 0 },
  winter: { leaf: ['#6F7B8B', '#6F7B8B', '#6F7B8B'], bloom: ['#E3E9F2', '#B6C3DA'], density: 0, bloomAmt: 0 }
};
export const VEG = {
  snow: '#E3E9F2', snowShade: '#B6C3DA',
  /** 도: 잔잔할 때, 바람이 셀 때 */ sway: [0.5, 2] as [number, number], swayWind: [2, 5] as [number, number]
};

export const FX = {
  /** 문턱은 노출을 곱한 뒤의 값 */
  bloom: 0.34, bloomThr: 0.9, bloomKnee: 2.2,
  vignette: 0.07, grain: 0,
  farBlur: 0.4
};

export const SHADE = {
  tint: 0.5,
  desat: 0.08,
  wideSat: 0.94
};
