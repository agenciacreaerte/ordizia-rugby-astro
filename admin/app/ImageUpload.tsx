// Sustituye a las 6 subidas duplicadas de AdminPanel.tsx. Límites en el Worker: 10 MB imágenes, 50 MB vídeo.
import { useState } from 'react';
import { api, errorText, type Bucket } from './adminApi';
import { Loader2 } from './icons';

const IMAGES = 'image/jpeg,image/png,image/webp,image/gif,image/avif';

type Props = {
  label: string;
  value: string;
  onChange: (url: string) => void;
  bucket: Bucket | ((file: File) => Bucket);
  accept?: string;
  onBusy?: (busy: boolean) => void;
  showUrl?: boolean; // campo de texto para pegar una URL a mano
};

export function ImageUpload({ label, value, onChange, bucket, accept = IMAGES, onBusy, showUrl }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true); onBusy?.(true); setError('');
    try { onChange(await api.upload(typeof bucket === 'function' ? bucket(file) : bucket, file)); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); onBusy?.(false); }
  };
  const isVideo = /\.(mp4|webm)$/i.test(value);
  return (
    <div className="upload">
      <label className="button secondary">
        {busy ? <Loader2 className="spin" /> : null} {label}
        <input type="file" className="hidden" accept={accept} disabled={busy} onChange={pick} aria-label={label} />
      </label>
      {showUrl && <input type="text" inputMode="url" aria-label={`URL: ${label}`} placeholder="/media/... o https://..." value={value} onChange={event => onChange(event.target.value)} />}
      {value && !isVideo && <img className="preview" alt={`Vista previa: ${label}`} src={value} />}
      {value && isVideo && <a href={value} target="_blank" rel="noopener noreferrer">{value}</a>}
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );
}
