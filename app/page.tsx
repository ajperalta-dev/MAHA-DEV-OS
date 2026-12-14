import { redirect } from "next/navigation";
import { configured } from "@/lib/auth";
import Demo from "./demo/[[...path]]/page";
export default function Home() {
  if (configured) redirect("/app");
  if (process.env.VERCEL) redirect("/login");
  return <Demo params={Promise.resolve({ path: [] })} />;
}
