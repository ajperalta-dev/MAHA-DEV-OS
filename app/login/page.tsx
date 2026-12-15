import { AuthCard, Field, Submit } from "@/components/ui/shared";
import { login, recover, logout } from "../actions";
import { configured } from "@/lib/auth";
import Link from "next/link";
const messages = {
  invalid: "Revisá tu correo y contraseña.",
  sent: "Si la cuenta existe, recibirás un enlace de recuperación.",
  membership:
    "Tu cuenta no tiene una membresía activa. Contactá al administrador.",
  config: "Falta configurar Supabase.",
  error: "No se pudo completar la operación. Volvé a intentarlo.",
  link: "Enlace inválido o vencido. Solicitá uno nuevo.",
  retry:
    "No se pudo guardar la contraseña. Solicitá otro enlace de recuperación.",
};
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ msg?: keyof typeof messages; reset?: string }>;
}) {
  const { msg, reset } = await searchParams;
  return (
    <AuthCard title={reset ? "Recuperar contraseña" : "Iniciar sesión"}>
      {!configured ? (
        <p>{messages.config}</p>
      ) : (
        <>
          {msg && Object.hasOwn(messages, msg) && (
            <p role="status">{messages[msg]}</p>
          )}
          <form action={reset ? recover : login} className="grid gap-5">
            <Field
              label="Correo electrónico"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="nombre@empresa.com"
            />
            {!reset && (
              <Field
                label="Contraseña"
                name="password"
                type="password"
                autoComplete="current-password"
              />
            )}
            <Submit>{reset ? "Enviar enlace" : "Ingresar"}</Submit>
          </form>
          <div className="grid gap-3 text-sm">
            <Link href={reset ? "/login" : "/login?reset=1"}>
              {reset ? "Volver a iniciar sesión" : "Olvidé mi contraseña"}
            </Link>
            {!reset && (
              <p className="text-xs leading-5">
                El acceso es privado y se habilita por invitación del Owner o
                Administrador de tu organización. Si todavía no tienes una
                cuenta, solicita una invitación a tu responsable.
              </p>
            )}
            <Link href="/" className="text-xs text-[var(--muted)]">
              Volver a MAHA DEV OS
            </Link>
          </div>
          {msg === "membership" && (
            <form action={logout}>
              <button>Cerrar sesión</button>
            </form>
          )}
        </>
      )}
      <Link href="/demo">Explorar demostración →</Link>
    </AuthCard>
  );
}

