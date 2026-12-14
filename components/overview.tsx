"use client";
import { useContext } from "react";
import {
  UsersRound,
  FolderKanban,
  ContactRound,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";
import Link from "next/link";
import { Language } from "./shell";
import { Badge, Table } from "./ui/shared";
import { Button } from "./ui/button";
import type { Org } from "@/lib/nav";
export function Overview({
  org,
  counts,
  finance,
  admin,
  email,
}: {
  org: Org;
  counts: (number | string)[];
  finance: boolean;
  admin: boolean;
  email: string;
}) {
  const en = useContext(Language);
  const t = (a: string, b: string) => (en ? b : a);
  const labels = en
    ? ["Visible clients", "Visible projects", "Visible memberships", "My roles"]
    : [
        "Clientes visibles",
        "Proyectos visibles",
        "Membresías visibles",
        "Mis roles",
      ];
  return (
    <div className="dashboard">
      <div className="heading">
        <div>
          <h1>Overview</h1>
          <p>{org.name}</p>
        </div>
        <Button asChild>
          <Link href={"/app/settings?org=" + org.id}>
            {admin
              ? t("Gestionar invitaciones", "Manage invitations")
              : t("Mi cuenta", "Account")}
            <ArrowUpRight />
          </Link>
        </Button>
      </div>
      <div className="metrics">
        {[UsersRound, FolderKanban, ContactRound, ShieldCheck].map(
          (Icon, i) => (
            <section key={i} className="panel metric">
              <div className="flex items-center gap-2.5">
                <div className="metricIcon">
                  <Icon />
                </div>
                {labels[i]}
              </div>
              <b>{i === 3 ? org.roles.length : counts[i]}</b>
            </section>
          ),
        )}
      </div>
      <section className="panel overflow-hidden">
        <div className="panelHead flex-wrap">
          <h2>{t("Mi acceso", "My access")}</h2>
          <p className="break-all">{email}</p>
        </div>
        <div className="flex flex-wrap gap-2 px-5 pb-5">
          {org.roles.map((r) => (
            <Badge key={r}>{r}</Badge>
          ))}
        </div>
        <Table heads={en ? ["Area", "Permissions"] : ["Área", "Permisos"]}>
          <tr>
            <td>{t("Clientes y proyectos", "Clients and projects")}</td>
            <td>
              {admin
                ? t("Toda la organización", "Entire organization")
                : t("Solo asignados", "Assigned only")}
            </td>
          </tr>
          <tr>
            <td>{t("Invitaciones", "Invitations")}</td>
            <td>
              {admin ? t("Gestionar", "Manage") : t("Sin acceso", "No access")}
            </td>
          </tr>
          <tr>
            <td>Finance</td>
            <td>
              {finance
                ? t("Autorizado", "Authorized")
                : t("Sin acceso", "No access")}
            </td>
          </tr>
        </Table>
      </section>
    </div>
  );
}
