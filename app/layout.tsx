import "./globals.css";
import { cookies } from "next/headers";
export const metadata = {
  title: "MAHA DEV OS",
  description: "Espacio de trabajo de MAHA DEV",
  robots: { index: false, follow: false },
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jar = await cookies();
  return (
    <html
      lang={jar.get("locale")?.value === "en" ? "en" : "es"}
      data-theme={jar.get("theme")?.value === "dark" ? "dark" : "light"}
    >
      <body>
        <link
          rel="preload"
          as="image"
          href="/hero.webp"
          type="image/webp"
          fetchPriority="high"
        />
        {children}
      </body>
    </html>
  );
}
