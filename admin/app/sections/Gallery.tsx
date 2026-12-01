// Galería: fotos y categorías (AdminPanel.tsx 418–470, JSX 936–1007).
import { useEffect, useState } from 'react';
import { api } from '../adminApi';
import { ImageUpload } from '../ImageUpload';
import { Edit, Trash2 } from '../icons';
import { canReplace, useTask } from '../useTask';

type Category = { id: number; title: string; description: string | null; featured_image: string | null };
type Photo = { id: number; title: string; url: string; category_id: number | null };
const emptyCategory: Category = { id: 0, title: '', description: '', featured_image: '' };
const emptyPhoto: Photo = { id: 0, title: '', url: '', category_id: null };

export function Gallery() {
  const { busy, setBusy, error, setError, dirty, setDirty, run } = useTask();
  const [tab, setTab] = useState<'photos' | 'categories'>('photos');
  const [categories, setCategories] = useState<Category[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [category, setCategory] = useState<Category>(emptyCategory);
  const [photo, setPhoto] = useState<Photo>(emptyPhoto);
  const load = () => run(async () => {
    const [cats, pics] = await Promise.all([api.list<Category>('gallery_categories', 'order=id.asc'), api.list<Photo>('photos', 'order=created_at.desc')]);
    setCategories(cats); setPhotos(pics);
  });
  useEffect(() => { void load(); }, []);

  const editCategory = (next: Partial<Category>) => { setCategory(previous => ({ ...previous, ...next })); setDirty(true); };
  const editPhoto = (next: Partial<Photo>) => { setPhoto(previous => ({ ...previous, ...next })); setDirty(true); };
  const resetAll = () => { setCategory(emptyCategory); setPhoto(emptyPhoto); setDirty(false); };

  const saveCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!category.title.trim() || !category.featured_image) { setError('La categoría necesita un título y una imagen.'); return; }
    const row = { title: category.title, description: category.description, featured_image: category.featured_image };
    if (await run(() => category.id ? api.update('gallery_categories', 'id', category.id, row) : api.insert('gallery_categories', row))) { resetAll(); await load(); }
  };
  const savePhoto = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!photo.url || !photo.title.trim() || !categories.some(item => item.id === photo.category_id)) { setError('Selecciona una imagen, un título y una categoría válida.'); return; }
    const row = { title: photo.title, url: photo.url, category_id: photo.category_id };
    if (await run(() => photo.id ? api.update('photos', 'id', photo.id, row) : api.insert('photos', row))) { resetAll(); await load(); }
  };
  const remove = async (table: string, id: number, message: string) => {
    if (busy || !confirm(message)) return;
    if (await run(() => api.remove(table, 'id', id))) { resetAll(); await load(); }
  };

  return (
    <section>
      <h2>Galería</h2>
      <div className="tabs">
        <button type="button" className={tab === 'photos' ? 'active' : ''} onClick={() => canReplace(dirty) && (resetAll(), setTab('photos'))}>Fotos</button>
        <button type="button" className={tab === 'categories' ? 'active' : ''} onClick={() => canReplace(dirty) && (resetAll(), setTab('categories'))}>Categorías</button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {tab === 'categories' ? <>
        <form className="card" onSubmit={saveCategory}><fieldset disabled={busy}>
          <h3>{category.id ? 'Editar' : 'Nueva'} categoría</h3>
          <label>Título<input value={category.title} onChange={e => editCategory({ title: e.target.value })} required /></label>
          <label>Descripción corta<textarea rows={2} value={category.description ?? ''} onChange={e => editCategory({ description: e.target.value })} /></label>
          <ImageUpload label="Imagen destacada" bucket="gallery" value={category.featured_image ?? ''} onChange={url => editCategory({ featured_image: url })} onBusy={setBusy} />
          <div className="row"><button type="submit" className="button">Guardar categoría</button>{category.id > 0 && <button type="button" className="button secondary" onClick={resetAll}>Cancelar</button>}</div>
        </fieldset></form>
        <ul className="list">{categories.map(item => <li key={item.id}>
          {item.featured_image ? <img alt="" src={item.featured_image} /> : <span className="thumb" />}<span className="grow">{item.title}</span>
          <button type="button" className="icon" aria-label={`Editar categoría ${item.title}`} onClick={() => canReplace(dirty) && (setCategory(item), setDirty(false))}><Edit /></button>
          <button type="button" className="icon danger" aria-label={`Eliminar categoría ${item.title}`} onClick={() => remove('gallery_categories', item.id, '¿Eliminar categoría? Se borrarán TODAS las fotos asociadas.')}><Trash2 /></button>
        </li>)}</ul>
        {!busy && categories.length === 0 && <p className="muted">No hay categorías.</p>}
      </> : <>
        <form className="card" onSubmit={savePhoto}><fieldset disabled={busy}>
          <h3>{photo.id ? 'Editar foto' : 'Subir foto'}</h3>
          <label>Título<input value={photo.title} onChange={e => editPhoto({ title: e.target.value })} required /></label>
          <label>Categoría<select value={photo.category_id ?? ''} onChange={e => editPhoto({ category_id: e.target.value ? Number(e.target.value) : null })} required>
            <option value="">Selecciona categoría</option>{categories.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
          <ImageUpload label="Elegir imagen" bucket="gallery" value={photo.url} onChange={url => editPhoto({ url })} onBusy={setBusy} />
          <div className="row"><button type="submit" className="button">Guardar foto</button>{photo.id > 0 && <button type="button" className="button secondary" onClick={resetAll}>Cancelar edición</button>}</div>
        </fieldset></form>
        <ul className="list">{photos.map(item => <li key={item.id}>
          <img alt="" src={item.url} /><span className="grow">{item.title}</span>
          <button type="button" className="icon" aria-label={`Editar foto ${item.title}`} onClick={() => canReplace(dirty) && (setPhoto(item), setDirty(false))}><Edit /></button>
          <button type="button" className="icon danger" aria-label={`Eliminar foto ${item.title}`} onClick={() => remove('photos', item.id, '¿Eliminar esta foto?')}><Trash2 /></button>
        </li>)}</ul>
        {!busy && photos.length === 0 && <p className="muted">No hay fotos en la galería.</p>}
      </>}
    </section>
  );
}
