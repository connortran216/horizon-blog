/** The languages a published post can be classified as. `null` means not classified yet. */
export const POST_LANGUAGES = ['en', 'vi'];

/** Open Graph locale of each post language. */
export const OG_LOCALE_BY_LANGUAGE = { en: 'en_US', vi: 'vi_VN' };

/**
 * @param {unknown} value
 * @returns {'en' | 'vi' | null}
 */
export const normalizePostLanguage = (value) =>
  value === 'en' || value === 'vi' ? value : null;
