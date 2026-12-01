import React, { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { Bold, Italic, List, ListOrdered, Link, ImagePlus, Undo2, Redo2, Loader2 } from 'lucide-react';
import { sanitizeArticleHtml } from '../../shared/sanitizeHtml';
import { safeWebUrl } from '../../shared/safeUrls';

interface RichTextEditorProps {
    value: string;
    onChange: (value: string) => void;
    label: string;
    disabled?: boolean;
    uploadImage: (file: File) => Promise<string>;
    onUploadStateChange?: (uploading: boolean) => void;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({ value, onChange, label, disabled = false, uploadImage, onUploadStateChange }) => {
    const lastEmitted = useRef<string | null>(null);
    const [showLink, setShowLink] = useState(false);
    const [link, setLink] = useState('');
    const [message, setMessage] = useState('');
    const [uploading, setUploading] = useState(false);
    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                heading: { levels: [2, 3, 4] },
                link: { openOnClick: false, autolink: false, defaultProtocol: 'https', isAllowedUri: url => Boolean(safeWebUrl(url)), HTMLAttributes: { rel: 'noopener noreferrer' } },
            }),
            Image.configure({ allowBase64: false, HTMLAttributes: { loading: 'lazy', decoding: 'async' } }),
        ],
        content: sanitizeArticleHtml(value),
        editable: !disabled,
        shouldRerenderOnTransaction: true,
        editorProps: {
            attributes: { role: 'textbox', 'aria-label': label, 'aria-multiline': 'true' },
            transformPastedHTML: html => sanitizeArticleHtml(html),
        },
        onUpdate: ({ editor: current }) => {
            const html = sanitizeArticleHtml(current.getHTML());
            lastEmitted.current = html;
            onChange(html);
        },
    });

    useEffect(() => {
        if (!editor) return;
        if (value === lastEmitted.current) { lastEmitted.current = null; return; }
        const safeValue = sanitizeArticleHtml(value);
        if (safeValue !== editor.getHTML()) editor.commands.setContent(safeValue, { emitUpdate: false });
        lastEmitted.current = null;
    }, [editor, value]);
    useEffect(() => { editor?.setEditable(!disabled && !uploading); }, [editor, disabled, uploading]);

    const addImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file || disabled || !editor) return;
        setUploading(true);
        onUploadStateChange?.(true);
        setMessage('');
        try {
            const url = safeWebUrl(await uploadImage(file));
            if (!url) throw new Error('La imagen no tiene una URL válida.');
            editor.chain().focus().setImage({ src: url, alt: file.name }).run();
        } catch { setMessage('No se ha podido insertar la imagen.'); }
        finally { setUploading(false); onUploadStateChange?.(false); event.target.value = ''; }
    };
    const buttonClass = (active = false) => `p-2 rounded transition-colors ${active ? 'bg-brand text-white dark:text-slate-950' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'}`;
    return <div className="bg-card">
        <div role="toolbar" aria-label={'Formato de ' + label} className="flex flex-wrap gap-1 p-2 bg-muted border-b">
            <button type="button" title="Negrita" aria-label="Negrita" aria-pressed={editor?.isActive('bold') ?? false} disabled={disabled || !editor} onClick={() => editor?.chain().focus().toggleBold().run()} className={buttonClass(editor?.isActive('bold'))}><Bold size={18} /></button>
            <button type="button" title="Cursiva" aria-label="Cursiva" aria-pressed={editor?.isActive('italic') ?? false} disabled={disabled || !editor} onClick={() => editor?.chain().focus().toggleItalic().run()} className={buttonClass(editor?.isActive('italic'))}><Italic size={18} /></button>
            <span className="w-px h-6 bg-border mx-2 self-center" />
            <button type="button" title="Lista Puntos" aria-label="Lista Puntos" aria-pressed={editor?.isActive('bulletList') ?? false} disabled={disabled || !editor} onClick={() => editor?.chain().focus().toggleBulletList().run()} className={buttonClass(editor?.isActive('bulletList'))}><List size={18} /></button>
            <button type="button" title="Lista Numérica" aria-label="Lista Numérica" aria-pressed={editor?.isActive('orderedList') ?? false} disabled={disabled || !editor} onClick={() => editor?.chain().focus().toggleOrderedList().run()} className={buttonClass(editor?.isActive('orderedList'))}><ListOrdered size={18} /></button>
            <button type="button" title="Añadir enlace" aria-label="Añadir enlace" disabled={disabled || !editor} onClick={() => { setLink(editor?.getAttributes('link').href || ''); setShowLink(!showLink); }} className={buttonClass(editor?.isActive('link'))}><Link size={18} /></button>
            <label title="Insertar imagen" className={buttonClass() + ' cursor-pointer'}>{uploading ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}<input type="file" aria-label="Insertar imagen en contenido" accept="image/jpeg,image/png,image/webp,image/gif" disabled={disabled || uploading || !editor} className="hidden" onChange={addImage} /></label>
            <span className="w-px h-6 bg-border mx-2 self-center" />
            <button type="button" title="Deshacer" aria-label="Deshacer" disabled={disabled || !editor?.can().undo()} onClick={() => editor?.chain().focus().undo().run()} className={buttonClass()}><Undo2 size={18} /></button>
            <button type="button" title="Rehacer" aria-label="Rehacer" disabled={disabled || !editor?.can().redo()} onClick={() => editor?.chain().focus().redo().run()} className={buttonClass()}><Redo2 size={18} /></button>
        </div>
        {showLink && <div className="flex flex-wrap gap-2 p-3 border-b bg-muted">
            <input type="url" aria-label="URL del enlace" placeholder="https://..." value={link} disabled={disabled} onChange={event => setLink(event.target.value)} className="flex-1 min-w-0 p-2 border border-input rounded text-sm bg-card" />
            <button type="button" disabled={disabled} onClick={() => { const url = safeWebUrl(link); if (!url) { setMessage('Introduce un enlace HTTPS válido.'); return; } editor?.chain().focus().extendMarkRange('link').setLink({ href: url }).run(); setShowLink(false); setMessage(''); }} className="px-3 py-2 bg-primary text-primary-foreground rounded text-sm font-medium">Aplicar enlace</button>
            <button type="button" disabled={disabled} onClick={() => { editor?.chain().focus().unsetLink().run(); setShowLink(false); }} className="px-3 py-2 bg-secondary rounded text-sm">Quitar enlace</button>
        </div>}
        {message && <p role="alert" className="p-3 text-sm text-red-700 dark:text-red-300">{message}</p>}
        <EditorContent editor={editor} />
    </div>;
};
