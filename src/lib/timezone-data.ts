import { IANA_TZ_COUNTRY, ISO_COUNTRIES } from './timezone-country-map';

export type TimezoneRegion =
  | 'All'
  | 'Asia'
  | 'Europe'
  | 'Americas'
  | 'Africa'
  | 'Oceania'
  | 'Other';

export interface TimezoneEntry {
  id: string;
  city: string;
  country: string;
  alpha2: string;
  alpha3: string;
  tz: string;
  region: Exclude<TimezoneRegion, 'All'>;
  aliases?: string[];
  isPopular?: boolean;
}

const COUNTRY_ALIASES: Record<string, string[]> = {
  AE: ['UAE', 'Emirates', 'GST'],
  AU: ['AEST', 'AEDT', 'ACST', 'AWST'],
  BD: ['BST'],
  BR: ['BRT'],
  CA: ['EST', 'PST', 'CST', 'MST'],
  CD: ['DRC', 'DR Congo', 'Congo-Kinshasa'],
  CH: ['Suisse', 'Schweiz', 'CET', 'CEST'],
  CI: ['Ivory Coast', "Cote d'Ivoire"],
  CN: ['CST', 'PRC'],
  CV: ['Cape Verde', 'Cabo Verde'],
  CZ: ['Czechia', 'Czech Republic'],
  DE: ['Deutschland', 'CET', 'CEST'],
  ES: ['CET', 'CEST'],
  FR: ['CET', 'CEST'],
  GB: ['UK', 'Britain', 'Great Britain', 'England', 'Scotland', 'Wales', 'GMT', 'BST'],
  HK: ['HKT'],
  ID: ['WIB', 'WITA', 'WIT'],
  IE: ['Eire', 'GMT', 'IST'],
  IN: ['Bharat', 'Hindustan', 'IST'],
  IT: ['CET', 'CEST'],
  JP: ['JST', 'Nippon'],
  KP: ['North Korea', 'DPRK'],
  KR: ['South Korea', 'Korea', 'ROK', 'KST'],
  LK: ['Ceylon', 'IST'],
  MM: ['Burma', 'Myanmar'],
  MU: ['Maurice', 'MUT'],
  MY: ['MYT'],
  NL: ['Holland', 'The Netherlands', 'CET', 'CEST'],
  NP: ['NPT'],
  NZ: ['Aotearoa', 'NZST', 'NZDT'],
  PH: ['PHT'],
  PK: ['PKT'],
  RU: ['Russia', 'MSK'],
  SA: ['KSA', 'Saudi', 'AST'],
  SG: ['SGT'],
  TH: ['ICT'],
  TR: ['Turkey', 'Turkiye', 'TRT'],
  TW: ['Taiwan', 'ROC'],
  UA: ['EET', 'EEST'],
  US: ['USA', 'America', 'United States of America', 'EST', 'EDT', 'CST', 'CDT', 'MST', 'MDT', 'PST', 'PDT'],
  VN: ['Vietnam', 'Viet Nam'],
  ZA: ['RSA', 'SAST'],
};

const ZONE_CITY_OVERRIDES: Record<string, { city: string; aliases?: string[] }> = {
  'Indian/Mauritius': { city: 'Port Louis', aliases: ['Mauritius', 'Curepipe', 'Quatre Bornes'] },
  'Asia/Kolkata': { city: 'Mumbai', aliases: ['Pune'] },
  'Asia/Calcutta': { city: 'Kolkata', aliases: ['Calcutta'] },
  'Asia/Singapore': { city: 'Singapore' },
  'Asia/Kuwait': { city: 'Kuwait City' },
  'Asia/Bahrain': { city: 'Manama' },
  'Asia/Qatar': { city: 'Doha' },
  'Asia/Brunei': { city: 'Bandar Seri Begawan' },
  'Asia/Macau': { city: 'Macau', aliases: ['Macao'] },
  'Asia/Ho_Chi_Minh': { city: 'Ho Chi Minh City', aliases: ['Saigon'] },
  'Asia/Kathmandu': { city: 'Kathmandu', aliases: ['Katmandu'] },
  'Asia/Yangon': { city: 'Yangon', aliases: ['Rangoon'] },
  'Europe/Luxembourg': { city: 'Luxembourg City' },
  'Europe/Monaco': { city: 'Monaco' },
  'Europe/Andorra': { city: 'Andorra la Vella' },
  'Europe/San_Marino': { city: 'San Marino' },
  'Europe/Vatican': { city: 'Vatican City', aliases: ['Holy See'] },
  'Europe/Malta': { city: 'Valletta' },
  'Europe/Kyiv': { city: 'Kyiv', aliases: ['Kiev'] },
  'Africa/Asmara': { city: 'Asmara', aliases: ['Asmera'] },
  'Atlantic/Faroe': { city: 'Tórshavn', aliases: ['Torshavn', 'Faroe', 'Faeroe'] },
  'America/Nuuk': { city: 'Nuuk', aliases: ['Godthab'] },
  'Pacific/Kanton': { city: 'Kanton', aliases: ['Enderbury'] },
  'Pacific/Pohnpei': { city: 'Pohnpei', aliases: ['Ponape'] },
  'Pacific/Chuuk': { city: 'Chuuk', aliases: ['Truk'] },
  'Indian/Maldives': { city: 'Malé', aliases: ['Male'] },
  'Indian/Reunion': { city: 'Saint-Denis', aliases: ['Reunion'] },
  'Indian/Mayotte': { city: 'Mamoudzou' },
  'Indian/Comoro': { city: 'Moroni', aliases: ['Comoros'] },
  'Indian/Mahe': { city: 'Victoria', aliases: ['Seychelles', 'Mahe'] },
  'Indian/Chagos': { city: 'Diego Garcia' },
  'America/Costa_Rica': { city: 'San José', aliases: ['San Jose'] },
  'America/El_Salvador': { city: 'San Salvador' },
  'America/Guatemala': { city: 'Guatemala City' },
  'America/Panama': { city: 'Panama City' },
  'America/Puerto_Rico': { city: 'San Juan' },
  'America/Jamaica': { city: 'Kingston' },
  'America/Barbados': { city: 'Bridgetown' },
  'America/Martinique': { city: 'Fort-de-France' },
  'America/Sao_Paulo': { city: 'São Paulo', aliases: ['Sao Paulo', 'Rio de Janeiro', 'Brasilia'] },
  'America/Los_Angeles': { city: 'Los Angeles', aliases: ['Las Vegas'] },
  'America/New_York': { city: 'New York', aliases: ['Atlanta', 'Philadelphia'] },
  'America/Chicago': { city: 'Chicago', aliases: ['Dallas', 'Houston', 'Austin'] },
  'America/Toronto': { city: 'Toronto' },
  'America/Denver': { city: 'Denver', aliases: ['Salt Lake City'] },
  'Pacific/Fiji': { city: 'Suva' },
  'Pacific/Guam': { city: 'Hagåtña', aliases: ['Hagatna'] },
  'Pacific/Palau': { city: 'Ngerulmud' },
  'Pacific/Nauru': { city: 'Yaren' },
  'Africa/Djibouti': { city: 'Djibouti City' },
  'Africa/Sao_Tome': { city: 'São Tomé', aliases: ['Sao Tome'] },
  'UTC': { city: 'UTC', aliases: ['GMT', 'Greenwich', 'Coordinated Universal Time', 'Zulu'] },
};

const LEGACY_CANONICAL_ZONE: Record<string, string> = {
  'Africa/Asmera': 'Africa/Asmara',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'America/Catamarca': 'America/Argentina/Catamarca',
  'America/Coral_Harbour': 'America/Atikokan',
  'America/Cordoba': 'America/Argentina/Cordoba',
  'America/Godthab': 'America/Nuuk',
  'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Jujuy': 'America/Argentina/Jujuy',
  'America/Louisville': 'America/Kentucky/Louisville',
  'America/Mendoza': 'America/Argentina/Mendoza',
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Europe/Kiev': 'Europe/Kyiv',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Truk': 'Pacific/Chuuk',
};

/**
 * Normalizes legacy CLDR/IANA timezone aliases (e.g. Asia/Calcutta, Asia/Katmandu)
 * to modern canonical IANA identifiers (e.g. Asia/Kolkata, Asia/Kathmandu).
 */
export function canonicalizeTimezone(tz: string): string {
  return LEGACY_CANONICAL_ZONE[tz] || tz;
}

function deriveRegion(tz: string, alpha2: string): Exclude<TimezoneRegion, 'All'> {
  if (tz === 'UTC') return 'Other';
  const prefix = tz.split('/')[0];
  if (prefix === 'Asia') return 'Asia';
  if (prefix === 'Europe') return 'Europe';
  if (prefix === 'America') return 'Americas';
  if (prefix === 'Africa') return 'Africa';
  if (prefix === 'Australia' || prefix === 'Pacific') return 'Oceania';
  if (prefix === 'Indian') {
    if (['MU', 'MG', 'RE', 'YT', 'KM', 'SC'].includes(alpha2)) return 'Africa';
    if (['MV', 'IO'].includes(alpha2)) return 'Asia';
    if (['CX', 'CC'].includes(alpha2)) return 'Oceania';
    return 'Other';
  }
  if (prefix === 'Atlantic') {
    if (['IS', 'FO', 'PT'].includes(alpha2)) return 'Europe';
    if (['CV', 'SH'].includes(alpha2)) return 'Africa';
    if (['BM', 'FK', 'GS'].includes(alpha2)) return 'Americas';
    return 'Other';
  }
  return 'Other';
}

function buildEntry(tz: string, cityOverride?: string, extraAliases?: string[], isPopular?: boolean): TimezoneEntry {
  const alpha2 = tz === 'UTC' ? 'UTC' : (IANA_TZ_COUNTRY[tz] || '');
  const meta = alpha2 && alpha2 !== 'UTC' ? ISO_COUNTRIES[alpha2] : undefined;
  const alpha3 = tz === 'UTC' ? 'UTC' : (meta ? meta[0] : '');
  const country = tz === 'UTC' ? 'Universal Time' : (meta ? meta[1] : (tz.split('/')[0] || '').replace(/_/g, ' '));

  const canonicalTz = LEGACY_CANONICAL_ZONE[tz];
  const zoneOverride = ZONE_CITY_OVERRIDES[tz] ?? (canonicalTz ? ZONE_CITY_OVERRIDES[canonicalTz] : undefined);
  const parts = tz.split('/');
  const fallbackCity = (parts[parts.length - 1] || tz).replace(/_/g, ' ');
  const city = cityOverride || zoneOverride?.city || fallbackCity;

  const aliases = new Set<string>();
  if (meta?.[2]) {
    for (const part of meta[2].split('|')) {
      if (part) aliases.add(part);
    }
  }
  if (alpha2 && COUNTRY_ALIASES[alpha2]) {
    for (const alias of COUNTRY_ALIASES[alpha2]) aliases.add(alias);
  }
  if (zoneOverride?.aliases && (!cityOverride || cityOverride === zoneOverride.city)) {
    for (const alias of zoneOverride.aliases) aliases.add(alias);
  }
  if (extraAliases) {
    for (const alias of extraAliases) aliases.add(alias);
  }
  if (fallbackCity !== city) {
    aliases.add(fallbackCity);
  }

  return {
    id: `${tz}::${city}`,
    city,
    country,
    alpha2,
    alpha3,
    tz,
    region: deriveRegion(tz, alpha2),
    ...(aliases.size > 0 ? { aliases: Array.from(aliases) } : {}),
    ...(isPopular !== undefined ? { isPopular } : {}),
  };
}

export const COMMON_CITIES: TimezoneEntry[] = [
  buildEntry('Asia/Kolkata', 'Mumbai', ['India', 'IST', 'Bombay'], true),
  buildEntry('Indian/Mauritius', 'Port Louis', ['Mauritius', 'MUT'], true),
  buildEntry('America/New_York', 'New York', ['NYC', 'EST', 'EDT'], true),
  buildEntry('Europe/London', 'London', ['UK', 'GMT', 'BST'], true),
  buildEntry('Asia/Dubai', 'Dubai', ['UAE', 'GST'], true),
  buildEntry('Asia/Singapore', 'Singapore', ['SGT'], true),
  buildEntry('Asia/Tokyo', 'Tokyo', ['JST'], true),
  buildEntry('Australia/Sydney', 'Sydney', ['AEST', 'AEDT'], true),
  buildEntry('America/Los_Angeles', 'Los Angeles', ['LA', 'PST', 'PDT'], true),
  buildEntry('America/Chicago', 'Chicago', ['CST', 'CDT'], true),
  buildEntry('America/Toronto', 'Toronto', ['EST', 'EDT'], true),
  buildEntry('Europe/Paris', 'Paris', ['CET', 'CEST'], true),
  buildEntry('Europe/Berlin', 'Berlin', ['CET', 'CEST'], true),
  buildEntry('Asia/Hong_Kong', 'Hong Kong', ['HKT'], true),
  buildEntry('Asia/Seoul', 'Seoul', ['KST'], true),
  buildEntry('Asia/Bangkok', 'Bangkok', ['ICT'], true),
  buildEntry('Asia/Jakarta', 'Jakarta', ['WIB'], true),
  buildEntry('Europe/Moscow', 'Moscow', ['MSK'], true),
  buildEntry('America/Sao_Paulo', 'São Paulo', ['Sao Paulo', 'BRT'], true),
  buildEntry('America/Mexico_City', 'Mexico City', ['CST'], true),
  buildEntry('Africa/Cairo', 'Cairo', ['EET'], true),
  buildEntry('Africa/Johannesburg', 'Johannesburg', ['SAST'], true),
  buildEntry('Europe/Istanbul', 'Istanbul', ['TRT'], true),
  buildEntry('Asia/Riyadh', 'Riyadh', ['AST'], true),
  buildEntry('UTC', 'UTC', ['GMT', 'Zulu'], true),
];

const EXTRA_MAJOR_CITIES: TimezoneEntry[] = [
  buildEntry('Asia/Kolkata', 'New Delhi', ['Delhi', 'NCR', 'Capital of India'], true),
  buildEntry('Asia/Kolkata', 'Bengaluru', ['Bangalore', 'BLR'], true),
  buildEntry('Asia/Kolkata', 'Chennai', ['Madras', 'MAA'], false),
  buildEntry('Asia/Kolkata', 'Hyderabad', ['HYD'], false),
  buildEntry('Asia/Kolkata', 'Kolkata', ['Calcutta', 'CCU'], false),
  buildEntry('America/Los_Angeles', 'San Francisco', ['SF', 'Bay Area', 'Silicon Valley'], true),
  buildEntry('America/Los_Angeles', 'Seattle', ['SEA'], false),
  buildEntry('America/New_York', 'Washington, D.C.', ['Washington DC', 'DC'], false),
  buildEntry('America/New_York', 'Boston', ['BOS'], false),
  buildEntry('America/New_York', 'Miami', ['MIA'], false),
  buildEntry('Asia/Dubai', 'Abu Dhabi', ['AUH'], false),
  buildEntry('Asia/Shanghai', 'Beijing', ['PEK'], true),
  buildEntry('Asia/Shanghai', 'Shanghai', ['PVG'], true),
  buildEntry('Europe/Berlin', 'Munich', ['MUC', 'München'], false),
  buildEntry('Europe/Berlin', 'Frankfurt', ['FRA'], false),
  buildEntry('Europe/Zurich', 'Geneva', ['GVA'], false),
  buildEntry('Europe/Rome', 'Milan', ['MIL'], false),
  buildEntry('Europe/Madrid', 'Barcelona', ['BCN'], false),
  buildEntry('Australia/Melbourne', 'Melbourne', ['MEL'], true),
  buildEntry('Asia/Tokyo', 'Osaka', ['OSA'], false),
  buildEntry('Africa/Johannesburg', 'Cape Town', ['CPT'], false),
  buildEntry('Asia/Karachi', 'Islamabad', ['ISB'], false),
  buildEntry('Asia/Ho_Chi_Minh', 'Hanoi', ['HAN'], false),
  buildEntry('America/Toronto', 'Ottawa', ['YOW'], false),
  buildEntry('America/Toronto', 'Montreal', ['YUL'], false),
];

let cachedAllTimezones: TimezoneEntry[] | null = null;
let cachedSearchableTimezones: TimezoneEntry[] | null = null;

/**
 * Returns one canonical entry per supported IANA timezone (plus UTC),
 * enriched with country names, ISO 3166-1 alpha-2/alpha-3 codes, and region metadata.
 */
export function getAllTimezones(): TimezoneEntry[] {
  if (cachedAllTimezones) return cachedAllTimezones;

  if (typeof Intl === 'undefined' || !Intl.supportedValuesOf) {
    cachedAllTimezones = COMMON_CITIES;
    return cachedAllTimezones;
  }

  const commonMap = new Map(COMMON_CITIES.map((c) => [c.tz, c]));
  const supported = Intl.supportedValuesOf('timeZone');
  const zoneSet = new Set<string>();
  for (const rawTz of supported) {
    zoneSet.add(canonicalizeTimezone(rawTz));
  }
  zoneSet.add('UTC');

  // Ensure every IANA zone mapped in zone.tab that the runtime supports is included,
  // normalizing legacy CLDR aliases to modern canonical IANA identifiers.
  const entries: TimezoneEntry[] = [];
  for (const tz of zoneSet) {
    const common = commonMap.get(tz);
    if (common) {
      entries.push(common);
    } else {
      entries.push(buildEntry(tz));
    }
  }

  cachedAllTimezones = entries;
  return cachedAllTimezones;
}

/**
 * Returns all timezones plus major secondary cities (e.g. New Delhi, Bengaluru, San Francisco)
 * for rich search in the World Clock modal.
 */
export function getSearchableTimezones(): TimezoneEntry[] {
  if (cachedSearchableTimezones) return cachedSearchableTimezones;

  const base = getAllTimezones();
  const seenIds = new Set(base.map((z) => z.id));
  const combined = [...base];

  for (const extra of EXTRA_MAJOR_CITIES) {
    if (!seenIds.has(extra.id)) {
      seenIds.add(extra.id);
      combined.push(extra);
    }
  }

  cachedSearchableTimezones = combined;
  return cachedSearchableTimezones;
}

function normalizeQuery(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function scoreEntry(entry: TimezoneEntry, q: string): number {
  const alpha2 = entry.alpha2.toLowerCase();
  const alpha3 = entry.alpha3.toLowerCase();
  const city = normalizeQuery(entry.city);
  const country = normalizeQuery(entry.country);
  const tzNorm = entry.tz.toLowerCase().replace(/_/g, ' ');
  const aliases = entry.aliases ? entry.aliases.map(normalizeQuery) : [];

  let best = 0;

  // Exact ISO alpha-2 / alpha-3 country code match (e.g. "IN", "IND", "MU", "MUS")
  if (alpha2 === q || alpha3 === q) {
    best = Math.max(best, 1000);
  }
  // Exact city, country, or alias match
  if (city === q || country === q || aliases.includes(q)) {
    best = Math.max(best, 900);
  }
  // Prefix match on city
  if (city.startsWith(q)) {
    best = Math.max(best, 720);
  }
  // Prefix match on country or alias
  if (country.startsWith(q) || aliases.some((a) => a.startsWith(q))) {
    best = Math.max(best, 640);
  }
  // Word-boundary match in city, country, or alias (e.g. "delhi" -> "new delhi", "louis" -> "port louis")
  const words = [...city.split(/[\s,.-]+/), ...country.split(/[\s,.-]+/), ...aliases.flatMap((a) => a.split(/[\s,.-]+/))];
  if (words.some((w) => w.startsWith(q))) {
    best = Math.max(best, 520);
  }
  // Prefix match on alpha3 when user types 2+ letters (e.g. "mu" -> "mus" if not already 1000)
  if (q.length >= 2 && alpha3.startsWith(q)) {
    best = Math.max(best, 440);
  }
  // Substring in timezone path (e.g. "mauritius" -> "indian/mauritius")
  if (tzNorm.includes(q)) {
    best = Math.max(best, 340);
  }
  // Substring match anywhere in city, country, or aliases
  if (city.includes(q) || country.includes(q) || aliases.some((a) => a.includes(q))) {
    best = Math.max(best, 200);
  }

  if (best === 0) return 0;

  if (entry.isPopular) best += 40;
  return best;
}

export interface SearchTimezonesOptions {
  region?: TimezoneRegion;
  limit?: number;
}

/**
 * Searches all timezones & major cities with ranked matching on:
 * ISO alpha-2 ("IN", "MU"), ISO alpha-3 ("IND", "MUS"), country name, city name,
 * common aliases ("UK", "USA", "UAE", "IST"), and IANA timezone IDs.
 */
export function searchTimezones(
  query: string,
  options: SearchTimezonesOptions = {}
): TimezoneEntry[] {
  const { region = 'All', limit = 60 } = options;
  const q = normalizeQuery(query);
  const all = getSearchableTimezones();
  const pool = region === 'All' ? all : all.filter((z) => z.region === region);

  if (!q) {
    if (region === 'All') {
      return COMMON_CITIES.slice(0, limit);
    }
    return [...pool]
      .sort((a, b) => Number(Boolean(b.isPopular)) - Number(Boolean(a.isPopular)) || a.city.localeCompare(b.city))
      .slice(0, limit);
  }

  const scored: Array<{ entry: TimezoneEntry; score: number }> = [];
  for (const entry of pool) {
    const score = scoreEntry(entry, q);
    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      Number(Boolean(b.entry.isPopular)) - Number(Boolean(a.entry.isPopular)) ||
      a.entry.city.localeCompare(b.entry.city)
  );

  return scored.slice(0, limit).map((item) => item.entry);
}
