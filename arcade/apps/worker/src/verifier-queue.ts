import { setTimeout as delay } from 'node:timers/promises';
import { request as http } from 'node:http';
import { request as https } from 'node:https';
import { WorkError } from './model.js';

// One independent browser at a time across game verification and film review.
let tail: Promise<unknown> = Promise.resolve();
function withVerifier<T>(work: () => Promise<T>): Promise<T> {
  const current = tail.then(work);
  tail = current.catch(() => undefined);
  return current;
}

export function requestVerifier(url: string | URL, signal: AbortSignal, body?: string) {
  const endpoint = new URL(url);
  const request = endpoint.protocol === 'https:' ? https : http;
  const headers = body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {};
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const req = request(endpoint, { signal, headers, method: body ? 'POST' : 'GET', socketPath: process.env.VERIFIER_SOCKET,
      agent: false }, response => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { text += chunk; });
      response.on('error', reject);
      response.on('end', () => resolve({ status: response.statusCode!, text }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

// Both endpoints are read-only checks. Keep the same bytes and deadline while
// the SSH forward reconnects. Gameplay failures are returned to the creator.
export function runVerification(url: string | URL, payload: unknown, signal: AbortSignal, kind: 'game' | 'film') {
  return withVerifier(async () => {
    const body = JSON.stringify(payload);
    const code = kind === 'game' ? 'verifier_unavailable' : 'film_review_unavailable';
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(kind === 'game' ? 52_000 : 12_000)]);
    const pauses = [400, 800, 1600, 2400, 3000];
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted();
      try {
        if (attempt > 0) await delay(pauses[attempt - 1], undefined, { signal: deadline });
        const response = await requestVerifier(url, deadline, body);
        if (response.status >= 200 && response.status < 300) return JSON.parse(response.text);
        if (![429, 502, 503, 504].includes(response.status) || attempt === pauses.length) {
          throw new WorkError(code, `浏览器检查服务返回 HTTP ${response.status}`);
        }
      } catch (error) {
        signal.throwIfAborted();
        if (deadline.aborted) throw new WorkError(code, '浏览器检查超时');
        const transport = (error as NodeJS.ErrnoException).code ?? '';
        if (!['ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ENOENT', 'ETIMEDOUT', 'EAI_AGAIN'].includes(transport)) throw error;
        if (attempt === pauses.length) throw new WorkError(code, '浏览器检查连接中断，请确认演示通道已恢复');
      }
    }
  });
}
