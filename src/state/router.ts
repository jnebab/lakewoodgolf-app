import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'new' }
  | { name: 'play'; roundId: string; hole?: number }
  | { name: 'round'; roundId: string }
  | { name: 'history' }
  | { name: 'settings' };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  switch (parts[0]) {
    case 'new':
      return { name: 'new' };
    case 'play':
      if (parts[1]) return { name: 'play', roundId: parts[1], hole: parts[2] ? Number(parts[2]) : undefined };
      break;
    case 'round':
      if (parts[1]) return { name: 'round', roundId: parts[1] };
      break;
    case 'history':
      return { name: 'history' };
    case 'settings':
      return { name: 'settings' };
  }
  return { name: 'home' };
}

export function hrefFor(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'new':
      return '#/new';
    case 'play':
      return `#/play/${route.roundId}${route.hole ? `/${route.hole}` : ''}`;
    case 'round':
      return `#/round/${route.roundId}`;
    case 'history':
      return '#/history';
    case 'settings':
      return '#/settings';
  }
}

export function navigate(route: Route, { replace = false } = {}) {
  const href = hrefFor(route);
  if (replace) {
    history.replaceState(null, '', href);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = href;
  }
  window.scrollTo(0, 0);
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}
