import { useEffect, useState } from 'react';
import { type ChapterId, chapterToPreset } from './chapters';

/**
 * Keeps the chapter on screen, the camera preset that goes with it and the URL hash in step.
 * While `suspended` (exploring), the URL is left alone; it catches up on return.
 * The hash is replaced, not pushed, so scrolling does not fill the back-button history.
 */
export function useChapterSync(suspended = false) {
  const [chapter, setChapter] = useState<ChapterId>('hero');
  const [atJeju, setAtJeju] = useState(false);

  useEffect(() => {
    if (suspended) return;
    const hash = chapter === 'earth' && atJeju ? '#jeju' : chapter === 'hero' ? '' : `#${chapter}`;
    const url = `${window.location.pathname}${window.location.search}${hash}`;
    if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(window.history.state, '', url);
    }
  }, [chapter, atJeju, suspended]);

  return { chapter, setChapter, atJeju, setAtJeju, preset: chapterToPreset(chapter, atJeju) };
}
