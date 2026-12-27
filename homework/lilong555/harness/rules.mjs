// 顺序、分数和文案来自任务书，读浏览器公开页面即可判定。
export const checkpoints = [
  ['准备画面', '准备', 0],
  ['按 Enter 开局', '进行中', 0],
  ['按反向键后走两步', '进行中', 0],
  ['向右走第 3 步', '进行中', 1],
  ['空格暂停', '已暂停', 1],
  ['暂停期间等待 3 秒', '已暂停', 1],
  ['继续后向右走 10 步', '游戏结束', 1],
  ['按 Enter 重开', '进行中', 0],
  ['重开后走 3 步', '进行中', 1],
  ['同一拍依次按上、下，经过 10 个移动周期', '进行中', 1],
  ['再过 1 个移动周期', '游戏结束', 1],
  ['触屏开局后走 3 步', '进行中', 1],
  ['点暂停按钮', '已暂停', 1],
  ['继续并点向下，经过 9 个移动周期', '进行中', 1],
  ['向下再走 1 步', '游戏结束', 1],
  ['点按钮重开', '进行中', 0],
];

export function assess(events) {
  if (!Array.isArray(events)) throw new TypeError('需要浏览器观察数组');
  const failures = [];
  for (const [i, [label, status, score]] of checkpoints.entries()) {
    const event = events[i];
    if (event?.step !== label || event?.status !== status || event?.score !== score) {
      failures.push({ step: i + 1, expected: { step: label, status, score }, observed: event ?? null });
    }
  }
  if (events.length > checkpoints.length) failures.push({ unexpected: events.length - checkpoints.length });
  return { passed: failures.length === 0, checks: checkpoints.length, failures };
}
