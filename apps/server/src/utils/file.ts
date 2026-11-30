import { randomUUID } from 'node:crypto';
import path from 'node:path';

const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.sh', '.ps1', '.msi', '.dmg', '.app', '.jar', '.php', '.phtml',
  '.jsp', '.asp', '.aspx', '.svg', '.html', '.htm', '.js', '.mjs', '.cjs', '.vbs',
]);

const ALLOWED_MIME_PREFIXES = [
  'image/',
  'text/',
  'application/pdf',
  'application/json',
  'application/zip',
  'application/x-zip-compressed',
  'application/msword',
  'application/vnd.openxmlformats-',
];

export function safeFilename(original: string): string {
  const base = path.basename(original).replace(/[^\p{L}\p{N}._ -]/gu, '_').trim();
  return (base || 'file').slice(0, 120);
}

export function isAllowedFile(mimetype: string, originalName: string): boolean {
  const ext = path.extname(originalName).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) return false;
  return ALLOWED_MIME_PREFIXES.some((prefix) => mimetype.startsWith(prefix));
}

export function storedFilename(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase().slice(0, 10);
  return `${randomUUID()}${ext}`;
}

export function isImage(mimetype: string): boolean {
  return mimetype.startsWith('image/') && !mimetype.includes('svg');
}
