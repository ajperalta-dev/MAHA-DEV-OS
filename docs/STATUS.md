# Estado · 15 de diciembre de 2026

## Despliegue y seguridad

- Código publicado en `main`: [`e99ca62`](https://github.com/ajperalta-dev/MAHA-DEV-OS/commit/e99ca627d204bc8ef0e002d51794c77b24f4d849).
- Producción en [maha-dev-os.vercel.app](https://maha-dev-os.vercel.app). El redepliegue posterior al ajuste de secretos quedó **Ready** (deployment `3VSPktLa1RNeYC4quH6myUMcWyYC`).
- Supabase `teynmjtqmbrymduaqpmi`: 12 migraciones versionadas aplicadas; las 76 tablas de `public` tienen RLS y hay 208 políticas.
- Las variables `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` están limitadas a Production. El secreto privilegiado no se habilita en Preview.
- Auth: URL del sitio y retorno configurados; registro público y acceso anónimo desactivados; confirmación de correo activa. La pantalla de login responde y `/app` redirige a login sin sesión.
- Security Advisor remoto: cero errores y dos avisos revisados en `fin_convert` y `portal_summary`, funciones SECURITY DEFINER que validan ámbito y permiso antes de operar o devolver datos acotados.

## Fases implementadas

1. **Foundation:** shell responsive, preferencias, Auth SSR, rutas privadas y modelo de organizaciones, membresías, roles y permisos.
2. **Business Development:** People, Teams, CRM, Sales y catálogo de servicios/productos con validación y persistencia.
3. **Project Management:** discovery, propuestas versionadas, conversión idempotente a proyectos, fases, hitos y tareas.
4. **Operations & Delivery:** capacidad, asignaciones, ausencias, timesheets con snapshots de tarifa, entregables, QA y aceptación.
5. **Financial Management:** presupuestos, facturas, cobros, obligaciones, conversiones explícitas, remuneraciones, comisiones y rentabilidad.
6. **Partner Ecosystem:** socios, acuerdos, contratos recurrentes, previsiones idempotentes, tickets y portales con alcance limitado.
7. **Executive Management:** agregados ejecutivos, alertas y drill-down; Knowledge privada con permisos, búsqueda, versiones y plantillas.

## Verificación y pendientes

- Pasaron `npm run build`, `npm run check`, siete suites PostgreSQL y Prettier en los archivos modificados.
- Vercel muestra el deployment listo con dos advertencias de build; falta revisar su detalle. ESLint y `npm audit` no pudieron ejecutarse por falta de acceso al registry npm. El E2E local quedó bloqueado porque Docker devuelve `Access is denied`.
- No se completó un flujo autenticado real de invitación/recuperación contra producción. El SMTP propio no está configurado, así que la entrega de correos no está validada.
- El registro público está apagado; queda crear/invitar y validar la cuenta Owner inicial antes de incorporar usuarios. La app no se presenta como contabilidad fiscal homologada.
- No se ejecutaron pagos reales ni se conectaron bancos. Las copias de seguridad y recuperación están documentadas en `docs/DEPLOYMENT.md`; falta probar una restauración operativa.
