// Instagram (AdminPanel.tsx 472, JSX 1008–1037). El HTML pegado nunca se ejecuta: solo se extrae el enlace.
import { useEffect, useState } from 'react';
import { api } from '../adminApi';
import { instagramPostUrl } from '../../../shared/safeUrls';
import { Trash2 } from '../icons';
import { useTask } from '../useTask';

type Post = { id: number; html: string };

export function Instagram() {
  const { busy, error, setError, setDirty, run } = useTask();
  const [posts, setPosts] = useState<Post[]>([]);
  const [code, setCode] = useState('');
  const load = () => run(async () => setPosts(await api.list<Post>('instagram_posts', 'order=created_at.desc')));
  useEffect(() => { void load(); }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim()) return;
    if (!instagramPostUrl(code)) { setError('Pega un código embed o enlace de una publicación de Instagram válida.'); return; }
    if (await run(() => api.insert('instagram_posts', { html: code }))) { setCode(''); setDirty(false); await load(); }
  };
  const remove = async (id: number) => {
    if (busy || !confirm('¿Eliminar esta publicación?')) return;
    if (await run(() => api.remove('instagram_posts', 'id', id))) await load();
  };

  return (
    <section>
      <h2>Instagram</h2>
      {error && <p role="alert" className="error">{error}</p>}
      <form className="card" onSubmit={save}><fieldset disabled={busy}>
        <label>Añadir publicación (código embed o enlace)<textarea rows={4} placeholder="<blockquote ...> o https://www.instagram.com/p/..." value={code} onChange={e => { setCode(e.target.value); setDirty(Boolean(e.target.value.trim())); }} /></label>
        <button type="submit" className="button" disabled={!code.trim()}>Añadir al feed</button>
      </fieldset></form>
      <div className="posts">{posts.map(post => {
        const url = instagramPostUrl(post.html);
        return <article key={post.id} className="card">
          <button type="button" className="icon danger" aria-label={`Eliminar publicación ${post.id}`} onClick={() => remove(post.id)}><Trash2 /></button>
          {url ? <>
            <iframe src={url + 'embed/'} title={`Publicación de Instagram ${post.id}`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups" />
            <a href={url} target="_blank" rel="noopener noreferrer">Ver en Instagram</a>
          </> : <p className="muted">Esta publicación no tiene un enlace válido de Instagram.</p>}
        </article>;
      })}</div>
      {!busy && posts.length === 0 && <p className="muted">No hay publicaciones en el feed.</p>}
    </section>
  );
}
