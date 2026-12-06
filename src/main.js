import './style.css';
import { appendDocuments, saveDocumentBatch } from './document-batch.js';
import { configured, db, snapshot, rpc, adminData, save, fileUrl, upload, deleteDocument } from './api.js';
import { esc, money, percentText, date, datetime, finances, toMinor, csv, contributionName, consentMessage } from './core.js';

const app = document.querySelector('#app');
const paw = `<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><ellipse cx="15" cy="24" rx="7" ry="10" transform="rotate(-25 15 24)"/><ellipse cx="31" cy="16" rx="7" ry="10"/><ellipse cx="48" cy="24" rx="7" ry="10" transform="rotate(25 48 24)"/><path d="M13 46c0-10 11-19 19-19s19 9 19 19c0 13-13 7-19 7s-19 6-19-7Z"/></svg>`;
const heart = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>`;
const arrowlessFile = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>`;
const baseCampaign = { title: 'Juntos por la recuperación de Eros', story: 'Eros fue rescatado en San Jose Sabana Sur Barrio Corazón de Jesús. Gracias a las primeras ayudas, ya recibió consulta veterinaria, exámenes de sangre y radiografías. Ahora necesita una operación. Aquí podés conocer su historia, ver cada aporte y acompañar su recuperación.' };
const baseStages = [
 { id: 'first', name: 'Primeras atenciones', description: 'Consulta veterinaria, exámenes de sangre y radiografías.', medical_status: 'done', goal_minor: null },
 { id: 'surgery', name: 'Operación', description: 'La siguiente etapa de su atención.', medical_status: 'pending', goal_minor: 31500000 },
 { id: 'recovery', name: 'Recuperación', description: 'Fisioterapia y cuidados posteriores.', medical_status: 'pending', goal_minor: null }
];
let state = null, publicError = '', loading = configured, busy = false;
let stageFilter = 'all', visibleCount = 8, adminState = null, tab = 'contributions', editing = null;
const statusLabel = { done: 'Realizado', pending: 'Pendiente', in_progress: 'En proceso' };
const categoryLabel = { proforma: 'Proforma · costo previsto', factura: 'Factura · documento emitido', radiografia: 'Radiografía', resultado: 'Resultado', foto: 'Fotografía', otro: 'Documento' };
const stageName = id => (state?.stages || baseStages).find(s => s.id === id)?.name || id;
const knownMoney = value => state ? money(value) : '<span class="unknown">—</span>';
const empty = (title, body = '') => `<div class="empty">${arrowlessFile}<div><strong>${esc(title)}</strong>${body ? `<p>${esc(body)}</p>` : ''}</div></div>`;
function changeDescription(record) {
 if (!record) return 'Sin registro anterior';
 return [record.name, record.amount_minor != null ? money(record.amount_minor) : null, record.goal_minor != null ? `Meta: ${money(record.goal_minor)}` : null,
  record.stage_id ? stageName(record.stage_id) : null, record.from_stage ? `De ${stageName(record.from_stage)} a ${stageName(record.to_stage)}` : null,
  record.paid_on ? date(record.paid_on) : null, record.medical_status ? statusLabel[record.medical_status] : null,
  record.status ? (record.status === 'void' ? 'Anulado' : 'Vigente') : null].filter(Boolean).join(' · ') || 'Datos actualizados';
}
const photoPlaceholder = `<div class="photo-placeholder">${paw}<span>Un nuevo capítulo<br>para Eros</span><small>Su fotografía estará aquí pronto</small></div>`;
function toast(message) {
 const el = document.querySelector('#toast'); el.textContent = message; el.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('show'), 4500);
}
function header(admin = false) {
 return `<header class="site-header"><div class="container header-inner"><a class="brand" href="${admin ? './' : '#inicio'}"><span class="brand-mark">${paw}</span><span>Eros<span class="brand-sub">Cada ayuda cuenta</span></span></a>${admin ? '<a class="text-link" href="./">Ver página pública</a>' : '<nav aria-label="Principal"><a href="#proceso">Su proceso</a><a href="#aportes">Aportes</a><a href="#transparencia">Transparencia</a></nav><button class="button small" data-help>Quiero ayudar '+heart+'</button>'}</div></header>`;
}
function renderPublic() {
 const c = state?.campaign || baseCampaign;
 const f = finances(state?.stages || baseStages, state?.contributions, state?.expenses, state?.transfers);
 const surgery = f.stages.find(s => s.id === 'surgery');
 const phaseOptions = (state?.stages || baseStages).map(s => `<option value="${esc(s.id)}" ${stageFilter === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
 const photo = state?.documents.find(d => d.id === c.photo_document && d.category === 'foto');
 const donations = (state?.contributions || []).filter(r => r.status === 'active' && (stageFilter === 'all' || r.stage_id === stageFilter));
 const photoMarkup = photo ? `<img class="hero-photo" data-photo="${esc(photo.path)}" alt="Eros, rescatado en San Jose Sabana Sur Barrio Corazón de Jesús" width="620" height="700">` : photoPlaceholder;
 const pendingState = loading ? 'Consultando los registros…' : publicError ? 'No pudimos consultar los registros.' : 'Los registros están pendientes de conectar.';
 app.innerHTML = `${header()}<main id="contenido">
 <section class="hero container" id="inicio"><div class="hero-copy"><p class="eyebrow"><span class="tiny-paw">${paw}</span> San Jose Sabana Sur Barrio Corazón de Jesús · COSTA RICA</p><h1>${esc(c.title).replace('Eros', '<em>Eros</em>')}</h1><p class="intro">${esc(c.story)}</p><div class="hero-actions"><button class="button" data-help>Quiero ayudar a Eros ${heart}</button><a class="button secondary" href="#transparencia">Ver el uso de los fondos</a></div><p class="trust-line">Una historia compartida. Cada aporte, a la vista.</p></div><div class="hero-visual">${photoMarkup}<div class="photo-caption">${heart}<span>Su recuperación<br><strong>la construimos juntos.</strong></span></div></div></section>
 <section class="container funding-wrap" aria-labelledby="funding-title">${state && !c.records_complete ? '<p class="connection-notice" role="status">Registro inicial en proceso: hay ayudas anteriores por incorporar. Los totales reflejan únicamente los movimientos registrados.</p>' : ''}<div class="funding-card"><div class="funding-intro"><p class="eyebrow">NUESTRA META ACTUAL</p><h2 id="funding-title">Un paso más:<br>su operación.</h2><p>Meta inicial estimada<br><strong class="goal">${money(surgery.goal_minor)}</strong></p></div><div class="funding-details"><div class="progress-heading"><div><span class="label">Fondos para la operación</span><strong class="raised">${knownMoney(surgery.funded)}</strong></div><span class="progress-percent">${state ? `${esc(percentText(surgery.percent))} %` : 'Por conectar'}</span></div><div class="progress-track" role="progressbar" aria-label="Financiamiento de la operación" aria-valuemin="0" aria-valuemax="100" ${state ? `aria-valuenow="${surgery.percent}"` : 'aria-valuetext="Registros pendientes de conectar"'}><div style="width:${state ? surgery.percent : 0}%"></div></div><div class="progress-bottom"><span>Faltan <strong>${knownMoney(surgery.remaining)}</strong></span><span>Meta ${money(surgery.goal_minor)}</span></div>${state && (surgery.incoming || surgery.outgoing) ? `<div class="breakdown"><span>Aportes directos: ${money(surgery.received)}</span><span>Saldo trasladado: ${money(surgery.incoming)}</span>${surgery.outgoing ? `<span>Traslados a otras etapas: ${money(surgery.outgoing)}</span>` : ''}</div>` : ''}${state && surgery.surplus ? `<p class="success">Excedente: ${money(surgery.surplus)}. Su destino se informará por separado.</p>` : ''}<p class="funding-note">Esta meta cubre únicamente la operación. La fisioterapia y los cuidados posteriores se presupuestarán por separado.</p><div class="update-line"><span>${state ? `Registros actualizados: ${datetime(state.updated_at)}` : pendingState}</span><button class="text-link" data-refresh ${loading ? 'disabled' : ''}>${loading ? 'Consultando…' : 'Actualizar'}</button></div></div></div>${!state ? `<div class="connection-notice" role="status">${publicError ? 'La información financiera no está disponible en este momento. Intentá actualizar más tarde.' : 'Estamos preparando los registros. Los guiones indican información aún no disponible; no representan ₡0.'}</div>` : ''}</section>
 <section class="section container" id="proceso"><div class="section-head"><div><p class="eyebrow">CADA ETAPA CUENTA</p><h2>El camino de Eros</h2></div><p>Desde sus primeras atenciones<br>hasta su recuperación.</p></div><div class="stage-grid">${f.stages.map((s, i) => `<article class="stage-card ${s.id === 'surgery' ? 'current' : ''}"><div class="stage-top"><span class="stage-icon">${i === 0 ? paw : i === 1 ? heart : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="10"/></svg>'}</span><span class="badge ${s.medical_status === 'done' ? 'done' : ''}">${esc(statusLabel[s.medical_status])}</span></div><h3>${esc(s.name)}</h3><p>${esc(s.description)}</p>${s.goal_minor == null ? `<span class="phase-note">${s.id === 'recovery' ? 'Presupuesto pendiente' : 'Gracias a las primeras ayudas'}</span>` : `<span class="phase-note">Meta estimada: ${money(s.goal_minor)}</span>`}<dl class="stage-numbers"><div><dt>Aportes</dt><dd>${knownMoney(s.received)}</dd></div>${state && (s.incoming || s.outgoing) ? `<div><dt>Traslados netos</dt><dd>${money(s.incoming - s.outgoing)}</dd></div>` : ''}<div><dt>Gastos pagados</dt><dd>${knownMoney(s.spent)}</dd></div><div><dt>${state && s.balance < 0 ? 'Saldo de fondos' : 'Saldo disponible'}</dt><dd>${knownMoney(s.balance)}</dd></div></dl></article>`).join('')}</div><p class="section-footnote">El avance de los fondos y el estado de su atención se informan por separado.</p></section>
 <section class="contributions-section" id="aportes"><div class="container section"><div class="section-head"><div><p class="eyebrow">UNA COMUNIDAD A SU LADO</p><h2>Gracias por ser parte</h2></div><span class="heart-outline">${heart}</span></div><p class="section-intro">Cada ayuda ha hecho posible que Eros llegue hasta aquí. Gracias a quienes apoyaron sus primeras consultas y exámenes, y a quienes hoy se suman a su operación y recuperación.</p><div class="list-toolbar"><h3>Aportes confirmados</h3><label>Etapa <select id="stage-filter"><option value="all">Todas las etapas</option>${phaseOptions}</select></label></div><div class="contribution-list">${donations.length ? donations.slice(0, visibleCount).map(r => `<article class="contribution-row"><span class="person-symbol">${heart}</span><div class="person"><strong>${esc(r.public_name)}</strong><span>${esc(stageName(r.stage_id))}</span></div><time datetime="${esc(r.paid_on)}">${date(r.paid_on)}</time><strong class="donation-amount">${money(r.amount_minor)}</strong></article>`).join('') : empty(state ? 'Todavía no hay aportes registrados para esta selección' : 'Pronto podrás consultar cada aporte', 'Los aportes se publican después de verificarlos manualmente.')}</div>${donations.length > visibleCount ? '<button class="button secondary more" id="more-donations">Ver más aportes</button>' : ''}${state?.thanks.length ? `<div class="thanks-block"><h3>También hicieron posible sus primeros pasos</h3><p>Agradecimientos con autorización, cuyos datos financieros aún están por completar. No se suman a los totales.</p><div class="thanks-names">${state.thanks.map(t => `<span>${esc(t.public_name)}</span>`).join('')}</div></div>` : ''}</div></section>
 <section class="section container" id="transparencia"><div class="section-head"><div><p class="eyebrow">LAS CUENTAS CLARAS</p><h2>Cada ayuda tiene un destino</h2></div><p>Aportes verificados.<br>Gastos documentados.</p></div><div class="summary-grid"><div><span>Total histórico recibido</span><strong>${knownMoney(f.received)}</strong></div><div><span>Total de gastos pagados</span><strong>${knownMoney(f.spent)}</strong></div><div class="balance"><span>${state && f.balance < 0 ? 'Saldo de fondos' : 'Saldo disponible'}</span><strong>${knownMoney(f.balance)}</strong></div></div>${state && f.balance < 0 ? `<p class="form-error">Los gastos registrados superan los aportes en ${money(-f.balance)}. El saldo negativo muestra esa diferencia; no significa que esos gastos estén pendientes de pago.</p>` : ''}<p class="section-footnote">Los traslados entre etapas no son donaciones nuevas. El saldo disponible es lo recibido menos lo gastado.</p><details class="detail-panel"><summary>Consultar gastos y traslados</summary><div class="detail-content">${renderMovements()}</div></details><details class="detail-panel"><summary>Cambios y correcciones de los registros</summary><div class="detail-content">${state?.changes.length ? state.changes.map(change => `<article class="change-row"><strong>${esc(change.reason)}</strong><span>${datetime(change.occurred_at)}</span><small>${esc(tableNames[change.table_name.replace('eros_', '')] || change.table_name)}</small><details><summary>Ver antes y después</summary><p><strong>Antes:</strong> ${esc(changeDescription(change.previous_value))}</p><p><strong>Después:</strong> ${esc(changeDescription(change.current_value))}</p></details></article>`).join('') : empty('Sin cambios publicados')}</div></details>
 <div class="section-head documents-head"><div><p class="eyebrow">RESPALDOS A LA VISTA</p><h2>Documentos de su atención</h2></div></div><div class="documents-grid">${state?.documents.filter(d => d.category !== 'foto').length ? state.documents.filter(d => d.category !== 'foto').map(d => `<article class="document-card"><span class="document-icon">${arrowlessFile}</span><span class="document-type">${esc(categoryLabel[d.category])}</span><h3>${esc(d.title)}</h3><p>${esc(d.description)}</p><small>${esc(stageName(d.stage_id))} · ${date(d.document_date)}</small><button class="text-link" data-document="${esc(d.id)}">Abrir ${d.path.endsWith('.pdf') ? 'PDF' : 'imagen'}</button></article>`).join('') : empty('Los documentos estarán disponibles aquí', 'Se publicarán la proforma y los respaldos revisados, con datos personales protegidos.')}</div></section>
 <section class="news-section"><div class="section container"><div class="section-head"><div><p class="eyebrow">PASO A PASO</p><h2>Novedades de Eros</h2></div></div><div class="news-grid">${state?.news.length ? state.news.map(n => { const image = state.documents.find(d => d.id === n.photo_document && d.category === 'foto'); return `<article class="news-card">${image ? `<img data-photo="${esc(image.path)}" alt="${esc(n.title)}" width="600" height="400" loading="lazy">` : ''}<time datetime="${esc(n.occurred_on)}">${date(n.occurred_on)}</time><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p></article>`; }).join('') : empty('Pronto compartiremos sus próximos pasos', 'Las novedades se publicarán con información confirmada de su atención.')}</div></div></section>
 <section class="container closing"><span class="closing-paw">${paw}</span><h2>Cada ayuda es parte<br>de su historia.</h2><p>Podés aportar o compartir esta página.<br>Gracias por acompañar a Eros.</p><div class="hero-actions"><button class="button" data-help>Quiero ayudar ${heart}</button><button class="button secondary" data-share>Compartir su historia</button></div></section>
 </main><footer class="container footer"><span>Ayudemos a Eros · San Jose Sabana Sur Barrio Corazón de Jesús</span></footer><dialog id="help-dialog" aria-labelledby="help-title"><button class="dialog-close" data-close aria-label="Cerrar">×</button><p class="eyebrow">GRACIAS POR SUMARTE</p><h2 id="help-title">Tu ayuda cuenta</h2><div id="help-content"></div></dialog><dialog id="document-dialog" class="document-dialog" aria-labelledby="document-title"><button class="dialog-close" data-close aria-label="Cerrar">×</button><h2 id="document-title"></h2><div id="document-content"></div></dialog>`;
 bindPublic(); hydrateImages();
}
function renderMovements() {
 if (!state) return empty('Información pendiente de conectar');
 const expenses = state.expenses.filter(e => e.status === 'active');
 const transfers = state.transfers.filter(t => t.status === 'active');
 return `<h3>Gastos pagados</h3>${expenses.length ? expenses.map(e => `<div class="movement"><div><strong>${esc(e.concept)}</strong><span>${esc(stageName(e.stage_id))} · ${date(e.paid_on)}</span>${state.documents.some(d => d.id === e.document_id) ? `<button class="text-link" data-document="${esc(e.document_id)}">Ver respaldo</button>` : ''}</div><strong>${money(e.amount_minor)}</strong></div>`).join('') : '<p>Sin gastos registrados.</p>'}<h3>Traslados entre etapas</h3>${transfers.length ? transfers.map(t => `<div class="movement"><div><strong>De ${esc(stageName(t.from_stage))} a ${esc(stageName(t.to_stage))}</strong><span>${date(t.paid_on)} · ${esc(t.explanation)}</span></div><strong>${money(t.amount_minor)}</strong></div>`).join('') : '<p>Sin traslados registrados.</p>'}`;
}
async function hydrateImages() {
 await Promise.allSettled([...document.querySelectorAll('[data-photo]')].map(async image => {
  try { const url = await fileUrl(image.dataset.photo); if (image.isConnected) { image.src = url; image.onerror = () => { image.replaceWith(Object.assign(document.createElement('p'), { className: 'image-error', textContent: 'No se pudo cargar la fotografía.' })); }; } }
  catch { if (image.isConnected) image.replaceWith(Object.assign(document.createElement('p'), { className: 'image-error', textContent: 'La fotografía no está disponible en este momento.' })); }
 }));
}
async function copy(value) { try { await navigator.clipboard.writeText(value); toast('Copiado. Gracias por compartir.'); } catch { toast('No se pudo copiar. Podés seleccionar y copiar el texto manualmente.'); } }
function publicURL() { const url = new URL(location.href); url.hash = ''; return url.href; }
function showHelp() {
 document.querySelector('#help-title').textContent = 'Tu ayuda cuenta';
 const c = state?.campaign;
 document.querySelector('#help-content').innerHTML = c?.sinpe?.trim() && c?.holder?.trim() ? `<p>Por SINPE Móvil</p><strong class="sinpe-number">${esc(c.sinpe)}</strong><p>A nombre de <strong>${esc(c.holder)}</strong></p><button class="button" id="copy-sinpe">Copiar datos</button>${c.instructions ? `<p>${esc(c.instructions)}</p>` : ''}${c.contact ? `<p>Consultas: ${esc(c.contact)}</p>` : ''}<p class="fine-print">El aporte se realiza fuera de esta página. Una vez verificado, se registra manualmente. Podés solicitar aparecer como “Anónimo”.</p>` : '<p>Los datos para recibir aportes todavía no están publicados. Mientras tanto, podés ayudar compartiendo su historia.</p>';
 document.querySelector('#copy-sinpe')?.addEventListener('click', () => copy(`SINPE Móvil: ${c.sinpe}\nTitular: ${c.holder}`));
 document.querySelector('#help-dialog').showModal();
}
function bindPublic() {
 document.querySelectorAll('[data-help]').forEach(b => b.onclick = showHelp);
 document.querySelector('[data-refresh]').onclick = () => refresh(true);
 document.querySelector('#stage-filter').onchange = event => { stageFilter = event.target.value; visibleCount = 8; const y = scrollY; renderPublic(); scrollTo(0, y); document.querySelector('#stage-filter').focus({ preventScroll: true }); };
 document.querySelector('#more-donations')?.addEventListener('click', () => { visibleCount += 8; const y = scrollY; renderPublic(); scrollTo(0, y); });
 document.querySelector('[data-share]').onclick = () => {
  const dialog = document.querySelector('#help-dialog');
  document.querySelector('#help-title').textContent = 'Compartí su historia';
  document.querySelector('#help-content').innerHTML = `<p>Ayudemos a Eros a dar su siguiente paso.</p><a class="button" href="https://wa.me/?text=${encodeURIComponent('Acompañá la recuperación de Eros. Aportes y avances: ' + publicURL())}" target="_blank" rel="noopener noreferrer">Compartir por WhatsApp</a><button class="button secondary" id="copy-link">Copiar enlace</button>`;
  document.querySelector('#copy-link').onclick = () => copy(publicURL()); dialog.showModal();
 };
 document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { b.closest('dialog').close(); document.querySelector('#help-title').textContent = 'Tu ayuda cuenta'; });
 document.querySelectorAll('[data-document]').forEach(button => button.onclick = async () => {
  const doc = state.documents.find(d => d.id === button.dataset.document); if (!doc) return;
  button.disabled = true;
  try {
   const url = await fileUrl(doc.path);
   document.querySelector('#document-title').textContent = doc.title;
   document.querySelector('#document-content').innerHTML = `${doc.path.endsWith('.pdf') ? '<p>Abrí el PDF para consultarlo o guardarlo desde tu navegador.</p>' : `<img src="${esc(url)}" alt="${esc(doc.title)}">`}<a class="button secondary" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abrir ${doc.path.endsWith('.pdf') ? 'PDF' : 'imagen'} en otra pestaña</a><p class="fine-print">Enlace temporal de 5 minutos. Podés volver a abrir el documento para renovarlo.</p>`;
   document.querySelector('#document-dialog').showModal();
  } catch(e) { toast(e.message); } finally { button.disabled = false; }
 });
}
async function refresh(manual = false) {
 if (!configured) { loading = false; renderPublic(); if (manual) toast('La conexión a Supabase está pendiente de configurar.'); return; }
 if (busy || location.hash.startsWith('#admin')) return;
 busy = true;
 if (manual) { const button = document.querySelector('[data-refresh]'); if (button) { button.disabled = true; button.textContent = 'Consultando…'; } }
 try { const next = await snapshot(); if (!next?.campaign || next.stages?.length !== 3) throw new Error('La configuración de la campaña está incompleta.'); state = next; publicError = ''; }
 catch(e) { state = null; publicError = e.message; }
 finally { busy = false; loading = false; if (!location.hash.startsWith('#admin')) { const y = scrollY; const openDetail = [...document.querySelectorAll('details')].map(d => d.open); renderPublic(); document.querySelectorAll('details').forEach((d,i) => { d.open = openDetail[i] || false; }); scrollTo(0,y); } }
}

// Panel con formularios explícitos y una sola API de escritura autorizada en SQL.
const tableNames = { contributions: 'Aportes', expenses: 'Gastos', transfers: 'Traslados', thanks: 'Agradecimientos', documents: 'Documentos', news: 'Novedades', stages: 'Etapas y metas', campaign: 'Página y SINPE', notes: 'Notas privadas', audit: 'Historial privado' };
const stageField = (name = 'stage_id', label = 'Etapa') => ({ name, label, type: 'stage', required: true });
const amountField = { name: 'amount_minor', label: 'Monto en colones', type: 'money', required: true };
const paidField = { name: 'paid_on', label: 'Fecha del aporte o pago', type: 'date', required: true };
const definitions = {
 contributions: [stageField(), amountField, { name: 'public_name', label: 'Nombre público (o Anónimo)', value: 'Anónimo', required: true }, { name: 'consent', label: 'Tengo autorización para publicar este nombre', type: 'checkbox' }, paidField, { name: 'thank_id', label: 'Vincular agradecimiento anterior (evita duplicarlo)', type: 'thanks' }],
 expenses: [stageField(), amountField, { name: 'concept', label: 'Concepto del gasto pagado', required: true }, paidField, { name: 'document_id', label: 'Documento asociado', type: 'document' }],
 transfers: [stageField('from_stage','Etapa de origen'), stageField('to_stage','Etapa de destino'), amountField, paidField, { name: 'explanation', label: 'Explicación pública del traslado', type: 'textarea', required: true }],
 thanks: [{ name: 'public_name', label: 'Nombre autorizado', required: true }, { name: 'consent', label: 'Tengo autorización para publicar el agradecimiento', type: 'checkbox', required: true }, { name: 'published', label: 'Publicar agradecimiento', type: 'checkbox', value: true }],
 documents: [{ name: 'title', label: 'Título', required: true }, { name: 'category', label: 'Tipo de documento', type: 'category', required: true }, stageField(), { name: 'document_date', label: 'Fecha del documento (si se conoce)', type: 'date' }, { name: 'description', label: 'Descripción pública breve', type: 'textarea' }, { name: 'path', label: 'Archivo', type: 'file' }, { name: 'reviewed', label: 'Revisé el archivo y oculté datos personales y bancarios', type: 'checkbox' }, { name: 'published', label: 'Publicar versión revisada', type: 'checkbox' }],
 news: [{ name: 'title', label: 'Título', required: true }, { name: 'body', label: 'Novedad confirmada', type: 'textarea', required: true }, { name: 'occurred_on', label: 'Fecha', type: 'date', required: true }, { name: 'photo_document', label: 'Foto revisada', type: 'photo' }, { name: 'published', label: 'Publicar novedad', type: 'checkbox' }],
 stages: [{ name: 'name', label: 'Nombre', required: true }, { name: 'description', label: 'Descripción', type: 'textarea', required: true }, { name: 'medical_status', label: 'Estado de atención', type: 'medical', required: true }, { name: 'goal_minor', label: 'Meta estimada en colones (vacío si no se conoce)', type: 'money' }],
 campaign: [{ name: 'title', label: 'Título principal', required: true }, { name: 'story', label: 'Historia breve', type: 'textarea', required: true }, { name: 'photo_document', label: 'Fotografía de Eros revisada', type: 'photo' }, { name: 'sinpe', label: 'SINPE Móvil' }, { name: 'holder', label: 'Titular de SINPE' }, { name: 'instructions', label: 'Instrucciones para ayudar', type: 'textarea' }, { name: 'contact', label: 'Contacto autorizado (público)' }, { name: 'records_complete', label: 'Ya incorporé y concilié los aportes y gastos anteriores', type: 'checkbox' }],
 notes: [{ name: 'reference', label: 'Referencia del registro o persona', required: true }, { name: 'body', label: 'Nota privada', type: 'textarea', required: true }]
};
function rowsFor(t) { return t === 'campaign' ? [adminState.campaign] : adminState[t] || []; }
function fieldHTML(field, row) {
 const value = row ? row[field.name] : field.value ?? '';
 const req = field.required ? 'required' : '';
 const id = `field-${field.name}`;
 if (field.type === 'checkbox') return `<label class="check-label"><input id="${id}" name="${field.name}" type="checkbox" ${value ? 'checked' : ''} ${req} ${tab === 'contributions' && field.name === 'consent' ? 'aria-describedby="consent-hint"' : ''}>${esc(field.label)}</label>${tab === 'contributions' && field.name === 'consent' ? '<p id="consent-hint" class="fine-print">Para mostrar un nombre público, necesitás autorización de esa persona.</p><button type="button" class="text-link" id="use-anonymous">Registrar como Anónimo</button>' : ''}`;
 let input;
 const options = {
  stage: adminState.stages.map(s => [s.id,s.name]),
  category: Object.entries(categoryLabel),
  medical: Object.entries(statusLabel),
  document: [['','Sin documento'], ...adminState.documents.filter(d => !d.delete_pending).map(d => [d.id,`${d.title}${d.published ? '' : ' (privado)'}`])],
  photo: [['','Sin fotografía'], ...adminState.documents.filter(d => d.category === 'foto' && d.published && !d.path.endsWith('.pdf')).map(d => [d.id,d.title])],
  thanks: [['','Sin agradecimiento vinculado'], ...adminState.thanks.map(t => [t.id,t.public_name])]
 };
 if (options[field.type]) input = `<select id="${id}" name="${field.name}" ${req}>${options[field.type].map(([k,v]) => `<option value="${esc(k)}" ${value === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
 else if (field.type === 'textarea') input = `<textarea id="${id}" name="${field.name}" rows="4" ${req} maxlength="6000">${esc(value)}</textarea>`;
 else if (field.type === 'file') input = `${row?.path ? `<p class="fine-print">Archivo conservado. Para publicar otro archivo, creá un documento nuevo.</p><button type="button" class="text-link" id="preview-existing">Revisar archivo actual</button>` : `<input id="${id}" name="${field.name}" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple aria-describedby="batch-upload-hint"><p id="batch-upload-hint" class="fine-print">Agregá las imágenes juntas o de una en una: se conservarán en la lista hasta guardar. Máximo 10 MB por archivo.</p><button type="button" class="button secondary small" id="add-more-files">Agregar más archivos</button><div id="file-preview"></div>`}`;
 else input = `<input id="${id}" name="${field.name}" type="${field.type === 'money' ? 'number' : field.type || 'text'}" ${field.type === 'money' ? 'min="0.01" max="1000000000" step="0.01" inputmode="decimal"' : ''} value="${esc(field.type === 'money' && value !== '' && value !== null ? Number(value) / 100 : value)}" ${req} ${field.type === 'date' ? '' : 'maxlength="1000"'}>`;
 return `<label class="form-field" for="${id}"><span>${esc(field.label)}</span>${input}</label>`;
}
async function loadAdmin() {
 app.innerHTML = `${header(true)}<main class="container admin-main"><p role="status">Consultando tu acceso…</p></main>`;
 if (!configured) { renderLogin('La conexión a Supabase aún no está configurada. Consultá la guía incluida en el proyecto.'); return; }
 try {
  const { data: { user } } = await db.auth.getUser();
  if (!user) { renderLogin(); return; }
  if (!await rpc('eros_is_owner')) { await db.auth.signOut(); renderLogin('Esta cuenta no está autorizada para administrar la campaña.'); return; }
  adminState = await adminData(); renderAdmin();
 } catch(e) { renderLogin(e.message); }
}
function renderLogin(message = '') {
 app.innerHTML = `${header(true)}<main class="container admin-main"><section class="login-card"><p class="eyebrow">ACCESO DEL PROPIETARIO</p><h1>Administrar Eros</h1><p>Ingresá con la cuenta configurada para este proyecto.</p>${message ? `<p class="form-error" role="alert">${esc(message)}</p>` : ''}<form id="login-form"><label class="form-field">Correo<input type="email" name="email" autocomplete="username" required ${!configured ? 'disabled' : ''}></label><label class="form-field">Contraseña<input type="password" name="password" autocomplete="current-password" required ${!configured ? 'disabled' : ''}></label><button class="button" ${!configured ? 'disabled' : ''}>Ingresar</button><p id="login-error" class="form-error" role="alert"></p></form><p class="fine-print">La sesión se cierra al recargar. No hay registro público.</p></section></main>`;
 document.querySelector('#login-form').onsubmit = async event => {
  event.preventDefault(); const button = event.target.querySelector('button'); button.disabled = true;
  try { const form = new FormData(event.target); const { error } = await db.auth.signInWithPassword({ email: form.get('email'), password: form.get('password') }); if (error) throw new Error('No se pudo iniciar sesión. Revisá el correo y la contraseña.'); await loadAdmin(); }
  catch(e) { document.querySelector('#login-error').textContent = e.message; button.disabled = false; }
 };
}
function renderAdmin() {
 const rows = rowsFor(tab);
 const row = editing ? rows.find(r => r.id === editing) : null;
 const readOnly = tab === 'audit';
 app.innerHTML = `${header(true)}<main class="container admin-main"><div class="section-head"><div><p class="eyebrow">PANEL PRIVADO</p><h1>Un registro claro,<br>paso a paso.</h1></div><button class="button secondary" id="logout">Cerrar sesión</button></div><p class="admin-notice">Podés registrar gastos aunque superen los aportes; el saldo negativo mostrará la diferencia. Los movimientos financieros y sus motivos son públicos. Guardá datos sensibles únicamente en Notas privadas.</p><div class="admin-layout"><nav class="admin-nav" aria-label="Administración">${Object.entries(tableNames).map(([k,v]) => `<button class="${tab === k ? 'active' : ''}" data-tab="${k}" ${tab === k ? 'aria-current="page"' : ''}>${v}</button>`).join('')}</nav><div class="admin-content"><div class="list-toolbar"><h2>${tableNames[tab]}</h2><button class="button secondary small" id="export-csv">Exportar CSV</button></div>${!readOnly && (tab !== 'stages' && tab !== 'campaign' || row) ? `<section class="editor"><h3>${row ? 'Editar registro' : 'Nuevo registro'}</h3>${tab === 'thanks' ? '<p>Para personas cuyos datos aún no están completos. No suma dinero a los totales.</p>' : ''}${tab === 'documents' ? '<p>Subí primero una versión sin datos sensibles. El archivo queda privado hasta que lo revisés y publiques.</p>' : ''}<form id="editor-form">${definitions[tab].map(f => fieldHTML(f,row)).join('')}<label class="form-field">${tab === 'notes' ? 'Motivo privado del cambio' : 'Motivo público del registro o cambio'}<input name="change_reason" minlength="3" required placeholder="Ej.: Aporte confirmado para la operación" maxlength="500"></label><p id="save-error" class="form-error" role="alert"></p><div class="form-actions"><button class="button" id="save-button">${row ? 'Guardar cambios' : 'Guardar registro'}</button>${row ? '<button class="button secondary" type="button" id="cancel-edit">Cancelar edición</button>' : ''}</div></form></section>` : ''}<div class="admin-records">${rows.length ? rows.map(r => `<article class="admin-record"><div><strong>${esc(r.public_name || r.title || r.name || r.concept || r.reference || (tab === 'transfers' ? `${stageName(r.from_stage)} a ${stageName(r.to_stage)}` : r.table_name || r.id))}</strong><span>${r.amount_minor ? money(r.amount_minor) + ' · ' : ''}${r.paid_on ? date(r.paid_on) : r.occurred_at ? datetime(r.occurred_at) : ''}${r.status === 'void' ? ' · ANULADO' : ''}${r.published === false ? ' · Privado' : ''}</span>${readOnly ? `<details><summary>Consultar cambio</summary><pre>${esc(JSON.stringify(r,null,2))}</pre></details>` : ''}</div>${!readOnly ? `<div class="record-actions">${!r.delete_pending ? `<button class="text-link" data-edit="${esc(r.id)}">Editar</button>` : '<span>Eliminación pendiente</span>'}${'status' in r && r.status === 'active' ? `<button class="text-link danger" data-void="${esc(r.id)}">Anular</button>` : ''}${tab === 'documents' ? `${!r.delete_pending ? `<button class="text-link" data-preview="${esc(r.path)}">Revisar archivo</button>` : ''}<button class="text-link danger" data-delete-document="${esc(r.id)}">${r.delete_pending ? 'Reintentar eliminación' : 'Eliminar'}</button>` : ''}</div>` : ''}</article>`).join('') : empty('Sin registros todavía')}</div></div></div></main><dialog id="delete-document-dialog" aria-labelledby="delete-document-title"><button type="button" class="dialog-close" data-close-delete aria-label="Cerrar">×</button><h2 id="delete-document-title">Eliminar documento</h2><p>Vas a eliminar <strong id="delete-document-name"></strong> y su archivo. Esta acción no se puede deshacer.</p><p>Se quitará de la página y de sus adjuntos. Los gastos y sus montos se conservan, junto con el historial de la eliminación.</p><form id="delete-document-form"><label class="form-field">Motivo de eliminación<input name="reason" minlength="3" maxlength="500" required></label><p id="delete-document-error" class="form-error" role="alert"></p><div class="form-actions"><button type="submit" class="button danger-button">Eliminar definitivamente</button><button type="button" class="button secondary" data-close-delete>Cancelar</button></div></form></dialog><dialog id="void-dialog" aria-labelledby="void-title"><button class="dialog-close" data-close aria-label="Cerrar">×</button><h2 id="void-title">Anular movimiento</h2><p>El movimiento se conserva en el historial y deja de sumar a los totales.</p><form id="void-form"><label class="form-field">Motivo público<input name="reason" required minlength="3" maxlength="500"></label><p id="void-error" class="form-error" role="alert"></p><button class="button danger-button">Confirmar anulación</button></form></dialog>`;
 bindAdmin(row);
}
async function previewPath(path) {
 const popup = window.open('about:blank', '_blank');
 if (popup) { popup.opener = null; popup.document.body.textContent = 'Preparando archivo…'; }
 try { const url = await fileUrl(path); if (popup) popup.location.replace(url); else toast('Permití abrir otra pestaña para revisar el archivo.'); }
 catch(e) { popup?.close(); toast(e.message); }
}
function bindAdmin(row) {
 if (tab === 'contributions') {
  const name = document.querySelector('#field-public_name');
  const consent = document.querySelector('#field-consent');
  const validateConsent = () => {
   const message = consentMessage(name.value, consent.checked);
   consent.setCustomValidity(message);
   document.querySelector('#consent-hint').textContent = message || (contributionName(name.value) === 'Anónimo' ? 'El aporte se mostrará como Anónimo. No necesitás autorización para publicar un nombre.' : 'Tenés marcada la autorización para publicar este nombre.');
  };
  name.addEventListener('input', validateConsent);
  consent.addEventListener('change', validateConsent);
  document.querySelector('#use-anonymous').onclick = () => {
   name.value = 'Anónimo'; consent.checked = false; validateConsent(); document.querySelector('#save-error').textContent = ''; name.focus();
  };
  validateConsent();
 }
 document.querySelector('#logout').onclick = async () => { await db.auth.signOut(); adminState = null; editing = null; renderLogin(); };
 document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; editing = null; renderAdmin(); });
 document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { editing = b.dataset.edit; renderAdmin(); document.querySelector('.editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
 document.querySelector('#cancel-edit')?.addEventListener('click', () => { editing = null; renderAdmin(); });
 document.querySelector('#export-csv').onclick = () => { const blob = new Blob([csv(rowsFor(tab))], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); const url = URL.createObjectURL(blob); a.href = url; a.download = `eros-${tab}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000); };
 document.querySelectorAll('[data-preview]').forEach(b => b.onclick = () => previewPath(b.dataset.preview));
 document.querySelectorAll('[data-delete-document]').forEach(button => button.onclick = () => {
  const doc = adminState.documents.find(d => d.id === button.dataset.deleteDocument);
  const dialog = document.querySelector('#delete-document-dialog');
  document.querySelector('#delete-document-name').textContent = doc.title;
  const form = document.querySelector('#delete-document-form'); form.reset();
  form.elements.reason.value = `Documento eliminado: ${doc.title}`.slice(0,500);
  document.querySelector('#delete-document-error').textContent = '';
  form.onsubmit = async event => {
   event.preventDefault(); const submit = form.querySelector('button[type=submit]'); submit.disabled = true; submit.textContent = 'Eliminando…';
   try {
    await deleteDocument(doc.id,new FormData(form).get('reason'));
    adminState = await adminData(); editing = null; dialog.close(); renderAdmin(); toast('Documento y archivo eliminados. Se conservó el historial.');
   } catch(error) {
    document.querySelector('#delete-document-error').textContent = error.message;
    // Actualizar al cerrar para mostrar el botón de reintento si ya fue retirado.
    try { adminState = await adminData(); } catch { /* conservar error original */ }
    submit.disabled = false; submit.textContent = 'Reintentar eliminación';
   }
  };
  dialog.showModal();
 });
 document.querySelectorAll('[data-close-delete]').forEach(b => b.onclick = () => { document.querySelector('#delete-document-dialog').close(); renderAdmin(); });
 document.querySelector('#preview-existing')?.addEventListener('click', () => previewPath(row.path));
 let localPreviews = [], batchCache = new Map(), selectedDocuments = [];
 const fileInput = document.querySelector('input[type=file]');
 const renderSelection = () => {
  localPreviews.forEach(url => URL.revokeObjectURL(url)); localPreviews = [];
  fileInput.setCustomValidity(selectedDocuments.length ? '' : 'Agregá al menos un archivo.');
  const container = document.querySelector('#file-preview');
  if (!selectedDocuments.length) { container.innerHTML = ''; return; }
  container.innerHTML = `<p role="status">${selectedDocuments.length} archivo${selectedDocuments.length === 1 ? '' : 's'} agregado${selectedDocuments.length === 1 ? '' : 's'}. Podés agregar más antes de guardar.</p>` + selectedDocuments.map((file,index) => {
   const url = URL.createObjectURL(file); localPreviews.push(url);
   return `<div class="batch-file"><strong>${index+1}. ${esc(file.name)}</strong>${file.type.startsWith('image/') ? `<img src="${esc(url)}" alt="Vista previa de ${esc(file.name)}">` : ''}<a class="text-link" href="${esc(url)}" target="_blank" rel="noopener">Revisar archivo</a><button type="button" class="text-link danger" data-remove-selection="${index}" aria-label="Quitar ${esc(file.name)} de la selección">Quitar de la selección</button></div>`;
  }).join('');
  container.querySelectorAll('[data-remove-selection]').forEach(b => b.onclick = () => { selectedDocuments.splice(Number(b.dataset.removeSelection),1); renderSelection(); });
 };
 if (fileInput) {
  fileInput.setCustomValidity('Agregá al menos un archivo.');
  fileInput.addEventListener('change', event => {
   const additions = [...event.target.files]; if (!additions.length) return;
   try { selectedDocuments = appendDocuments(selectedDocuments, additions); document.querySelector('#save-error').textContent = ''; renderSelection(); }
   catch(error) { document.querySelector('#save-error').textContent = error.message; }
   // Cada selección suma archivos a la lista; nunca reemplaza los que ya agregaste.
   event.target.value = '';
  });
  document.querySelector('#add-more-files').onclick = () => fileInput.click();
 }
 document.querySelector('#editor-form')?.addEventListener('submit', async e => {
  e.preventDefault(); const button = document.querySelector('#save-button'); const originalLabel = button.textContent; button.disabled = true; const errorEl = document.querySelector('#save-error'); errorEl.textContent = '';
  const activeTab = tab, recordId = editing;
  const navigation = [...document.querySelectorAll('[data-tab],#logout,#cancel-edit')]; navigation.forEach(b => b.disabled = true);
  let controls = [];
  try {
   const form = new FormData(e.target); const data = {};
   controls = [...e.target.querySelectorAll('input,select,textarea,button'), ...document.querySelectorAll('.record-actions button')]; controls.forEach(control => control.disabled = true);
   for (const field of definitions[tab]) {
    const value = form.get(field.name);
    if (field.type === 'file') { /* Los archivos nuevos se procesan juntos después de validar los datos. */ }
    else if (field.type === 'checkbox') data[field.name] = value === 'on';
    else if (field.type === 'money') data[field.name] = value ? toMinor(value) : null;
    else data[field.name] = value === '' && ['date','photo','thanks','document'].includes(field.type) ? null : value;
   }
   if (tab === 'contributions') {
    data.public_name = contributionName(data.public_name);
    const message = consentMessage(data.public_name, data.consent);
    if (message) throw new Error(message);
   }
   data.change_reason = form.get('change_reason');
   let saved = 1;
   if (activeTab === 'documents' && !recordId) {
    saved = await saveDocumentBatch([...selectedDocuments],data,{ upload,save,cache:batchCache,progress:(index,total) => { button.textContent = `Guardando ${index} de ${total}…`; } });
   } else await save(activeTab,recordId,data);
   localPreviews.forEach(url => URL.revokeObjectURL(url)); adminState = await adminData(); editing = null; renderAdmin(); toast(saved > 1 ? `${saved} documentos guardados correctamente.` : 'Registro guardado. La página pública mostrará el cambio al actualizar.');
  } catch(error) { errorEl.textContent = error.message; }
  finally { controls.forEach(control => control.disabled = false); button.disabled = false; button.textContent = originalLabel; navigation.forEach(b => b.disabled = false); }
 });
 document.querySelectorAll('[data-void]').forEach(b => b.onclick = () => {
  const dialog = document.querySelector('#void-dialog'); const form = document.querySelector('#void-form'); form.reset(); document.querySelector('#void-error').textContent = '';
  form.onsubmit = async e => { e.preventDefault(); const button = form.querySelector('button'); button.disabled = true;
   try { await save(tab,b.dataset.void,{ status: 'void', change_reason: new FormData(form).get('reason') }); dialog.close(); adminState = await adminData(); renderAdmin(); toast('Movimiento anulado y conservado en el historial.'); }
   catch(error) { document.querySelector('#void-error').textContent = error.message; } finally { button.disabled = false; }
  }; dialog.showModal();
 });
 document.querySelector('[data-close]').onclick = () => document.querySelector('#void-dialog').close();
}
function route() { if (location.hash.startsWith('#admin')) loadAdmin(); else if (!document.querySelector('#inicio')) { renderPublic(); refresh(); } }
window.addEventListener('hashchange',route);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !document.querySelector('dialog[open]')) refresh(); });
// No actualizar mientras el visitante está completando una interacción.
setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]') && !app.contains(document.activeElement)) refresh(); },60000);
if (location.hash.startsWith('#admin')) loadAdmin(); else { renderPublic(); refresh(); }
