import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import es from './locales/es.json';

// Spanish ships with the app; English (not offered for now) loads on demand
// with loadLanguage()
const resources = {
  es: {
    translation: es
  }
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    lng: 'es',
    fallbackLng: 'es',
    debug: false,
    detection: {
      order: ['localStorage', 'navigator', 'htmlTag'],
      caches: ['localStorage']
    },
    interpolation: {
      escapeValue: false
    }
  });

/** Switches language, loading its texts first if they aren't in yet */
export async function loadLanguage(lang: 'es' | 'en') {
  if (!i18n.hasResourceBundle(lang, 'translation')) {
    const texts = (await import('./locales/en.json')).default;
    i18n.addResourceBundle(lang, 'translation', texts);
  }
  await i18n.changeLanguage(lang);
}

export default i18n;
