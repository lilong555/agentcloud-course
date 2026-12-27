type Point = { x: number; y: number };
type CollectorKit = {
  W: number;
  H: number;
  setStatus: (text: string) => void;
  burst: (x: number, y: number, color: string) => void;
  setScore: (score: number, x: number, y: number) => void;
  end: (win: boolean) => void;
};
type Level = {
  start: Point;
  first: Point;
  speed: number;
  lives: number;
  duration: number;
  goal: number;
  player: string;
  hazard: string;
  prize: string;
};
export function collector(
  kit: CollectorKit,
  level: Level,
): {
  readonly position: Point;
  readonly pickups: readonly Point[];
  update(
    dt: number,
    input: {
      keysPressed: Set<string>;
      keysDown: Set<string>;
      pointer: Point & { clicked: boolean; down: boolean };
    },
  ): void;
};
