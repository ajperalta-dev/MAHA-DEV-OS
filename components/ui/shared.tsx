import { Button } from "./button";
export function Brand() {
  return (
    <div className="brand">
      <svg
        width="34"
        height="26"
        viewBox="0 0 36 26"
        fill="currentColor"
        aria-hidden
      >
        <path d="M0 24 10 2h6L6 24zm10 0L20 2h6L16 24zm10 0 7.9-17L36 24h-6l-2.2-5-2.1 5z" />
      </svg>
      <span>
        MAHA DEV <small>OS</small>
      </span>
    </div>
  );
}
export function Field({
  label,
  ...props
}: React.ComponentProps<"input"> & { label: string }) {
  return (
    <label className="grid gap-2 font-medium">
      {label}
      <input className="control" required {...props} />
    </label>
  );
}
export function AuthCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="auth">
      <section className="panel grid gap-6 w-full max-w-[400px] p-8">
        <Brand />
        <h1>{title}</h1>
        {children}
      </section>
    </main>
  );
}
export function Submit({ children }: { children: React.ReactNode }) {
  return <Button className="w-full h-10">{children}</Button>;
}
export function Table({
  heads,
  children,
}: {
  heads: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Badge({
  children,
  color = "var(--blue)",
}: {
  children: React.ReactNode;
  color?: string;
}) {
  return (
    <span className="badge" style={{ color }}>
      <i />
      {children}
    </span>
  );
}
