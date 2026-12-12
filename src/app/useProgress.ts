import { useEffect, useRef, useState } from 'react';
import { loadProgress, saveProgress } from './progress';

export function useProgress() {
  const [progress, updateProgress] = useState(() => loadProgress());
  // При запуске только читаем: перезапись тем же значением затёрла бы чужую запись в хранилище.
  const loaded = useRef(true);
  useEffect(() => {
    if (loaded.current) {
      loaded.current = false;
      return;
    }
    saveProgress(progress);
  }, [progress]);
  return { progress, updateProgress };
}
