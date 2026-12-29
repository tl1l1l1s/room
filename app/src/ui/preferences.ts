import { useSyncExternalStore } from 'react';
import { subscribe, language, theme } from '../core/preferences';

export const useLanguage = () => useSyncExternalStore(subscribe, language);
export const useTheme = () => useSyncExternalStore(subscribe, theme);
