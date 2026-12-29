import { language } from '../core/preferences';
import { desktop } from './ko';

export function translate(label: string): string {
  if (language() !== 'ko') return label;
  return Object.hasOwn(desktop, label) ? desktop[label as keyof typeof desktop] : label;
}

export function actionLabel(action: string, name: string): string {
  return language() === 'ko' ? name + ' ' + translate(action) : action + ' ' + name;
}
