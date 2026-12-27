export interface User { id: string; email: string; displayName: string; canCreate?: boolean }
export interface Game {
  authorId?:string;allowRemix?:boolean;weeklyPlays?:number;thumbnailUrl?:string;portrait?:boolean;source?:import('@arcadeforge/contracts').SourceLink;
  id: string; title: string; description: string; coverUrl: string | null; author: string; tags: string[];
  publishedAt: string | null; playUrl: string; publishedVersionId: string | null; revision: number; status: string; isOwner?: boolean;
}
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const readOnly = !options.method || options.method === 'GET' || path.endsWith('/preview-token');
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(`/api${path}`, { ...options, credentials: 'same-origin' });
      if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new ApiError(response.status, failure?.error?.code ?? 'network_error', failure?.error?.message ?? '请求失败，请重试');
      }
      return response.status === 204 ? undefined as T : await response.json() as T;
    } catch (error) {
      if (!readOnly || attempt > 0 || options.signal?.aborted || !(error instanceof TypeError)) throw error;
      await new Promise(resolve => setTimeout(resolve, 400));
    }
  }
}

export function post<T>(path: string, body?: unknown, signal?: AbortSignal) {
  return api<T>(path, { method: 'POST', signal, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
}

export const problem = (error: unknown) => error instanceof Error ? error.message : '服务暂时不可用';
