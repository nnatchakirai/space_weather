import { useEffect, useState } from 'react';
import { type ChapterId, chapterToPreset } from './chapters';

/**
 * 화면에 있는 단계, 그에 맞는 카메라 위치, 주소의 해시를 서로 맞춘다.
 * `suspended`인 동안(탐색 중)에는 주소를 건드리지 않고, 돌아오면 다시 맞춘다.
 * 해시는 새로 쌓지 않고 바꿔 쓰므로, 스크롤해도 뒤로 가기 기록이 가득 차지 않는다.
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
