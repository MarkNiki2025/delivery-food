import { randomUUID } from 'node:crypto';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export type ImageFolder = 'menu' | 'restaurants';

export class StorageService {
  private readonly root: string;

  constructor(uploadsDir: string) {
    this.root = path.resolve(uploadsDir);
  }

  async saveImage(
    input: Buffer | string,
    folder: ImageFolder,
    options: { width: number; name?: string },
  ): Promise<string> {
    const name = `${options.name ?? randomUUID()}.webp`;
    const target = path.join(this.root, folder, name);
    const url = `/uploads/${folder}/${name}`;
    if (typeof input === 'string' && (await isNewer(target, input))) return url;
    await mkdir(path.join(this.root, folder), { recursive: true });
    await sharp(input)
      .rotate()
      .resize({ width: options.width, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(target);
    return url;
  }

  async remove(url: string | null): Promise<void> {
    if (!url?.startsWith('/uploads/')) return;
    const file = path.resolve(this.root, url.slice('/uploads/'.length));
    if (!file.startsWith(this.root + path.sep)) return;
    await rm(file, { force: true });
  }
}

async function isNewer(target: string, source: string): Promise<boolean> {
  const [targetStat, sourceStat] = await Promise.all([stat(target).catch(() => null), stat(source)]);
  return targetStat !== null && targetStat.mtimeMs >= sourceStat.mtimeMs;
}
