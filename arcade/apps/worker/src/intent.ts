import { actors, dialLabel, levelTypes, looks, regions, worlds } from '@arcadeforge/contracts';
import type { DialKey, DialValues, LevelType, RequirementCheck } from '@arcadeforge/contracts';

type Values = Record<string, unknown>;
type Icon = keyof typeof actors;
const names: Record<Icon, RegExp> = {
  frog: /青蛙|小蛙|点蛙|frog/i,
  cat: /小猫|猫咪|喵星人|猫猫|kitten/i,
  rocket: /火箭|rocket/i,
  fox: /狐狸|小狐|fox/i,
  fish: /小鱼|锦鲤|金鱼/,
  heart: /爱心|红心|心形/,
  fighter: /飞船|战机|战斗机|太空船|宇宙船|飞机|starship|spaceship/i,
  submarine: /潜水艇|潜艇|潜航器|submarine/i,
  bunny: /兔子|小兔|白兔|兔兔|bunny|rabbit/i,
  drone: /无人机|敌机|drone/i,
  star: /星星|星星碎片|星辰|星光|星币/,
  gem: /水晶|宝石|钻石|crystals?|gems?/i,
  pearl: /珍珠|pearls?/i,
  coin: /金币|硬币|coins?/i,
  lantern: /花灯|灯笼/,
  beacon: /信标|灯塔/,
  asteroid: /陨石|小行星/,
  carrot: /胡萝卜|萝卜/,
  planet: /星球|行星/,
  jellyfish: /水母/,
  cloud: /云朵/,
  apple: /苹果/,
};
const numeral = '(?:[0-9]{1,5}|[零一二两三四五六七八九十百]{1,5})';
function numeric(s: string) {
  if (/^\d+$/.test(s)) return Number(s);
  let result = 0,
    part = 0;
  for (const token of s.replaceAll('两', '二')) {
    if (token === '十' || token === '百') {
      result += (part || 1) * (token === '十' ? 10 : 100);
      part = 0;
    } else part = '零一二三四五六七八九'.indexOf(token);
  }
  return result + part;
}
function firstIcon(text: string) {
  let first: Icon | undefined,
    at = Infinity;
  for (const [key, pattern] of Object.entries(names)) {
    const index = text.search(pattern);
    if (index >= 0 && index < at) {
      first = key as Icon;
      at = index;
    }
  }
  return first;
}
function iconAfter(input: string, verb: RegExp) {
  for (const part of input.split(/[，,。！？、；;\n]/)) {
    const match = verb.exec(part);
    if (!match || /不要|不想|去掉|别用|不用|避免使用/.test(part)) continue;
    const fragment = part
      .slice(match.index + match[0].length)
      .split(/并|同时|躲避|收集|击落|避开|采集|对抗|而且|来打/)[0]
      .slice(0, 16);
    const icon = firstIcon(fragment);
    if (icon) return icon;
  }
}
function requestedScene(text: string): DialValues['world'] {
  if (/荷塘|池塘|荷叶/.test(text)) return 'pond';
  if (/山谷|月谷|山峦|群峰/.test(text)) return 'valley';
  if (/云海|天空之城|浮空岛|云层之间/.test(text)) return 'sky';
  if (/海底|水下|深海|珊瑚|海洋/.test(text)) return 'reef';
  if (/太空|星际|宇宙|星系/.test(text)) return 'cosmos';
  if (/港口|海港|星港|灯塔/.test(text)) return 'harbor';
  if (/草地|牧场|草原|田园/.test(text)) return 'meadow';
  if (/沙丘|沙漠|沙海/.test(text)) return 'dunes';
  if (/夜城|都市|街区|城市/.test(text)) return 'city';
}
export function wantsArena(text: string) {
  const subject = text
    .normalize('NFKC')
    .replace(/(?:\d+(?:\.\d+)?\s*\+?\s*fps\b|\bfps\s*[:=]?\s*\d+|(?:帧率|帧数)\s*(?:为|达到|稳定在)?\s*fps\b)/gi, ' ');
  return (
    /第一人称(?:射击|枪战|打枪)|\bfps\b|3\s*d|三维|立体射击/i.test(subject) &&
    /战场|枪|射击|开火|守卫|守住|前哨|狙击|打靶|击退|射手|\bfps\b|shooter/i.test(subject) &&
    !/不要\s*(?:3\s*d|三维|第一人称|fps)|俯视|横版|第三人称|赛车|飞行射击/i.test(subject)
  );
}

export const targetLabels = {
  any: '任意顺序点击目标',
  sequence: '跟随光圈依次点击',
  relay: '点击目标，再找到它的新位置',
} as const;
function targetOrder(text: string): keyof typeof targetLabels | undefined {
  if (/任意顺序|顺序不限|不分先后|无序|(?:无需|不用|不必)按顺序|先点哪个都/.test(text)) return 'any';
  if (
    /只(?:显示|出现|展示)(?:一|1)(?:个|座|盏|枚|颗|只)(?:目标|信标|灯塔|花灯|灯笼|气球|水晶|星星|金币|云朵)|(?:点中|击中|点亮|点击成功)后(?:就|再|会)?(?:换|移到|移动到)(?:个|一个|另一个|新)?位置/.test(
      text,
    )
  )
    return 'relay';
  if (
    /按顺序|顺序点|依次(?:点|激活)|按编号(?:依次)?(?:点|激活)|逐个激活/.test(text) ||
    /(?:仅有|只有|只允许)(?:一|1)(?:个|座|盏|枚|颗|只)[^，,。；;！!？?]{0,10}(?:待激活|待点亮|待点击|可以点击|可点击|可被激活|高亮|有光圈)/.test(
      text,
    ) ||
    /(?:只能|仅能|只可)(?:点击|激活|点亮)(?:当前|下一个|带光圈|亮起|高亮)/.test(text)
  )
    return 'sequence';
}

// Parse only explicit, actionable words. Ambiguous fields remain with the level designer.
export function requested(kind: LevelType, message: string): Values {
  const text = message
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(/(?:不要|去掉|不需要|别用)[^,，。；;!！\n]{0,30}/g, ',');
  const result: Values = {};
  const title = message.match(/[《「]([^》」\r\n]{1,80})[》」]/u)?.[1]?.trim();
  if (title) result.title = title;
  function count(key: string, before: string, after: string, input = text) {
    const match = new RegExp('(?:' + before + ')(' + numeral + ')(?:' + after + ')').exec(input);
    if (match) result[key] = numeric(match[1]);
  }
  if (kind === 'arena') {
    if (/冰|极地|雪|glacier|snow/i.test(text)) result.region = 'glacier';
    else if (/夜|霓虹|赛博|night/i.test(text)) result.region = 'nocturne';
    else if (/赤砂|沙|峡谷|desert/i.test(text)) result.region = 'canyon';
    const walkers = /机甲|步行机|机器人|walker/i.test(text),
      flyers = /无人机|飞行器|drone/i.test(text);
    if (/混编|混合/.test(text) || (flyers && walkers)) result.troops = 'mixed';
    else if (flyers) result.troops = 'drones';
    else if (walkers) result.troops = 'walkers';
    if (/简单|入门|新手|轻松/.test(text)) result.difficulty = 'relaxed';
    else if (/困难|硬核|高难度|地狱/.test(text)) result.difficulty = 'hard';
    else if (/普通|标准|中等/.test(text)) result.difficulty = 'normal';
    count('waves', '', '波|轮进攻');
    count('squad', '每(?:一)?(?:波|轮)(?:有|来|出动|出现|刷出|进攻|各)?', '台|架|个|只|名');
    count('armor', '(?:初始)?(?:装甲|生命|血量)(?:值|为|是|设为|提升至|:)?', '');
    if (result.armor === undefined) count('armor', '', '点(?:装甲|生命)');
  } else {
    const world = requestedScene(text);
    if (world) result.world = world;
    const motifs: Record<string, RegExp> = {
      sailboat: /小船|船帆|帆船|小舟|渔船/,
      windmill: /风车|风力发电/,
      rain: /雨夜|下雨|细雨|雨丝/,
      orbits: /星轨|轨道线/,
      shootingStars: /流星|彗星/,
      bamboo: /竹林|翠竹|竹叶/,
      koi: /鱼群|小鱼|锦鲤/,
      aurora: /极光/,
      fence: /栅栏|篱笆/,
      mist: /薄雾|云雾|晨雾/,
      moon: /月牙|月亮|弯月/,
      waves: /海浪|波浪|海波/,
      fireflies: /萤火/,
      balloons: /热气球/,
    };
    result.motifs = Object.entries(motifs)
      .filter(([, pattern]) => pattern.test(text))
      .map(([name]) => name);
    for (const [style, label] of Object.entries(looks))
      if (style !== 'classic' && text.includes(label)) result.look = style;
    if (/低模|低多边/.test(text)) result.look = 'facets';
    const player = iconAfter(text, /扮演|驾驶|操作|操控|控制|移动|主角(?:是|为|用)?|玩家(?:是|为)?/);
    if (player) result.player = player;
    else if (/飞船|战机|飞机|潜水艇|潜艇|小兔|白兔/.test(text)) {
      const hero = Object.keys(names).filter(
        (k) => ['fighter', 'submarine', 'bunny'].includes(k) && names[k as Icon].test(text),
      );
      if (
        hero.length === 1 &&
        !new RegExp('(?:击落|击中|消灭|躲避|避开|收集|敌人是).{0,6}(?:飞船|战机|飞机|潜艇|小兔)').test(text)
      )
        result.player = hero[0];
    }
    const prize = iconAfter(text, /收集|捡起|吃到|采集|搜集|拾取|捡到|获得|收取/);
    if (prize) result.prize = prize;
    const hazard = iconAfter(text, /躲避|避开|躲开|躲|躲过|碰到|撞到/);
    if (hazard) result.hazard = hazard;
    const enemy = iconAfter(text, /击落|击毁|打掉|消灭|摧毁|敌人(?:为|是)/);
    if (enemy) result.enemy = enemy;
    if (kind === 'targets' || kind === 'lights' || kind === 'pop') {
      const object = iconAfter(text, /点击|点亮|激活|翻转|点中/) || firstIcon(text);
      if (object) result.object = object;
      if (kind === 'targets') {
        const order = targetOrder(text);
        if (order) result.order = order;
        // Ordinals and simultaneous visibility describe layout, not the total hits required.
        const totals = text
          .replace(new RegExp('(?:第|每次(?:点击|点亮)?|只显示|只出现|只展示|只允许)' + numeral, 'g'), ',')
          .replace(/(?:只有|仅有)[一1](?=个|座|盏|枚|颗|只)/g, ',');
        count(
          'hits',
          '',
          '座(?:灯塔|信标)|(?:个|盏|颗|朵|枚|只)(?:灯塔|信标|目标|灯笼|花灯|气球|水晶|星星|金币|云朵)',
          totals,
        );
        count('hits', '点中|点击|命中|点亮|激活', '次(?:获胜|胜利|就赢|通关|即可|为胜)', totals);
        if (/(?:第(?:一|1)(?![十百0-9])|最先)[^不，,。；;！!？?]{0,9}(?:正中央|正中心|画面中心)/.test(text))
          result.firstAtCenter = true;
      }
      if (/(?:点错|误触|点空)(?:保留进度|不扣时|不扣分)/.test(text)) result.penalty = 0;
      count('penalty', '(?:点错|误触|点空)(?:扣掉|扣|减|扣除)', '秒');
    }
    count(
      'goal',
      '(?:收集|吃到|采集|捡到|拾取|击落|击毁|打掉|消灭|摧毁|击败)(?:满|到|够|完|全部|共)?',
      '架|个|颗|枚|根|台|艘|只|朵|块|件|粒',
    );
    count('lives', '(?:漏掉|漏过|放过|碰到|碰撞|撞到|撞击|撞上|失误)(?:障碍物?|敌人|水母|陨石)?', '次|个|架|台|只');
    if (result.lives === undefined) count('lives', '', '条命|条生命|次机会|点生命|次容错');
    const timer = text.replace(/(?:扣除|扣掉|扣|减)[零一二两三四五六七八九十百\d]+秒/g, '');
    const duration = new RegExp(
      '(?:限时|倒计时|坚持|存活|撑过|生存|时间为)(' +
        numeral +
        ')秒|(' +
        numeral +
        ')秒(?:内|获胜|就赢|到零|失败|通关)',
    ).exec(timer);
    if (duration) result.duration = numeric(duration[1] || duration[2]);
    count('rounds', '', '轮(?:获胜|胜利|通关|成功|就赢|挑战)');
    count('moves', '', '步内|步之内|步用完');
    if (kind === 'bricks') {
      count('rowsCount', '', '排(?:彩色)?(?:方块|砖|砖块|积木)');
      count('columns', '每(?:一)?排', '块|个|列');
      if (/掉到底部就失败|落地就输|掉球即|漏接即/.test(text)) result.lives = 1;
    }
    if (kind === 'pop') {
      count('targetScore', '(?:累计|达到|得够|目标|攒满|拿到|得到)', '分');
      count('pointsPerHit', '(?:点击一次|点一次|击中|命中|每次|点中)(?:得|加|获得|加上)?', '分');
      count('missCost', '(?:点空|点错|误触)(?:扣除|扣|减)', '分');
      const seconds = new RegExp('(' + numeral + ')秒(?:里|内)').exec(text);
      if (seconds) result.duration = numeric(seconds[1]);
    }
    if (/竖排|竖屏|竖版/.test(text)) result.orientation = 'portrait';
    if (/横屏|横版/.test(text)) result.orientation = 'landscape';
  }
  if (kind === 'arena' || kind === 'shooter') count('rate', '每秒(?:发射|射出|打出|射击)?', '发|次');
  return result;
}

export function requireFields(data: Values, wanted: Values, keys: readonly string[]) {
  const adjusted: string[] = [];
  for (const key of keys) {
    if (wanted[key] === undefined || wanted[key] === data[key] || data[key] === 'uploaded') continue;
    data[key] = wanted[key];
    adjusted.push(key);
  }
  return adjusted;
}

const labels: Record<string, string> = {
  order: '点击顺序',
  goal: '获胜目标',
  lives: '失败条件',
  duration: '时限',
  rate: '射速',
  player: '主角',
  enemy: '敌方',
  prize: '收集物',
  hazard: '障碍物',
  object: '目标',
  waves: '进攻波数',
  squad: '每波敌人',
  armor: '初始装甲',
  troops: '阵容',
  difficulty: '难度',
  look: '画风',
  world: '场景',
  region: '战场',
  penalty: '点错扣时',
  ballSpeed: '球速',
  paddle: '挡板宽度',
  pointsPerHit: '每次得分',
  missCost: '点空扣分',
  targetScore: '目标分数',
  appearMs: '停留时间',
  beatMs: '闪光节拍',
};
export function checklist(
  kind: LevelType,
  settings: Values,
  adjusted: readonly string[] = [],
  explicit: Values = {},
): RequirementCheck[] {
  const checks: RequirementCheck[] = [{ label: '玩法', detail: levelTypes[kind], state: 'matched' }];
  const add = (key: string, detail: string) => {
    checks.push({ label: labels[key], detail, state: adjusted.includes(key) ? 'adjusted' : 'matched' });
  };
  for (const [key, label] of Object.entries(labels)) {
    if (
      settings[key] === undefined ||
      (key === 'duration' && !settings.duration) ||
      (key === 'difficulty' && kind !== 'arena')
    )
      continue;
    const value = settings[key];
    if (key === 'order') {
      if (kind === 'targets' && typeof value === 'string' && Object.hasOwn(targetLabels, value))
        add(key, targetLabels[value as keyof typeof targetLabels]);
      continue;
    }
    const display =
      value === 'uploaded'
        ? '上传的图片'
        : value === 'pit'
          ? '泥坑'
          : key === 'region'
            ? regions[value as keyof typeof regions]
            : key === 'world'
              ? worlds[value as keyof typeof worlds]
              : key === 'look'
                ? looks[value as keyof typeof looks]
                : key === 'goal'
                  ? (kind === 'shooter' ? '击毁 ' : '收集 ') + value + (kind === 'shooter' ? ' 架' : ' 个')
                  : key === 'lives'
                    ? (kind === 'shooter' ? '漏掉 ' : kind === 'bricks' ? '掉球 ' : '受伤 ') + value + ' 次'
                    : dialLabel(key as DialKey, String(value));
    if (!display) continue;
    if (explicit[key] !== undefined && value !== explicit[key] && value !== 'uploaded')
      checks.push({ label, detail: display + '，请核对', state: 'review' });
    else add(key, display);
  }
  if (kind === 'targets' && Array.isArray(settings.points))
    checks.push({ label: '获胜目标', detail: '点亮 ' + settings.points.length + ' 个目标', state: 'matched' });
  if (kind === 'memory' && Array.isArray(settings.sequence))
    checks.push({ label: '获胜目标', detail: '记住 ' + settings.sequence.length + ' 轮', state: 'matched' });
  if (kind === 'bricks')
    checks.push({ label: '砖块', detail: settings.rowsCount + ' 排 × ' + settings.columns + ' 块', state: 'matched' });
  return checks;
}
