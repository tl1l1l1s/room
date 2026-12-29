import { prepAccessories } from '../accessories';
import { rest } from '../../core/rest';
import { prepFlowers, showFlowers } from './sillFlowers';

import { wantState, type WantState } from '../seoul';
import { stepClay } from './clay';
import { Critters } from './critters';
import { finishFestival, showFestival } from './festival';
import { DeskSeason } from './desk';
import { GlassSeason } from './glass';
import { makePlan, type Plan } from './plan';
import { Spooky } from './spooky';

/* 무엇을 언제 보일지는 plan.ts가 서울의 날짜, 시각, 날씨로 정한다. */
let desk: DeskSeason | null = null, glass: GlassSeason | null = null, critters: Critters | null = null, spooky: Spooky | null = null;
let plan: Plan | null = null, first = true;

export async function prepSeason(): Promise<void> {
  /* 지금 보일 것만 미리 만들고 나머지는 처음 켜질 때 만든다 (seasonShow). today의 이름은 room/light.ts의 상태 이름과 같아야 한다 */
  const w = wantState(), today: Record<string, boolean> = { ['sill_' + w.sill]: true, [w.holiday]: true };
  prepFlowers(); showFlowers(today);
  await rest(); await prepAccessories();
  await rest(); desk = new DeskSeason(); await rest(); glass = new GlassSeason(); critters = new Critters(); spooky = new Spooky(); first = true;
  await rest();
  finishFestival(); showFestival(today);
  if (import.meta.env.MODE !== 'production') (window as unknown as { __season?: unknown }).__season = { glass, critters, desk, spooky, plan: () => plan };   // 배포 빌드에는 들어가지 않는다
}
export function seasonShow(on: Record<string, boolean>, want: WantState): void {
  showFlowers(on); showFestival(on);
  if (!desk) return;
  plan = makePlan(want);
  if (plan.pumpkin) for (const k of ['cup_icedtea', 'cup_americano', 'cup_tea', 'cup_choco']) on[k] = false;
  if (plan.dessert) { on.dessert_cake = false; on.dessert_cookies = false; }
}
export const seasonCupTap = (): void => { desk?.tapMug(); };
export const seasonWarm = (): number => desk?.warm() ?? 0;
/** 처음 켜지는 소품은 이때 만들어지므로 하나씩 나누어 한다 */
export async function stepSeasonFirst(dt: number, t: number): Promise<void> {
  if (!desk || !glass || !critters || !spooky || !plan) return;
  try { const p = plan; stepClay(); desk.step(p, dt, t); await rest(); glass.step(p, dt, t, true); await rest(); critters.step(p, dt, t); await rest(); spooky.step(p.spooky, dt, t); first = false; }
  catch (e) { console.error(e); }
}
export function stepSeason(dt: number, t: number): void {
  if (!desk || !glass || !critters || !spooky || !plan) return;
  try {
    stepClay();
    desk.step(plan, dt, t); glass.step(plan, dt, t, first); critters.step(plan, dt, t); spooky.step(plan.spooky, dt, t);
    first = false;
  } catch (e) {                                             // 계절 소품의 오류로 방을 멈추지 않는다
    console.error(e);
    /* 멈춘 뒤에는 방 파일의 컵과 간식이 다시 보이므로, 겹치지 않게 모두 숨긴다 */
    try { desk.hide(); glass.hide(); critters.hide(); spooky.hide(); } catch (e2) { console.error(e2); }
    desk = null;
  }
}

