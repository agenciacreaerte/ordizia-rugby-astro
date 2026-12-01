// Instagram (AdminPanel.tsx 472, JSX 1008–1037). El HTML pegado nunca se ejecuta: solo se extrae el enlace.
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CameraIcon, ExternalLinkIcon, Loader2Icon, PlusIcon, Trash2Icon } from 'lucide-react';
import { api } from '../adminApi';
import { instagramPostUrl } from '../../../shared/safeUrls';
import { confirmAction } from '../components/confirm';
import { EmptyState, ErrorNotice, PageHeader } from '../components/common';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Field, Textarea } from '../components/ui/input';
import { useTask } from '../useTask';

type Post = { id: number; html: string };

export function Instagram() {
  const { busy, error, setError, setDirty, run } = useTask();
  const [posts, setPosts] = useState<Post[]>();
  const [code, setCode] = useState('');
  const load = () => run(async () => setPosts(await api.list<Post>('instagram_posts', 'order=created_at.desc')));
  useEffect(() => { void load(); }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim()) return;
    if (!instagramPostUrl(code)) { setError('Pega el código para insertar o el enlace de una publicación de Instagram.'); return; }
    if (await run(() => api.insert('instagram_posts', { html: code }))) { setCode(''); setDirty(false); toast.success('Publicación añadida'); await load(); }
  };
  const remove = async (id: number) => {
    if (busy || !await confirmAction({ title: '¿Quitar esta publicación del feed?', description: 'Dejará de verse en la web al publicar. La publicación sigue en Instagram.', action: 'Quitar', destructive: true })) return;
    if (await run(() => api.remove('instagram_posts', 'id', id))) { toast.success('Publicación quitada'); await load(); }
  };

  return (
    <>
      <PageHeader title="Instagram" description="Publicaciones de Instagram que se muestran en la portada (las 3 más recientes)." />
      <ErrorNotice>{error}</ErrorNotice>
      <Card className="mb-6">
        <CardHeader><CardTitle>Añadir publicación</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={save} className="grid gap-3">
            <Field label="Código para insertar o enlace" hint="En Instagram: «…» › Insertar › Copiar código. También vale el enlace de la publicación.">
              <Textarea rows={3} placeholder="<blockquote …> o https://www.instagram.com/p/…" value={code} disabled={busy} onChange={e => { setCode(e.target.value); setDirty(Boolean(e.target.value.trim())); }} />
            </Field>
            <div><Button type="submit" disabled={busy || !code.trim()}>{busy ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}Añadir al feed</Button></div>
          </form>
        </CardContent>
      </Card>
      {!posts && !error && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {posts && !posts.length && <EmptyState icon={CameraIcon} title="Aún no hay publicaciones en el feed">Pega arriba el enlace de una publicación.</EmptyState>}
      {posts && posts.length > 0 && <p className="mb-3 text-sm text-muted-foreground">{posts.length} publicaciones</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{posts?.map(post => {
        const url = instagramPostUrl(post.html);
        return <Card key={post.id} className="overflow-hidden">
          {url ? <iframe src={url + 'embed/'} title={`Publicación de Instagram ${post.id}`} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups" className="h-[420px] w-full border-0 bg-white" />
            : <p className="p-5 text-sm text-muted-foreground">Esta publicación no tiene un enlace válido de Instagram.</p>}
          <div className="flex items-center justify-between border-t p-2">
            {url ? <Button variant="link" size="sm" asChild><a href={url} target="_blank" rel="noopener noreferrer">Ver en Instagram<ExternalLinkIcon /></a></Button> : <span />}
            <Button variant="ghost" size="sm" className="text-red-700 hover:text-red-700 dark:text-red-400" aria-label={`Quitar publicación ${post.id}`} onClick={() => remove(post.id)}><Trash2Icon />Quitar</Button>
          </div>
        </Card>;
      })}</div>
    </>
  );
}
