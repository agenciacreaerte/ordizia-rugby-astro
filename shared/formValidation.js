// Shared browser/server validation. Never trust a browser-supplied price or recipient.
export class FormValidationError extends Error {
  constructor(field) { super(field); this.field = field; }
}
const text = (value, field, max, multiline = false) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max ||
    (multiline ? /[\u0000-\u0008\u000b-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(value)) throw new FormValidationError(field);
  return value.trim();
};
export const validIban = value => {
  const iban = String(value).replace(/\s/g, '').toUpperCase();
  // Spanish direct-debit accounts, including the ISO 13616 checksum.
  if (!/^ES\d{22}$/.test(iban)) return false;
  const digits = `${iban.slice(4)}1428${iban.slice(2,4)}`;
  let remainder = 0;
  for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1;
};
export const validIdentity = value => {
  const dni = String(value).replace(/[\s-]/g, '').toUpperCase();
  if (!/^(?:\d{8}|[XYZ]\d{7})[A-Z]$/.test(dni)) return false;
  const number = dni.replace(/^[XYZ]/, letter => String('XYZ'.indexOf(letter)));
  return 'TRWAGMYFPDXBNJZSQVHLCKE'[Number(number.slice(0,8)) % 23] === dni.at(-1);
};
export function validateForm(payload) {
  if (!payload || typeof payload !== 'object' || !['contact','membership'].includes(payload.kind)) throw new FormValidationError('kind');
  if (payload.consent !== true) throw new FormValidationError('consent');
  const name = text(payload.name, 'name', 100);
  const email = text(payload.email, 'email', 254);
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) throw new FormValidationError('email');
  const base = { kind: payload.kind, name, email, consent: true };
  if (payload.kind === 'contact') return { ...base, subject: text(payload.subject, 'subject', 200), message: text(payload.message, 'message', 3000, true) };
  const surname = text(payload.surname, 'surname', 120);
  const dni = text(payload.dni, 'dni', 20).replace(/[\s-]/g, '').toUpperCase();
  if (!validIdentity(dni)) throw new FormValidationError('dni');
  const birthDate = text(payload.birthDate, 'birthDate', 10);
  const date = new Date(`${birthDate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== birthDate ||
    birthDate < '1900-01-01' || birthDate > new Date().toISOString().slice(0,10)) throw new FormValidationError('birthDate');
  const phone = text(payload.phone, 'phone', 30);
  if (!/^[+\d() .-]+$/.test(phone) || phone.replace(/\D/g, '').length < 9 || phone.replace(/\D/g, '').length > 15) throw new FormValidationError('phone');
  if (!['friend','general','youth'].includes(payload.type)) throw new FormValidationError('type');
  if (!['direct','transfer'].includes(payload.paymentMethod)) throw new FormValidationError('paymentMethod');
  const iban = payload.paymentMethod === 'direct' ? text(payload.iban, 'iban', 34).replace(/\s/g, '').toUpperCase() : '';
  if (payload.paymentMethod === 'direct' && !validIban(iban)) throw new FormValidationError('iban');
  return { ...base, surname, dni, birthDate, phone, type: payload.type, paymentMethod: payload.paymentMethod, iban };
}
