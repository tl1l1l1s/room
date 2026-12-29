export type Lang = 'ko' | 'en';
export type Theme = 'light' | 'dark';

declare global {
  interface Window {
    roomPreferences: {
      read(key: string, unavailable?: string): string | null;
      write(key: string, value: string | null): boolean;
      setLanguage(value: Lang): void;
      setTheme(value: Theme): void;
      subscribe(listener: () => void): () => void;
    };
  }
}
export const { read, write, setLanguage, setTheme, subscribe } = window.roomPreferences;
export const language = (): Lang => document.documentElement.lang === 'ko' ? 'ko' : 'en';
export const theme = (): Theme => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
const motion = matchMedia('(prefers-reduced-motion: reduce)');
export let reduce = motion.matches;
motion.addEventListener('change', () => { reduce = motion.matches; });
