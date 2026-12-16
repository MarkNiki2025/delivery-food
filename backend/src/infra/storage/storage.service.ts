import { randomUUID } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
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
    await mkdir(path.join(this.root, folder), { recursive: true });
    await sharp(input)
      .rotate()
      .resize({ width: options.width, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(path.join(this.root, folder, name));
    return `/uploads/${folder}/${name}`;
  }

  async remove(url: string | null): Promise<void> {
    if (!url?.startsWith('/uploads/')) return;
    const file = path.resolve(this.root, url.slice('/uploads/'.length));
    if (!file.startsWith(this.root + path.sep)) return;
    await rm(file, { force: true });
  }
}
