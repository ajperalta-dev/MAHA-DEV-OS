# Estado · 13 de diciembre de 2026

Fase 1 implementada y verificada en local. Shell responsive con 14 destinos, búsqueda, temas, preferencias ES/EN parciales y componentes reutilizables. Overview privado, Settings e invitaciones conectados a Supabase. Migración 20261213212723 aplicada localmente. La demo se mantiene aislada y usa una marca provisional.

Validado con npm run build, npm run check, npm test, npm run test:local, Supabase Advisors y npm audit --omit=dev. Pasaron las pruebas de Chrome y PostgreSQL. Sin avisos de Advisors ni vulnerabilidades notificadas por npm en dependencias de producción.

Pendiente para habilitación externa: entorno de prueba Supabase/Vercel, SMTP, plantillas, Owner inicial y validación de marca y matriz de permisos. No se modificó producción. Quedan fuera los módulos empresariales, la traducción integral y la interfaz de administración avanzada de roles y ámbitos.

Integración autorizada con ajperalta-dev/MAHA-DEV-OS (repositorio público) y el proyecto de desarrollo Supabase teynmjtqmbrymduaqpmi. El conector de Supabase rechaza el acceso por permisos. La migración remota sigue pendiente. El código se publica sin claves ni archivos del entorno local.
