import React, { useEffect } from 'react';
import { useLocation } from './lib/router';
import { EditorPage } from './pages/EditorPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { useAuthStore } from './stores/useAuthStore';

export function App() {
  const location = useLocation();
  const fetchMe = useAuthStore((s) => s.fetchMe);

  useEffect(() => {
    void fetchMe();
  }, [fetchMe]);

  const docMatch = location.pathname.match(/^\/doc\/([^/]+)$/);
  if (docMatch) {
    const docId = decodeURIComponent(docMatch[1]);
    const params = new URLSearchParams(location.search);
    const shareToken = params.get('shareToken');
    return <EditorPage key={docId} docId={docId} shareToken={shareToken} />;
  }

  return <WorkspacePage />;
}
