import { esc } from './core.js';
export function paymentContent(status, campaign) {
 if (status === 'loading') return '<p role="status">Cargando los datos de SINPE Móvil…</p>';
 if (status === 'error') return '<p role="alert">No pudimos cargar los datos de SINPE Móvil. Revisá tu conexión e intentá de nuevo.</p><button class="button secondary" id="retry-sinpe">Volver a intentar</button>';
 if (!campaign?.sinpe?.trim() || !campaign?.holder?.trim()) return '<p>Los datos para recibir aportes todavía no están publicados. Mientras tanto, podés ayudar compartiendo su historia.</p>';
 return `<p>Por SINPE Móvil</p><strong class="sinpe-number">${esc(campaign.sinpe)}</strong><p>A nombre de <strong>${esc(campaign.holder)}</strong></p><button class="button" id="copy-sinpe">Copiar datos</button>${campaign.instructions ? `<p>${esc(campaign.instructions)}</p>` : ''}${campaign.contact ? `<p>Consultas: ${esc(campaign.contact)}</p>` : ''}<p class="fine-print">El aporte se realiza fuera de esta página. Una vez verificado, se registra manualmente. Podés solicitar aparecer como “Anónimo”.</p>`;
}
