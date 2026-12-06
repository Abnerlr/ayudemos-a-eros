export const currency = value => new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(value));
export const date = value => value ? new Intl.DateTimeFormat('es-CR', { timeZone: 'America/Costa_Rica', dateStyle: 'medium' }).format(new Date(value.length === 10 ? `${value}T12:00:00-06:00` : value)) : 'Fecha no registrada';
export const datetime = value => value ? new Intl.DateTimeFormat('es-CR', { timeZone: 'America/Costa_Rica', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Sin movimientos registrados';
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Importes de la base en céntimos enteros: sin aritmética decimal de dinero.
export function toMinor(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(String(value))) throw new Error('Ingresá un monto válido con hasta dos decimales.');
  const [whole, decimal = ''] = String(value).split('.');
  const amount = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 100000000000) throw new Error('El monto está fuera del rango permitido.');
  return amount;
}
export const money = minor => currency(Number(minor) / 100);
export function contributionName(value) {
  const name = String(value ?? '').trim();
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === 'anonimo' ? 'Anónimo' : name;
}
export function consentMessage(name, consent) {
  return contributionName(name) && contributionName(name) !== 'Anónimo' && !consent
    ? 'Para publicar este nombre, marcá que tenés autorización. Si no la tenés, elegí “Registrar como Anónimo”.' : '';
}
export function friendlyError(error) {
  const message = String(error?.message ?? error);
  return message.includes('"eros_contributions_check"')
    ? 'Para publicar el nombre de quien aportó, necesitás su autorización. Marcá la casilla correspondiente o registrá el aporte como “Anónimo”.'
    : message;
}
export const percentText = value => value > 0 && value < 0.1 ? '< 0,1' : new Intl.NumberFormat('es-CR', { maximumFractionDigits: 1 }).format(Math.floor(value * 10) / 10);
export function finances(stages, contributions = [], expenses = [], transfers = []) {
  const active = rows => rows.filter(r => r.status === 'active');
  const sum = (rows, field = 'amount_minor') => rows.reduce((total, row) => total + Number(row[field]), 0);
  const c = active(contributions), e = active(expenses), t = active(transfers);
  const byStage = stages.map(stage => {
    const received = sum(c.filter(r => r.stage_id === stage.id));
    const spent = sum(e.filter(r => r.stage_id === stage.id));
    const incoming = sum(t.filter(r => r.to_stage === stage.id));
    const outgoing = sum(t.filter(r => r.from_stage === stage.id));
    const funded = received + incoming - outgoing;
    const goal = stage.goal_minor == null ? null : Number(stage.goal_minor);
    return { ...stage, received, incoming, outgoing, spent, funded, balance: funded - spent, remaining: goal == null ? null : Math.max(goal - funded, 0), surplus: goal == null ? 0 : Math.max(funded - goal, 0), percent: goal ? Math.min(100, Math.max(0, funded / goal * 100)) : 0 };
  });
  return { stages: byStage, received: sum(c), spent: sum(e), balance: sum(c) - sum(e) };
}
export function csv(rows) {
  if (!rows.length) return '\ufeffSin registros\r\n';
  const keys = [...new Set(rows.flatMap(Object.keys))];
  const cell = value => '"' + String(value ?? '').replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"';
  return '\ufeff' + [keys.map(cell).join(','), ...rows.map(row => keys.map(k => cell(row[k])).join(','))].join('\r\n');
}
