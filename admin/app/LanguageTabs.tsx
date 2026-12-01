import type { Lang } from './adminApi';

const LABELS: Record<Lang, string> = { es: 'Español', eu: 'Euskara', en: 'English' };

/** Idioma de edición (antes editLanguage en AdminPanel.tsx). */
export function LanguageTabs({ value, onChange, disabled }: { value: Lang; onChange: (lang: Lang) => void; disabled?: boolean }) {
  return (
    <div className="tabs" role="tablist" aria-label="Idioma de edición">
      {(Object.keys(LABELS) as Lang[]).map(lang => (
        <button key={lang} type="button" role="tab" aria-selected={value === lang} disabled={disabled} className={value === lang ? 'active' : ''} onClick={() => onChange(lang)}>
          {LABELS[lang]}
        </button>
      ))}
    </div>
  );
}
