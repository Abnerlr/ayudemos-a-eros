import { defineConfig, loadEnv } from 'vite';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
  if (key && !key.startsWith('sb_publishable_')) {
    let role;
    try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role; } catch { /* clave no válida */ }
    if (role !== 'anon') throw new Error('Usá únicamente la publishable key pública de Supabase. Nunca una clave secret o service_role.');
  }
  return { base: env.VITE_BASE_PATH || './', build: { target: 'es2022' } };
});
