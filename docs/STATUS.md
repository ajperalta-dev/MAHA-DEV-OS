# Estado · 14 de diciembre de 2026

## Fase 7 · Gestión ejecutiva

Executive Command Center consulta agregados persistidos por período, cliente y moneda: pipeline, conversión, cartera, avance, atrasos, capacidad, horas reales, MRR/ARR, renovaciones y socios. Finance se omite en PostgreSQL para roles sin permiso económico. La vista enlaza alertas con propuestas, tickets, renovaciones y facturas; los importes no mezclan monedas. Knowledge guarda contenido privado en PostgreSQL con búsqueda full text, permisos por rol y versiones inmutables con control de concurrencia. Las plantillas de propuesta, proyecto y tarea se guardan como categorías de Knowledge. Guía de Vercel, migraciones, backups y recuperación: `docs/DEPLOYMENT.md`.

Pasaron build de producción, TypeScript y las siete suites PostgreSQL (incluida la nueva autorización, agregación ejecutiva, búsqueda y versionado). Prettier pasó en los archivos tocados. ESLint no está instalado y no pudo descargarse porque `registry.npmjs.org` no resuelve desde este entorno; `npm audit` quedó bloqueado por la misma falta de red. El E2E de navegador no pudo iniciarse porque Docker devuelve `Access is denied`. La migración se probó con PostgreSQL embebido. No se aplicó al Supabase remoto ni se desplegó. Pendientes: disponer de registry/Docker para ESLint y E2E; confirmar configuración de Vercel/SMTP/backups en el entorno objetivo.

## Fase 6 · Ecosistema de socios

Socios con capacidades, portfolio, disponibilidad, desempeño, productos y acuerdos Referral, Reseller, White Label, Revenue Sharing y Subcontracting. Las tarifas y condiciones sensibles se limitan a Finance. Los acuerdos aprobados quedan congelados y se vinculan a proveedores de Finance para obligaciones.

Contratos recurrentes con periodicidad, precio por moneda, horas incluidas, SLA, renovación, responsable, consumo y previsiones de hasta 24 meses. La generación es idempotente por contrato y período. El panel calcula MRR/ARR por separado en EUR, USD y ARS. Incluye tickets con aislamiento por cliente y proyecto. Los portales Client, Collaborator y Sales usan proyecciones limitadas a la persona y el ámbito autorizados.

Validado con TypeScript, build de producción y seis suites PostgreSQL. La nueva suite verifica tarifas protegidas, acuerdos inmutables, previsiones sin duplicados y aislamiento de portales, tickets, facturas y oportunidades. La migración versionada se probó en PostgreSQL embebido. No se aplicó a Supabase remoto ni se ejecutaron pagos. Pendiente la prueba visual autenticada contra un Supabase local con usuarios de cada rol. Los documentos del portal cliente se presentan mediante entregables y sus enlaces de evidencia.

## Fase 5 · Gestión financiera

Núcleo transaccional en Finance con presupuestos aprobados inmutables, facturas y partidas, hitos de facturación, anticipos, cobros parciales, aplicación de cobros, obligaciones, proveedores, registro manual de pagos, conciliación, reversiones completas de movimientos y conversiones de moneda explícitas.

Acuerdos económicos aprobados generan obligaciones por proyecto, entrega aceptada, retainer o horas aprobadas. Las comisiones y el revenue sharing se generan sobre aplicaciones de cobros confirmados. Se conservan las condiciones económicas y se impide corregir horas con obligaciones activas. Los informes incluyen rentabilidad, cuentas pendientes, antigüedad, caja mensual y forecast por vencimientos. El simulador es configurable.

Las cuatro migraciones financieras están aplicadas en Supabase local. Pasaron el build, TypeScript y cinco suites PostgreSQL. Chrome verificó emisión de factura con impuesto, cobro parcial y aplicación de cobro, además del flujo oportunidad-proyecto-tarea y autenticación. Se verificaron también presupuesto aprobado inmutable, conversión explícita y regeneración de obligaciones de horas corregidas. Advisors local sin avisos. GitHub y Supabase remoto conservan Fase 1.

## Fase 4 · Operaciones y entrega

Implementados planificación de recursos, ausencias, asignaciones y necesidades, vistas Workload, Resource Timeline, Team Capacity y matriz. Registro manual y temporizador mediante intervalos, timesheets semanales, aprobación, reapertura autorizada y snapshots de tarifa. Entregas versionadas con evidencia por URL, QA, incidencias y aceptación de cliente.

Pasaron TypeScript, el build de producción y las cuatro suites PostgreSQL, incluyendo superposición, bloqueo de horas, correcciones, tarifa histórica y aceptación inmutable. La migración 20261214150612 está incluida en el código y probada en PostgreSQL embebido. Aplicada en Supabase local con Advisors sin avisos. La prueba de navegador de Fase 4 y el despliegue remoto siguen pendientes.

## Fase 3 · Gestión de proyectos

Discovery, propuestas versionadas, documentos, cambios de alcance y proyectos conectados a CRM, Catalog, People y Teams. La aceptación congela el snapshot y la conversión se ejecuta en una transacción idempotente. Projects incluye cartera, detalle, fases, hitos, entregables, riesgos y timeline. Tasks incluye subtareas, dependencias, participantes, comentarios, checklist, actividad, Kanban, tabla, My Tasks y calendario.

La migración 20261214145258 se instaló completa en una instancia local aislada. Pasaron el build, TypeScript y las pruebas PostgreSQL de las tres fases. Chrome verificó el recorrido desde oportunidad hasta tarea, incluyendo adjunto, aceptación, conversión repetida, arrastre persistente, avance y calendario. Supabase Advisors no reportó avisos en la instancia aislada. GitHub y Supabase remoto conservan la Fase 1.

La base de desarrollo local existente también quedó al día. Se completó la migración que había quedado interrumpida y se verificó su registro, conservando los datos locales.

## Fase 2 · Desarrollo comercial

People, Teams, CRM, Sales y Catalog cuentan con alta, consulta, edición, eliminación, búsqueda y filtros. Incluyen organigrama, ficha de cliente, Kanban, historial de etapas, recordatorios en CRM, objetivos y comisiones potenciales ligadas a acuerdos aprobados. Los módulos futuros Projects y Finance mantienen el alcance de Foundation.

Las tres migraciones de Fase 2 se aplicaron en Supabase local. Pasaron el build, TypeScript, las pruebas de PostgreSQL y la prueba de Chrome con los cinco módulos, el cambio de etapa persistente, la comisión aprobada y los flujos de autenticación. Supabase Advisors no reportó avisos después de separar las políticas por operación. El entorno remoto conserva Fase 1. Para el despliegue externo siguen pendientes Vercel, SMTP, las plantillas y el Owner inicial.

## Fase 1 · Foundation

Fase 1 implementada y verificada en local. Shell responsive con 14 destinos, búsqueda, temas, preferencias ES/EN parciales y componentes reutilizables. Overview privado, Settings e invitaciones conectados a Supabase. Migración 20261213212723 aplicada localmente. La demo se mantiene aislada y usa una marca provisional.

Validado con npm run build, npm run check, npm test, npm run test:local, Supabase Advisors y npm audit --omit=dev. Pasaron las pruebas de Chrome y PostgreSQL. Sin avisos de Advisors ni vulnerabilidades notificadas por npm en dependencias de producción.

Pendiente para habilitación externa: Vercel, variables de entorno, URL de la aplicación, SMTP, plantillas, Owner inicial y validación de marca y matriz de permisos. Quedan fuera los módulos empresariales, la traducción integral y la interfaz de administración avanzada de roles y ámbitos.

Integración autorizada con ajperalta-dev/MAHA-DEV-OS (repositorio público) y el proyecto de desarrollo Supabase teynmjtqmbrymduaqpmi. El conector rechaza el acceso, pero el navegador autenticado permite administrar el proyecto. Migración 20261213212723 aplicada mediante SQL Editor y registrada en supabase_migrations.schema_migrations.

Verificación remota realizada: siete tablas con RLS, nueve políticas y diez roles. Una consulta como authenticated sin usuario devuelve cero organizaciones, cero membresías y finance=false. Security Advisor, actualizado después de los cambios, muestra cero errores y advertencias. Registro público desactivado, acceso anónimo desactivado, confirmación de correo activa y contraseña mínima de 12 caracteres guardada. El panel bloquea la edición de plantillas sin SMTP propio o plan Pro. No se configuró SMTP ni se probaron correos remotos. El código publicado no contiene claves ni archivos del entorno local.
