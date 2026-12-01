// Validación visual de los formularios públicos (usePublicForm.ts sin el envío). El POST a /api/forms se conecta en L6.
import { validateForm } from '../../../shared/formValidation.js';
import { formErrorMessage } from '../../../shared/formMessages';
import type { Language } from '../../../shared/localizedText';

export function setupPublicForm(form: HTMLFormElement, kind: 'contact' | 'membership') {
  const lang = (form.dataset.lang || 'es') as Language;
  const error = form.querySelector<HTMLElement>('[data-form-error]')!;
  const pending = form.querySelector<HTMLElement>('[data-form-pending]')!;
  form.addEventListener('submit', event => {
    event.preventDefault();
    error.hidden = true;
    pending.hidden = true;
    const fields = new FormData(form);
    try {
      validateForm({ ...Object.fromEntries(fields), kind, consent: fields.get('consent') === 'on' });
      pending.hidden = false;
    } catch (failure) {
      error.textContent = formErrorMessage(failure, lang);
      error.hidden = false;
      const field = (failure as { field?: string }).field;
      form.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
    }
  });
}
