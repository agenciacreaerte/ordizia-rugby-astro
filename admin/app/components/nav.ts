// Menú lateral agrupado (plan §5.1).
import { FileTextIcon, HandshakeIcon, ImagesIcon, InboxIcon, LayoutDashboardIcon, LayoutGridIcon, NewspaperIcon, SettingsIcon, CameraIcon } from 'lucide-react';
import type { Section } from '../lib/router';

export type NavItem = { section: Section; label: string; icon: React.ComponentType<{ className?: string }> };
export const NAV: { label?: string; items: NavItem[] }[] = [
  { items: [{ section: 'escritorio', label: 'Escritorio', icon: LayoutDashboardIcon }] },
  { label: 'Contenido', items: [{ section: 'noticias', label: 'Noticias', icon: NewspaperIcon }, { section: 'paginas', label: 'Páginas', icon: FileTextIcon }] },
  { label: 'Medios', items: [{ section: 'biblioteca', label: 'Biblioteca', icon: ImagesIcon }, { section: 'galeria', label: 'Galería', icon: LayoutGridIcon }, { section: 'instagram', label: 'Instagram', icon: CameraIcon }] },
  { label: 'Club', items: [{ section: 'patrocinadores', label: 'Patrocinadores', icon: HandshakeIcon }, { section: 'solicitudes', label: 'Solicitudes', icon: InboxIcon }] },
  { items: [{ section: 'ajustes', label: 'Ajustes', icon: SettingsIcon }] },
];
