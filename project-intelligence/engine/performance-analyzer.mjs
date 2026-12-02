import { promises as fs } from 'node:fs';
import { resolve } from 'node:path';
import { PATHS } from '../config/audit.config.mjs';

export async function analyzePerformance({ build, filesystem }) {
  const imageCacheRaw = await fs.readFile(resolve(PATHS.repoRoot, 'src/utils/imageCache.js'), 'utf8').catch(() => '');
  const firebaseChunk = build.largestChunks?.find((c) => c.name.includes('vendor-firebase'));
  const totalDistAssets = build.largestChunks || [];

  const bottlenecks = [];
  if (firebaseChunk && firebaseChunk.kb > 450) {
    bottlenecks.push({
      id: 'PERF-BUNDLE-FIREBASE',
      severity: 'MEDIUM',
      detail: `${firebaseChunk.name} (${firebaseChunk.kb} kB) parses eagerly at startup before unlock.`
    });
  }
  if (/blobUrlCache\.set/.test(imageCacheRaw) && !/revokeObjectURL/.test(imageCacheRaw)) {
    bottlenecks.push({
      id: 'PERF-BLOB-LEAK',
      severity: 'LOW',
      detail: 'blobUrlCache in src/utils/imageCache.js caches ObjectURLs without revoking evicted blobs.'
    });
  }
  bottlenecks.push({
    id: 'PERF-ANDROID-POLL',
    severity: 'MEDIUM',
    detail: 'PartnerSyncService polls Firestore every 12s (~14.4k reads/day/couple) when active.'
  });

  const mediaBytes = [...(filesystem.publicAssets || []), ...(filesystem.personalPublicMedia || [])]
    .reduce((acc, a) => acc + (a.bytes || 0), 0);

  return {
    totalBundleKb: build.totalBundleKb,
    firebaseChunkKb: firebaseChunk?.kb || null,
    publicMediaKb: Number((mediaBytes / 1024).toFixed(2)),
    chunkCount: totalDistAssets.length,
    bottlenecks
  };
}
