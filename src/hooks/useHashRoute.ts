import { useEffect, useState } from 'react';
import type { ToolId } from '../app/types';

function parseHash(): ToolId {
  const match = window.location.hash.match(/^#\/(json|sql|xml|hex)(?:\/|$)/);
  return (match?.[1] as ToolId | undefined) ?? 'json';
}

export function useHashRoute() {
  const [toolId, setToolId] = useState<ToolId>(parseHash);

  useEffect(() => {
    const handleHashChange = () => setToolId(parseHash());
    window.addEventListener('hashchange', handleHashChange);
    if (!window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/json`);
    }
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = (next: ToolId) => {
    window.location.hash = `/${next}`;
  };

  return { toolId, navigate };
}
