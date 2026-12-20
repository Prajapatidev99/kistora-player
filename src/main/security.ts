import fs from 'node:fs';
import path from 'node:path';

/**
 * Validates and normalizes a local filesystem path coming from IPC or CLI arguments.
 * Rejects empty strings, null bytes, UNC device escapes, and non-existent files unless allowMissing is set.
 */
export function validateLocalPath(
  input: unknown,
  options: { mustExist?: boolean; mustBeFile?: boolean; mustBeDirectory?: boolean } = {}
): string {
  const { mustExist = true, mustBeFile = false, mustBeDirectory = false } = options;
  if (typeof input !== 'string') {
    throw new Error('Invalid file path: expected a string.');
  }
  if (input.length === 0 || input.length > 32767) {
    throw new Error('Invalid file path length.');
  }
  if (input.includes('\0')) {
    throw new Error('Invalid file path: null byte detected.');
  }

  // Strip surrounding quotes if passed from Windows Explorer Open With
  let cleaned = input.trim();
  if (cleaned.startsWith('"') && cleaned.endsWith('"') && cleaned.length >= 2) {
    cleaned = cleaned.slice(1, -1);
  }

  // Disallow Windows NT device namespaces (\\.\ or \\?\) from untrusted IPC
  if (/^\\\\[.?]\\/.test(cleaned)) {
    throw new Error('Invalid file path: device namespace paths are not permitted.');
  }

  const resolved = path.resolve(cleaned);

  if (mustExist) {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(resolved);
    } catch {
      throw new Error(`File or folder does not exist or cannot be accessed: ${path.basename(resolved)}`);
    }
    if (mustBeFile && !stat.isFile()) {
      throw new Error(`Expected a regular file: ${path.basename(resolved)}`);
    }
    if (mustBeDirectory && !stat.isDirectory()) {
      throw new Error(`Expected a directory: ${path.basename(resolved)}`);
    }
  }

  return resolved;
}

export function safeStatSync(filePath: string): fs.Stats | null {
  try {
    return fs.statSync(filePath);
  } catch {
    return null;
  }
}

export function sanitizeErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message.slice(0, 600);
  return String(err).slice(0, 600);
}

/**
 * Ensures a target path is strictly inside an expected root directory (prevents path traversal).
 */
export function isPathInside(parentDir: string, candidatePath: string): boolean {
  const parent = path.resolve(parentDir).toLowerCase() + path.sep;
  const candidate = path.resolve(candidatePath).toLowerCase();
  return candidate.startsWith(parent) || candidate === path.resolve(parentDir).toLowerCase();
}

export function encodeFileToken(filePath: string): string {
  return Buffer.from(filePath, 'utf8').toString('base64url');
}

export function decodeFileToken(token: string): string {
  return Buffer.from(token, 'base64url').toString('utf8');
}
