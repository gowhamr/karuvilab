export const formatterCache = new Map<string, Intl.DateTimeFormat>();

export function getCachedFormatter(tz: string, options: Intl.DateTimeFormatOptions) {
  const key = `${tz}-${JSON.stringify(options)}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { ...options, timeZone: tz });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

function getWallClockParts(tz: string, now: Date) {
  const parts = getCachedFormatter(tz, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(now);

  const getNum = (type: Intl.DateTimeFormatPartTypes) =>
    parseInt(parts.find((p) => p.type === type)?.value ?? '0', 10);

  const year = getNum('year');
  const month = getNum('month');
  const day = getNum('day');
  const hours = getNum('hour') % 24;
  const minutes = getNum('minute');
  const seconds = getNum('second');
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';

  const dateParts = getCachedFormatter(tz, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).formatToParts(now);
  const wday = dateParts.find((p) => p.type === 'weekday')?.value ?? weekday;
  const monthName = dateParts.find((p) => p.type === 'month')?.value ?? '';
  const dayStr = dateParts.find((p) => p.type === 'day')?.value ?? String(day);

  const utcMs = Date.UTC(year, month - 1, day, hours, minutes, seconds);
  const dayNumber = Math.floor(Date.UTC(year, month - 1, day) / 86400000);

  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    weekday: wday,
    date: `${wday}, ${monthName} ${dayStr}`,
    utcMs,
    dayNumber,
  };
}

export function formatRelativeDiff(diffMinutes: number): string {
  if (diffMinutes === 0) return 'Same time';
  const direction = diffMinutes > 0 ? 'ahead' : 'behind';
  const abs = Math.abs(diffMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m ${direction}`;
  if (h > 0) return `${h}h ${direction}`;
  return `${m}m ${direction}`;
}

export interface ZoneTimeResult {
  hours: number;
  minutes: number;
  seconds: number;
  displayTime: string;
  displaySeconds: string;
  date: string;
  offset: string;
  offsetMinutes: number;
  ampm: string;
  relativeText: string;
  relativeMinutes: number;
  dayDiff: number;
  dayLabel: string;
  isNight: boolean;
}

export function getTimeInZone(
  tz: string,
  now: Date,
  hourFormat: 12 | 24,
  baseTz: string
): ZoneTimeResult {
  try {
    const target = getWallClockParts(tz, now);
    const utc = getWallClockParts('UTC', now);
    const safeBaseTz = baseTz || 'UTC';
    const base = getWallClockParts(safeBaseTz, now);

    const ampm = target.hours >= 12 ? 'PM' : 'AM';
    const hour12 = target.hours % 12 === 0 ? 12 : target.hours % 12;

    const offsetMinutes = Math.round((target.utcMs - utc.utcMs) / 60000);
    const absOff = Math.abs(offsetMinutes);
    const diffH = Math.floor(absOff / 60);
    const diffM = absOff % 60;
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const offset = `UTC${sign}${String(diffH).padStart(2, '0')}:${String(diffM).padStart(2, '0')}`;

    const relativeMinutes = Math.round((target.utcMs - base.utcMs) / 60000);
    const relativeText = formatRelativeDiff(relativeMinutes);

    const dayDiff = target.dayNumber - base.dayNumber;
    let dayLabel = 'Today';
    if (dayDiff === 1) dayLabel = 'Tomorrow';
    else if (dayDiff === -1) dayLabel = 'Yesterday';
    else if (dayDiff > 1) dayLabel = `+${dayDiff}d`;
    else if (dayDiff < -1) dayLabel = `${dayDiff}d`;

    const isNight = target.hours >= 18 || target.hours < 6;

    return {
      hours: target.hours,
      minutes: target.minutes,
      seconds: target.seconds,
      displayTime: `${String(hourFormat === 12 ? hour12 : target.hours).padStart(2, '0')}:${String(target.minutes).padStart(2, '0')}`,
      displaySeconds: String(target.seconds).padStart(2, '0'),
      date: target.date,
      offset,
      offsetMinutes,
      ampm,
      relativeText,
      relativeMinutes,
      dayDiff,
      dayLabel,
      isNight,
    };
  } catch {
    return {
      hours: 0,
      minutes: 0,
      seconds: 0,
      displayTime: '--:--',
      displaySeconds: '--',
      date: 'Invalid TZ',
      offset: 'UTC+00:00',
      offsetMinutes: 0,
      ampm: 'AM',
      relativeText: '',
      relativeMinutes: 0,
      dayDiff: 0,
      dayLabel: '',
      isNight: false,
    };
  }
}

export function getBusinessStatus(tz: string, now: Date) {
  try {
    const parts = getCachedFormatter(tz, {
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
      hourCycle: 'h23',
    }).formatToParts(now);
    const hour = parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10) % 24;
    const minute = parseInt(parts.find((p) => p.type === 'minute')?.value ?? '0', 10);
    const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';

    const isWeekend = weekday === 'Sat' || weekday === 'Sun';
    const isOpen = !isWeekend && hour >= 9 && hour < 18;

    let text = '';
    let progress = 0;

    if (isOpen) {
      const minutesLeft = 18 * 60 - (hour * 60 + minute);
      const totalBizMinutes = 9 * 60;
      progress = ((totalBizMinutes - minutesLeft) / totalBizMinutes) * 100;

      const hLeft = Math.floor(minutesLeft / 60);
      const mLeft = minutesLeft % 60;
      text = hLeft > 0 ? `Closes in ${hLeft}h ${mLeft}m` : `Closes in ${mLeft}m`;
    } else {
      progress = 0;
      if (isWeekend || (weekday === 'Fri' && hour >= 18)) {
        text = 'Opens Mon 9 AM';
      } else if (hour >= 18) {
        text = 'Opens tomorrow 9 AM';
      } else {
        const minutesLeft = 9 * 60 - (hour * 60 + minute);
        const hLeft = Math.floor(minutesLeft / 60);
        const mLeft = minutesLeft % 60;
        text = hLeft > 0 ? `Opens in ${hLeft}h ${mLeft}m` : `Opens in ${mLeft}m`;
      }
    }

    return { isOpen, text, progress };
  } catch {
    return { isOpen: false, text: '', progress: 0 };
  }
}
