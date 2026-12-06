import test from 'node:test';
import assert from 'node:assert/strict';
import { paymentContent } from '../src/payment-dialog.js';
test('No confunde carga o fallo de red con SINPE sin publicar',()=>{
 assert.match(paymentContent('loading'),/Cargando/);assert.doesNotMatch(paymentContent('loading'),/no están publicados/);
 assert.match(paymentContent('error'),/Volver a intentar/);assert.doesNotMatch(paymentContent('error'),/no están publicados/);
 assert.match(paymentContent('ready',{}),/no están publicados/);
});
test('Muestra SINPE y titular después de una consulta válida, escapando los datos',()=>{
 const html=paymentContent('ready',{sinpe:'12345678',holder:'Persona <prueba>',instructions:'Referencia: Eros'});
 assert.match(html,/12345678/);assert.match(html,/Persona &lt;prueba&gt;/);assert.match(html,/Referencia: Eros/);assert.doesNotMatch(html,/no están publicados/);
});
