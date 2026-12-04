import { createContext, useContext } from 'react';
import { translateWith, type I18nKey, type Language, type TranslationVars } from '../lib/i18n.ts';

export interface I18nContextValue {
  lang: Language;
  setLang: (next: Language) => void;
  t: (key: I18nKey, vars?: TranslationVars) => string;
}

export const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  t: (key, vars) => translateWith('en', key, vars),
});

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
