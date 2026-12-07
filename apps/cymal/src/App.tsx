import { useCallback } from 'react';
import { PlaygroundView } from './PlaygroundView';

const DEFAULT_WEBSITE_URL = 'http://localhost:5186';

export function App() {
  const openWebsite = useCallback(() => {
    const target = import.meta.env.VITE_WEBSITE_URL?.trim() || DEFAULT_WEBSITE_URL;
    window.location.href = target;
  }, []);

  return <PlaygroundView onBackHome={openWebsite} />;
}
