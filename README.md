# Ayudemos a Eros

Sitio público de transparencia y panel exclusivo del propietario. GitHub Pages y Supabase.

- Página: https://abnerlr.github.io/ayudemos-a-eros/
- Repositorio: https://github.com/Abnerlr/ayudemos-a-eros
- Supabase: proyecto `sleqlfskypdxtebsmzbf`, Ayudemos a Eros.

La portada incluye una galería pública con las seis fotos y los dos videos de Eros proporcionados por el propietario, guardados en `public/media/`. Las fotos se pueden ampliar y los videos tienen controles, sin reproducción automática. Si configurás una fotografía principal publicada en el panel, aparece al inicio de la galería. Los videos se cargan únicamente al seleccionarlos. Estos medios de portada se actualizan en el repositorio; los documentos de atención continúan administrándose en Supabase.

La instalación del esquema inicial y la vinculación del único propietario ya se realizaron en este proyecto: no volver a ejecutar `setup.sql` ni `owner.sql`. El registro público y los accesos anónimos de Auth están deshabilitados. El panel está en https://abnerlr.github.io/ayudemos-a-eros/#admin y usa el correo y la contraseña que el propietario creó directamente en Supabase.

Los pasos de instalación siguientes sirven para una instalación nueva. El aviso de registros iniciales permanece visible hasta que el propietario incorpore y concilie las ayudas anteriores y marque la casilla correspondiente en Página y SINPE.

## Verlo en tu computadora

Requiere Node.js 22.12 o posterior.

```powershell
npm ci
npm run dev
```

Abrí la dirección que indique Vite. Sin configuración, se puede revisar todo el diseño; los importes pendientes aparecen como guiones, nunca como donaciones inventadas. El panel está en `/#admin` (o `/nombre-del-repositorio/#admin`). No abras `index.html` con doble clic: necesita el servidor local o la compilación publicada.

## Conectar Supabase

1. Creá un proyecto nuevo dedicado a Eros. No ejecutes el esquema en otro proyecto que ya tenga tablas de Eros: `setup.sql` es una instalación inicial transaccional, no una actualización.
2. En SQL Editor ejecutá el contenido completo de `supabase/setup.sql` una sola vez. Después ejecutá `supabase/document-deletion.sql` para habilitar la eliminación de documentos.
3. En Authentication, deshabilitá el registro de usuarios nuevos y los inicios de sesión anónimos. Usá correo y contraseña y creá manualmente tu cuenta propietaria con un correo bajo tu control. Completá su verificación o confirmación desde el panel de Supabase.
4. Copiá el UUID de esa cuenta. Sustituí el marcador de `supabase/owner.sql` y ejecutá ese archivo desde SQL Editor. No escribas una contraseña en SQL, en el código o en GitHub.
5. En la configuración de Data API, verificá que `public` sea un esquema expuesto. **No expongás `eros_private`.** El esquema ya incluye los `GRANT` necesarios para las tablas y funciones de Eros.
6. Copiá la URL del proyecto y su **publishable key**. No usés `service_role`, `sb_secret_…` ni credenciales de la base de datos.
7. Copiá `.env.example` a `.env` y completá los dos valores públicos. Para trabajar localmente podés dejar `VITE_BASE_PATH=/`.
8. Reiniciá `npm run dev`. Comprobá que aparecen los registros iniciales y que podés entrar a `/#admin` con tu cuenta.
9. En Authentication → URL Configuration configurá Site URL con la dirección final de GitHub Pages, incluida la carpeta del repositorio. El acceso actual usa contraseña y no necesita una redirección de OAuth. Si posteriormente agregás recuperación de contraseña u OAuth, configurá sus redirecciones y verificá ese flujo antes de habilitarlo.

La cuenta se guarda en una tabla privada, no en datos editables del perfil del usuario. La autorización se comprueba en PostgreSQL para cada escritura. El panel no ofrece registro público. La sesión vive en memoria y se pierde al recargar o cerrar la pestaña.

## Publicar en GitHub Pages

1. Creá un repositorio, por ejemplo `ayudemos-a-eros`. Para usar GitHub Pages con GitHub Free, elegí un repositorio público. El código puede ser público; los datos privados permanecen en Supabase.
2. Subí los archivos de este proyecto, incluidos `package-lock.json` y `.github/workflows/pages.yml`. No subás `.env`, `node_modules` ni archivos privados.
3. En Settings → Secrets and variables → Actions → **Variables**, agregá:
   - `VITE_SUPABASE_URL`: URL del proyecto.
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: clave pública publishable.
4. En Settings → Pages, seleccioná **GitHub Actions** como fuente.
5. El workflow se ejecuta al subir cambios a `main`. También podés iniciarlo manualmente en Actions. Ejecuta pruebas y compilación antes de publicar.
6. La dirección será `https://TU-USUARIO.github.io/ayudemos-a-eros/`. El workflow calcula la ruta base a partir del nombre del repositorio.

Si usás el repositorio especial `TU-USUARIO.github.io` o un dominio propio en la raíz, cambiá `VITE_BASE_PATH` del workflow a `/`. Las rutas internas usan anclas, incluido `#admin`, para que una recarga no produzca un error 404 en Pages.

La versión compilada puede generarse con `npm run build`; el resultado queda en `dist/`. Un cambio en la base de datos no requiere volver a publicar. La página consulta los datos al entrar, al volver a la pestaña y periódicamente cuando no hay una interacción activa. También tiene un botón Actualizar.

## Registrar lo ocurrido antes de la operación

1. Entrá en **Aportes** y registrá cada ayuda confirmada para **Primeras atenciones**, con su monto y fecha real.
2. Publicá el nombre solo si tenés autorización. De lo contrario, conservá “Anónimo”. Las notas sensibles van en **Notas privadas**, separadas de los datos públicos.
3. Si faltan monto o fecha, usá **Agradecimientos**. No cuenta como dinero recibido. Cuando recuperés los datos, vinculá el aporte con ese agradecimiento: se ocultará el agradecimiento duplicado mientras el aporte esté vigente.
4. Registrá las consultas, exámenes y radiografías efectivamente pagados en **Gastos**, en esa misma etapa.
5. Si queda un saldo real, registrá en **Traslados** el paso de Primeras atenciones a Operación con fecha y explicación.
6. Registrá los nuevos aportes para Operación en esa etapa.

Los importes se ingresan en colones, con hasta dos decimales. Internamente se guardan como céntimos enteros. Podés registrar gastos aunque todavía no haya aportes o aunque sean mayores a lo recaudado: el saldo negativo muestra la diferencia. No inventés aportes para cuadrar las cuentas. Los traslados entre etapas sí requieren saldo disponible en el origen.

## Reglas financieras

- Recaudación histórica = aportes externos confirmados y vigentes.
- Saldo total = recaudación histórica menos gastos pagados.
- Fondos de una etapa = aportes de la etapa + traslados recibidos − traslados enviados.
- Saldo de la etapa = fondos de la etapa menos gastos pagados.
- Pendiente de la operación = máximo entre meta menos fondos de la operación y cero.
- Los traslados no aumentan la recaudación histórica.
- Pagar un gasto no hace retroceder el financiamiento alcanzado.
- Un traslado posterior a otra etapa sí reduce los fondos asignados a la etapa de origen. Debe quedar explicado públicamente.
- Si se supera la meta, el excedente se muestra separado. Su destino no cambia automáticamente.
- Las correcciones y anulaciones conservan el historial y pueden dejar saldo negativo. Esto no impide seguir registrando gastos, aportes o documentos.
- La meta inicial es estimada, de ₡315.000. La recuperación no tiene presupuesto hasta que se registre uno real.

## Documentos, fotos y privacidad

1. En Documentos subí PDF, JPG, PNG o WebP de hasta 10 MB. Para fotos elegí la categoría Fotografía. Los archivos nuevos quedan en un bucket privado.

Podés seleccionar varios archivos de una vez o usar **Agregar más archivos** para elegirlos de uno en uno. La lista conserva lo agregado anteriormente y permite quitar imágenes antes de guardar. Cada archivo se guarda como documento independiente, con la misma etapa, categoría, descripción y fecha; si agregás varios, el título incorpora su número. Revisá todas las vistas previas antes de marcar la revisión o publicación. El botón muestra el avance. Si alguno falla, volvé a guardar la misma selección: se reintentan solo los pendientes sin duplicar los completados.
2. Revisá el archivo desde el panel. La página **no redacta automáticamente** números de cédula, teléfonos, cuentas o comprobantes. Prepará una copia con esos datos ocultos antes de subirla para publicación.
3. Marcá que revisaste el contenido y después publicalo. La base de datos bloquea publicar un documento sin revisión.
4. Seleccioná una fotografía publicada de Eros en Página y SINPE. Las novedades también pueden usar una fotografía publicada.
5. Para gastos, asociá el respaldo desde el selector. Una proforma no demuestra un pago: los gastos se registran aparte, solo después de pagarlos.
6. Para reemplazar un archivo, creá un documento nuevo y retirás la publicación del anterior. No se sobrescriben archivos: así una versión pública nunca se reemplaza accidentalmente por un original privado.

7. Para borrar un documento, usá **Eliminar**, revisá el título y confirmá **Eliminar definitivamente**. El archivo se retira del público, se borra del almacenamiento y se elimina su registro. Si estaba asociado a una foto o un gasto, solo se quita el adjunto; el gasto y su monto permanecen. La auditoría conserva constancia de la eliminación. Si falla el almacenamiento, aparece **Reintentar eliminación**: el documento permanece retirado del público hasta completar el proceso.

Los enlaces de consulta son firmados y duran cinco minutos. Al retirar una publicación se bloquean nuevas consultas, aunque un enlace ya emitido puede funcionar hasta su vencimiento. Un archivo descargado por terceros no se puede revocar. Conservá localmente los originales sensibles; si cargás uno como documento privado, no marques su revisión o publicación.

## Administración cotidiana

- **Página y SINPE:** editá la historia, foto principal, número, titular e instrucciones. El botón de aporte muestra los datos únicamente cuando existen número y titular.
- **Etapas y metas:** actualizá el estado real de atención y la meta con un motivo público. Haber recaudado el dinero no cambia el estado médico automáticamente.
- **Novedades:** publicá avances breves y confirmados, con fecha real.
- **Anular:** retira el movimiento del cálculo, conserva el registro y exige motivo. No hay borrado financiero desde el panel.
- **Historial privado:** conserva antes/después y el usuario responsable. No admite alteraciones desde la API.
- **CSV:** exporta la sección seleccionada. Las notas y el historial contienen información privada; tratá esas exportaciones con cuidado.

Los cambios de movimientos y metas son consultables públicamente con sus motivos y valores anteriores. Escribí motivos públicos sin datos sensibles. Los agradecimientos sin monto no forman parte de los cálculos ni de un ranking.

## Verificación incluida

```powershell
npm test
npm run build
```

Las pruebas ejecutan PostgreSQL mediante PGlite, con roles y tablas de Auth/Storage de prueba; no usan una base de datos real de Eros. Verifican cálculos, permisos de lectura/escritura, usuario ajeno, privacidad de notas y archivos, revisión antes de publicar, auditoría, anulaciones y rollback ante saldo insuficiente.

Antes de publicar, verificá en tu proyecto real con tres sesiones: visitante, usuario ajeno de prueba y propietario. Confirmá que el visitante y el usuario ajeno no pueden escribir mediante REST/RPC, que solo ven documentos publicados, que el propietario puede registrar y corregir y que el bucket está configurado como privado. Los roles de Storage de las pruebas son una simulación de las concesiones estándar de Supabase; la prueba local no reemplaza la revisión de su configuración real.

## Configuración completada

- Proyecto de Supabase activo y esquema aplicado.
- Cuenta propietaria confirmada y vinculada; registro público y accesos anónimos deshabilitados.
- Repositorio público, variables públicas de compilación y GitHub Pages publicados con HTTPS.
- Pruebas reales de lectura pública, escritura del propietario y rechazo a usuarios ajenos.

## Contenido pendiente

- Fotografía real de Eros autorizada para publicar.
- Aportes y gastos anteriores con datos confirmados.
- Proforma, documentos y facturas revisados.
- SINPE, titular y contacto público.

No se cargaron donaciones, facturas, resultados, fechas médicas ni fotografías ficticias. Los datos iniciales son únicamente el contexto proporcionado, la meta estimada y las etapas conocidas.
