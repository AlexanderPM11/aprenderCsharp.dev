// Rutas de datos. Todo lo que hay que respaldar vive en la base de datos y en la carpeta "files".
import { join, dirname } from 'node:path';

const dataDir = process.env.DATA_DIR ?? (process.env.DATABASE_PATH ? dirname(process.env.DATABASE_PATH) : 'data');

export const config = {
  dataDir,
  databasePath: process.env.DATABASE_PATH ?? join(dataDir, 'course.db'),
  filesDir: join(dataDir, 'files'),
};
