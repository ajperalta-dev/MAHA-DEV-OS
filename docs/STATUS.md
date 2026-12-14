# Estado · 13 de diciembre de 2026

Fase 1 implementada y verificada en local. Shell responsive con 14 destinos, búsqueda, temas, preferencias ES/EN parciales y componentes reutilizables. Overview privado, Settings e invitaciones conectados a Supabase. Migración 20261213212723 aplicada localmente. La demo se mantiene aislada y usa una marca provisional.

Validado con npm run build, npm run check, npm test, npm run test:local, Supabase Advisors y npm audit --omit=dev. Pasaron las pruebas de Chrome y PostgreSQL. Sin avisos de Advisors ni vulnerabilidades notificadas por npm en dependencias de producción.

Pendiente para habilitación externa: Vercel, variables de entorno, URL de la aplicación, SMTP, plantillas, Owner inicial y validación de marca y matriz de permisos. Quedan fuera los módulos empresariales, la traducción integral y la interfaz de administración avanzada de roles y ámbitos.

Integración autorizada con ajperalta-dev/MAHA-DEV-OS (repositorio público) y el proyecto de desarrollo Supabase teynmjtqmbrymduaqpmi. El conector rechaza el acceso, pero el navegador autenticado permite administrar el proyecto. Migración 20261213212723 aplicada mediante SQL Editor y registrada en supabase_migrations.schema_migrations.

Verificación remota realizada: siete tablas con RLS, nueve políticas y diez roles. Una consulta como authenticated sin usuario devuelve cero organizaciones, cero membresías y finance=false. Security Advisor, actualizado después de los cambios, muestra cero errores y advertencias. Registro público desactivado, acceso anónimo desactivado, confirmación de correo activa y contraseña mínima de 12 caracteres guardada. El panel bloquea la edición de plantillas sin SMTP propio o plan Pro. No se configuró SMTP ni se probaron correos remotos. El código publicado no contiene claves ni archivos del entorno local.