import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const formatBytes = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`;
export const formatDate = (value: string | number) => {
  const date = typeof value === 'number' ? new Date(value) : new Date(`${value}${/^\d{4}-\d{2}-\d{2}$/.test(value) ? 'T00:00:00' : ''}`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
};
export const formatDateTime = (value: number) => new Date(value).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
