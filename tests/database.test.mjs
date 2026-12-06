import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('PostgreSQL: esquema, API, permisos, archivos, auditoría e integridad financiera', async t => {
 const db = new PGlite();
 const owner = '11111111-1111-4111-8111-111111111111';
 const stranger = '22222222-2222-4222-8222-222222222222';
 await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); insert into auth.users values('${owner}'),('${stranger}');
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;
 create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text); alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated; grant select,insert,update,delete on storage.objects to anon,authenticated;`);
 await db.exec(await readFile(new URL('../supabase/setup.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../supabase/document-deletion.sql',import.meta.url),'utf8'));
 await db.query(`insert into eros_private.owner(user_id) values($1)`,[owner]);
 async function as(role,uid='') { await db.exec(`reset role;`); await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[uid]); await db.exec(`set role ${role}`); }
 const rpc = async (table,id,data) => (await db.query('select public.eros_save($1,$2,$3::jsonb) id',[table,id,JSON.stringify(data)])).rows[0].id;
 const snap = async () => (await db.query('select public.eros_snapshot() value')).rows[0].value;
 const donation = (stage,amount,name='Anónimo') => ({stage_id:stage,amount_minor:amount,public_name:name,paid_on:'2025-01-01',change_reason:'Aporte verificado'});
 let first, surgery, transfer, documentId, thank;
 await t.test('Visitante ve la campaña real inicial sin datos simulados',async () => {
  await as('anon'); const s=await snap(); assert.equal(s.stages.length,3); assert.equal(s.contributions.length,0); assert.equal(s.stages[1].goal_minor,31500000);
  await assert.rejects(db.exec(`update public.eros_stages set goal_minor=1`),/permission denied/);
  await assert.rejects(rpc('contributions',null,donation('surgery',100)),/permission denied/);
  assert.equal((await db.query('select * from public.eros_notes')).rows.length,0);
 });
 await t.test('Otro usuario no puede escribir ni administrar, aun por RPC directa',async () => {
  await as('authenticated',stranger);
  assert.equal((await db.query('select public.eros_is_owner() ok')).rows[0].ok,false);
  await assert.rejects(rpc('contributions',null,donation('surgery',100)),/propietario/);
  await assert.rejects(db.exec('select public.eros_admin_data()'),/propietario/);
  await assert.rejects(db.exec(`insert into storage.objects(bucket_id,name) values('eros-files','uploads/aaaaaaaa-aaaa.jpg')`),/row-level security/);
 });
 await t.test('Propietario registra historia real, gastos y traslado sin duplicación',async () => {
  await as('authenticated',owner);
  first=await rpc('contributions',null,donation('first',1000000));
  surgery=await rpc('contributions',null,donation('surgery',2000000));
  await rpc('expenses',null,{stage_id:'first',amount_minor:700000,concept:'Exámenes',paid_on:'2025-01-02',change_reason:'Factura pagada'});
  transfer=await rpc('transfers',null,{from_stage:'first',to_stage:'surgery',amount_minor:300000,paid_on:'2025-01-03',explanation:'Saldo disponible para operar',change_reason:'Traslado autorizado'});
  const b=(await db.query('select * from public.eros_balances order by id')).rows;
  assert.equal(Number(b.find(s=>s.id==='first').received)+Number(b.find(s=>s.id==='first').incoming)-Number(b.find(s=>s.id==='first').outgoing)-Number(b.find(s=>s.id==='first').spent),0);
  assert.equal((await snap()).contributions.reduce((a,r)=>a+r.amount_minor,0),3000000);
 });
 await t.test('Bloquea traslados sin fondos y montos inválidos; rollback incluye auditoría',async () => {
  const before=(await db.query('select count(*) n from public.eros_audit')).rows[0].n;
  await assert.rejects(rpc('transfers',null,{from_stage:'first',to_stage:'surgery',amount_minor:1,paid_on:'2025-01-03',explanation:'Prueba',change_reason:'Prueba de saldo'}),/Saldo insuficiente/);
  await assert.rejects(rpc('transfers',null,{from_stage:'surgery',to_stage:'surgery',amount_minor:1,paid_on:'2025-01-03',explanation:'Prueba',change_reason:'Prueba inválida'}),/check constraint/);
  await assert.rejects(rpc('contributions',null,donation('surgery',-1)),/check constraint/);
  assert.equal((await db.query('select count(*) n from public.eros_audit')).rows[0].n,before);
  await assert.rejects(db.exec(`update public.eros_contributions set amount_minor=1`),/permission denied/);
 });
 await t.test('Permite gastos sin aportes, gastos mayores y correcciones con saldo negativo',async () => {
  const expense=await rpc('expenses',null,{stage_id:'recovery',amount_minor:500000,concept:'Fisioterapia adelantada',paid_on:'2025-01-03',change_reason:'Gasto pagado antes de recibir aportes'});
  let balance=(await db.query("select received+incoming-outgoing-spent balance from public.eros_balances where id='recovery'")).rows[0].balance;
  assert.equal(Number(balance),-500000);
  const contribution=await rpc('contributions',null,donation('recovery',100000));
  await rpc('expenses',expense,{amount_minor:600000,change_reason:'Monto de factura corregido'});
  await rpc('contributions',contribution,{status:'void',change_reason:'Aporte duplicado corregido'});
  balance=(await db.query("select received+incoming-outgoing-spent balance from public.eros_balances where id='recovery'")).rows[0].balance;
  assert.equal(Number(balance),-600000);
  // El déficit de otra etapa no bloquea gastos, notas ni la edición de documentos.
  await rpc('notes',null,{reference:'Déficit',body:'Gasto cubierto por adelantado',change_reason:'Nota de respaldo'});
  await rpc('expenses',expense,{status:'void',change_reason:'Fin de prueba temporal'});
 });
 await t.test('Consentimiento, agradecimientos vinculados y notas privadas',async () => {
  await assert.rejects(rpc('contributions',null,donation('surgery',100,'Persona sin permiso')),/check constraint/);
  thank=await rpc('thanks',null,{public_name:'Persona autorizada',consent:true,published:true,change_reason:'Ayuda anterior reconocida'});
  assert.equal((await snap()).thanks.length,1);
  await rpc('contributions',null,{...donation('surgery',100),thank_id:thank});
  assert.equal((await snap()).thanks.length,0);
  await rpc('notes',null,{reference:'Registro privado',body:'Información sensible',change_reason:'Nota interna'});
  assert.ok((await db.query('select public.eros_admin_data() d')).rows[0].d.notes.some(n=>n.body==='Información sensible'));
 });
 await t.test('Archivos privados no accesibles hasta revisión y publicación',async () => {
  await db.exec(`insert into storage.objects(bucket_id,name) values('eros-files','uploads/aaaaaaaa-aaaa.pdf')`);
  documentId=await rpc('documents',null,{title:'Proforma',category:'proforma',stage_id:'surgery',path:'uploads/aaaaaaaa-aaaa.pdf',change_reason:'Proforma registrada'});
  await assert.rejects(rpc('documents',documentId,{published:true,change_reason:'Intentar publicar sin revisión'}),/check constraint/);
  await as('anon'); assert.equal((await db.query('select * from storage.objects')).rows.length,0); assert.equal((await snap()).documents.length,0);
  assert.equal((await db.query('select * from public.eros_notes')).rows.length,0); assert.equal((await db.query('select * from public.eros_audit')).rows.length,0);
  await as('authenticated',stranger); assert.equal((await db.query('select * from public.eros_documents')).rows.length,0);
  await as('authenticated',owner); await rpc('documents',documentId,{reviewed:true,published:true,change_reason:'Versión revisada para consulta pública'});
  await assert.rejects(rpc('documents',documentId,{path:'uploads/bbbbbbbb-bbbb.pdf',change_reason:'Intento de reemplazo'}),/no se reemplaza/);
  await as('anon'); assert.equal((await db.query('select * from storage.objects')).rows.length,1); assert.equal((await snap()).documents.length,1);
 });
 await t.test('Cambios de meta con motivo público; auditoría inmutable por API',async () => {
  await as('authenticated',owner);
  await assert.rejects(rpc('stages','surgery',{goal_minor:32000000}),/motivo/);
  await rpc('stages','surgery',{goal_minor:32000000,change_reason:'Nueva proforma confirmada'});
  const s=await snap(); assert.equal(s.changes.at(0).reason,'Nueva proforma confirmada');
  await rpc('contributions',surgery,{public_name:'Persona con permiso',consent:true,change_reason:'Nombre autorizado'});
  await rpc('contributions',surgery,{public_name:'Anónimo',consent:false,change_reason:'Preferencia de anonimato'});
  assert.ok((await snap()).changes.every(c=>!('public_name' in c.current_value) && !('public_name' in (c.previous_value || {}))));
  await assert.rejects(db.exec(`delete from public.eros_audit`),/permission denied/);
  await assert.rejects(rpc('audit',null,{change_reason:'Intento de alteración'}),/Tabla no permitida/);
  await assert.rejects(rpc('contributions',surgery,{id:first,change_reason:'Cambiar identidad'}),/Campo no permitido/);
 });
 await t.test('Anular aporte conserva registro e historial; ocultar archivo revoca nuevas lecturas',async () => {
  await rpc('contributions',surgery,{status:'void',change_reason:'Registro duplicado corregido'});
  assert.equal((await snap()).contributions.find(c=>c.id===surgery).status,'void');
  await rpc('documents',documentId,{published:false,change_reason:'Documento retirado para revisión'});
  await as('anon'); assert.equal((await db.query('select * from storage.objects')).rows.length,0);
  const s=await snap(); assert.equal(s.documents.length,0); assert.ok(s.changes.some(c=>c.reason==='Registro duplicado corregido'));
 });
 await t.test('Eliminar documentos: solo propietario, archivo real, referencias y auditoría',async () => {
  await as('authenticated',stranger);
  await assert.rejects(db.query('select public.eros_delete_document($1,$2,false)',[documentId,'Eliminar prueba']),/propietario/);
  await as('authenticated',owner);
  await rpc('documents',documentId,{published:true,change_reason:'Documento revisado'});
  const expenseId=await rpc('expenses',null,{stage_id:'surgery',amount_minor:10,concept:'Gasto de prueba con respaldo',paid_on:'2025-01-01',document_id:documentId,change_reason:'Gasto de prueba'});
  // No se puede borrar un archivo de un documento activo mediante Storage.
  await db.query('delete from storage.objects where name=$1',['uploads/aaaaaaaa-aaaa.pdf']);
  assert.equal((await db.query('select count(*) n from storage.objects')).rows[0].n,1);
  const args=[documentId,'Eliminar documento de prueba'];
  await db.query('select public.eros_delete_document($1,$2,false)',args);
  assert.equal((await snap()).documents.length,0);
  await assert.rejects(rpc('documents',documentId,{published:true,change_reason:'Intento de republicación'}),/proceso de eliminación/);
  await assert.rejects(db.query('select public.eros_delete_document($1,$2,true)',args),/archivo aún/);
  await as('anon'); assert.equal((await db.query('select * from storage.objects')).rows.length,0);
  await as('authenticated',owner);
  await db.query('delete from storage.objects where name=$1',['uploads/aaaaaaaa-aaaa.pdf']);
  await db.query('select public.eros_delete_document($1,$2,true)',args);
  assert.equal((await db.query('select * from public.eros_documents')).rows.length,0);
  assert.equal((await db.query('select document_id from public.eros_expenses where id=$1',[expenseId])).rows[0].document_id,null);
  assert.ok((await db.query("select * from public.eros_audit where after_data->>'deleted'='true'")).rows.length);
  assert.equal((await db.query('select public.eros_delete_document($1,$2,true) path',args)).rows[0].path,null);
 });
 await db.close();
});
