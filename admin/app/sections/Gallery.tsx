// Galería: fotos y categorías (AdminPanel.tsx 418–470, JSX 936–1007). Tablas con búsqueda; alta y edición en un diálogo.
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { FolderIcon, LayoutGridIcon, Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { api } from '../adminApi';
import { ImageUpload } from '../ImageUpload';
import { confirmAction } from '../components/confirm';
import { EmptyState, ErrorNotice, fold, PageHeader, SearchBox } from '../components/common';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Field, Input, NativeSelect, Textarea } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { canReplace, useTask } from '../useTask';

type Category = { id: number; title: string; description: string | null; featured_image: string | null };
type Photo = { id: number; title: string; url: string; category_id: number | null };
const emptyCategory: Category = { id: 0, title: '', description: '', featured_image: '' };
const emptyPhoto: Photo = { id: 0, title: '', url: '', category_id: null };

export function Gallery() {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [tab, setTab] = useState<'photos' | 'categories'>('photos');
  const [categories, setCategories] = useState<Category[]>();
  const [photos, setPhotos] = useState<Photo[]>();
  const [category, setCategory] = useState<Category>();
  const [photo, setPhoto] = useState<Photo>();
  const [query, setQuery] = useState('');
  const load = () => run(async () => {
    const [cats, pics] = await Promise.all([api.list<Category>('gallery_categories', 'order=id.asc'), api.list<Photo>('photos', 'order=created_at.desc')]);
    setCategories(cats); setPhotos(pics);
  });
  useEffect(() => { void load(); }, []);
  const categoryName = (id: number | null) => categories?.find(item => item.id === id)?.title ?? 'Sin categoría';
  const visiblePhotos = useMemo(() => (photos ?? []).filter(item => !query || fold(`${item.title} ${categoryName(item.category_id)}`).includes(fold(query))), [photos, categories, query]);
  const visibleCategories = useMemo(() => (categories ?? []).filter(item => !query || fold(`${item.title} ${item.description ?? ''}`).includes(fold(query))), [categories, query]);

  const close = () => { setCategory(undefined); setPhoto(undefined); setDirty(false); setError(''); };
  const editCategory = (next: Partial<Category>) => { setCategory(previous => previous && ({ ...previous, ...next })); setDirty(true); };
  const editPhoto = (next: Partial<Photo>) => { setPhoto(previous => previous && ({ ...previous, ...next })); setDirty(true); };

  const saveCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!category) return;
    if (!category.title.trim() || !category.featured_image) { setError('La categoría necesita un título y una imagen.'); return; }
    const row = { title: category.title, description: category.description, featured_image: category.featured_image };
    if (await run(() => category.id ? api.update('gallery_categories', 'id', category.id, row) : api.insert('gallery_categories', row))) { toast.success('Categoría guardada'); close(); await load(); }
  };
  const savePhoto = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!photo) return;
    if (!photo.url || !photo.title.trim() || !categories?.some(item => item.id === photo.category_id)) { setError('Selecciona una imagen, un título y una categoría válida.'); return; }
    const row = { title: photo.title, url: photo.url, category_id: photo.category_id };
    if (await run(() => photo.id ? api.update('photos', 'id', photo.id, row) : api.insert('photos', row))) { toast.success('Foto guardada'); close(); await load(); }
  };
  const remove = async (table: string, id: number, title: string, description: string) => {
    if (busy || !await confirmAction({ title, description, action: 'Eliminar', destructive: true })) return;
    if (await run(() => api.remove(table, 'id', id))) { toast.success('Eliminado'); await load(); }
  };
  const newPhoto = () => { setError(''); setPhoto({ ...emptyPhoto }); };
  const newCategory = () => { setError(''); setCategory({ ...emptyCategory }); };
  const thumb = (url: string | null) => url ? <img src={url} alt="" loading="lazy" className="h-10 w-14 max-w-none rounded object-cover" /> : <span className="block h-10 w-14 rounded bg-muted" />;
  const actions = (label: string, onEdit: () => void, onRemove: () => void) => <TableCell className="text-right whitespace-nowrap">
    <Button variant="ghost" size="icon" aria-label={`Editar ${label}`} onClick={onEdit}><PencilIcon /></Button>
    <Button variant="ghost" size="icon" className="text-red-700 hover:text-red-700 dark:text-red-400" aria-label={`Eliminar ${label}`} onClick={onRemove}><Trash2Icon /></Button>
  </TableCell>;

  return (
    <>
      <PageHeader title="Galería" description="Fotos de la página /fotos, organizadas por categorías."
        actions={tab === 'photos'
          ? <Button onClick={newPhoto} disabled={!categories?.length} title={!categories?.length ? 'Crea antes una categoría' : undefined}><PlusIcon />Añadir foto</Button>
          : <Button onClick={newCategory}><PlusIcon />Añadir categoría</Button>} />
      {!photo && !category && <ErrorNotice onRetry={load}>{error}</ErrorNotice>}
      <Tabs value={tab} onValueChange={value => setTab(value as typeof tab)}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <TabsList><TabsTrigger value="photos">Fotos ({photos?.length ?? 0})</TabsTrigger><TabsTrigger value="categories">Categorías ({categories?.length ?? 0})</TabsTrigger></TabsList>
          <SearchBox value={query} onChange={setQuery} label={tab === 'photos' ? 'Buscar foto' : 'Buscar categoría'} />
        </div>
        <TabsContent value="photos">
          {photos && !photos.length ? <EmptyState icon={LayoutGridIcon} title="Aún no hay fotos en la galería" action={categories?.length ? <Button onClick={newPhoto}><PlusIcon />Añadir la primera</Button> : <Button variant="outline" onClick={() => { setTab('categories'); newCategory(); }}><FolderIcon />Crear antes una categoría</Button>} />
            : <Card><Table>
              <TableHeader><TableRow className="hover:bg-transparent"><TableHead className="w-20"><span className="sr-only">Imagen</span></TableHead><TableHead>Título</TableHead><TableHead className="hidden sm:table-cell">Categoría</TableHead><TableHead className="text-right">Acciones</TableHead></TableRow></TableHeader>
              <TableBody>{visiblePhotos.map(item => <TableRow key={item.id}>
                <TableCell>{thumb(item.url)}</TableCell><TableCell className="font-medium">{item.title}</TableCell><TableCell className="hidden sm:table-cell">{categoryName(item.category_id)}</TableCell>
                {actions(`foto ${item.title}`, () => { setError(''); setPhoto(item); }, () => remove('photos', item.id, '¿Eliminar esta foto?', `«${item.title}» desaparecerá de la galería al publicar.`))}
              </TableRow>)}</TableBody>
            </Table></Card>}
        </TabsContent>
        <TabsContent value="categories">
          {categories && !categories.length ? <EmptyState icon={FolderIcon} title="Aún no hay categorías" action={<Button onClick={newCategory}><PlusIcon />Crear la primera</Button>}>Cada foto pertenece a una categoría.</EmptyState>
            : <Card><Table>
              <TableHeader><TableRow className="hover:bg-transparent"><TableHead className="w-20"><span className="sr-only">Imagen</span></TableHead><TableHead>Título</TableHead><TableHead className="hidden sm:table-cell">Fotos</TableHead><TableHead className="text-right">Acciones</TableHead></TableRow></TableHeader>
              <TableBody>{visibleCategories.map(item => <TableRow key={item.id}>
                <TableCell>{thumb(item.featured_image)}</TableCell><TableCell className="font-medium">{item.title}<span className="block text-xs font-normal text-muted-foreground">{item.description}</span></TableCell>
                <TableCell className="hidden sm:table-cell">{photos?.filter(p => p.category_id === item.id).length ?? 0}</TableCell>
                {actions(`categoría ${item.title}`, () => { setError(''); setCategory(item); }, () => remove('gallery_categories', item.id, '¿Eliminar esta categoría?', 'Se borrarán también TODAS sus fotos.'))}
              </TableRow>)}</TableBody>
            </Table></Card>}
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(photo || category)} onOpenChange={open => { if (!open && canReplace(dirty)) close(); }}>
        <DialogContent>
          {photo && <form onSubmit={savePhoto} className="grid gap-4">
            <DialogHeader><DialogTitle>{photo.id ? 'Editar foto' : 'Nueva foto'}</DialogTitle><DialogDescription>Se verá en la web cuando pulses Publicar.</DialogDescription></DialogHeader>
            <fieldset disabled={busy} className="grid gap-4">
              <Field label="Título"><Input value={photo.title} onChange={e => editPhoto({ title: e.target.value })} required /></Field>
              <Field label="Categoría"><NativeSelect value={photo.category_id ?? ''} onChange={e => editPhoto({ category_id: e.target.value ? Number(e.target.value) : null })} required>
                <option value="">Elige una categoría</option>{categories?.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
              </NativeSelect></Field>
              <ImageUpload label="Imagen" bucket="gallery" value={photo.url} onChange={url => editPhoto({ url })} onBusy={setBusy} />
            </fieldset>
            {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
            <DialogFooter><Button variant="outline" onClick={() => { if (canReplace(dirty)) close(); }}>Cancelar</Button><Button type="submit" disabled={busy}>{busy && <Loader2Icon className="animate-spin" />}Guardar foto</Button></DialogFooter>
          </form>}
          {category && <form onSubmit={saveCategory} className="grid gap-4">
            <DialogHeader><DialogTitle>{category.id ? 'Editar categoría' : 'Nueva categoría'}</DialogTitle><DialogDescription>Se verá en la web cuando pulses Publicar.</DialogDescription></DialogHeader>
            <fieldset disabled={busy} className="grid gap-4">
              <Field label="Título"><Input value={category.title} onChange={e => editCategory({ title: e.target.value })} required /></Field>
              <Field label="Descripción corta"><Textarea rows={2} value={category.description ?? ''} onChange={e => editCategory({ description: e.target.value })} /></Field>
              <ImageUpload label="Imagen destacada" bucket="gallery" value={category.featured_image ?? ''} onChange={url => editCategory({ featured_image: url })} onBusy={setBusy} />
            </fieldset>
            {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
            <DialogFooter><Button variant="outline" onClick={() => { if (canReplace(dirty)) close(); }}>Cancelar</Button><Button type="submit" disabled={busy}>{busy && <Loader2Icon className="animate-spin" />}Guardar categoría</Button></DialogFooter>
          </form>}
        </DialogContent>
      </Dialog>
    </>
  );
}
