import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import type { Lang, SpaceWeatherSnapshot, ViewMode } from '../types/spaceWeather';
import { DistanceRail } from './DistanceRail';
import { EarthChapter } from './chapters/EarthChapter';
import { HeroChapter } from './chapters/HeroChapter';
import { ImpactChapter } from './chapters/ImpactChapter';
import { SunChapter } from './chapters/SunChapter';
import { WindChapter } from './chapters/WindChapter';
import { type ChapterId, isChapterId } from './chapters';
import { CHAPTER_LINE, useSectionSnap } from './useSectionSnap';

gsap.registerPlugin(ScrollTrigger);

interface StoryLayerProps {
  snapshot: SpaceWeatherSnapshot;
  lang: Lang;
  activeChapter: ChapterId;
  onChangeMode: (m: ViewMode) => void;
  onChapterChange: (id: ChapterId) => void;
  onJejuChange: (inView: boolean) => void;
  onProgress: (p: number) => void;
  /** Stop smooth scrolling while the visitor explores the scene. */
  paused?: boolean;
}

/** The scroll story: Lenis smooth scroll, the five chapter sections and the chapter rail. */
export function StoryLayer({
  snapshot,
  lang,
  activeChapter,
  onChangeMode,
  onChapterChange,
  onJejuChange,
  onProgress,
  paused = false,
}: StoryLayerProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const callbacks = useRef({ onChapterChange, onJejuChange, onProgress });
  callbacks.current = { onChapterChange, onJejuChange, onProgress };

  const jumpTo = (id: string, immediate = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, immediate ? { immediate: true } : { duration: 1.0 });
    } else {
      el.scrollIntoView({ behavior: 'auto' });
    }
  };

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lenis: Lenis | null = null;
    let tick: ((time: number) => void) | null = null;

    if (!reducedMotion) {
      lenis = new Lenis({ duration: 1.05, smoothWheel: true, wheelMultiplier: 0.95 });
      lenisRef.current = lenis;
      lenis.on('scroll', ScrollTrigger.update);
      tick = (time: number) => lenis?.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: rootRef.current,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => callbacks.current.onProgress(self.progress),
      });

      // a chapter is "on screen" once it covers 80% of the viewport, the same line the scroll snap uses
      gsap.utils.toArray<HTMLElement>('.j-section').forEach((section) => {
        const id = section.id;
        if (!isChapterId(id)) return;
        ScrollTrigger.create({
          trigger: section,
          start: `top ${CHAPTER_LINE}`,
          end: `bottom ${CHAPTER_LINE}`,
          onToggle: (self) => {
            if (self.isActive) callbacks.current.onChapterChange(id);
          },
        });
      });

      // inside the Earth chapter, the camera moves on to Jeju on the same line
      ScrollTrigger.create({
        trigger: '#jeju',
        start: `top ${CHAPTER_LINE}`,
        end: 'bottom top',
        onToggle: (self) => callbacks.current.onJejuChange(self.isActive),
      });

      if (!reducedMotion) {
        gsap.utils.toArray<HTMLElement>('.instrument-sheet').forEach((sheet) => {
          gsap.fromTo(
            sheet,
            { y: 32 },
            {
              y: 0,
              duration: 0.95,
              ease: 'power3.out',
              scrollTrigger: { trigger: sheet, start: 'top 88%', toggleActions: 'play none none none' },
            }
          );
        });
      }
    }, rootRef);

    // open at the chapter named in the URL, e.g. /#wind
    const hash = window.location.hash.slice(1);
    if (hash) {
      requestAnimationFrame(() => jumpTo(hash, true));
    }

    return () => {
      ctx.revert();
      if (tick) gsap.ticker.remove(tick);
      lenis?.destroy();
      lenisRef.current = null;
    };
  }, []);

  useSectionSnap(lenisRef, paused);

  useEffect(() => {
    if (paused) lenisRef.current?.stop();
    else lenisRef.current?.start();
  }, [paused]);

  const chapterProps = { snapshot, lang, onChangeMode, jumpTo: (id: string) => jumpTo(id) };

  return (
    <>
      <DistanceRail lang={lang} activeChapter={activeChapter} onJump={(id) => jumpTo(id)} inert={paused} />

      <main id="main-content" ref={rootRef} className="journey-sections" inert={paused}>
        <HeroChapter {...chapterProps} />
        <SunChapter {...chapterProps} />
        <WindChapter {...chapterProps} />
        <EarthChapter {...chapterProps} />
        <ImpactChapter {...chapterProps} />
      </main>
    </>
  );
}
