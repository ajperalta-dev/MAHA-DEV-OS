# Despliegue y recuperación

## Entornos y releases

Mantener desarrollo, preview/staging y producción en proyectos Supabase separados. En Vercel, conectar el repositorio como Next.js y mantener deployments automáticos limitados a Preview hasta completar la revisión. No habilitar Production Deployment desde esta guía.

Configurar en cada entorno `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`. `SUPABASE_SECRET_KEY` es exclusivamente de servidor para invitaciones. Nunca usar prefijos `NEXT_PUBLIC_` para la clave secreta. Añadir variables por entorno en Vercel y generar un deployment nuevo después de modificarlas. La documentación de Vercel describe el almacenamiento y alcance de las variables ([variables de entorno](https://vercel.com/docs/environment-variables), [gestión por entorno](https://vercel.com/docs/environment-variables/managing-environment-variables)).

Antes de una publicación:

1. Revisar `npm ci`, `npm run check`, `npm run lint`, `npm test`, `npm run build` y el E2E contra un Supabase local descartable.
2. Aplicar migraciones a una base local limpia y revisar Advisors. No editar el historial de migraciones a mano.
3. Ejecutar `supabase migration list --local` y confirmar el destino del proyecto. Para staging, usar `supabase link --project-ref <STAGING_REF>` y `supabase db push --dry-run --remote`. Revisar el proyecto y cada migración antes de `supabase db push --remote`.
4. Probar login, roles, invitaciones, clientes aislados, Finance, portales, cambios de esquema y vuelta atrás de la aplicación en Preview.
5. Una publicación de producción requiere una decisión y ejecución manual separadas. No ejecutar `db reset --remote` ni `--include-seed` sobre producción.

La CLI aplica migraciones pendientes y registra sus identificadores; `--dry-run` permite previsualizarlas ([referencia de CLI](https://supabase.com/docs/reference/cli/introduction), [flujo local](https://supabase.com/docs/guides/local-development/cli-workflows)).

## Auth y secretos

- Desactivar signups públicos y acceso anónimo. Exigir confirmación de correo, contraseña mínima de 12 caracteres, Site URL y redirect URLs HTTPS exactos.
- Configurar SMTP propio antes de invitar usuarios. Probar invitación y recuperación con buzones controlados.
- Limitar quién ve y edita variables protegidas de Vercel. No copiar `.env.local`, tokens de CLI, contraseñas de base de datos ni claves a artefactos, tickets o logs.
- El build no debe recibir una clave service-role en el cliente. `SUPABASE_SECRET_KEY` solo se consulta desde Server Actions.

## Backups y recuperación

- Confirmar el plan, cobertura, retención y último backup en Supabase Dashboard antes de habilitar datos reales. Los backups diarios dependen del plan; PITR tiene retención configurable. Consultar los valores vigentes en [Database Backups](https://supabase.com/docs/guides/platform/backups).
- En desarrollo/free, exportar periódicamente mediante `supabase db dump` y guardar copia cifrada fuera del equipo. Un backup SQL no incluye objetos binarios alojados por separado en Storage. Knowledge guarda texto en PostgreSQL; este proyecto no configura un bucket de documentos.
- Hacer una restauración de ensayo en un proyecto aislado. No restaurar encima de producción como primer intento. Comparar esquema y `supabase_migrations.schema_migrations`, ejecutar pruebas de autorización y validar referencias antes de decidir el cambio de tráfico.
- Para recuperación: congelar cambios, conservar exportación del estado actual, restaurar en un proyecto nuevo, verificar usuarios/roles y snapshots financieros, ejecutar `npm test` y E2E, y recién entonces preparar una conmutación manual.
- Las migraciones de esquema no reemplazan backups y no tienen rollback automático. Corregir con una nueva migración compatible, evitando borrar columnas o registros históricos.

## Alcance de seguridad

RLS y RPC de los portales filtran organización y ámbito. Los informes financieros requieren autorización `finance`. La recuperación de un backup debe probar estas mismas reglas con Owner, Administrator, Finance Manager, Client, Collaborator y Sales Partner. Los pagos, bancos y contabilidad fiscal no están integrados.
