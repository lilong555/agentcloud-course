import lead from './art/crew-0.png';
import design from './art/crew-1.png';
import builder from './art/crew-2.png';
import tester from './art/crew-3.png';
import repair from './art/crew-4.png';

export const portraits = { lead, design, builder, tester, repair };

export function crewPortrait(id: string, capability: string | undefined, name: string) {
  if (id === 'coordinator') return lead;
  if (id === 'verifier' || id === 'visual_critic' || capability === 'review') return tester;
  if (id === 'repairer' || (capability === 'code' && /修复|调优/.test(name))) return repair;
  if (id === 'architect' || capability === 'design' || capability === 'analysis') return design;
  return builder;
}
