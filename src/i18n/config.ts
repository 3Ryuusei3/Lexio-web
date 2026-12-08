import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import es from './locales/es.json';

export type Language = 'es' | 'en';

/** Where the chosen language is kept (the old detector's key, so a choice
 *  made with it is still honoured) */
const STORAGE_KEY = 'i18nextLng';

/** The player's choice; Spanish unless they picked English */
export function savedLanguage(): Language {
  try {
    return localStorage.getItem(STORAGE_KEY)?.startsWith('en') ? 'en' : 'es';
  } catch {
    return 'es';
  }
}

/** Whether a language was ever picked on this device (the first visit
 *  asks for one) */
export function hasSavedLanguage(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return true;
  }
}

// Spanish ships with the app; English loads on demand with loadLanguage()
i18n.use(initReactI18next).init({
  resources: { es: { translation: es } },
  lng: 'es',
  fallbackLng: 'es',
  debug: false,
  interpolation: {
    escapeValue: false
  }
});

i18n.on('languageChanged', (lang) => {
  document.documentElement.lang = lang;
});

/** Switches language, loading its texts first if they aren't in yet.
 *  `remember: false`: for a while only (the player's choice stays) */
export async function loadLanguage(lang: Language, { remember = true } = {}) {
  if (!i18n.hasResourceBundle(lang, 'translation')) {
    const texts = (await import('./locales/en.json')).default;
    i18n.addResourceBundle(lang, 'translation', texts);
  }
  if (remember) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // private mode: the choice lasts this visit
    }
  }
  if (i18n.language !== lang) await i18n.changeLanguage(lang);
}

/** Resolves once the saved language is in (the first paint waits for it,
 *  so English players don't see a frame of Spanish) */
export const languageReady: Promise<void> =
  savedLanguage() === 'en'
    ? loadLanguage('en').catch(() => {})
    : Promise.resolve();

export default i18n;
