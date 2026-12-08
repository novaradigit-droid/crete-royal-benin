import { connectLambda } from '@netlify/blobs';
import serverless from 'serverless-http';
import { createApiApp } from '../../src/server/create-app.ts';
import { NetlifyBlobsStorageDriver } from '../../src/server/storage-blobs.ts';

const storage = new NetlifyBlobsStorageDriver();
const app = createApiApp(storage);
const serverlessHandler = serverless(app, {
  binary: ['image/*', 'multipart/form-data', 'application/octet-stream'],
});

let initialized = false;

export const handler = async (
  event: Parameters<typeof connectLambda>[0] & Record<string, unknown>,
  context: object
) => {
  if (event && typeof event.blobs === 'string') {
    connectLambda(event);
  }
  if (!initialized) {
    await storage.init();
    initialized = true;
  }
  return serverlessHandler(event, context);
};
