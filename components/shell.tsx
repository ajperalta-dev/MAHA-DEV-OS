"use client";
import { createContext, useState, useEffect } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  UsersRound,
  ChartNoAxesCombined,
  FolderKanban,
  SquareCheckBig,
  ContactRound,
  Network,
  Boxes,
  Layers,
  Wallet,
  Handshake,
  Repeat2,
  BookOpen,
  BrainCircuit,
  Settings,
  PanelLeft,
  Search,
  ChevronRight,
  Moon,
  Sun,
  Bell,
  Menu,
  ChevronsUpDown,
  LogOut,
  ArrowUpRight,
  Globe,
  Check,
} from "lucide-react";
import { pages, type Org } from "@/lib/nav";
import { logout } from "@/app/actions";
import { Brand } from "./ui/shared";
import { Modal } from "./ui/dialog";
import { Button } from "./ui/button";
const icons = [
  LayoutDashboard,
  UsersRound,
  ChartNoAxesCombined,
  FolderKanban,
  SquareCheckBig,
  ContactRound,
  Network,
  Boxes,
  Layers,
  Wallet,
  Handshake,
  Repeat2,
  BookOpen,
  BrainCircuit,
  Settings,
];
export const Language = createContext(false);
type Props = {
  org: Org;
  orgs: Org[];
  page: string;
  email: string;
  finance: boolean;
  partners: boolean;
  recurring: boolean;
  knowledge: boolean;
  demo?: boolean;
  children: React.ReactNode;
};
export default function Shell({
  org,
  orgs,
  page,
  email,
  finance,
  partners,
  recurring,
  knowledge,
  demo,
  children,
}: Props) {
  const [small, collapse] = useState(false),
    [dialog, show] = useState(""),
    [dark, theme] = useState(false),
    [en, language] = useState(false),
    [query, search] = useState("");
  const t = (es: string, english: string) => (en ? english : es);
  const close = () => show("");
  useEffect(() => {
    theme(document.documentElement.dataset.theme === "dark");
    language(document.documentElement.lang === "en");
    collapse(localStorage.getItem("collapsed") === "true");
    function keys(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search("");
        show("search");
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  function toggleTheme() {
    const mode = dark ? "light" : "dark";
    document.documentElement.dataset.theme = mode;
    document.cookie =
      "theme=" + mode + "; Path=/; Max-Age=31536000; SameSite=Lax";
    theme(!dark);
  }
  function toggleLanguage() {
    const lang = en ? "es" : "en";
    document.documentElement.lang = lang;
    document.cookie =
      "locale=" + lang + "; Path=/; Max-Age=31536000; SameSite=Lax";
    language(!en);
  }
  const url = (name: string, id = org.id) =>
    (demo ? "/demo" : "/app") +
    (name === "Overview" ? "" : "/" + name.toLowerCase()) +
    (demo ? "" : "?org=" + id);
  const groups: Record<number, string> = {
    1: t("Negocio", "Business"),
    5: t("Organización", "Organization"),
    9: t("Gestión", "Management"),
  };
  const visible = pages.filter(
    (p) =>
      (finance || p !== "Finance") &&
      (partners || p !== "Partners") &&
      (recurring || p !== "Recurring") &&
      (knowledge || p !== "Knowledge"),
  );
  const results = visible.filter((p) =>
    p.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const nav = (
    <>
      <Brand />
      <nav>
        {pages.slice(0, -1).map((name, i) => {
          const Icon = icons[i];
          return (
            <div key={name}>
              {groups[i] && (
                <div className="groupTitle">
                  <span>{groups[i]}</span>
                </div>
              )}
              {visible.includes(name) && (
                <Link
                  title={name}
                  href={url(name)}
                  onClick={close}
                  aria-current={page === name ? "page" : undefined}
                >
                  <Icon />
                  <span>{name}</span>
                </Link>
              )}
            </div>
          );
        })}
      </nav>
      <footer>
        {org.roles.includes("Client") && (
          <Link href={`/portal/client?org=${org.id}`}>
            <ContactRound />
            <span>Portal de cliente</span>
          </Link>
        )}
        {org.roles.some((r) =>
          [
            "Consultant",
            "Project Manager",
            "Team Lead",
            "Collaborator",
          ].includes(r),
        ) && (
          <Link href={`/portal/collaborator?org=${org.id}`}>
            <UsersRound />
            <span>Portal colaborador</span>
          </Link>
        )}
        {org.roles.some((r) =>
          ["Sales Partner", "Account Manager"].includes(r),
        ) && (
          <Link href={`/portal/sales?org=${org.id}`}>
            <Handshake />
            <span>Portal comercial</span>
          </Link>
        )}
        <Link
          title="Settings"
          href={url("Settings")}
          onClick={close}
          aria-current={page === "Settings" ? "page" : undefined}
        >
          <Settings />
          <span>Settings</span>
        </Link>
        <button
          className="profile"
          onClick={() => show("profile")}
          aria-label={t("Mi cuenta", "Account")}
        >
          <b>{demo ? "AP" : email.slice(0, 2).toUpperCase()}</b>
          <span className="min-w-0 flex-1 text-left">
            <strong className="block truncate">{email}</strong>
            <small>
              {org.roles[0]}
              {demo ? " · Demo" : ""}
            </small>
          </span>
          <ChevronsUpDown />
        </button>
      </footer>
    </>
  );
  const settings = (
    <div className="grid gap-4">
      <p className="break-all">
        {email} · {org.roles.join(", ")}
      </p>
      {orgs.map((o) => (
        <Link
          className="flex gap-2 items-center"
          key={o.id}
          href={url("Overview", o.id)}
          onClick={close}
        >
          {o.name}
          {o.id === org.id && <Check size={16} />}
        </Link>
      ))}
      <Button variant="outline" onClick={toggleLanguage}>
        <Globe />
        {en ? "Español" : "English"}
      </Button>
      <Button variant="outline" onClick={toggleTheme}>
        {dark ? <Sun /> : <Moon />}
        {dark ? t("Modo claro", "Light mode") : t("Modo oscuro", "Dark mode")}
      </Button>
      {demo ? (
        <Button asChild>
          <Link href="/login">
            {t("Iniciar sesión", "Sign in")}
            <ArrowUpRight />
          </Link>
        </Button>
      ) : (
        <form action={logout}>
          <Button variant="outline">
            <LogOut />
            {t("Cerrar sesión", "Sign out")}
          </Button>
        </form>
      )}
    </div>
  );
  return (
    <Language.Provider value={en}>
      <div className={small ? "frame compact" : "frame"}>
        <aside>{nav}</aside>
        <div className="min-w-0">
          <header>
            <Button
              className="max-lg:hidden"
              size="icon"
              variant="ghost"
              aria-label="Alternar barra lateral"
              onClick={() => {
                localStorage.setItem("collapsed", String(!small));
                collapse(!small);
              }}
            >
              <PanelLeft />
            </Button>
            <Button
              className="lg:hidden"
              size="icon"
              variant="ghost"
              aria-label="Menú"
              onClick={() => show("menu")}
            >
              <Menu />
            </Button>
            <div className="crumb">
              <Link href={url("Overview")}>{org.name}</Link>
              <ChevronRight />
              {page}
            </div>
            <button
              className="search"
              onClick={() => {
                search("");
                show("search");
              }}
              aria-label="Buscar"
            >
              <Search />
              <span>{t("Buscar...", "Search...")}</span>
              <kbd>⌘ K</kbd>
            </button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Tema"
              onClick={toggleTheme}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Notificaciones"
              onClick={() => show("bell")}
            >
              <Bell />
            </Button>
          </header>
          <main className="content">
            {children || (
              <>
                <h1>{page}</h1>
                <div className="panel p-7 mt-6 max-w-lg">
                  {page === "Settings" ? (
                    settings
                  ) : (
                    <>
                      <h2>{t("Próximamente", "Coming soon")}</h2>
                      <p className="my-4">
                        {t(
                          "Este módulo está previsto para una fase posterior.",
                          "This module is planned for a later phase.",
                        )}
                      </p>
                      <Button asChild variant="outline">
                        <Link href={url("Overview")}>Overview</Link>
                      </Button>
                    </>
                  )}
                </div>
              </>
            )}
          </main>
        </div>
        <Modal title="Menú" drawer open={dialog === "menu"} close={close}>
          {nav}
        </Modal>
        <Modal
          title={t("Mi cuenta", "Account")}
          open={dialog === "profile"}
          close={close}
        >
          {settings}
        </Modal>
        <Modal
          title={t("Notificaciones", "Notifications")}
          open={dialog === "bell"}
          close={close}
        >
          {t("No tenés notificaciones nuevas.", "No new notifications.")}
        </Modal>
        <Modal
          title={t("Buscar módulos", "Find modules")}
          open={dialog === "search"}
          close={close}
        >
          <input
            className="control mb-3"
            placeholder={t("Buscar...", "Search...")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {results.map((p) => (
            <Link
              key={p}
              className="flex justify-between p-2 rounded hover:bg-[var(--hover)]"
              onClick={close}
              href={url(p)}
            >
              {p}
              <ChevronRight size={16} />
            </Link>
          ))}
          {!results.length && t("Sin resultados", "No results")}
        </Modal>
      </div>
    </Language.Provider>
  );
}
