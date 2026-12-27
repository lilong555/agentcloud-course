import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { gameSpecSchema } from '@arcadeforge/contracts';
import { makeCandidate } from '@arcadeforge/runtime';
import { verifyCandidate } from '../../apps/verifier/dist/verify.js';
import { VerificationBrowser } from '../../apps/verifier/dist/browser.js';

// Fixture games run in real sandboxed Chromium; this suite does not call a model.
const catalog = JSON.parse(await readFile(new URL('../../examples/fixtures/catalog.json', import.meta.url), 'utf8'));
const spec = gameSpecSchema.parse(catalog[0].spec);
const code = `export function createGame(sdk) {
  let started = false, score = 0, done = false;
  return {
    update(dt, input) {
      if (input.keysPressed.has('Enter')) started = true;
      if (!started || done) return;
      if (input.keysPressed.has(' ') || input.pointer.clicked) {
        score++; sdk.score(score);
        if (score === 3) { done = true; sdk.gameOver({outcome:'win', score}); }
      }
    },
    render() { sdk.ctx.fillStyle = done ? '#00bb77' : '#223355'; sdk.ctx.fillRect(0,0,sdk.width,sdk.height); }
  };
}`;
const key = { kind: 'key_press', key: 'Space' };
const ending = { kind: 'expect_game_over', outcome: 'win' };
const steps = [key, key, key, ending];

async function verify(source, actions = steps, browser) {
  const gameId = randomUUID(), versionId = randomUUID();
  const candidate = await makeCandidate(gameId, versionId, spec, new Map([['game.js', Buffer.from(source)]]));
  const result = await verifyCandidate({ ...candidate, candidateHash: candidate.hash, gameId, versionId, viewport: spec.viewport, actions }, true,browser);
  assert.equal(result.candidateHash, candidate.hash);
  return result;
}

test('真实浏览器逐帧处理连续输入，核对胜利并重开复测', async () => {
  const report = await verify(code);
  assert.equal(report.passed, true, JSON.stringify(report.errors));
  assert.equal(report.checks.find(check => check.name === 'restart').passed, true);
  assert.ok(report.checks.find(check => check.name === 'step_4').summary.includes('实际胜利'));
  assert.ok(report.firstFramePngBase64 && report.afterActionPngBase64);
  assert.notEqual(report.firstFramePngBase64, report.afterActionPngBase64);
});

test('画布结束且上报得分，遗漏 GAME_OVER 时返回具体断言失败与截图', async () => {
  const missing = code.replace("sdk.gameOver({outcome:'win', score});", '');
  const report = await verify(missing);
  assert.equal(report.passed, false);
  assert.match(report.errors.find(error => error.code === 'gameplay_expectation_failed').message, /第 4 步.*胜利.*尚未上报.*sdk.gameOver/);
  assert.ok(report.firstFramePngBase64 && report.afterActionPngBase64);
  assert.equal(report.checks.some(check => check.name === 'restart'), false);
});

test('鼠标操作获得分数、失败结算和错误目标都按实际事件验证', async () => {
  const click = { kind: 'pointer_click', x: 200, y: 200 };
  const scored = await verify(code, [click, { kind: 'expect_score', minimum: 1 }]);
  assert.equal(scored.passed, true, JSON.stringify(scored.errors));
  const loseCode = code.replace("outcome:'win'", "outcome:'lose'");
  const lost = await verify(loseCode, [key, key, key, { kind: 'expect_game_over', outcome: 'lose' }]);
  assert.equal(lost.passed, true, JSON.stringify(lost.errors));
  const wrong = await verify(loseCode);
  assert.equal(wrong.passed, false);
  assert.match(wrong.errors.find(error => error.code === 'gameplay_expectation_failed').message, /期望胜利结算，实际失败/);
});

test('拒绝开始前结算，异常检查后可继续验证下一候选', async () => {
  const early = await verify(code.replace('let started = false,', "sdk.gameOver({outcome:'win'}); let started = false,"));
  assert.equal(early.passed, false);
  assert.ok(early.errors.some(error => error.code === 'ended_before_input'));
  const broken = await verify(code.replace('score++;', "throw new Error('GAMEPLAY_TEST_FAULT'); score++;"));
  assert.equal(broken.passed, false);
  assert.ok(broken.errors.some(error => error.message.includes('GAMEPLAY_TEST_FAULT')));
  const recovered = await verify(code);
  assert.equal(recovered.passed, true, JSON.stringify(recovered.errors));
});

test('渲染负载下按固定帧时序输入，首局与重开均命中相同跳跃窗口', async () => {
  const timed = `export function createGame(sdk) {
    let started = false, elapsed = 0, ended = false;
    return {
      update(dt,input) {
        if (!started) { if(input.keysPressed.has('Enter')) started=true; return; }
        if (ended) return;
        elapsed += dt;
        if (input.keysPressed.has(' ')) {
          ended=true;
          sdk.gameOver({outcome:elapsed>=.62 && elapsed<=.85?'win':'lose',score:1});
        }
      },
      render() {
        let shade=0;
        for(let i=0;i<2000000;i++) shade+=Math.sin(i);
        sdk.ctx.fillStyle=started && shade>0?'#36a88b':'#223355';sdk.ctx.fillRect(0,0,sdk.width,sdk.height);
      }
    };
  }`;
  const result = await verify(timed, [{kind:'wait',durationMs:700},key,ending]);
  assert.equal(result.passed,true,JSON.stringify(result.errors));
  assert.equal(result.checks.find(check=>check.name==='restart').passed,true);
});

test('按住、等待与鼠标输入共享游戏时钟，重开后保持相同时序', async () => {
  const timed = `export function createGame(sdk) {
    let started=false, elapsed=0, held=0;
    return {
      update(dt,input) {
        if(!started) { if(input.keysPressed.has('Enter')) started=true; return; }
        elapsed+=dt;
        if(input.keysDown.has('ArrowRight')) held+=dt;
        if(input.pointer.clicked) sdk.gameOver({
          outcome:held>=.68 && held<=.72 && elapsed>=1.2 && elapsed<=1.26?'win':'lose',score:1
        });
      },
      render() {sdk.ctx.fillStyle='#223355';sdk.ctx.fillRect(0,0,sdk.width,sdk.height);}
    };
  }`;
  const result=await verify(timed,[{kind:'key_hold',key:'ArrowRight',durationMs:700},
    {kind:'wait',durationMs:500},{kind:'pointer_click',x:200,y:200},ending]);
  assert.equal(result.passed,true,JSON.stringify(result.errors));
  assert.equal(result.checks.find(check=>check.name==='restart').passed,true);
});

test('相邻任务复用进程，各自的浏览器上下文关闭后清除状态，异常与空闲自动回收',async t=>{
  const browser=new VerificationBrowser(true,1000,6);
  t.after(()=>browser.close());
  const a=await browser.open(spec.viewport);
  await a.addCookies([{name:'trial',value:'first',url:'https://example.test/'}]);
  const pid=browser.pid;
  assert.ok(pid);
  await browser.release(a,true);
  const b=await browser.open(spec.viewport);
  assert.equal(browser.pid,pid);
  assert.deepEqual(await b.cookies(),[]);
  assert.deepEqual(b.pages(),[]);
  await browser.release(b,true);
  const bad=await verify(code.replace('let started','setTimeout(()=>{throw Error("DELAYED_FAILURE")}, 1000);let started'),steps,browser);
  assert.equal(bad.passed,false);
  assert.ok(bad.errors.some(e=>e.message.includes('DELAYED_FAILURE')),JSON.stringify(bad.errors));
  assert.equal(browser.pid,undefined);
  const good=await verify(code,steps,browser);
  assert.ok(good.passed,JSON.stringify(good.errors));
  assert.ok(browser.pid&&browser.pid!==pid);
  for(let i=0;i<35&&browser.pid;i++)await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal(browser.pid,undefined);
});

test('上下文创建挂起时回收进程，下一次验证独立启动', { timeout: 40_000 }, async t => {
  const browser = new VerificationBrowser(true, 15000, 6, 2500);
  t.after(() => browser.close());
  const first = await browser.open(spec.viewport);
  const process = first.browser();
  const pid = browser.pid;
  await browser.release(first, true);
  t.mock.method(process, 'newContext', () => new Promise(() => {}));
  const failed = await verify(code, steps, browser);
  assert.equal(failed.passed, false);
  assert.ok(failed.errors.some(e => e.message.includes('创建独立试玩环境超时')), JSON.stringify(failed.errors));
  assert.equal(browser.pid, undefined);
  const recovered = await verify(code, steps, browser);
  assert.ok(recovered.passed, JSON.stringify(recovered.errors));
  assert.ok(browser.pid && browser.pid !== pid);
});

test('操作后观察窗口覆盖一秒以上的游戏逻辑，长帧也能捕捉延时异常',async()=>{
  const deferred=code.replace('let started','let elapsed=0;let started')
    .replace('if (!started || done) return;', 'if (!started || done) return; elapsed+=dt;if(elapsed>1.1)throw Error("LATE_LOGIC");');
  const report=await verify(deferred,[key,{kind:'expect_score',minimum:1}]);
  assert.equal(report.passed,false);
  assert.ok(report.errors.some(e=>e.message.includes('LATE_LOGIC')),JSON.stringify(report.errors));
});
