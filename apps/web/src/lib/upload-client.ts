'use client';
import { api } from './client';

/** Upload a document through the shared, permission-checked upload endpoint. */
export async function uploadDocument(file: File, kind: string): Promise<string> {
  if (file.size > 4 * 1024 * 1024) throw new Error(`${file.name} is larger than 4 MB`);
  const form = new FormData();
  form.set('file', file);
  form.set('kind', kind);
  const res = await api<{ document: { id: string } }>('/api/uploads', { method: 'POST', form });
  return res.document.id;
}
