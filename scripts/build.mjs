import { copyFile } from 'node:fs/promises';

await copyFile(
  new URL('../node_modules/motion/dist/motion.js', import.meta.url),
  new URL('../public/motion.js', import.meta.url),
);
