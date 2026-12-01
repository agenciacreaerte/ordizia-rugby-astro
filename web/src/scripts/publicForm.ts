// Envío de los formularios públicos: lógica de Ordizia_Rugby/hooks/usePublicForm.ts y services/publicFormService.ts sin React.
// requestId estable mientras no cambien los datos (reintentos idempotentes), bloqueo de doble clic y datos conservados si falla.
import { validateForm } from '../../../shared/formValidation.js';
import { formErrorMessage } from '../../../shared/formMessages';
import type { Language } from '../../../shared/localizedText';

// Origen del Worker ordizia-api, fijado en el build (PUBLIC_API_ORIGIN). En local, el wrangler dev de npm run dev:api.
const API_ORIGIN = (import.meta.env.PUBLIC_API_ORIGIN || 'http://127.0.0.1:8787').replace(/\/+$/, '');

class PublicFormError extends Error {
  constructor(readonly code: string, readonly field?: string) { super(code); }
}

async function submitPublicForm(body: Record<string, unknown>): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${API_ORIGIN}/api/forms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit', signal: AbortSignal.timeout(55000) });
  } catch { throw new PublicFormError('unavailable'); }
  const data = await response.json().catch(() => ({})) as { received?: boolean; code?: string; field?: string };
  if (!response.ok || data.received !== true) {
    throw new PublicFormError(['invalid', 'pending', 'rate_limited'].includes(data.code || '') ? data.code! : 'unavailable', typeof data.field === 'string' ? data.field : undefined);
  }
}

export function setupPublicForm(form: HTMLFormElement, kind: 'contact' | 'membership') {
  const lang = (form.dataset.lang || 'es') as Language;
  const error = form.querySelector<HTMLElement>('[data-form-error]')!;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const label = button.querySelector<HTMLElement>('[data-label]');
  const success = form.parentElement?.querySelector<HTMLElement>('[data-form-success]');
  let locked = false;
  let attempt: { content: string; id: string } | null = null;

  const setSending = (sending: boolean, controls: (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement)[]) => {
    form.setAttribute('aria-busy', String(sending));
    for (const control of controls) control.disabled = sending;
    if (label) label.textContent = sending ? button.dataset.sending! : button.dataset.idle!;
  };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (locked) return;
    locked = true;
    error.hidden = true;
    // Solo se bloquean los controles activos: el IBAN deshabilitado por «transferencia» sigue así al terminar.
    const controls = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement>('input, select, textarea, button')].filter(control => !control.disabled);
    try {
      const fields = new FormData(form);
      const payload = { ...Object.fromEntries(fields), kind, consent: fields.get('consent') === 'on' };
      validateForm(payload);
      const content = JSON.stringify(payload);
      if (!attempt || attempt.content !== content) attempt = { content, id: crypto.randomUUID() };
      setSending(true, controls);
      await submitPublicForm({ ...payload, requestId: attempt.id });
      attempt = null;
      form.reset();
      form.hidden = true;
      if (success) {
        for (const note of success.querySelectorAll<HTMLElement>('[data-success-payment]')) note.hidden = note.dataset.successPayment !== payload.paymentMethod;
        success.hidden = false; success.focus();
      }
    } catch (failure) {
      error.textContent = formErrorMessage(failure, lang);
      error.hidden = false;
      const field = (failure as { field?: string }).field;
      if (field) form.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
    } finally {
      setSending(false, controls);
      locked = false;
    }
  });
}
