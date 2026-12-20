"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import styles from "./landing.module.css";

export function Opening({ children }: { children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const [opening, setOpening] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);

  useLayoutEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const key = "maha-landing-mountain-scene-v2";
    if (reduced) {
      setPaused(true);
      return;
    }
    if (sessionStorage.getItem(key)) { setOpening(false); return; }
    sessionStorage.setItem(key, "played");
    setOpening(true);
    const timer = window.setTimeout(() => setOpening(false), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add(styles.revealed);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll("[data-reveal]").forEach((item) => observer.observe(item));
    setReady(true);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const page = root.current;
    if (!page) return;
    const path = page.querySelector("#flujo");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const fine = matchMedia("(hover:hover) and (pointer:fine)");
    let frame = 0;
    let x = 0;
    let y = 0;
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    const paint = () => {
      frame = 0;
      const t = clamp(scrollY / Math.max(1, page.offsetHeight - innerHeight));
      const still = paused || reduce.matches;
      page.style.setProperty("--depth", String(t));
      page.style.setProperty("--zoom", String(still ? 1 : 1.01 + .09 * t));
      page.style.setProperty("--dx", (still ? 0 : x) + "px");
      page.style.setProperty("--dy", (still ? 0 : y - t * 18) + "px");
      page.dataset.scrolled = String(scrollY > 24);
      if (path) {
        const bounds = path.getBoundingClientRect();
        page.style.setProperty("--trail", String(reduce.matches ? 1 : clamp((innerHeight * .95 - bounds.top) / (bounds.height + innerHeight * .15))));
      }
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(paint); };
    const point = (e: PointerEvent) => {
      if (!fine.matches || paused || reduce.matches) return;
      x = (e.clientX / innerWidth - .5) * 7;
      y = (e.clientY / innerHeight - .5) * 5;
      queue();
    };
    paint();
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    addEventListener("pointermove", point, { passive: true });
    reduce.addEventListener("change", queue);
    return () => {
      removeEventListener("scroll", queue);
      removeEventListener("resize", queue);
      removeEventListener("pointermove", point);
      reduce.removeEventListener("change", queue);
      cancelAnimationFrame(frame);
    };
  }, [paused]);

  const skip = () => {
    if (opening) setOpening(false);
  };

  useEffect(() => {
    if (!opening) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpening(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [opening]);

  return (
    <main
      ref={root}
      className={styles.landing}
      data-opening={opening}
      data-ready={ready}
      data-paused={paused}
      onPointerDown={skip}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && opening) setOpening(false);
      }}
    >
      <div className={styles.stage} aria-hidden="true">
        <div className={styles.camera}>
          <picture className={styles.photo}>
            <source media="(min-aspect-ratio: 1/1)" srcSet="/mountain-wide.webp" type="image/webp" />
            <source media="(min-aspect-ratio: 1/1)" srcSet="/mountain-wide.jpg" />
            <source srcSet="/hero.webp" type="image/webp" />
            <img src="/hero.jpg" alt="" width="736" height="1308" fetchPriority="high" />
          </picture>
        </div>
        <div className={styles.glow} />
        <div className={styles.fog} />
        <svg className={styles.birds} viewBox="0 0 180 60"><path d="M5 18q4-4 8 0q4-4 8 0m22 14q3-3 6 0q3-3 6 0m24-16q4-4 8 0q4-4 8 0m30 14q3-3 6 0q3-3 6 0" fill="none" stroke="currentColor"/></svg>
        <div className={styles.descent} />
      </div>
      {opening && (
        <button className={styles.skipIntro} onClick={skip} type="button">
          Saltar animación
        </button>
      )}
      <button
        className={styles.motionControl}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => { skip(); setPaused((value) => !value); }}
        type="button"
        aria-label={paused ? "Reproducir animación" : "Pausar animación"}
      >
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </button>
      {children}
    </main>
  );
}


