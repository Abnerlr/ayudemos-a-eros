import test from 'node:test';
import assert from 'node:assert/strict';
import { finances, toMinor, csv, date, esc, contributionName, consentMessage, friendlyError } from '../src/core.js';
const stages = [{ id: 'first' }, { id: 'surgery', goal_minor: 31500000 }, { id: 'recovery' }];
const c = (stage_id, amount_minor, status = 'active') => ({ stage_id, amount_minor, status });
test('Un nombre público sin autorización se explica antes de enviar; anónimo no exige permiso', () => {
 assert.match(consentMessage('Eduardo Rivera', false), /autorización/);
 assert.equal(consentMessage('Eduardo Rivera', true), '');
 for (const name of ['Anónimo', 'anonimo', '  ANÓNIMO  ']) {
  assert.equal(contributionName(name),'Anónimo'); assert.equal(consentMessage(name,false),'');
 }
 assert.equal(contributionName(' Eduardo Rivera '),'Eduardo Rivera');
 assert.match(friendlyError({message:'new row violates check constraint "eros_contributions_check"'}),/autorización/);
 assert.equal(friendlyError({message:'Saldo insuficiente'}),'Saldo insuficiente');
});
test('Cero aportes: meta pendiente completa', () => {
 const f = finances(stages); assert.equal(f.received,0); assert.equal(f.stages[1].remaining,31500000);
});
test('Atenciones previas no cuentan para operar; un traslado no duplica ingresos', () => {
 const f = finances(stages,[c('first',1000000),c('surgery',2000000)],[c('first',700000)],[{from_stage:'first',to_stage:'surgery',amount_minor:300000,status:'active'}]);
 assert.equal(f.received,3000000); assert.equal(f.spent,700000); assert.equal(f.balance,2300000);
 assert.equal(f.stages[0].balance,0); assert.equal(f.stages[1].funded,2300000); assert.equal(f.stages[1].remaining,29200000);
});
test('Pagar la operación conserva el progreso y baja el disponible', () => {
 const f = finances(stages,[c('surgery',31500000)],[c('surgery',31500000)]);
 assert.equal(f.stages[1].percent,100); assert.equal(f.stages[1].remaining,0); assert.equal(f.stages[1].balance,0);
});
test('Gastos superiores a los aportes muestran déficit sin aumentar la recaudación',()=>{
 const f=finances(stages,[c('surgery',1000000)],[c('surgery',1500000),c('first',250000)]);
 assert.equal(f.balance,-750000);assert.equal(f.stages[1].balance,-500000);
 assert.equal(f.stages[0].balance,-250000);assert.equal(f.received,1000000);assert.equal(f.stages[1].remaining,30500000);
});
test('Anulaciones excluidas y excedente separado', () => {
 const f = finances(stages,[c('surgery',32000000),c('surgery',10000000,'void')]);
 assert.equal(f.received,32000000); assert.equal(f.stages[1].percent,100); assert.equal(f.stages[1].surplus,500000);
});
test('Importes exactos, entradas inválidas, fechas locales, escape y CSV seguro', () => {
 assert.equal(toMinor('315000'),31500000); assert.equal(toMinor('0.29'),29); assert.equal(toMinor('1.1'),110);
 for (const input of ['0','-5','1.001','1e3','NaN','1000000001']) assert.throws(() => toMinor(input));
 assert.match(date('2026-12-06'),/6/); assert.equal(esc('<img onerror="x">'),'&lt;img onerror=&quot;x&quot;&gt;');
 assert.match(csv([{nombre:'=SUM(A1)',monto:1}]),/'=SUM/);
});
