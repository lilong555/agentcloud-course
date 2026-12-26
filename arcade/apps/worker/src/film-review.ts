import { filmReviewSchema } from '@arcadeforge/contracts';
import type { FilmClip, FilmReview, FilmReviewMember } from '@arcadeforge/contracts';
import { WorkError } from './model.js';
import { runVerification } from './verifier-queue.js';

export type { FilmReview } from '@arcadeforge/contracts';
export type FilmReviewer = (clips: FilmClip[], signal: AbortSignal, requiredMembers?: FilmReviewMember[]) => Promise<FilmReview>;
export const inspectFilm: FilmReviewer = async (clips, signal, requiredMembers = []) => {
  const url = new URL('/verify-film', process.env.VERIFIER_URL);
  const result = filmReviewSchema.parse(await runVerification(url, { clips, requiredMembers }, signal, 'film'));
  if (result.passed !== (result.issues.length === 0)) throw new WorkError('film_review_invalid', '影片审片结果无效');
  return result;
};
