export function validateDocuments(files) {
  if (!files.length) throw new Error('Seleccioná uno o varios archivos.');
  for (const file of files) {
    if (!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type) || file.size <= 0 || file.size > 10 * 1024 * 1024) {
      throw new Error(`${file.name}: usá JPG, PNG, WebP o PDF de hasta 10 MB por archivo.`);
    }
  }
}
export function appendDocuments(current, additions) {
  validateDocuments(additions);
  const key = file => JSON.stringify([file.name,file.size,file.type,file.lastModified ?? 0]);
  const known = new Set(current.map(key));
  return [...current, ...additions.filter(file => { const id=key(file); if(known.has(id))return false; known.add(id); return true; })];
}
// La misma selección conserva su avance al reintentar: no duplica archivos ni registros.
export async function saveDocumentBatch(files, metadata, { upload, save, progress = () => {}, cache = new Map() }) {
  validateDocuments(files);
  const failures = [];
  let completed = 0;
  for (const [index, file] of files.entries()) {
    progress(index + 1, files.length, file.name);
    const item = cache.get(file) || {};
    cache.set(file, item);
    try {
      if (!item.id) {
        if (!item.path) item.path = await upload(file);
        const title = files.length > 1 ? `${metadata.title} (${index + 1} de ${files.length})` : metadata.title;
        item.id = await save('documents', null, { ...metadata, title, path: item.path });
      }
      completed++;
    } catch (error) { failures.push(`${file.name}: ${error.message}`); }
  }
  if (failures.length) throw new Error(`Se guardaron ${completed} de ${files.length} documentos. ${failures.join(' ')} Volvé a guardar para reintentar los pendientes sin duplicar los completados.`);
  return completed;
}
