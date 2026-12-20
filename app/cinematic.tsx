"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Compass, Layers3, Orbit, Pause, Play } from "lucide-react";
import styles from "./landing.module.css";
const features = [
 {icon:Compass,title:"Encontrá el rumbo.",text:"De la primera oportunidad a la propuesta. Una visión clara de cada relación y de lo que viene."},
 {icon:Layers3,title:"Conectá la operación.",text:"Personas, proyectos y entregas trabajando en la misma dirección. Cada avance en su lugar."},
 {icon:Orbit,title:"Decidí con perspectiva.",text:"Tiempo, recursos y resultados conectados para entender el presente y preparar el próximo paso."}
];
export default function Home(){
 const root=useRef<HTMLElement>(null);
 const [paused,setPaused]=useState(false);
 useEffect(()=>{
  const media=matchMedia("(prefers-reduced-motion: reduce)");
  const update=()=>setPaused(media.matches);
  update();media.addEventListener("change",update);
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add(styles.visible);observer.unobserve(entry.target)}}),{threshold:.12});
  root.current?.classList.add(styles.enhanced);
  root.current?.querySelectorAll("[data-reveal]").forEach(el=>observer.observe(el));
  let frame=0;
  const scroll=()=>{if(frame)return;frame=requestAnimationFrame(()=>{root.current?.style.setProperty("--scroll",String(Math.min(scrollY,innerHeight)));frame=0})};
  addEventListener("scroll",scroll,{passive:true});
  return()=>{observer.disconnect();media.removeEventListener("change",update);removeEventListener("scroll",scroll);cancelAnimationFrame(frame)};
 },[]);
 return <main ref={root} className={styles.page} data-paused={paused}>
  <a className={styles.skip} href="#sobre">Saltar al contenido</a>
  <section className={styles.hero} aria-labelledby="hero-title">
   <div className={styles.landscape}><img src="/mahadev-himalaya.webp" alt="Shiva con su tridente, sobre una roca ante una cumbre nevada del Himalaya." width="736" height="1308" fetchPriority="high" className={styles.heroImage}/></div>
   <div className={styles.haze} aria-hidden="true"/><div className={styles.hazeSecond} aria-hidden="true"/>
   <svg className={styles.birds} aria-hidden="true" viewBox="0 0 300 80">{[0,1,2,3,4].map(i=><path key={i} d={`M ${12+i*49} ${32+(i%3)*13} q 7 -7 14 0 q 7 -7 14 0`} fill="none" stroke="currentColor" strokeWidth="1.2"/>)}</svg>
   <header className={styles.header}><a href="/" className={styles.wordmark} aria-label="MAHA DEV OS, inicio">M<span>MAHA DEV <small>OS</small></span></a><nav aria-label="Navegación principal"><a href="#sobre">La visión</a><a href="#plataforma">La plataforma</a></nav><Link href="/login" className={styles.access}>Acceder <ArrowUpRight size={14}/></Link></header>
   <div className={styles.heroContent}><span className={styles.eyebrow}>ESTRATEGIA · TECNOLOGÍA · EVOLUCIÓN</span><h1 id="hero-title">MAHA DEV <em>OS</em></h1><p className={styles.subtitle}>Control Station</p><Link href="/login" className={styles.heroCta}>Entrar a Control Station <ArrowUpRight size={16}/></Link></div>
   <div className={styles.heroBottom}><span>UNA VISIÓN CLARA.<br/>UN NUEVO HORIZONTE.</span><a href="#sobre" className={styles.scroll}>Explorar <ArrowDown size={18}/></a><button onClick={()=>setPaused(!paused)} aria-label={paused?"Reproducir animación":"Pausar animación"}>{paused?<Play size={16}/>:<Pause size={16}/>}</button></div>
  </section>
  <section id="sobre" className={styles.about}><div data-reveal className={styles.reveal}><span className={styles.eyebrow}>01 / LA VISIÓN</span><h2>La perspectiva cambia<br/>todo lo que es <em>posible.</em></h2></div><div data-reveal className={styles.reveal}><p>El próximo paso comienza con una visión más amplia. MAHA DEV OS reúne clientes, equipos, proyectos y resultados en una sola estación de control.</p><p>Un espacio para transformar la complejidad en dirección. Y la dirección en movimiento.</p><Link href="/demo" className={styles.textLink}>Conocé la plataforma <ArrowUpRight size={16}/></Link></div></section>
  <section id="plataforma" className={styles.features}><div data-reveal className={styles.reveal}><span className={styles.eyebrow}>02 / TODO CONECTADO</span><h2>Del propósito<br/>a la <em>acción.</em></h2></div><div className={styles.cards}>{features.map(({icon:Icon,title,text},i)=><article key={title} data-reveal className={styles.reveal}><div className={styles.cardTop}><Icon size={25}/><span>0{i+1}</span></div><h3>{title}</h3><p>{text}</p></article>)}</div></section>
  <section className={styles.visual} aria-labelledby="visual-title"><img src="/mahadev-himalaya.webp" alt="Detalle de las cumbres del Himalaya entre nubes doradas." loading="lazy" decoding="async" width="736" height="1308"/><div data-reveal className={styles.reveal}><span className={styles.eyebrow}>PERSPECTIVA PARA AVANZAR</span><h2 id="visual-title">Pensá en grande.<br/><em>Avanzá con claridad.</em></h2></div></section>
  <section className={styles.final}><div data-reveal className={styles.reveal}><span className={styles.eyebrow}>TU PRÓXIMO HORIZONTE</span><h2>Todo empieza con<br/>un primer <em>paso.</em></h2><p>Tu equipo. Tus proyectos. Una sola dirección.</p><Link href="/login" className={styles.goldCta}>Entrar a Control Station <ArrowUpRight size={17}/></Link><Link href="/demo" className={styles.demo}>Explorar la demo</Link></div></section>
  <footer className={styles.footer}><a href="/" className={styles.footerBrand}>MAHA DEV <small>OS</small></a><span>Estrategia que se convierte en realidad.</span><nav aria-label="Enlaces del pie"><a href="#sobre">La visión</a><Link href="/demo">Demo</Link><a href="https://github.com/ajperalta-dev/MAHA-DEV-OS">GitHub <ArrowUpRight size={12}/></a></nav><small>© {new Date().getFullYear()} MAHA DEV</small></footer>
 </main>;
}
