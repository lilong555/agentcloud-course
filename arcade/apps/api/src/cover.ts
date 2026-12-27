import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { manifestSchema, uuid } from '@arcadeforge/contracts';
import { digest, prefixFor } from '@arcadeforge/runtime';
import { z } from 'zod';
import { HttpError, missing } from './context.js';
import type { Services } from './context.js';

// Only public, current cover.png files are eligible. Check access even on memory hits.
export function coverRoutes(app: FastifyInstance, { db, objects }: Services) {
  const inflight = new Map<string, Promise<Buffer>>(),
    cache = new Map<string, Buffer>();
  let used = 0;
  const maxBytes = 12 * 1024 * 1024;
  app.get('/api/games/:id/cover/:versionId', async (request, reply) => {
    const { id, versionId } = z.object({ id: uuid, versionId: uuid }).parse(request.params);
    const { size } = z.object({ size: z.enum(['card', 'large']).default('card') }).parse(request.query);
    const {
      rows: [row],
    } = await db.pool.query(
      `SELECT v.manifest_json,v.artifact_prefix
      FROM games g JOIN game_versions v ON v.game_id=g.id AND v.id=g.published_version_id
      WHERE g.id=$1 AND v.id=$2 AND g.status='published' AND v.status='ready' AND v.revoked_at IS NULL AND v.released_at IS NOT NULL`,
      [id, versionId],
    );
    if (!row) throw missing();
    const manifest = manifestSchema.parse(row.manifest_json);
    const info = manifest.files.find((file) => file.path === 'cover.png');
    if (
      !info ||
      manifest.gameId !== id ||
      manifest.versionId !== versionId ||
      prefixFor(manifest) !== row.artifact_prefix
    )
      throw missing();
    const key = info.sha256 + size;
    let data = cache.get(key);
    if (!data) {
      let promise = inflight.get(key);
      if (!promise) {
        if (inflight.size >= 4) throw new HttpError(503, 'cover_busy', '封面稍后加载', true);
        promise = (async () => {
          const bytes = await objects.get(row.artifact_prefix + 'cover.png', info.bytes);
          if (bytes.length !== info.bytes || digest(bytes) !== info.sha256) throw missing();
          const output = await sharp(bytes, { limitInputPixels: 4096 * 2160 })
            .resize({
              width: size === 'large' ? 1280 : 540,
              height: size === 'large' ? 960 : 620,
              fit: 'inside',
              withoutEnlargement: true,
            })
            .webp({ quality: size === 'large' ? 86 : 81 })
            .toBuffer();
          if (output.length <= maxBytes) {
            while (used + output.length > maxBytes || cache.size >= 96) {
              const first = cache.keys().next().value!;
              used -= cache.get(first)!.length;
              cache.delete(first);
            }
            cache.set(key, output);
            used += output.length;
          }
          return output;
        })().finally(() => inflight.delete(key));
        inflight.set(key, promise);
      }
      data = await promise;
    }
    return reply
      .type('image/webp')
      .header('Cache-Control', 'public, max-age=86400')
      .header('X-Content-Type-Options', 'nosniff')
      .send(data);
  });
}
