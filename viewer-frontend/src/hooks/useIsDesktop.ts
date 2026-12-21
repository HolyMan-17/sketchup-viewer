import { useEffect, useState } from 'react';

const DESKTOP_QUERY = '(min-width: 768px)';
const COMPACT_LANDSCAPE_QUERY = '(max-height: 520px) and (min-width: 480px)';
const PORTRAIT_MOBILE_QUERY = '(max-width: 767px) and (orientation: portrait)';

function matchQuery(query: string, fallback: boolean): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return fallback;
  }
  return window.matchMedia(query).matches;
}

function useMediaQuery(query: string, fallback: boolean): boolean {
  const [matches, setMatches] = useState<boolean>(() => matchQuery(query, fallback));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setMatches(event.matches);
    };

    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    return undefined;
  }, [query]);

  return matches;
}

export function getIsDesktopViewport(): boolean {
  return matchQuery(DESKTOP_QUERY, true);
}

export function getIsCompactLandscapeViewport(): boolean {
  return matchQuery(COMPACT_LANDSCAPE_QUERY, false);
}

/** Reactive viewport check matching the `md` (`768px`) breakpoint. */
export function useIsDesktop(): boolean {
  return useMediaQuery(DESKTOP_QUERY, true);
}

/** Reactive check for rotated mobile phones (landscape with short viewport height). */
export function getIsPortraitMobileViewport(): boolean {
  return matchQuery(PORTRAIT_MOBILE_QUERY, false);
}

export function useIsCompactLandscape(): boolean {
  return useMediaQuery(COMPACT_LANDSCAPE_QUERY, false);
}

/** Reactive check for mobile phones held vertically (portrait). */
export function useIsPortraitMobile(): boolean {
  return useMediaQuery(PORTRAIT_MOBILE_QUERY, false);
}
