-- Ejecutar después de setup.sql. Eliminación en dos pasos: retirar, borrar archivo, finalizar.
alter table public.eros_documents add column delete_pending boolean not null default false;
alter table public.eros_documents add constraint eros_documents_pending_private check (not delete_pending or not published);

create function eros_private.delete_document(p_id uuid,p_reason text,p_finalize boolean) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare doc public.eros_documents;
begin
 if not eros_private.is_owner() then raise exception 'Acceso exclusivo del propietario' using errcode='42501'; end if;
 if coalesce(length(trim(p_reason)),0)<3 then raise exception 'Indicá el motivo de eliminación'; end if;
 perform 1 from public.eros_campaign where id='eros' for update;
 select * into doc from public.eros_documents where id=p_id for update;
 if not found then return null; end if;
 if not p_finalize then
   if not doc.delete_pending then
     update public.eros_documents set published=false,delete_pending=true,change_reason=p_reason,updated_at=clock_timestamp() where id=p_id;
   end if;
   return doc.path;
 end if;
 if not doc.delete_pending then raise exception 'Primero debés confirmar la eliminación'; end if;
 if exists(select 1 from storage.objects where bucket_id='eros-files' and name=doc.path) then
   raise exception 'El archivo aún no se ha eliminado. Reintentá la eliminación.';
 end if;
 update public.eros_campaign set photo_document=null,change_reason=p_reason,updated_at=clock_timestamp() where photo_document=p_id;
 update public.eros_news set photo_document=null,change_reason=p_reason,updated_at=clock_timestamp() where photo_document=p_id;
 update public.eros_expenses set document_id=null,change_reason=p_reason,updated_at=clock_timestamp() where document_id=p_id;
 insert into public.eros_audit(actor,table_name,record_id,before_data,after_data)
 values(auth.uid(),'eros_documents',p_id::text,to_jsonb(doc),jsonb_build_object('deleted',true,'change_reason',p_reason));
 delete from public.eros_documents where id=p_id;
 return doc.path;
end;
$$;
revoke all on function eros_private.delete_document(uuid,text,boolean) from public;
grant execute on function eros_private.delete_document(uuid,text,boolean) to authenticated;
create function public.eros_delete_document(p_id uuid,p_reason text,p_finalize boolean default false) returns text
language sql volatile security invoker set search_path = '' as $$
 select eros_private.delete_document(p_id,p_reason,p_finalize);
$$;
revoke all on function public.eros_delete_document(uuid,text,boolean) from public;
grant execute on function public.eros_delete_document(uuid,text,boolean) to authenticated;
create policy eros_delete_files on storage.objects for delete to authenticated using (
 bucket_id='eros-files' and eros_private.is_owner() and exists(
   select 1 from public.eros_documents d where d.path=name and d.delete_pending
 )
);
