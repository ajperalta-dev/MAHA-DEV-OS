import { AuthCard, Field, Submit } from "@/components/ui/shared";
import { password } from "../actions";
import { redirect } from "next/navigation";
export default async function Account({
  searchParams,
}: {
  searchParams: Promise<{ type: string; token_hash: string }>;
}) {
  const { type, token_hash } = await searchParams;
  if (!["invite", "recovery"].includes(type) || !token_hash)
    redirect("/login?msg=link");
  return (
    <AuthCard
      title={
        type === "invite" ? "Aceptar invitación" : "Restablecer contraseña"
      }
    >
      <form action={password} className="grid gap-5">
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="token_hash" value={token_hash} />
        <Field
          type="password"
          name="password"
          autoComplete="new-password"
          label="Nueva contraseña (mínimo 12 caracteres)"
          minLength={12}
          maxLength={128}
        />
        <Submit>Guardar y continuar</Submit>
      </form>
    </AuthCard>
  );
}
