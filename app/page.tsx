import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  Layers3,
  ShieldCheck,
} from "lucide-react";
import { Brand } from "@/components/ui/shared";
import { Opening } from "./opening";
import styles from "./landing.module.css";

const steps = [
  "Oportunidad",
  "Propuesta",
  "Proyecto",
  "Equipo",
  "Entrega",
  "Rentabilidad",
];

const capabilities = [
  {
    icon: BriefcaseBusiness,
    title: "Desarrollo comercial",
    copy: "CRM, propuestas, catálogo y socios conectados en un mismo proceso.",
    number: "01",
  },
  {
    icon: Layers3,
    title: "Operaciones y delivery",
    copy: "Proyectos, tareas, capacidad, horas y entregables con trazabilidad.",
    number: "02",
  },
  {
    icon: ChartNoAxesCombined,
    title: "Dirección y finanzas",
    copy: "Visibilidad de avance, cobros, costes y margen para decidir mejor.",
    number: "03",
  },
];

export default function Home() {
  return (
    <Opening>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[680px] bg-[radial-gradient(ellipse_at_72%_30%,rgba(25,95,255,0.19),transparent_38%),linear-gradient(180deg,#0b0e14_0%,#080a0e_90%)]" />
      <div className="relative mx-auto max-w-[1240px] px-5 sm:px-8">
        <header className={styles.header + " flex h-[78px] items-center justify-between border-b border-white/10"}>
          <Link
            href="/"
            aria-label="MAHA DEV OS, inicio"
            className="text-white"
          >
            <Brand />
          </Link>
          <nav
            aria-label="Navegación principal"
            className={styles.nav + " hidden items-center gap-8 text-sm text-white/60 md:flex"}
          >
            <a className="transition hover:text-white" href="#plataforma">
              Plataforma
            </a>
            <a className="transition hover:text-white" href="#flujo">
              Flujo de trabajo
            </a>
            <a className="transition hover:text-white" href="#capacidades">
              Capacidades
            </a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              className="hidden rounded-full px-4 py-2.5 text-sm text-white/75 transition hover:text-white sm:inline-flex"
              href="/demo"
            >
              Ver demo
            </Link>
            <Link
              className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-[#090b0f] transition hover:bg-[#dfe8ff] sm:px-5"
              href="/login"
            >
              Iniciar sesión <ArrowUpRight aria-hidden="true" size={15} />
            </Link>
          </div>
        </header>

        <section
          id="plataforma"
          className={styles.hero + " grid min-h-[620px] items-center gap-12 py-20 lg:grid-cols-[1.05fr_0.95fr] lg:py-24"}
        >
          <picture className={styles.heroMedia} aria-hidden="true">
            <source srcSet="/hero.webp" type="image/webp" />
            <img src="/hero.jpg" alt="" fetchPriority="high" />
          </picture>
          <div className={styles.heroShade} aria-hidden="true" />
          <svg className={styles.birds} viewBox="0 0 360 100" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M12 35q9-10 18 0q9-10 18 0M98 58q7-8 14 0q7-8 14 0M194 29q8-9 16 0q8-9 16 0M282 52q7-8 14 0q7-8 14 0" />
            </g>
          </svg>
          <div className={styles.heroCopy + " max-w-[680px]"}>
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#376fff]/35 bg-[#1458ff]/10 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.17em] text-[#a9c2ff]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#5285ff] shadow-[0_0_12px_#5285ff]" />
              El sistema operativo de MAHA DEV
            </div>
            <h1 className="max-w-[670px] text-5xl font-semibold leading-[1.04] tracking-[-0.065em] sm:text-6xl lg:text-[72px]">
              De la estrategia a resultados{" "}
              <span className="text-[#6d98ff]">medibles.</span>
            </h1>
            <p className="mt-7 max-w-[570px] text-base leading-7 text-white/60 sm:text-lg sm:leading-8">
              MAHA DEV OS conecta clientes, equipos, proyectos y finanzas para
              dirigir cada transformación digital desde una sola plataforma.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link
                href="/login"
                className="group inline-flex h-12 items-center gap-3 rounded-full bg-[#2765ff] px-5 text-sm font-semibold text-white shadow-[0_8px_32px_rgba(39,101,255,0.28)] transition hover:bg-[#3a75ff]"
              >
                Acceder a la plataforma{" "}
                <ArrowRight
                  className="transition group-hover:translate-x-0.5"
                  size={16}
                />
              </Link>
              <Link
                href="/demo"
                className="inline-flex h-12 items-center rounded-full border border-white/15 px-5 text-sm font-medium text-white/75 transition hover:border-white/30 hover:text-white"
              >
                Explorar demo
              </Link>
            </div>
            <p className="mt-5 text-xs text-white/40">
              Acceso privado para el equipo y colaboradores invitados.
            </p>
          </div>

        </section>

        <section id="flujo" data-reveal className={styles.process + " border-y border-white/10 py-8"}>
          <div className="mb-4 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.17em] text-white/35">
            <span className="h-px w-5 bg-[#4d7eff]" /> Un flujo, de principio a
            fin
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-white/65 sm:gap-x-5 sm:text-sm">
            {steps.map((step, index) => (
              <div key={step} className="flex items-center gap-3 sm:gap-5">
                <span>{step}</span>
                {index < steps.length - 1 && (
                  <ArrowRight
                    aria-hidden="true"
                    className="text-[#4e7dff]"
                    size={14}
                  />
                )}
              </div>
            ))}
          </div>
        </section>

        <section id="capacidades" data-reveal className={styles.capabilities + " py-20 sm:py-24"}>
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.17em] text-[#7da0ff]">
                Una operación conectada
              </p>
              <h2 className="mt-3 max-w-[640px] text-3xl font-semibold leading-tight tracking-[-0.05em] sm:text-4xl">
                Todo el negocio. Una visión compartida.
              </h2>
            </div>
            <p className="max-w-[380px] text-sm leading-6 text-white/50">
              Menos silos entre lo que se vende, lo que se entrega y el valor
              que genera.
            </p>
          </div>
          <div className="mt-10 grid gap-3 md:grid-cols-3">
            {capabilities.map(({ icon: Icon, title, copy, number }) => (
              <article
                key={number}
                className={styles.card + " group rounded-2xl border border-white/10 bg-white/[0.025] p-6 transition hover:border-[#416fff]/45 hover:bg-white/[0.04] sm:p-7"}
              >
                <div className="flex items-center justify-between">
                  <span className="grid h-10 w-10 place-items-center rounded-xl border border-[#3169ff]/25 bg-[#1458ff]/10 text-[#81a5ff]">
                    <Icon size={18} />
                  </span>
                  <span className="text-xs text-white/25">{number}</span>
                </div>
                <h3 className="mt-8 text-base font-semibold tracking-tight">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-white/45">{copy}</p>
              </article>
            ))}
          </div>
        </section>

        <section data-reveal className={styles.invite + " mb-14 flex flex-col gap-5 rounded-2xl border border-white/10 bg-[linear-gradient(110deg,rgba(28,62,130,0.24),rgba(255,255,255,0.025)_62%)] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8"}>
          <div>
            <p className="text-sm font-medium">¿Ya formas parte de MAHA DEV?</p>
            <p className="mt-1 text-sm text-white/45">
              El equipo y los colaboradores acceden mediante invitación.
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex h-10 items-center gap-2 self-start rounded-full border border-white/15 px-4 text-xs font-semibold transition hover:border-white/30 sm:self-auto"
          >
            Ir al acceso <ArrowRight size={14} />
          </Link>
        </section>

        <footer data-reveal className={styles.footer + " flex flex-col gap-3 border-t border-white/10 py-6 text-[11px] text-white/35 sm:flex-row sm:items-center sm:justify-between"}>
          <Brand />
          <span>Estrategia · Tecnología · Resultados</span>
          <Link className="transition hover:text-white/70" href="/login">
            Acceso privado
          </Link>
        </footer>
      </div>
    </Opening>
  );
}

