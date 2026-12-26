// Optional rules for common arcade interactions. Each instance owns its own timers and entities.
export const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
export const tap = (input, key) => input.keysPressed.has(key);
export const move = (input, key) => Number(input.keysDown.has(key) || tap(input, key));
export const seconds = (n) => Math.max(0, Math.ceil(n)) + ' s';
