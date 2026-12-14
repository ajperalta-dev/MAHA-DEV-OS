# MAHA DEV OS

Next.js App Router, TypeScript, Tailwind, shadcn/ui, Supabase Auth, PostgreSQL y Zod. Probado con Node 24, npm y Chrome.

## Vista rápida

Desde la raíz del proyecto ejecutar `npm ci` y `npm run dev`. Abrir http://127.0.0.1:3000/demo. Los datos son ficticios y el CSV se genera en el navegador. Sin configuración local, / también abre la demo. /app siempre requiere sesión y membresía. Ver [captura](docs/overview.png).

## Entorno de desarrollo

1. Con Docker y Supabase CLI v3, ejecutar desde la raíz `supabase start -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor`. El primer inicio aplica supabase/migrations.
2. Copiar .env.example a .env.local. Asignar API_URL, PUBLISHABLE_KEY y SECRET_KEY de `supabase status -o env` a SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY y SUPABASE_SECRET_KEY respectivamente. Reiniciar Next. Mantener las claves en el servidor.
3. Para una primera cuenta propia crear un usuario confirmado en Supabase Auth de desarrollo. Ejecutar una vez en SQL con su UUID verificado.

```sql
with org as (
  insert into public.organizations(name) values ('MAHA DEV') returning id
)
insert into public.memberships(org_id,user_id,roles)
select id,'UUID_DEL_USUARIO'::uuid,'{Owner}' from org
where exists (select from auth.users where id='UUID_DEL_USUARIO'::uuid and email_confirmed_at is not null);
```

4. Ingresar en /login y usar Settings. El buzón de prueba es http://127.0.0.1:54324. Una cuenta existente obtiene la membresía al volver a ingresar. Revocar una invitación pendiente antes de reenviarla. Para suspender una membresía, un administrador de base de datos establece active en false. La asignación de roles múltiples y ámbitos se administra por SQL en esta fase.

## Verificación

La Fase 5 se abre en Finance con Owner o Finance Manager. Registrar un presupuesto aprobado permite fijar lo contratado. Crear la factura, agregar sus partidas y emitirla fija sus importes. Registrar un cobro confirmado y aplicarlo a una factura permite controlar saldos y generar las comisiones de acuerdos aprobados. Las obligaciones se revisan hasta Payable y el registro manual de pago reduce su saldo. Las acciones de reversión conservan el movimiento original.

La Fase 6 incorpora Partners y Recurring en `/app`, según el rol. Las condiciones económicas de socios se ven en Finance y deben aprobarse para quedar congeladas. Los contratos recurrentes calculan MRR y ARR por moneda. La vista de previsiones permite crear períodos hasta 24 meses, sin facturar. Los enlaces de portal aparecen para Client, Collaborator, Consultant, Project Manager, Team Lead, Sales Partner y Account Manager; cada vista requiere una membresía y un ámbito propios. Client puede crear tickets asociados a su cliente y proyecto.

Las entradas monetarias utilizan punto decimal. Las monedas se muestran por separado. El formulario de tipos de cambio y el de conversiones conservan los valores explícitos. Las devoluciones revierten un movimiento completo, de modo que los cobros parciales se registran como movimientos individuales.

La Fase 3 empieza desde una oportunidad en CRM, con el enlace Discovery y propuestas. Después de crear el diagnóstico y la propuesta, agregá partidas y completá el plan de cobro. Usá Review, Sent y Accepted para registrar la aceptación. La opción Convertir en proyecto abre el proyecto resultante. Desde el proyecto se pueden gestionar fases e hitos, abrir Tasks y mover tareas mediante arrastre o con el selector de estado.

Project Portfolio muestra el avance y la salud. Tasks incluye vista de tabla, Kanban, My Tasks y calendario. Los adjuntos de propuesta admiten hasta 2 MiB por archivo.

La Fase 2 agrega People, Teams, CRM, Sales y Catalog en `/app`. Crear primero personas y ofertas, y después empresas, contactos y oportunidades. El tablero CRM permite mover las tarjetas con el selector de etapa. Los recordatorios se consultan en CRM y muestran el número de pendientes vencidos. Las fechas con hora se ingresan en UTC.

Para incorporar la Fase 2 a una base de desarrollo local existente, ejecutar `supabase migration up --local` desde la raíz. Con una base local nueva, `supabase start` aplica las migraciones.

- `npm test` ejecuta las migraciones y políticas en PostgreSQL embebido con auth.uid simulado, incluyendo aislamiento de los tres portales.
- `npm run build` y `npm run check` verifican la aplicación y los tipos.
- `npm run test:local` tras el build, con Chrome, Docker local, .env.local y puerto 3000 libre. Crea cuentas ficticias, una organización, registros comerciales y mensajes de Mailpit en el entorno local. Requiere el identificador de proyecto maha-dev-os. Verifica autenticación, seguridad y los flujos principales de desarrollo comercial.
- `supabase db advisors` revisa la instancia local. `supabase stop --project-id maha-dev-os` la detiene conservando los datos.

## Vercel y Supabase de prueba

Importar esta raíz como proyecto Next.js. Usar un proyecto Supabase aislado por entorno, aplicar la migración versionada y configurar las tres variables en Vercel. En Auth fijar Site URL al origen HTTPS de la aplicación, desactivar registro público y acceso anónimo, exigir confirmación y contraseña mínima de 12 caracteres. Configurar SMTP y copiar las dos plantillas de supabase/templates. Mantener maha_private fuera de los esquemas expuestos. Repetir la verificación con correo controlado antes de habilitar usuarios.

Referencias oficiales de [SSR](https://supabase.com/docs/guides/auth/server-side/nextjs), [plantillas](https://supabase.com/docs/guides/auth/auth-email-templates) y [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
