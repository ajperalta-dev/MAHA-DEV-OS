"use client";

import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import styles from "./cosmos.module.css";

export function Cosmos() {
  const [paused, setPaused] = useState(true);
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPaused(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  return (
    <div className={styles.scene} data-paused={paused}>
      <img className={styles.wallpaper} src="/har-har-mahadev.jpg" alt="Silueta de Shiva con su tridente ante las montañas del Himalaya" />
      <div className={styles.light} />
      <div className={styles.mist} />
      <div className={styles.grain} />
      <button type="button" aria-label={paused ? "Reproducir animación" : "Pausar animación"}
        onClick={() => setPaused(!paused)} className={styles.control}>
        {paused ? <Play size={15}/> : <Pause size={15}/>}
      </button>
    </div>
  );
}
