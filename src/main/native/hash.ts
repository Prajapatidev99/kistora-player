import crypto from 'node:crypto';
import fs from 'node:fs';
import type { HashVerificationResult } from '../../shared/types';
import { validateLocalPath } from '../security';

/**
 * Computes a streaming SHA-256 hash of the original file without loading the entire file into RAM
 * and without ever writing or modifying the source file.
 */
export async function computeFileSha256(filePath: string): Promise<HashVerificationResult> {
  const validPath = validateLocalPath(filePath, { mustExist: true, mustBeFile: true });
  const stat = await fs.promises.stat(validPath);

  const hash = crypto.createHash('sha256');
  await new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(validPath, { highWaterMark: 1024 * 1024 });
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve());
    stream.on('error', reject);
  });

  return {
    filePath: validPath,
    sha256: hash.digest('hex'),
    fileSize: stat.size,
    modifiedAt: stat.mtimeMs,
    timestamp: Date.now(),
  };
}
