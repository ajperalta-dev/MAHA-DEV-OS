"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import styles from "./landing.module.css";

export function Opening({ children }: { children: ReactNode }) {
  const [opening, setOpening] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const key = "maha-landing-opening-v1";
    if (reduced) {
      setPaused(true);
      return;
    }
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "played");
    setOpening(true);
    const timer = window.setTimeout(() => setOpening(false), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("revealed");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll("[data-reveal]").forEach((item) => observer.observe(item));
    setReady(true);
    return () => observer.disconnect();
  }, []);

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
      className={styles.landing}
      data-opening={opening}
      data-ready={ready}
      data-paused={paused}
      onPointerDown={skip}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && opening) setOpening(false);
      }}
    >
      {opening && (
        <button className={styles.skipIntro} onClick={skip} type="button">
          Saltar animación
        </button>
      )}
      <button
        className={styles.motionControl}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => setPaused((value) => !value)}
        type="button"
        aria-label={paused ? "Reproducir animación" : "Pausar animación"}
      >
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </button>
      {children}
    </main>
  );
}
