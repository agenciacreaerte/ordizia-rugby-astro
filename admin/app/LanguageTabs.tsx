import { CheckIcon } from 'lucide-react';
import type { Lang } from './adminApi';
import { cn } from './lib/utils';

export const LANG_LABELS: Record<Lang, string> = { es: 'Español', eu: 'Euskera', en: 'Inglés' };
export const LANGS = Object.keys(LANG_LABELS) as Lang[];

/** Idioma de edición (antes editLanguage en AdminPanel.tsx); con «filled» marca los idiomas que ya tienen texto. */
export function LanguageTabs({ value, onChange, disabled, filled }: { value: Lang; onChange: (lang: Lang) => void; disabled?: boolean; filled?: Partial<Record<Lang, boolean>> }) {
  return (
    <div className="inline-flex h-9 items-center gap-1 rounded-lg bg-muted p-1 text-muted-foreground" role="tablist" aria-label="Idioma de edición">
      {LANGS.map(lang => (
        <button key={lang} type="button" role="tab" aria-selected={value === lang} disabled={disabled} onClick={() => onChange(lang)}
          className={cn('inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors disabled:opacity-50', value === lang && 'bg-card text-foreground shadow-sm')}>
          {LANG_LABELS[lang]}
          {filled && (filled[lang]
            ? <CheckIcon className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-label="con texto" />
            : <span className="size-1.5 rounded-full bg-amber-500" aria-label="sin texto" />)}
        </button>
      ))}
    </div>
  );
}
