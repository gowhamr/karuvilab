import { EventColor, RecurrenceType } from './types';

export const COLOR_MAP: Record<EventColor, { bg: string; border: string; text: string; dot: string }> = {
  indigo: { bg: 'bg-primary/10', border: 'border-primary', text: 'text-primary', dot: 'bg-primary' },
  blue: { bg: 'bg-blue/10', border: 'border-blue', text: 'text-blue', dot: 'bg-blue' },
  green: { bg: 'bg-success/10', border: 'border-success', text: 'text-success', dot: 'bg-success' },
  yellow: { bg: 'bg-warning/10', border: 'border-warning', text: 'text-warning', dot: 'bg-warning' },
  orange: { bg: 'bg-warning/15', border: 'border-warning', text: 'text-warning', dot: 'bg-warning' },
  red: { bg: 'bg-error/10', border: 'border-error', text: 'text-error', dot: 'bg-error' },
  purple: { bg: 'bg-secondary/10', border: 'border-secondary', text: 'text-secondary', dot: 'bg-secondary' },
  pink: { bg: 'bg-danger/10', border: 'border-danger', text: 'text-danger', dot: 'bg-danger' },
};

export function getEventColorClasses(color?: string) {
  if (color && color in COLOR_MAP) {
    return COLOR_MAP[color as EventColor];
  }
  return COLOR_MAP.indigo;
}

export const RECURRENCE_LABELS: Record<RecurrenceType, string> = {
  none: 'Does not repeat',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};
