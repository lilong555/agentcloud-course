// 萤火果园 - 贪吃蛇游戏

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const statusEl = document.getElementById('status');
const startBtn = document.getElementById('start');
const pauseBtn = document.getElementById('pause');
const dirBtns = document.querySelectorAll('.dir-btn');

// 游戏配置
const COLS = 20;
const ROWS = 20;
const CELL_SIZE = 24; // 480 / 20
const TICK_RATE = 200; // 毫秒

// 游戏状态
let gameState = 'ready'; // ready, playing, paused, gameover, win
let snake = [];
let direction = { x: 1, y: 0 };
let nextDirection = { x: 1, y: 0 };
let fruit = { x: 10, y: 10 };
let score = 0;
let timerId = null;
let fireflies = [];
let turned = false;
let best = 0;
const message = document.getElementById('message');
const bestEl = document.getElementById('best');

// 初始化萤火虫
function initFireflies() {
  fireflies = [];
  for (let i = 0; i < 15; i++) {
    fireflies.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      radius: Math.random() * 2 + 1,
      speedX: (Math.random() - 0.5) * 0.5,
      speedY: (Math.random() - 0.5) * 0.5,
      opacity: Math.random() * 0.5 + 0.3,
      pulse: Math.random() * Math.PI * 2
    });
  }
}

// 初始化游戏
function initGame() {
  snake = [
    { x: 7, y: 10 },
    { x: 6, y: 10 },
    { x: 5, y: 10 }
  ];
  direction = { x: 1, y: 0 };
  nextDirection = { x: 1, y: 0 };
  fruit = { x: 10, y: 10 };
  turned = false;
  score = 0;
  scoreEl.textContent = score;
  initFireflies();
}

// 更新状态显示
function updateStatus(status) {
  gameState = status;
  const statusMap = {
    'ready': '准备',
    'playing': '进行中',
    'paused': '已暂停',
    'gameover': '游戏结束',
    'win': '已通关'
  };
  statusEl.textContent = statusMap[status];
  const notice = {
    paused: '已暂停 · 继续后从原处出发',
    win: '收齐金橘，果园大丰收！',
    gameover: '本局收获 ' + score + ' 颗金橘',
  }[status];
  message.textContent = notice || '';
  message.hidden = !notice;

  if (status === 'ready' || status === 'gameover' || status === 'win') {
    startBtn.textContent = status === 'ready' ? '开始游戏' : '再来一局';
    pauseBtn.textContent = '暂停';
    pauseBtn.disabled = true;
  } else if (status === 'playing') {
    startBtn.textContent = '重新开始';
    pauseBtn.textContent = '暂停';
    pauseBtn.disabled = false;
  } else if (status === 'paused') {
    pauseBtn.textContent = '继续';
  }
}

// 生成果实
function generateFruit() {
  const emptyCells = [];
  for (let x = 0; x < COLS; x++) {
    for (let y = 0; y < ROWS; y++) {
      const isSnake = snake.some(seg => seg.x === x && seg.y === y);
      if (!isSnake) {
        emptyCells.push({ x, y });
      }
    }
  }

  if (emptyCells.length === 0) {
    return null;
  }

  const randomIndex = Math.floor(Math.random() * emptyCells.length);
  return emptyCells[randomIndex];
}

// 绘制背景
function drawBackground() {
  // 深蓝暮色渐变
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, '#0d1b2a');
  gradient.addColorStop(0.5, '#1b2838');
  gradient.addColorStop(1, '#0d1b2a');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let row = 0; row < ROWS; row++) {
    for (let col = row % 2; col < COLS; col += 2) {
      ctx.fillStyle = 'rgba(78,134,154,.06)';
      ctx.fillRect(col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }
  }
  // 绘制网格线
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= COLS; i++) {
    ctx.beginPath();
    ctx.moveTo(i * CELL_SIZE, 0);
    ctx.lineTo(i * CELL_SIZE, canvas.height);
    ctx.stroke();
  }
  for (let i = 0; i <= ROWS; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * CELL_SIZE);
    ctx.lineTo(canvas.width, i * CELL_SIZE);
    ctx.stroke();
  }
}

// 绘制萤火虫
function drawFireflies() {
  fireflies.forEach(f => {
    f.x += f.speedX;
    f.y += f.speedY;
    f.pulse += 0.05;

    // 边界反弹
    if (f.x < 0 || f.x > canvas.width) f.speedX *= -1;
    if (f.y < 0 || f.y > canvas.height) f.speedY *= -1;

    const glow = Math.sin(f.pulse) * 0.3 + 0.7;
    const alpha = f.opacity * glow;

    // 发光效果
    const gradient = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 3);
    gradient.addColorStop(0, `rgba(255, 255, 150, ${alpha})`);
    gradient.addColorStop(0.5, `rgba(255, 255, 100, ${alpha * 0.5})`);
    gradient.addColorStop(1, 'rgba(255, 255, 100, 0)');

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.radius * 3, 0, Math.PI * 2);
    ctx.fill();

    // 核心
    ctx.fillStyle = `rgba(255, 255, 200, ${alpha})`;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
    ctx.fill();
  });
}

// 绘制果实（带叶子的金橘）
function drawFruit() {
  const x = fruit.x * CELL_SIZE + CELL_SIZE / 2;
  const y = fruit.y * CELL_SIZE + CELL_SIZE / 2;
  const radius = CELL_SIZE / 2 - 2;

  // 发光效果
  const glowGradient = ctx.createRadialGradient(x, y, 0, x, y, radius * 2);
  glowGradient.addColorStop(0, 'rgba(255, 200, 50, 0.6)');
  glowGradient.addColorStop(0.5, 'rgba(255, 180, 30, 0.3)');
  glowGradient.addColorStop(1, 'rgba(255, 150, 0, 0)');
  ctx.fillStyle = glowGradient;
  ctx.beginPath();
  ctx.arc(x, y, radius * 2, 0, Math.PI * 2);
  ctx.fill();

  // 果实主体
  const fruitGradient = ctx.createRadialGradient(x - 2, y - 2, 0, x, y, radius);
  fruitGradient.addColorStop(0, '#ffd966');
  fruitGradient.addColorStop(0.7, '#ffb347');
  fruitGradient.addColorStop(1, '#ff8c00');
  ctx.fillStyle = fruitGradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  // 叶子
  ctx.fillStyle = '#50c878';
  ctx.beginPath();
  ctx.ellipse(x + 3, y - radius + 2, 4, 2, Math.PI / 4, 0, Math.PI * 2);
  ctx.fill();

  // 高光
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.beginPath();
  ctx.arc(x - 2, y - 2, 2, 0, Math.PI * 2);
  ctx.fill();
}

// 绘制蛇（薄荷绿小蛇）
function drawSnake() {
  snake.forEach((seg, index) => {
    const x = seg.x * CELL_SIZE;
    const y = seg.y * CELL_SIZE;
    const padding = 1;

    if (index === 0) {
      // 蛇头
      const headGradient = ctx.createRadialGradient(
        x + CELL_SIZE / 2, y + CELL_SIZE / 2, 0,
        x + CELL_SIZE / 2, y + CELL_SIZE / 2, CELL_SIZE / 2
      );
      headGradient.addColorStop(0, '#7fffd4');
      headGradient.addColorStop(1, '#50c878');
      ctx.fillStyle = headGradient;
      ctx.beginPath();
      ctx.roundRect(x + padding, y + padding, CELL_SIZE - padding * 2, CELL_SIZE - padding * 2, index ? 5 : 8);
      ctx.fill();

      // 圆眼睛
      const eyeOffset = 6;
      const eyeSize = 3;
      let eye1X, eye1Y, eye2X, eye2Y;

      if (direction.x === 1) { // 右
        eye1X = x + CELL_SIZE - eyeOffset;
        eye1Y = y + eyeOffset;
        eye2X = x + CELL_SIZE - eyeOffset;
        eye2Y = y + CELL_SIZE - eyeOffset;
      } else if (direction.x === -1) { // 左
        eye1X = x + eyeOffset;
        eye1Y = y + eyeOffset;
        eye2X = x + eyeOffset;
        eye2Y = y + CELL_SIZE - eyeOffset;
      } else if (direction.y === -1) { // 上
        eye1X = x + eyeOffset;
        eye1Y = y + eyeOffset;
        eye2X = x + CELL_SIZE - eyeOffset;
        eye2Y = y + eyeOffset;
      } else { // 下
        eye1X = x + eyeOffset;
        eye1Y = y + CELL_SIZE - eyeOffset;
        eye2X = x + CELL_SIZE - eyeOffset;
        eye2Y = y + CELL_SIZE - eyeOffset;
      }

      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(eye1X, eye1Y, eyeSize, 0, Math.PI * 2);
      ctx.moveTo(eye2X + eyeSize, eye2Y);
      ctx.arc(eye2X, eye2Y, eyeSize, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(eye1X - 1, eye1Y - 1, 1, 0, Math.PI * 2);
      ctx.moveTo(eye2X, eye2Y - 1);
      ctx.arc(eye2X - 1, eye2Y - 1, 1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 蛇身
      const bodyGradient = ctx.createLinearGradient(x, y, x + CELL_SIZE, y + CELL_SIZE);
      bodyGradient.addColorStop(0, '#50c878');
      bodyGradient.addColorStop(1, '#3da35d');
      ctx.fillStyle = bodyGradient;
      ctx.beginPath();
      ctx.roundRect(x + padding, y + padding, CELL_SIZE - padding * 2, CELL_SIZE - padding * 2, index ? 5 : 8);
      ctx.fill();

      // 鳞片纹理
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });
}

// 绘制游戏
function draw() {
  drawBackground();
  drawFireflies();
  if (gameState !== 'win') drawFruit();
  drawSnake();
}

// 游戏逻辑更新
function update() {
  if (gameState !== 'playing') return;

  // 更新方向
  direction = { ...nextDirection };
  turned = false;

  // 计算新头部位置
  const head = snake[0];
  const newHead = {
    x: head.x + direction.x,
    y: head.y + direction.y
  };

  // 检查撞墙
  if (newHead.x < 0 || newHead.x >= COLS || newHead.y < 0 || newHead.y >= ROWS) {
    endGame('gameover');
    return;
  }

  // 这一步若没有吃到果实，尾格会同时腾出。
  const grows = newHead.x === fruit.x && newHead.y === fruit.y;
  const occupied = grows ? snake : snake.slice(0, -1);
  if (occupied.some(seg => seg.x === newHead.x && seg.y === newHead.y)) {
    endGame('gameover');
    return;
  }

  // 移动蛇
  snake.unshift(newHead);

  // 检查吃果实
  if (grows) {
    score++;
    best = Math.max(score, best);
    bestEl.textContent = best;
    scoreEl.textContent = score;

    // 生成新果实
    const newFruit = generateFruit();
    if (newFruit) {
      fruit = newFruit;
    } else {
      // 填满棋盘，获胜
      endGame('win');
      return;
    }
  } else {
    // 没吃到果实，移除尾部
    snake.pop();
  }

  draw();
}

// 开始游戏
function startGame() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }

  initGame();
  updateStatus('playing');
  draw();
  timerId = setInterval(update, TICK_RATE);
}

// 结束游戏
function endGame(status) {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
  updateStatus(status);
  draw();
}

// 暂停/继续
function togglePause() {
  if (gameState === 'playing') {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    updateStatus('paused');
  } else if (gameState === 'paused') {
    updateStatus('playing');
    timerId = setInterval(update, TICK_RATE);
  }
}

// 设置方向
function setDirection(newDir) {
  if (gameState !== 'playing' || turned) return;
  // 只接受与当前运动轴垂直的第一次转向。
  if (newDir.x * direction.x + newDir.y * direction.y !== 0) return;
  nextDirection = { ...newDir };
  turned = true;
}

const directions = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 }
};

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const movement = e.key.startsWith('Arrow') && directions[e.key.slice(5).toLowerCase()];
  if (movement) {
    e.preventDefault();
    if (!e.repeat) setDirection(movement);
  } else if (e.key === ' ') {
    e.preventDefault();
    if (!e.repeat) togglePause();
  } else if (e.key === 'Enter') {
    if (gameState === 'playing' || gameState === 'paused') {
      if (e.repeat) e.preventDefault();
      return;
    }
    e.preventDefault();
    if (!e.repeat) startGame();
  }
});

startBtn.addEventListener('click', startGame);
pauseBtn.addEventListener('click', togglePause);
dirBtns.forEach(btn => btn.addEventListener('click', () => setDirection(directions[btn.dataset.dir])));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && gameState === 'playing') togglePause();
});

initGame();
updateStatus('ready');
draw();
