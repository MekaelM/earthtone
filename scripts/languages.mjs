// Finds countries named in headlines in languages other than English.
import { COUNTRIES } from './countries.mjs';

/** GDELT's language codes and the ones browsers use: every language the rating model was trained to read. */
export const LANGUAGES = {
  spa: 'es', fra: 'fr', ara: 'ar', urd: 'ur', deu: 'de', ita: 'it', por: 'pt', cat: 'ca', glg: 'gl', nld: 'nl', swe: 'sv', dan: 'da', nor: 'nb', nno: 'nb',
  rus: 'ru', ukr: 'uk', bul: 'bg', mkd: 'mk', srp: 'sr', hrv: 'hr', bos: 'hr', slv: 'sl', ces: 'cs', slk: 'sk', pol: 'pl', ron: 'ro', hun: 'hu', fin: 'fi', est: 'et', lit: 'lt', lav: 'lv',
  ell: 'el', sqi: 'sq', tur: 'tr', heb: 'he', fas: 'fa', hin: 'hi', mar: 'mr', guj: 'gu', kat: 'ka', hye: 'hy', mon: 'mn',
  zho: 'zh', jpn: 'ja', kor: 'ko', vie: 'vi', tha: 'th', ind: 'id', msa: 'ms',
};

// Everyday names that differ from the official ones built into JavaScript.
const ALSO = {
  es: { XJ: ['Cachemira'], US: ['EE.UU.', 'EE. UU.', 'EEUU', 'EE UU'], GB: ['Gran Bretaña', 'Inglaterra'], CD: ['RD Congo', 'RDC'], PS: ['Palestina', 'Gaza', 'Cisjordania'], RU: ['Moscú', 'Kremlin'], UA: ['Kiev', 'Kyiv'] },
  fr: { XJ: ['Cachemire'], US: ['Etats-Unis', 'USA'], GB: ['Grande-Bretagne', 'Angleterre'], CD: ['RDC', 'RD Congo'], CG: ['Congo-Brazzaville'], PS: ['Palestine', 'Gaza', 'Cisjordanie'], RU: ['Moscou', 'Kremlin'], UA: ['Kiev', 'Kyiv'] },
  ar: { XJ: ['كشمير'], US: ['أمريكا', 'أميركا', 'واشنطن'], SA: ['السعودية', 'الرياض'], GB: ['بريطانيا', 'لندن'], AE: ['الإمارات', 'الامارات'], CD: ['الكونغو الديمقراطية'], PS: ['فلسطين', 'غزة', 'الضفة الغربية'], RU: ['موسكو'], UA: ['كييف'], IL: ['الاحتلال الإسرائيلي'], SY: ['سورية'], IR: ['طهران'] },
  ur: { XJ: ['کشمیر', 'کشمیری', 'کشمیریوں', 'سری نگر', 'مظفرآباد', 'گلگت'], US: ['امریکا', 'امریکہ', 'امریکی'], SA: ['سعودیہ'], AE: ['یو اے ای', 'امارات'], PS: ['فلسطین', 'غزہ'], RU: ['روس', 'روسی'], IN: ['بھارت', 'بھارتی', 'انڈیا'], PK: ['پاکستانی', 'کراچی', 'لاہور', 'اسلام آباد', 'پشاور', 'کوئٹہ'], AF: ['افغان'], IR: ['ایرانی'], IL: ['اسرائیلی'] },
};
// Names that are also everyday words, first names or other places in that language.
const SKIP = { es: ['GE', 'GD', 'DM', 'LC', 'ME'], fr: ['GE', 'MU', 'DM'], ar: ['OM', 'ML', 'GE', 'CU'], ur: ['ML', 'PE', 'GE'], hi: ['ML'], mr: ['ML'] };

const escape = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const HAND_TUNED = new Set(['es', 'fr', 'ar', 'ur']);
// No spaces between words, so a name can start and end anywhere.
const UNSPACED = new Set(['zh', 'ja', 'th']);
// Names change their endings ("Россия", "России", "российский"), so the last letter or two may differ.
const BENDS = new Set(['ru', 'uk', 'bg', 'mk', 'sr', 'hr', 'sl', 'cs', 'sk', 'pl', 'ro', 'hu', 'fi', 'et', 'lt', 'lv', 'el', 'sq', 'tr', 'mn', 'ka', 'hy', 'hi', 'mr', 'gu', 'ko', 'fa', 'he']);
// What headlines call the United States, where it isn't the official name.
const AMERICA = { de: 'USA', it: 'USA|Usa', pt: 'EUA', ca: 'EUA', nl: 'VS', sv: 'USA', da: 'USA', nb: 'USA', ru: 'США', uk: 'США', bg: 'САЩ', mk: 'САД', sr: 'САД|SAD', hr: 'SAD', sl: 'ZDA', cs: 'USA', sk: 'USA', pl: 'USA', ro: 'SUA', hu: 'USA', fi: 'USA', et: 'USA', lt: 'JAV', lv: 'ASV', el: 'ΗΠΑ', sq: 'SHBA', tr: 'ABD', he: 'ארה"ב|ארה״ב', fa: 'آمریکا', hi: 'अमेरिका', mr: 'अमेरिका', zh: '美国|美國|美媒', ja: '米国|アメリカ', ko: '미국', vi: 'Mỹ', th: 'สหรัฐ', id: 'AS', ms: 'AS' };

const finders = Object.fromEntries([...new Set(Object.values(LANGUAGES))].map((lang) => {
  const owner = new Map();
  const own = (word, code) => { if (word && word !== code && !owner.has(word)) owner.set(word, code); };
  const variants = { zh: ['zh-Hans', 'zh-Hant', 'zh-Hant-HK'], sr: ['sr', 'sr-Latn'], hr: ['hr', 'bs'] }[lang] ?? [lang];
  for (const { code } of COUNTRIES) {
    if (SKIP[lang]?.includes(code)) continue;
    for (const v of variants) own(new Intl.DisplayNames([v], { type: 'region', fallback: 'none' }).of(code), code);
    for (const word of ALSO[lang]?.[code] ?? []) own(word, code);
  }
  for (const word of AMERICA[lang]?.split('|') ?? []) own(word, 'US');
  const names = [...owner.keys()].sort((a, b) => b.length - a.length);
  if (HAND_TUNED.has(lang)) {
    const joined = lang === 'ar' ? '[وبلفك]?' : ''; // Arabic writes "and", "in", "to" onto the next word
    return [lang, { owner, pattern: new RegExp(`(?<![\\p{L}\\p{M}])${joined}(${names.map(escape).join('|')})(?![\\p{L}\\p{M}])`, 'gu') }];
  }
  // Whole names first, so "Guinea-Bissau" is never read as a bent form of "Guinea".
  const exact = [], bent = [], stems = new Map();
  for (const word of names) {
    const bends = BENDS.has(lang) && !/[\s-]/.test(word) && word.length >= 4 && word !== word.toUpperCase();
    const stem = bends && word.length >= 5 ? word.slice(0, -1) : word;
    if (stems.has(stem)) continue;
    stems.set(stem, owner.get(word));
    (bends ? bent : exact).push(escape(stem));
  }
  const choices = [exact.length && `(${exact.join('|')})${UNSPACED.has(lang) ? '' : '(?![\\p{L}\\p{M}])'}`, bent.length && `(${bent.join('|')})[\\p{L}\\p{M}]{0,5}(?![\\p{L}\\p{M}])`].filter(Boolean);
  return [lang, { owner: stems, pattern: new RegExp(`${UNSPACED.has(lang) ? '' : '(?<![\\p{L}\\p{M}])'}(?:${choices.join('|')})`, 'gu') }];
}));

/**
 * Countries named in a headline. `mentions` is what GDELT located in the article: outside the four hand-tuned
 * languages, a name only counts if the article really mentions a place there.
 */
export function countriesInForeign(title, lang, mentions) {
  const { owner, pattern } = finders[lang];
  const found = new Set([...title.matchAll(pattern)].map((m) => owner.get(m.slice(1).find(Boolean))));
  return [...found].filter((code) => HAND_TUNED.has(lang) || mentions.has(code));
}
