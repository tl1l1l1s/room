import { portfolio as ko } from './ko';
import { portfolio as en } from './en';
import type { Lang } from '../core/preferences';
export const UI: Record<Lang, typeof ko> = { ko, en };
