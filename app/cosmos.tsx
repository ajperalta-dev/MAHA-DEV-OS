"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import styles from "./cosmos.module.css";

// Draw the dust once. The compositor rotates the disc in a tilted plane.
function paint(canvas: HTMLCanvasElement, disc: boolean) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const size = canvas.width;
  ctx.clearRect(0, 0, size, size);
  ctx.globalCompositeOperation = "lighter";
  let seed = 751327;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < (disc ? 34000 : 950); i++) {
    const r = random();
    const angle = 10 * r + (i % 3) * Math.PI * 2 / 3 +
      (random() - random()) * (i % 4 ? 0.7 : 3);
    const x = disc ? size / 2 + Math.cos(angle) * r * size * 0.49 : random() * size;
    const y = disc ? size / 2 + Math.sin(angle) * r * size * 0.49 : random() * size;
    const cloud = disc && i % 7 === 0;
    const radius = cloud ? 12 + random() * 45 : 0.45 + random() ** 5 * 2;
    const color = disc && r < 0.52 ? "#ff9961" : i % 3 ? "#478aff" : "#ffe4df";
    ctx.globalAlpha = (disc ? (1 - r ** 3) : 1) * (cloud ? 0.045 : random() * 0.9);
    if (cloud) {
      const haze = ctx.createRadialGradient(x,y,0,x,y,radius);
      haze.addColorStop(0,color);
      haze.addColorStop(1,"transparent");
      ctx.fillStyle = haze;
    } else ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x,y,radius,0,Math.PI*2);
    ctx.fill();
  }
}

export function Cosmos() {
  const stars = useRef<HTMLCanvasElement>(null);
  const disc = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(true);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPaused(motion.matches);
    sync();
    motion.addEventListener("change",sync);
    if (stars.current && disc.current) {
      paint(stars.current,false);
      paint(disc.current,true);
    }
    return () => motion.removeEventListener("change",sync);
  }, []);
  return (
    <div className={styles.scene} data-paused={paused}>
      <canvas aria-hidden="true" className={styles.stars} ref={stars} width="1100" height="1100" />
      <div className={styles.plane}>
        <canvas aria-hidden="true" ref={disc} width="1280" height="1280" />
      </div>
      <svg aria-hidden="true" viewBox="0 0 500 500" className={styles.figure}>
        <defs>
          <radialGradient id="aura">
            <stop stopColor="#fff8dc"/>
            <stop offset=".33" stopColor="#ffa886" stopOpacity=".8"/>
            <stop offset=".65" stopColor="#538fff" stopOpacity=".46"/>
            <stop offset="1" stopColor="#245aff" stopOpacity="0"/>
          </radialGradient>
          <linearGradient id="stone" x2="0" y2="1">
            <stop stopColor="#162751"/><stop offset="1" stopColor="#040713"/>
          </linearGradient>
        </defs>
        <circle cx="250" cy="227" r="164" fill="url(#aura)"/>
        <g fill="none" stroke="#ffe7c8" opacity=".42">
          <circle cx="250" cy="213" r="92"/>
          <circle cx="250" cy="213" r="98" strokeDasharray="1 6"/>
        </g>
        <path fill="#fff4da" d="M255 63a17 17 0 1 0 13 23A20 20 0 1 1 255 63"/>
        <g fill="url(#stone)" stroke="#ffdbb5" strokeWidth=".95" strokeLinejoin="round">
          <path d="M250 140c-13 0-14 13-9 19-24 6-10 34-31 43l13-2c-24 5-17 27-29 45l-21 20-8-6-4 2 5 8-14-2q7 16 31 6l30-23 11-22q9 28-4 45l-41 8q-25 17 11 26h120q36-9 11-26l-41-8q-13-17-4-45l11 22 30 23q24 10 31-6l-14 2 5-8-4-2-8 6-21-20c-12-18-5-40-29-45l13 2c-21-9-7-37-31-43 5-6 4-19-9-19Z"/>
          <path d="M181 284q24-13 65 8l47 12M319 284q-22-12-64 7l-44 13" stroke="#526898"/>
        </g>
        <path d="M232 200q18 60 36 0M226 202q24 85 48 0" fill="none" stroke="#dea575" strokeWidth="2.5" strokeDasharray="1 4" strokeLinecap="round"/>
        <path stroke="#ffe9ce" d="M244 174h12m-12 3h12m-12 3h12"/>
        <ellipse cx="250" cy="310" rx="76" ry="4" fill="#ffd6a4" opacity=".65"/>
      </svg>
      <button type="button" aria-label={paused ? "Reproducir animación" : "Pausar animación"}
        onClick={() => setPaused(!paused)} className="absolute right-2 bottom-2 grid size-10 place-items-center rounded-full border border-white/20 bg-black/30 text-white hover:bg-white/15">
        {paused ? <Play size={15}/> : <Pause size={15}/>}
      </button>
    </div>
  );
}
