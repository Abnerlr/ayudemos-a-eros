# Verificación de la entrega

Fecha: 6 de diciembre de 2026.

## Pruebas automatizadas

`npm test`: **14 pruebas aprobadas, 0 fallos**.

Se ejecutó el esquema real de la entrega en PostgreSQL mediante PGlite, con roles y estructuras temporales que simulan Auth y Storage de Supabase.

Verificado:

- Campaña inicial sin aportes inventados.
- Consulta pública y escritura directa denegada para visitantes.
- Un usuario autenticado ajeno no puede administrar, escribir ni cargar archivos.
- El propietario puede registrar aportes, gastos, traslados y notas.
- Los gastos anteriores no cuentan como financiamiento de la operación.
- Los traslados no duplican la recaudación histórica.
- Los pagos conservan el progreso y reducen el saldo disponible.
- Saldo insuficiente, montos negativos, traslados a la misma etapa y correcciones inconsistentes rechazados.
- Un fallo revierte también la auditoría de esa transacción.
- Consentimiento requerido para nombres públicos.
- Agradecimientos vinculados no aparecen duplicados.
- Notas, auditoría y documentos privados invisibles para visitantes y usuarios ajenos.
- Publicación de archivos condicionada a revisión y sin reemplazos de archivo.
- Cambios de meta con motivo e historial público.
- Anulaciones conservadas y excluidas de los cálculos.
- Anonimizar un aporte no vuelve a publicar su nombre anterior en el historial público.
- Exportación CSV con escape de comillas y protección frente a fórmulas.

## Compilación

`npm run build`: aprobado. También se comprobó una compilación con cliente Supabase habilitado y la ruta `/ayudemos-a-eros/`, guardada fuera del entregable para pruebas.

El `dist/` incluido corresponde al estado sin configurar. No contiene credenciales, datos financieros simulados ni conexiones a la base temporal de pruebas.

## Navegador

Se revisaron la presentación, el diseño móvil y de escritorio, el botón para ayudar, el diálogo para compartir, el filtro por etapa, los detalles de gastos y la recarga del acceso `#admin`. Se corrigió un desbordamiento en la vista angosta. No se observaron errores de consola en la revisión pública sin conectar.

Con una API temporal local y el esquema PostgreSQL de la entrega se comprobó:

1. Inicio de sesión de una cuenta de prueba y acceso al panel.
2. Registro desde el formulario de un aporte anterior de ₡10.000.
3. Registro de un gasto de ₡7.000.
4. Rechazo en la interfaz de un traslado de ₡4.000 por saldo insuficiente.
5. Registro de un traslado válido de ₡3.000 a la operación.
6. Consulta pública resultante: ₡10.000 recibidos, ₡7.000 gastados, ₡3.000 disponibles y ₡312.000 pendientes para operar.

Esta prueba usó exclusivamente datos temporales locales; no se incluyen en el sitio entregado.

## Pendiente en el entorno real

No se conectó ni modificó ningún proyecto existente de Supabase y no se publicó un repositorio. Esto sigue la decisión de dejar el sitio listo para conectar después.

La prueba local no certifica la configuración real de Auth, las políticas existentes de Storage, la emisión de enlaces de Supabase, el servicio de correo, la concurrencia de múltiples conexiones reales ni un despliegue de GitHub Actions. Antes de abrir la colecta, ejecutar la revisión con visitante, usuario ajeno y propietario descrita en README, y comprobar una carga y publicación reales de archivos.
