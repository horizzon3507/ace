import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const canvas = createCanvas(1000, 500);
const ctx = canvas.getContext('2d');
const [background, ace] = await Promise.all([
  loadImage(path.join(root, 'assets/social-card-background.png')),
  loadImage(path.join(root, 'brand/kit/02-logo/ace-logo-transparente-1024.png')),
]);

ctx.drawImage(background, 0, 0, canvas.width, canvas.height);
const aceSize = 160;
ctx.drawImage(ace, (canvas.width - aceSize) / 2, (canvas.height - aceSize) / 2, aceSize, aceSize);

const output = path.join(root, 'website/public/assets/ace-social-card.png');
await writeFile(output, canvas.toBuffer('image/png'));
console.log(`${path.relative(root, output)}: ${canvas.width}x${canvas.height}`);
