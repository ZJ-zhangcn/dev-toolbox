import { useEffect, useState } from 'react';
import type { ToolId } from '../app/types';

export type HashRoute = ToolId | 'home';

function parseHash(): HashRoute {
  const match = window.location.hash.match(/^#\/(json|sql|xml|hex|network|cron)(?:\/|$)/);
  return (match?.[1] as ToolId | undefined) ?? 'home';
}

export function useHashRoute() {
  const [route, setRoute] = useState<HashRoute>(parseHash);

  useEffect(() => {
    const handleHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = (next: HashRoute) => {
    window.location.hash = next === 'home' ? '/' : `/${next}`;
  };

  return { route, navigate };
}
