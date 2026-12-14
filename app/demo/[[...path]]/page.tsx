import Shell from "@/components/shell";
import Dashboard from "@/components/dashboard";
import { pageFor } from "@/lib/nav";
import { notFound } from "next/navigation";
export default async function Demo({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const page = pageFor((await params).path);
  if (!page) notFound();
  const org = { id: "demo", name: "MAHA DEV", roles: ["Owner"] };
  return (
    <Shell
      demo
      org={org}
      orgs={[org]}
      page={page}
      email="Alex Paz"
      finance
      partners
      recurring
      knowledge
    >
      {page === "Overview" ? <Dashboard /> : null}
    </Shell>
  );
}
