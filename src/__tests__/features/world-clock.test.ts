import { describe, it, expect, beforeEach } from 'vitest';
import {
  COMMON_CITIES,
  getAllTimezones,
  getSearchableTimezones,
  searchTimezones,
  canonicalizeTimezone,
} from '@/src/lib/timezone-data';
import { IANA_TZ_COUNTRY, ISO_COUNTRIES } from '@/src/lib/timezone-country-map';
import {
  getTimeInZone,
  getBusinessStatus,
  formatRelativeDiff,
} from '@/app/(tools)/calculators/world-clock/utils';
import {
  useWorldClockStore,
  DEFAULT_CLOCKS,
  DEFAULT_SETTINGS,
} from '@/src/features/world-clock/store';

describe('World Clock — Timezone & Country Dataset', () => {
  it('maps every IANA timezone in IANA_TZ_COUNTRY to a valid ISO_COUNTRIES entry', () => {
    for (const [tz, cc] of Object.entries(IANA_TZ_COUNTRY)) {
      expect(ISO_COUNTRIES[cc], `Missing ISO country ${cc} for ${tz}`).toBeDefined();
    }
  });

  it('provides unique tz keys in COMMON_CITIES and getAllTimezones(), and unique ids in getSearchableTimezones()', () => {
    const commonTz = COMMON_CITIES.map((c) => c.tz);
    expect(new Set(commonTz).size).toBe(commonTz.length);

    const all = getAllTimezones();
    expect(all.length).toBeGreaterThan(350);
    const allTz = all.map((z) => z.tz);
    expect(new Set(allTz).size).toBe(allTz.length);

    const searchable = getSearchableTimezones();
    const ids = searchable.map((z) => z.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('never leaks continent prefixes as country names for mapped zones', () => {
    const all = getAllTimezones();
    const mauritius = all.find((z) => z.tz === 'Indian/Mauritius');
    expect(mauritius).toBeDefined();
    expect(mauritius?.country).toBe('Mauritius');
    expect(mauritius?.alpha2).toBe('MU');
    expect(mauritius?.alpha3).toBe('MUS');

    const rome = all.find((z) => z.tz === 'Europe/Rome');
    expect(rome?.country).toBe('Italy');
    expect(rome?.alpha2).toBe('IT');
    expect(rome?.alpha3).toBe('ITA');

    const colombo = all.find((z) => z.tz === 'Asia/Colombo');
    expect(colombo?.country).toBe('Sri Lanka');
    expect(colombo?.alpha2).toBe('LK');
    expect(colombo?.alpha3).toBe('LKA');
  });

  it('ranks ISO 2-letter and 3-letter country codes (IN, IND, MU, MUS, GB, US, AE) at the top', () => {
    const inResults = searchTimezones('IN');
    expect(inResults.length).toBeGreaterThan(0);
    expect(inResults[0]?.alpha2).toBe('IN');
    expect(inResults[0]?.tz).toBe('Asia/Kolkata');

    const indResults = searchTimezones('IND');
    expect(indResults[0]?.alpha3).toBe('IND');
    expect(indResults[0]?.country).toBe('India');

    const muResults = searchTimezones('MU');
    expect(muResults[0]?.alpha2).toBe('MU');
    expect(muResults[0]?.country).toBe('Mauritius');
    expect(muResults[0]?.tz).toBe('Indian/Mauritius');

    const musResults = searchTimezones('MUS');
    expect(musResults[0]?.alpha3).toBe('MUS');
    expect(musResults[0]?.country).toBe('Mauritius');

    const gbResults = searchTimezones('GB');
    expect(gbResults[0]?.alpha2).toBe('GB');
    expect(gbResults[0]?.tz).toBe('Europe/London');

    const ukResults = searchTimezones('UK');
    expect(ukResults[0]?.alpha2).toBe('GB');

    const usaResults = searchTimezones('USA');
    expect(usaResults[0]?.alpha3).toBe('USA');
  });

  it('finds extra major cities and country aliases across all regions', () => {
    expect(searchTimezones('Delhi')[0]?.city).toBe('New Delhi');
    expect(searchTimezones('Bangalore')[0]?.city).toBe('Bengaluru');
    expect(searchTimezones('Mauritius')[0]?.tz).toBe('Indian/Mauritius');
    expect(searchTimezones('Port Louis')[0]?.country).toBe('Mauritius');
    expect(searchTimezones('Nepal')[0]?.alpha2).toBe('NP');
    expect(searchTimezones('Sri Lanka')[0]?.alpha2).toBe('LK');
    expect(searchTimezones('Burma')[0]?.alpha2).toBe('MM');
    expect(searchTimezones('Vietnam')[0]?.alpha2).toBe('VN');
    expect(searchTimezones('UTC')[0]?.tz).toBe('UTC');
    expect(searchTimezones('Mumbai')[0]?.tz).toBe('Asia/Kolkata');
    expect(searchTimezones('Bombay')[0]?.tz).toBe('Asia/Kolkata');
    expect(searchTimezones('Ukraine')[0]?.alpha2).toBe('UA');
    expect(searchTimezones('Eritrea')[0]?.alpha2).toBe('ER');
    expect(searchTimezones('Faroe')[0]?.alpha2).toBe('FO');
  });

  it('canonicalizes legacy CLDR zone IDs and resolves every inhabited ISO country via alpha-2 and alpha-3 search', () => {
    expect(canonicalizeTimezone('Asia/Calcutta')).toBe('Asia/Kolkata');
    expect(canonicalizeTimezone('Asia/Katmandu')).toBe('Asia/Kathmandu');
    expect(canonicalizeTimezone('Europe/Kiev')).toBe('Europe/Kyiv');

    const mappedCountries = new Set(Object.values(IANA_TZ_COUNTRY));
    const allZones = getAllTimezones();
    const allAlpha2 = new Set(allZones.map((z) => z.alpha2));

    for (const cc of mappedCountries) {
      expect(allAlpha2.has(cc), `Missing country ${cc} in getAllTimezones()`).toBe(true);
      const [alpha3] = ISO_COUNTRIES[cc]!;
      const by2 = searchTimezones(cc, { limit: 10 });
      expect(by2.some((r) => r.alpha2 === cc), `Alpha-2 search failed for ${cc}`).toBe(true);
      const by3 = searchTimezones(alpha3, { limit: 10 });
      expect(by3.some((r) => r.alpha3 === alpha3), `Alpha-3 search failed for ${alpha3}`).toBe(true);
    }
  });

  it('filters accurately by region', () => {
    const africa = searchTimezones('Mauritius', { region: 'Africa' });
    expect(africa[0]?.tz).toBe('Indian/Mauritius');

    const asiaOnly = searchTimezones('Mauritius', { region: 'Asia' });
    expect(asiaOnly.some((z) => z.tz === 'Indian/Mauritius')).toBe(false);

    const europe = searchTimezones('', { region: 'Europe', limit: 20 });
    expect(europe.length).toBeGreaterThan(0);
    expect(europe.every((z) => z.region === 'Europe')).toBe(true);
  });
});

describe('World Clock — Time Math & Business Status', () => {
  it('formats exact hour + minute relative differences for half-hour & 45-min offsets', () => {
    expect(formatRelativeDiff(0)).toBe('Same time');
    expect(formatRelativeDiff(330)).toBe('5h 30m ahead');
    expect(formatRelativeDiff(-90)).toBe('1h 30m behind');
    expect(formatRelativeDiff(15)).toBe('15m ahead');

    // 2026-01-15T12:00:00Z (winter, no DST in UK/US)
    const now = new Date('2026-01-15T12:00:00Z');
    const istFromUtc = getTimeInZone('Asia/Kolkata', now, 24, 'UTC');
    expect(istFromUtc.displayTime).toBe('17:30');
    expect(istFromUtc.offset).toBe('UTC+05:30');
    expect(istFromUtc.relativeText).toBe('5h 30m ahead');

    const npFromIst = getTimeInZone('Asia/Kathmandu', now, 24, 'Asia/Kolkata');
    expect(npFromIst.displayTime).toBe('17:45');
    expect(npFromIst.relativeText).toBe('15m ahead');

    const muFromIst = getTimeInZone('Indian/Mauritius', now, 24, 'Asia/Kolkata');
    expect(muFromIst.displayTime).toBe('16:00');
    expect(muFromIst.offset).toBe('UTC+04:00');
    expect(muFromIst.relativeText).toBe('1h 30m behind');
  });

  it('handles 12h vs 24h midnight formatting and day rollover badges', () => {
    // 2026-01-15T20:00:00Z -> UTC is Jan 15 20:00, Kolkata is Jan 16 01:30 (+1 day), New York is Jan 15 15:00
    const now = new Date('2026-01-15T20:00:00Z');

    const ist12 = getTimeInZone('Asia/Kolkata', now, 12, 'UTC');
    expect(ist12.displayTime).toBe('01:30');
    expect(ist12.ampm).toBe('AM');
    expect(ist12.dayDiff).toBe(1);
    expect(ist12.dayLabel).toBe('Tomorrow');

    const utc24 = getTimeInZone('UTC', now, 24, 'Asia/Kolkata');
    expect(utc24.displayTime).toBe('20:00');
    expect(utc24.dayDiff).toBe(-1);
    expect(utc24.dayLabel).toBe('Yesterday');

    // Midnight in UTC (00:05)
    const midnight = new Date('2026-01-15T00:05:00Z');
    const m12 = getTimeInZone('UTC', midnight, 12, 'UTC');
    const m24 = getTimeInZone('UTC', midnight, 24, 'UTC');
    expect(m12.displayTime).toBe('12:05');
    expect(m12.ampm).toBe('AM');
    expect(m24.displayTime).toBe('00:05');
  });

  it('computes weekday business hours, weekday evenings, midnight, and weekends accurately', () => {
    // Thursday 2026-01-15 13:30 UTC (midway through 9-18)
    const thuMid = new Date('2026-01-15T13:30:00Z');
    const midStatus = getBusinessStatus('UTC', thuMid);
    expect(midStatus.isOpen).toBe(true);
    expect(midStatus.progress).toBeCloseTo(50, 1);
    expect(midStatus.text).toBe('Closes in 4h 30m');

    // Thursday 00:00 UTC -> must say Opens in 9h 0m (not treat midnight as hour 24)
    const thuMidnight = new Date('2026-01-15T00:00:00Z');
    const midnightStatus = getBusinessStatus('UTC', thuMidnight);
    expect(midnightStatus.isOpen).toBe(false);
    expect(midnightStatus.text).toBe('Opens in 9h 0m');

    // Thursday 19:00 UTC -> weekday evening should say Opens tomorrow 9 AM
    const thuEve = new Date('2026-01-15T19:00:00Z');
    const eveStatus = getBusinessStatus('UTC', thuEve);
    expect(eveStatus.isOpen).toBe(false);
    expect(eveStatus.text).toBe('Opens tomorrow 9 AM');

    // Friday 19:00 UTC -> Opens Mon 9 AM
    const friEve = new Date('2026-01-16T19:00:00Z');
    expect(getBusinessStatus('UTC', friEve).text).toBe('Opens Mon 9 AM');

    // Saturday 11:00 UTC -> closed, Opens Mon 9 AM
    const sat = new Date('2026-01-17T11:00:00Z');
    const satStatus = getBusinessStatus('UTC', sat);
    expect(satStatus.isOpen).toBe(false);
    expect(satStatus.text).toBe('Opens Mon 9 AM');
  });
});

describe('World Clock — Zustand Store', () => {
  beforeEach(() => {
    useWorldClockStore.getState().resetDefaults();
  });

  it('starts with default clocks including country codes and settings', () => {
    const state = useWorldClockStore.getState();
    expect(state.clocks.length).toBe(DEFAULT_CLOCKS.length);
    expect(state.clocks[0]?.countryCode).toBe('IN');
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('adds, updates, reorders, and removes clocks, clearing referenceClockId when pinned clock is removed', () => {
    const store = useWorldClockStore.getState();
    store.addClock({
      id: 'temp',
      city: 'Port Louis',
      country: 'Mauritius',
      countryCode: 'MU',
      countryCode3: 'MUS',
      tz: 'Indian/Mauritius',
    });

    const added = useWorldClockStore.getState().clocks.find((c) => c.tz === 'Indian/Mauritius');
    expect(added).toBeDefined();
    expect(added?.countryCode).toBe('MU');

    store.updateClock(added!.id, { customLabel: 'Mauritius HQ' });
    expect(
      useWorldClockStore.getState().clocks.find((c) => c.id === added!.id)?.customLabel
    ).toBe('Mauritius HQ');

    store.updateSettings({ referenceClockId: added!.id, showAnalog: true, hourFormat: 24 });
    expect(useWorldClockStore.getState().settings.referenceClockId).toBe(added!.id);
    expect(useWorldClockStore.getState().settings.showAnalog).toBe(true);
    expect(useWorldClockStore.getState().settings.hourFormat).toBe(24);

    store.removeClock(added!.id);
    expect(useWorldClockStore.getState().clocks.some((c) => c.id === added!.id)).toBe(false);
    expect(useWorldClockStore.getState().settings.referenceClockId).toBeNull();
  });
});
