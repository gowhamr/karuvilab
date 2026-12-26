import { copyToClipboard } from '@/src/lib/clipboard';
import { useSettingsStore } from '@/src/store/settings/store';

export interface SystemAction {
  id: string;
  name: string;
  icon: string;
  href?: string;
  action: () => void;
}

export function getSystemActions(): SystemAction[] {
  return [
    {
      id: 'open-workbench',
      name: 'Open Workbench',
      icon: 'LayoutGrid',
      href: '/workbench/',
      action: () => {
        if (typeof window !== 'undefined') {
          window.location.href = '/workbench/';
        }
      }
    },
    {
      id: 'open-qa-workbench',
      name: 'Open QA Workbench',
      icon: 'Terminal',
      href: '/developer-tools/qa-workbench/',
      action: () => {
        if (typeof window !== 'undefined') {
          window.location.href = '/developer-tools/qa-workbench/';
        }
      }
    },
    {
      id: 'toggle-theme',
      name: 'Toggle Theme (Dark/Light)',
      icon: 'Moon',
      action: () => {
        if (typeof document === 'undefined') return;
        const root = document.documentElement;
        const isDark = root.getAttribute('data-theme') === 'dark' || root.classList.contains('dark');
        const nextTheme = isDark ? 'light' : 'dark';
        useSettingsStore.getState().updateAppearance({ theme: nextTheme });
        root.setAttribute('data-theme', nextTheme);
        root.classList.toggle('dark', nextTheme === 'dark');
        try {
          document.cookie = `kv-theme=${encodeURIComponent(nextTheme)}; path=/; max-age=31536000; SameSite=Lax`;
        } catch {}
      }
    },
    {
      id: 'copy-url',
      name: 'Copy Page URL',
      icon: 'Link',
      action: () => {
        if (typeof window !== 'undefined') {
          void copyToClipboard(window.location.href);
        }
      }
    },
    {
      id: 'go-home',
      name: 'Go to Homepage',
      icon: 'Home',
      href: '/',
      action: () => {
        if (typeof window !== 'undefined') {
          window.location.href = '/';
        }
      }
    }
  ];
}

export function searchSystemActions(query: string): SystemAction[] {
  const actions = getSystemActions();
  const q = query.replace(/^>\s*/, '').toLowerCase().trim();
  
  if (!q) return actions;
  
  return actions.filter(a => a.name.toLowerCase().includes(q) || a.id.includes(q));
}
