import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createApiApp, requireAdmin } from './src/server/create-app.ts';
import { SqliteStorageDriver } from './src/server/storage-sqlite.ts';

const ROOT_FILES_ALLOWLIST = [
  'package.json',
  'package-lock.json',
  'index.html',
  'tsconfig.json',
  'vite.config.ts',
  'netlify.toml',
  'metadata.json',
  'server.ts',
  'Dockerfile',
  '.env.example',
  '.gitignore',
];

const DIRS_ALLOWLIST = ['src', 'public', 'netlify'];

function addDirectoryToZip(zip: JSZip, rootDir: string, relDir: string) {
  const absDir = path.resolve(rootDir, relDir);
  if (!absDir.startsWith(rootDir + path.sep) || !fs.existsSync(absDir)) return;

  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
    const childRel = path.posix.join(relDir.replace(/\\/g, '/'), entry.name);
    const childAbs = path.resolve(rootDir, childRel);
    if (!childAbs.startsWith(rootDir + path.sep)) continue;

    if (entry.isDirectory()) {
      addDirectoryToZip(zip, rootDir, childRel);
    } else if (entry.isFile()) {
      zip.file(childRel, fs.readFileSync(childAbs));
    }
  }
}

async function startServer() {
  const storage = new SqliteStorageDriver();
  await storage.init();

  const app = createApiApp(storage);
  const PORT = Number(process.env.PORT) || 3000;
  const rootDir = path.resolve(process.cwd());

  // Authenticated Admin ZIP export (strictly allowlisted, excludes .env, data/, uploads/, node_modules/)
  app.get('/api/admin/export-project-zip', requireAdmin, async (_req, res) => {
    try {
      const zip = new JSZip();

      for (const fileName of ROOT_FILES_ALLOWLIST) {
        const absPath = path.resolve(rootDir, fileName);
        if (absPath.startsWith(rootDir + path.sep) && fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
          zip.file(fileName, fs.readFileSync(absPath));
        }
      }

      for (const dirName of DIRS_ALLOWLIST) {
        addDirectoryToZip(zip, rootDir, dirName);
      }

      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="crete-royal-netlify.zip"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'Impossible de générer l’archive ZIP.' });
    }
  });

  const publicDir = path.resolve(process.cwd(), 'public');
  if (fs.existsSync(publicDir)) {
    app.use('/assets', express.static(path.join(publicDir, 'assets')));
  }

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CRÊTE ROYAL server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
