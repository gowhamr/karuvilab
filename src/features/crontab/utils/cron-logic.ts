/**
 * Cron Parser Engine
 * Handles validation, human-readable translation, and next-run prediction.
 */

export type CronFieldType = 'minute' | 'hour' | 'dom' | 'month' | 'dow';

export interface CronField {
  label: string;
  value: string;
  min: number;
  max: number;
  description: string;
}

export interface ParsedCron {
  valid: boolean;
  fields: CronField[];
  humanReadable: string;
  nextRuns: Date[];
  error?: string;
}

export const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

export const SPECIAL_EXPRESSIONS: Record<string, string> = {
  '@yearly':   '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly':  '0 0 1 * *',
  '@weekly':   '0 0 * * 0',
  '@daily':    '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly':   '0 * * * *',
  '@reboot':   'REBOOT',
};

export function validateField(value: string, min: number, max: number): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed === '*') return true;
  
  if (trimmed.includes(',')) {
    return trimmed.split(',').every(v => validateField(v, min, max));
  }
  
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length !== 2) return false;
    const [range, step] = parts;
    if (!range || !step || !/^\d+$/.test(step)) return false;
    const stepNum = Number(step);
    if (!Number.isInteger(stepNum) || stepNum <= 0) return false;
    return validateField(range, min, max);
  }
  
  if (trimmed.includes('-')) {
    const parts = trimmed.split('-');
    if (parts.length !== 2) return false;
    const [start, end] = parts;
    if (!start || !end || !/^\d+$/.test(start) || !/^\d+$/.test(end)) return false;
    const s = Number(start);
    const e = Number(end);
    return s >= min && e <= max && s <= e;
  }
  
  if (!/^\d+$/.test(trimmed)) return false;
  const num = Number(trimmed);
  return Number.isInteger(num) && num >= min && num <= max;
}

export function getOrdinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  const index = (v - 20) % 10;
  return s[index] || s[v] || s[0] || "th";
}

export function formatValue(val: string, type: CronFieldType): string {
  const num = Number(val);
  let result: string = val;
  if (type === 'month') {
    const name = MONTH_NAMES[num - 1];
    if (typeof name === 'string') result = name;
  } else if (type === 'dow') {
    const name = DAY_NAMES[num];
    if (typeof name === 'string') result = name;
  } else if (type === 'hour') {
    result = `${num % 12 || 12}${num >= 12 ? ' PM' : ' AM'}`;
  }
  return result;
}

export function fieldToHuman(value: string, type: CronFieldType): string {
  if (value === '*') return 'every ' + type.replace('dom', 'day').replace('dow', 'day of week');
  
  if (value.includes('/')) {
    const parts = value.split('/');
    const range = parts[0] || '*';
    const step = parts[1] || '1';
    const stepStr = `every ${step}${getOrdinal(Number(step))} ${type}`;
    if (range === '*') return stepStr;
    return `${stepStr} from ${fieldToHuman(range, type)}`;
  }
  
  if (value.includes(',')) {
    return value.split(',').map(v => fieldToHuman(v, type)).join(' and ');
  }
  
  if (value.includes('-')) {
    const parts = value.split('-');
    const start = parts[0] || '';
    const end = parts[1] || '';
    return `from ${formatValue(start, type)} through ${formatValue(end, type)}`;
  }
  
  return formatValue(value, type);
}

export function cronToHuman(rawExpr: string): string {
  const expr = rawExpr.trim();
  if (expr === 'REBOOT') return 'At reboot';
  if (SPECIAL_EXPRESSIONS[expr]) {
    const standard = SPECIAL_EXPRESSIONS[expr] || '';
    return `${expr} equivalents: ${cronToHuman(standard)}`;
  }

  const parts = expr.split(/\s+/);
  if (parts.length !== 5) return 'Invalid expression';

  const [min, hour, dom, month, dow] = parts;
  if (!min || !hour || !dom || !month || !dow) return 'Invalid expression';
  
  if (expr === '* * * * *') return 'Every minute';
  if (min === '0' && hour === '*' && dom === '*' && month === '*' && dow === '*') return 'Every hour';
  if (min === '0' && hour === '0' && dom === '*' && month === '*' && dow === '*') return 'Every day at midnight';

  let desc = 'At ';
  
  if (min !== '*' && hour !== '*') {
    if (!min.includes(',') && !min.includes('/') && !min.includes('-') && 
        !hour.includes(',') && !hour.includes('/') && !hour.includes('-')) {
      const hNum = Number(hour);
      const period = hNum >= 12 ? 'PM' : 'AM';
      const h12 = hNum % 12 || 12;
      desc = `At ${h12}:${min.padStart(2, '0')} ${period} `;
    } else {
      desc = `At ${fieldToHuman(min, 'minute')} of ${fieldToHuman(hour, 'hour')} `;
    }
  } else if (min !== '*') {
    desc = `At ${fieldToHuman(min, 'minute')} of every hour `;
  } else if (hour !== '*') {
    desc = `Every minute of ${fieldToHuman(hour, 'hour')} `;
  } else {
    desc = 'Every minute ';
  }

  if (dom !== '*' || month !== '*' || dow !== '*') {
    desc += 'on ';
    if (dom !== '*') desc += `${fieldToHuman(dom, 'dom')} `;
    if (month !== '*') {
       if (dom !== '*') desc += 'in ';
       desc += `${fieldToHuman(month, 'month')} `;
    }
    if (dow !== '*') {
       if (dom !== '*' || month !== '*') desc += 'on ';
       desc += `${fieldToHuman(dow, 'dow')} `;
    }
  } else {
    desc += 'every day';
  }

  return desc.trim().replace(/\s+/g, ' ');
}

export function getValues(field: string, min: number, max: number): number[] {
  if (!field) return [];
  if (field === '*') {
    const res = [];
    for (let i = min; i <= max; i++) res.push(i);
    return res;
  }
  
  if (field.includes(',')) {
    return Array.from(new Set(field.split(',').flatMap(v => getValues(v, min, max)))).sort((a, b) => a - b);
  }
  
  if (field.includes('/')) {
    const parts = field.split('/');
    const range = parts[0] || '*';
    const step = Number(parts[1] || '1');
    const rangeVals = getValues(range, min, max);
    return rangeVals.filter((_, i) => i % step === 0);
  }
  
  if (field.includes('-')) {
    const parts = field.split('-').map(Number);
    const start = parts[0] ?? min;
    const end = parts[1] ?? max;
    const res = [];
    for (let i = start; i <= end; i++) res.push(i);
    return res;
  }
  
  return [Number(field)];
}

export function getNextRuns(rawExpr: string, count: number): Date[] {
  const expr = rawExpr.trim();
  if (expr === 'REBOOT' || expr === '@reboot') return [];
  const realExpr = SPECIAL_EXPRESSIONS[expr] || expr;
  const parts = realExpr.split(/\s+/);
  if (parts.length !== 5) return [];

  const [min, hour, dom, month, dow] = parts;
  if (!min || !hour || !dom || !month || !dow) return [];

  const mins = getValues(min, 0, 59);
  const hours = getValues(hour, 0, 23);
  const doms = getValues(dom, 1, 31);
  const months = getValues(month, 1, 12);
  const dows = getValues(dow, 0, 7).map(d => d === 7 ? 0 : d);

  if (mins.length === 0 || hours.length === 0 || doms.length === 0 || months.length === 0 || dows.length === 0) {
    return [];
  }

  const domWild = dom === '*';
  const dowWild = dow === '*';
  const runs: Date[] = [];
  const current = new Date();
  current.setSeconds(0, 0);
  current.setMinutes(current.getMinutes() + 1);
  const maxYear = current.getFullYear() + 8;

  let iterations = 0;
  const maxIterations = 50000;

  while (runs.length < count && iterations < maxIterations && current.getFullYear() <= maxYear) {
    iterations++;
    const mo = current.getMonth() + 1;
    if (!months.includes(mo)) {
      current.setMonth(current.getMonth() + 1, 1);
      current.setHours(0, 0, 0, 0);
      continue;
    }

    const d = current.getDate();
    const dw = current.getDay();
    const dayMatches = (!domWild && !dowWild)
      ? (doms.includes(d) || dows.includes(dw))
      : (doms.includes(d) && dows.includes(dw));

    if (!dayMatches) {
      current.setDate(current.getDate() + 1);
      current.setHours(0, 0, 0, 0);
      continue;
    }

    const h = current.getHours();
    if (!hours.includes(h)) {
      current.setHours(current.getHours() + 1, 0, 0, 0);
      continue;
    }

    const m = current.getMinutes();
    if (!mins.includes(m)) {
      current.setMinutes(current.getMinutes() + 1, 0, 0);
      continue;
    }

    runs.push(new Date(current));
    current.setMinutes(current.getMinutes() + 1, 0, 0);
  }

  return runs;
}

export function parseCronExpression(rawExpr: string): ParsedCron {
  const expr = rawExpr.trim();
  if (!expr) return { valid: false, fields: [], humanReadable: '', nextRuns: [], error: 'Expression is empty' };
  
  if (expr === '@reboot') {
    return {
      valid: true,
      fields: [],
      humanReadable: 'At reboot',
      nextRuns: [],
    };
  }

  const normalized = SPECIAL_EXPRESSIONS[expr] || expr;
  const parts = normalized.split(/\s+/);

  if (parts.length !== 5) {
    return { valid: false, fields: [], humanReadable: '', nextRuns: [], error: 'Standard cron requires 5 fields' };
  }

  const fields: CronField[] = [
    { label: 'Minute', value: parts[0] || '*', min: 0, max: 59, description: fieldToHuman(parts[0] || '*', 'minute') },
    { label: 'Hour', value: parts[1] || '*', min: 0, max: 23, description: fieldToHuman(parts[1] || '*', 'hour') },
    { label: 'Day of Month', value: parts[2] || '*', min: 1, max: 31, description: fieldToHuman(parts[2] || '*', 'dom') },
    { label: 'Month', value: parts[3] || '*', min: 1, max: 12, description: fieldToHuman(parts[3] || '*', 'month') },
    { label: 'Day of Week', value: parts[4] || '*', min: 0, max: 7, description: fieldToHuman(parts[4] || '*', 'dow') },
  ];

  const invalidField = fields.find(f => !validateField(f.value, f.min, f.max));
  if (invalidField) {
    return { valid: false, fields, humanReadable: '', nextRuns: [], error: `Invalid ${invalidField.label.toLowerCase()} value: ${invalidField.value}` };
  }

  return {
    valid: true,
    fields,
    humanReadable: cronToHuman(expr),
    nextRuns: getNextRuns(expr, 5),
  };
}
