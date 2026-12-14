import "server-only";
import { workspace } from "@/lib/auth";

export async function businessAccess(org: string | undefined) {
  const context = await workspace(org);
  const permissions = ["directory", "commercial", "commercial_read", "catalog", "partner", "recurring"];
  const decisions = await Promise.all(
    permissions.map((permission) =>
      context.db.rpc("business_allowed", { o: context.org.id, permission }),
    ),
  );
  if (decisions.some((result) => result.error))
    throw Error(
      "No se pudieron consultar los permisos de desarrollo comercial.",
    );
  const allowed = new Set(
    permissions.filter((_, i) => decisions[i].data === true),
  );
  if (context.admin) allowed.add("admin");
  if (context.finance) allowed.add("finance");
  return { ...context, allowed };
}
