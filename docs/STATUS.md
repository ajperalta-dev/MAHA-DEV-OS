# Estado · 15 de diciembre de 2026

## Acceso y despliegue

- La portada pública está en `/`, el acceso en `/login` y la demostración en `/demo`. El login explica que las cuentas se habilitan por invitación; el registro público continúa desactivado porque MAHA DEV OS es un espacio interno.
- Cuenta inicial Owner creada, confirmada y vinculada a la organización **MAHA DEV**. Se verificó inicio de sesión real y acceso al dashboard con rol Owner.
- Código en `main`: [commit `e4cb9be`](https://github.com/ajperalta-dev/MAHA-DEV-OS/commit/e4cb9be5e12743116f47c7e1c907c20c7ec67d98). Vercel publica la versión con landing como **Ready** en [maha-dev-os.vercel.app](https://maha-dev-os.vercel.app).
- Variables de Supabase limitadas a Production. Supabase `teynmjtqmbrymduaqpmi`: 12 migraciones aplicadas; 76 tablas públicas con RLS y 208 políticas. Security Advisor: cero errores y dos avisos revisados para funciones acotadas `fin_convert` y `portal_summary`.
- Confirmación de correo activa y SMTP propio sin configurar. Las invitaciones y recuperación por correo requieren validar entrega SMTP. La plantilla de invitación puede usarse para dar acceso a más miembros.

## Fases implementadas

1. **Foundation:** shell responsive, preferencias, Auth SSR, sesiones y rutas protegidas; organizaciones, membresías, roles y permisos.
2. **Business Development:** People, Teams, CRM, Sales y catálogo.
3. **Project Management:** discovery, propuestas versionadas, Projects y Tasks.
4. **Operations & Delivery:** planificación, tiempos, aprobaciones, QA y entregables.
5. **Financial Management:** presupuestos, facturas, cobros, obligaciones, comisiones y rentabilidad.
6. **Partner Ecosystem:** partners, recurrencia, tickets y portales con alcance limitado.
7. **Executive Management:** métricas ejecutivas, Knowledge privada y guía de despliegue/recuperación en `docs/DEPLOYMENT.md`.

## Verificación y pendientes

- Pasaron `npm run build`, `npm run check`, siete suites PostgreSQL y Prettier. En navegador se verificaron `/`, login Owner, dashboard, redirección de `/app` sin sesión y la demo.
- Vercel muestra el deployment listo con dos advertencias de build; revisar su detalle. ESLint y `npm audit` no pudieron ejecutarse por falta de acceso al registry npm. El E2E local permanece bloqueado porque Docker devuelve `Access is denied`.
- Falta validar entrega real de invitaciones y recuperación después de configurar SMTP, revisar las advertencias de Vercel y probar una restauración operativa de backups.
- No se ejecutaron pagos reales ni se integraron bancos. El módulo financiero no se presenta como contabilidad fiscal homologada.


## Portada cósmica
- Escena original con pausa y preferencia de movimiento reducido en /. Se conservan los enlaces de acceso y demo.

## Rediseño cinematográfico de portada
- Conserva la navegación, textos, CTAs, secciones, login y demo. Wallpaper JPG fuente en src/assets/hero.jpg, WebP precargado con fallback JPG en la portada. Apertura de ocho segundos por sesión, salto, pausa y respeta movimiento reducido. Build y typecheck verificados.

- Portada con escena fija a toda pantalla, encuadres móvil y panorámico, apertura por sesión y sendero de flujo vinculado al scroll.
