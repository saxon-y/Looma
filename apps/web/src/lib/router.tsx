import React, { useEffect, useState } from 'react';

export interface RouteLocation {
  pathname: string;
  search: string;
}

const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function navigate(to: string, replace = false): void {
  if (replace) {
    window.history.replaceState(null, '', to);
  } else {
    window.history.pushState(null, '', to);
  }
  notify();
}

export function useLocation(): RouteLocation {
  const [loc, setLoc] = useState<RouteLocation>(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }));

  useEffect(() => {
    const update = () =>
      setLoc({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    listeners.add(update);
    window.addEventListener('popstate', update);
    return () => {
      listeners.delete(update);
      window.removeEventListener('popstate', update);
    };
  }, []);

  return loc;
}

export function Link(
  props: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string },
) {
  const { to, onClick, ...rest } = props;
  return (
    <a
      href={to}
      onClick={(e) => {
        if (
          e.defaultPrevented ||
          e.button !== 0 ||
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey
        ) {
          return;
        }
        e.preventDefault();
        onClick?.(e);
        navigate(to);
      }}
      {...rest}
    />
  );
}
