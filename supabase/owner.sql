-- Sustituí el UUID por el de tu usuario creado manualmente en Authentication.
-- Ejecutar desde SQL Editor, nunca desde el navegador.
insert into eros_private.owner(singleton,user_id)
values(true,'REEMPLAZAR-CON-EL-UUID-DEL-PROPIETARIO'::uuid)
on conflict(singleton) do update set user_id=excluded.user_id;
