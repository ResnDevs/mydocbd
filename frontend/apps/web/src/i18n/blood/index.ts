import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import bn from './bn.json';

export const BLOOD_LANG_STORAGE_KEY = 'cc-blood-lang';

const savedLang = (() => {
  try {
    const v = localStorage.getItem(BLOOD_LANG_STORAGE_KEY);
    return v === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
})();

const bloodI18n = i18n.createInstance();

void bloodI18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    bn: { translation: bn },
  },
  lng: savedLang,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export function setBloodLanguage(lang: 'en' | 'bn') {
  void bloodI18n.changeLanguage(lang);
  try {
    localStorage.setItem(BLOOD_LANG_STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
}

export default bloodI18n;
