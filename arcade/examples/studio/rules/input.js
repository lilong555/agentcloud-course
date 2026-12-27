// Optional rules for common arcade interactions. Each instance owns its own timers and entities.
export const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
const alternate = { ArrowLeft: 'a', ArrowRight: 'd', ArrowUp: 'w', ArrowDown: 's' };
function active(keys, key) {
  const alias = alternate[key];
  return keys.has(key) || (Boolean(alias) && (keys.has(alias) || keys.has(alias.toUpperCase())));
}
export const tap = (input, key) => active(input.keysPressed, key);
export const move = (input, key) => Number(active(input.keysDown, key) || tap(input, key));
export const seconds = (n) => Math.max(0, Math.ceil(n)) + ' s';
