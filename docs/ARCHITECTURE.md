# Arquitectura

## Gestión financiera

Finance solo autoriza a Owner y Finance Manager. Las tablas financieras exponen lectura mediante RLS y las escrituras se realizan con funciones transaccionales autorizadas. La serialización por organización protege aplicaciones de cobro, aprobaciones y generación de obligaciones frente a operaciones concurrentes. Los registros emitidos y las condiciones aprobadas se conservan con snapshots. Cada operación genera auditoría.

Los importes utilizan NUMERIC de PostgreSQL. Los formularios envían cadenas decimales y el simulador calcula con enteros de precisión arbitraria. La moneda siempre es EUR, USD o ARS. Los informes mantienen los importes separados por moneda. Una conversión guarda el tipo explícito, la referencia y el resultado, sin revalorizar automáticamente la información histórica.

Las partidas descuentan primero el descuento y calculan el impuesto sobre el neto. La base de comisión excluye impuestos y partidas marcadas como coste repercutido. Cada aplicación de cobro toma su proporción de esa base y calcula el porcentaje aprobado acumulativamente para cerrar el redondeo de cobros parciales. La aprobación de un acuerdo afecta las aplicaciones posteriores. Un anticipo permanece en caja hasta aplicarse a una factura del mismo cliente y moneda.

Las obligaciones por horas usan el snapshot de coste de los intervalos aprobados y una clave única por intervalo. Las otras modalidades usan la clave del acuerdo y, para retainers, el mes. Las comisiones se identifican por aplicación y acuerdo. Las obligaciones requieren revisión hasta Payable. Paid se alcanza cuando los registros manuales de pago completan su importe. Las reversiones de cobros exigen revertir primero los pagos vinculados a sus comisiones y después revierten las obligaciones correspondientes.

La rentabilidad toma los ingresos netos facturados menos las devoluciones aplicadas. Suma el coste histórico de horas aprobadas y las obligaciones devengadas que no provienen de esas mismas horas. Los pagos afectan caja y saldos, sin agregar nuevamente coste. Las categorías distinguen desarrollo, consultoría, Project Management, remuneración profesional del fundador, comisiones, licencias, proveedores y gastos generales. El resultado empresarial se presenta después de dichos costes.

Los presupuestos aprobados representan lo contratado. El forecast ordena los saldos pendientes por vencimiento contractual. La antigüedad usa la fecha de vencimiento. Los informes se pueden agrupar por cliente, proyecto, servicio y producto. Los productos se identifican por el tipo de proyecto Product y su oferta de catálogo.

## Partners, recurrentes y portales

Partners vincula capacidades, portfolio, disponibilidad y desempeño con acuerdos de distribución, licencias, propiedad intelectual y productos del catálogo. Las condiciones económicas y referencias de proveedores solo se leen en Finance. Aprobar un acuerdo congela sus términos. Los pagos y remuneraciones de socios se registran en Finance como obligaciones del proveedor asociado.

Los contratos recurrentes conservan precio, moneda, ciclo, renovación, horas incluidas, SLA y responsable. El consumo es único por contrato y período. La previsión se genera hasta 24 meses y la clave contrato/período impide duplicados. MRR y ARR usan importes decimales agrupados por moneda, sin conversión implícita. Las previsiones no crean facturas.

`portal_summary` es una función de servidor con proyecciones explícitas, miembro activo y alcance validado por cliente, persona y oportunidad. No serializa costes, márgenes ni proveedores. Cliente ve proyectos propios, hitos, evidencias, facturas emitidas y tickets propios. Colaborador ve proyectos y tareas asignados, horas y obligaciones propias. Comercial ve oportunidades atribuidas, catálogo y obligaciones de comisión propias. Los tickets validan que el proyecto corresponda al cliente.

## Operaciones y entrega

Resources muestra capacidad, asignaciones, ausencias, necesidades, registro de horas, aprobación y entregas. Las fichas de personas y proyectos enlazan sus indicadores filtrados.

La capacidad semanal se distribuye entre cinco días hábiles. Las asignaciones se prorratean por días hábiles del periodo. Las ausencias simultáneas se suman hasta el límite de capacidad de cada día. El equipo incluye sus miembros una vez por equipo. La matriz y el total global se calculan por persona, sin sumar de nuevo las filas de equipos. Las estimaciones semanales usan las tareas con vencimiento en esa semana.

Los intervalos reales usan UTC y se registran una sola vez, tanto manualmente como con temporizador. Un fin vacío identifica un temporizador activo. Los intervalos superpuestos se rechazan por persona y los registros deben dividirse en el límite semanal. La utilización divide horas reales por horas disponibles. Las tarifas vigentes al registrar el intervalo generan un snapshot privado de coste. Las monedas se agrupan por separado y los registros sin tarifa se identifican explícitamente.

El envío bloquea la edición. El responsable del proyecto puede aprobar horas ajenas o autorizar una corrección con motivo. La corrección reabre los registros y conserva el snapshot de tarifa. El historial conserva cada envío, aprobación y reapertura.

Cada versión de entrega conserva evidencia por URL, QA e incidencias. La aceptación requiere rol Client con acceso al proyecto, estado Ready, QA completado y ausencia de incidencias abiertas. La aceptación genera un snapshot inmutable. Los vínculos a hitos contractuales y de cobro verifican el proyecto y la propuesta de origen.

## Gestión de proyectos

- Discovery y propuestas usan la oportunidad de CRM como origen. Las revisiones conservan sus partidas, plantilla de cobro y documentos. Enviar exige partidas, vigencia y un total de hitos de 100%. Aceptar guarda en PostgreSQL una copia inmutable del diagnóstico, propuesta, partida, hitos y referencias documentales. Los archivos ligados permanecen congelados. Las solicitudes de cambio son registros separados.
- La conversión vuelve a usar el identificador del mismo proyecto al repetir la operación. Ejecuta en una transacción el alta y la copia de presupuesto en la moneda aceptada. Vincula cliente y oferta mediante el snapshot de CRM.
- Los permisos combinan membresía activa, equipo, persona con correo confirmado, participación y concesiones de cliente o proyecto. El cliente tiene lectura del proyecto autorizado y sus tareas. Los documentos de propuesta quedan en el ámbito comercial, el presupuesto del proyecto queda restringido a dirección del proyecto y Finance. La descarga pasa por una ruta autenticada y por RLS.
- Los responsables del proyecto pueden gestionar el plan. Los colaboradores con acceso operativo pueden gestionar tareas y comentar. Registrar una persona como participante de tarea cuenta para My Tasks y requiere acceso previo al proyecto.
- Las dependencias y las relaciones de subtareas comparten el mismo grafo dentro del proyecto. PostgreSQL serializa los cambios y rechaza ciclos. Los cambios operativos quedan en un historial generado en la base.
- El avance combina el porcentaje de tareas Done y el de hitos completados con igual peso. Si solo existe uno de los grupos, aporta el 100% del cálculo. Sin registros, el avance es 0%. Las tareas y los hitos vencidos señalan riesgo. Un bloqueo abierto, una tarea Blocked o un proyecto On Hold indican bloqueo. Las vistas muestran los avisos dentro de la aplicación.

Monolito modular Next.js App Router con TypeScript. Las rutas componen componentes React y primitivas shadcn/ui con Tailwind. Los formularios invocan Server Actions validadas con Zod. El shell comparte preferencias de idioma y tema por cookie. Cada dominio futuro se incorpora de manera incremental.

## Executive y Knowledge

`executive_report` es una RPC de lectura agregada que valida organización, permisos, período, cliente y moneda. Mantiene importes por moneda y omite por completo el bloque Finance cuando el miembro no tiene permiso económico. Los informes muestran explícitamente los valores de período y los acumulados de rentabilidad. Índices cubren fechas de oportunidades, tareas, hitos y renovaciones. Las cifras se consultan desde PostgreSQL; no hay fixtures en la vista ejecutiva.

Knowledge guarda documentos privados en PostgreSQL. `knowledge_versions` es append-only desde la Data API: la escritura se hace mediante una función transaccional que valida roles, tamaño y versión esperada, y admite reintentos idempotentes. La búsqueda usa full text y devuelve solo metadatos; el contenido se consulta bajo RLS al abrir un documento. Las plantillas reutilizables son categorías de documentos versionados; no se aplican automáticamente a otros dominios.

La guía de Vercel, migraciones, backups y recuperación está en `docs/DEPLOYMENT.md`. La migración de Fase 7 queda versionada y se prueba localmente; no se aplica a producción automáticamente.

- /demo consume fixtures aislados. /app y sus subrutas verifican usuario y organización en servidor. El proxy renueva cookies SSR. Los permisos se vuelven a consultar en PostgreSQL.
- auth.users se relaciona N a N con organizations mediante memberships. Una fila activa contiene roles acumulativos. La función can_access decide member, owner, admin y finance. La API no permite editar roles.
- Owner y Administrator ven todas las asignaciones de ámbito de su organización y gestionan invitaciones. Solo Owner invita a Administrator o Finance Manager. Owner se asigna por administración controlada. Solo Owner y Finance Manager tienen permiso económico.
- Sales Partner, Account Manager, Consultant, Project Manager, Team Lead, Collaborator y Client parten de acceso propio. client_access y project_access otorgan lecturas independientes, también para Finance Manager. Las claves compuestas impiden referencias entre organizaciones.
- Para tablas futuras aplicar RLS por organización y ámbito visible, y exigir además finance para importes en tablas separadas. No confiar en parámetros ni metadatos del usuario.
- invitations expira a las 24 h. Al confirmar correo o iniciar sesión se consumen las invitaciones válidas de esa dirección y se revalida al emisor. Las funciones privilegiadas están en maha_private, fuera de la Data API. La clave secreta solo se usa en servidor para enviar invitaciones y en pruebas locales.

## Desarrollo comercial

- El directorio y el catálogo se pueden leer con un rol interno. Owner y Administrator gestionan personas y equipos. Owner, Administrator y Account Manager gestionan las ofertas.
- Owner, Administrator, Account Manager y Sales Partner gestionan CRM, atribuciones y objetivos en su organización. Finance Manager tiene lectura comercial. Client no tiene acceso a estos módulos.
- Solo Owner y Finance Manager acceden a remuneraciones, coste y margen de ofertas y acuerdos de comisión. Los precios orientativos y valores de oportunidades se muestran según el permiso de cada módulo.
- Las claves foráneas compuestas mantienen las referencias dentro de la organización y validan la relación entre empresa, contacto y oportunidad. El historial de oportunidades se genera en PostgreSQL. Las personas se registran independientemente de las cuentas y pueden usar el flujo de invitación existente.
- La conversión divide ganadas por cerradas. Cada persona cuenta una oportunidad una vez aunque tenga varios tipos de atribución. Los objetivos cuentan las ganadas por fecha de transición. La comisión potencial se calcula en la moneda de la oportunidad, con su valor estimado y el porcentaje de un acuerdo aprobado.
