# Arquitectura

Monolito modular Next.js App Router con TypeScript. Las rutas componen componentes React y primitivas shadcn/ui con Tailwind. Los formularios invocan Server Actions validadas con Zod. El shell comparte preferencias de idioma y tema por cookie. Cada dominio futuro se incorpora de manera incremental.

- /demo consume fixtures aislados. /app y sus subrutas verifican usuario y organización en servidor. El proxy renueva cookies SSR. Los permisos se vuelven a consultar en PostgreSQL.
- auth.users se relaciona N a N con organizations mediante memberships. Una fila activa contiene roles acumulativos. La función can_access decide member, owner, admin y finance. La API no permite editar roles.
- Owner y Administrator ven todas las asignaciones de ámbito de su organización y gestionan invitaciones. Solo Owner invita a Administrator o Finance Manager. Owner se asigna por administración controlada. Solo Owner y Finance Manager tienen permiso económico.
- Sales Partner, Account Manager, Consultant, Project Manager, Team Lead, Collaborator y Client parten de acceso propio. client_access y project_access otorgan lecturas independientes, también para Finance Manager. Las claves compuestas impiden referencias entre organizaciones.
- Para tablas futuras aplicar RLS por organización y ámbito visible, y exigir además finance para importes en tablas separadas. No confiar en parámetros ni metadatos del usuario.
- invitations expira a las 24 h. Al confirmar correo o iniciar sesión se consumen las invitaciones válidas de esa dirección y se revalida al emisor. Las funciones privilegiadas están en maha_private, fuera de la Data API. La clave secreta solo se usa en servidor para enviar invitaciones y en pruebas locales.
