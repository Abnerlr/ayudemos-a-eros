import { createClient } from '@supabase/supabase-js';
import { friendlyError } from './core.js';
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(url && key);
// Sesión en memoria: no se guardan datos financieros ni credenciales en localStorage.
export const db = configured ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false } }) : null;
export async function rpc(name, args = {}) {
  if (!db) throw new Error('Primero configurá la conexión a Supabase.');
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(friendlyError(error));
  return data;
}
export const snapshot = () => rpc('eros_snapshot');
export async function paymentInfo() {
  if (!db) throw new Error('La conexión todavía no está configurada.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const {data,error} = await db.from('eros_campaign').select('sinpe,holder,instructions,contact').eq('id','eros').abortSignal(controller.signal).single();
    if (error) throw new Error('No se pudo consultar SINPE.');
    return data;
  } finally { clearTimeout(timer); }
}
export const save = (table, id, payload) => rpc('eros_save', { p_table: table, p_id: id || null, p_data: payload });
export const adminData = () => rpc('eros_admin_data');
export async function deleteDocument(id, reason) {
  const path = await rpc('eros_delete_document', { p_id: id, p_reason: reason, p_finalize: false });
  if (!path) return;
  const { error } = await db.storage.from('eros-files').remove([path]);
  if (error) throw new Error('El documento ya fue retirado del público, pero no se pudo borrar el archivo. Usá “Reintentar eliminación”.');
  await rpc('eros_delete_document', { p_id: id, p_reason: reason, p_finalize: true });
}
export async function fileUrl(path) {
  const { data, error } = await db.storage.from('eros-files').createSignedUrl(path, 300);
  if (error) throw new Error('No se pudo abrir el archivo. Actualizá e intentá de nuevo.');
  return data.signedUrl;
}
export async function upload(file) {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!allowed.includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('Usá JPG, PNG, WebP o PDF de hasta 10 MB.');
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[file.type];
  const path = `uploads/${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from('eros-files').upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}
