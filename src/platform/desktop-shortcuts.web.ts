import { useEffect } from 'react';
import { useRouter } from 'expo-router';

function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  const tag = (el.tagName ?? '').toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

export function useDesktopShortcuts(): void {
  const router = useRouter();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    function onKeyDown(event: KeyboardEvent) {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const editing = isEditableElement(event.target);

      if (mod && !event.altKey && key === 'k') {
        event.preventDefault();
        router.push('/search');
        return;
      }

      if (mod && event.shiftKey && !event.altKey && key === 'a') {
        event.preventDefault();
        router.push('/ai-planner');
        return;
      }

      if (editing) return;

      if (mod && !event.shiftKey && !event.altKey && key === 'n') {
        event.preventDefault();
        router.push('/inbox');
        return;
      }

      if (mod && !event.shiftKey && !event.altKey) {
        const tabRoutes: Record<string, '/home' | '/today' | '/inbox' | '/calendar' | '/projects'> = {
          '1': '/home',
          '2': '/today',
          '3': '/inbox',
          '4': '/calendar',
          '5': '/projects',
        };
        const route = tabRoutes[key];
        if (route) {
          event.preventDefault();
          router.replace(route);
          return;
        }
      }

      if (key === 'escape' && router.canGoBack()) {
        event.preventDefault();
        router.back();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router]);
}
