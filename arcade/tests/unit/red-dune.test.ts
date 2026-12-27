import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { packageBundle } from '@arcadeforge/runtime';
import { fixtureCandidate } from '../../apps/api/src/seed.ts';
import { campaign, createMission, targetAt, wallDistance } from '../../examples/red-dune/src/combat.js';
import { cover, world } from '../../examples/red-dune/src/arena.js';
import { camera, clamp } from '../../examples/red-dune/src/geometry.js';

const step = 1 / 60;
const idle = { x: 640, y: 360, turn: 0, tilt: 0, side: 0, forward: 0, fire: false, touch: false };
type Result = { outcome: string; score: number };

function game(options={}) {
  const results: Result[] = [], scores: number[] = [];
  const mission = createMission({
    score(value: number) { scores.push(value); },
    gameOver(value: Result) { results.push(value); },
  }, { play() {} },false,options);
  const frame = (input = {}) => mission.tick(step, { ...idle, ...input });
  frame({ start: true });
  return { s: mission.s, frame, results, scores };
}

test('赤砂前哨完整打包模块和原画，重复及越界路径在读文件前被拒绝', async () => {
  const base = new URL('../../examples/fixtures/', import.meta.url);
  const catalog = JSON.parse(await readFile(new URL('catalog.json', base), 'utf8'));
  const f = catalog.find(({ key }: { key: string }) => key === 'red-dune');
  const { spec, candidate } = await fixtureCandidate(f);
  const art = await readFile(new URL(f.cover, base));
  const bundle = packageBundle(f.gameId, f.versionId, spec, candidate.files, art);
  assert.equal(bundle.files.size, 5 + f.modules.length);
  assert.equal(art.readUInt32BE(16), spec.viewport.width);
  assert.equal(art.readUInt32BE(20), spec.viewport.height);
  for (const path of ['game.js', '../outside.js', 'src/../game.js']) {
    await assert.rejects(fixtureCandidate({ ...f, modules: [path] }), /示例模块无效/);
  }
});

test('射线先撞掩体，露出掩体的核心可被击中', () => {
  const cam = camera(-4.8, 1.72, -10, 0, 0);
  const enemy = { kind: 'fly', hp: 58, x: -4.8, y: 1.72, z: 0, scale: 1 };
  assert.equal(targetAt(cam, [enemy], 640, 360).enemy, undefined);
  assert.ok(Math.abs(wallDistance([-4.8, 1.72, -10], [0, 0, 1]) - 4.35) < .001);
  enemy.y = 3.8;
  const [x, y] = cam.project(enemy.x, enemy.y, enemy.z);
  const hit = targetAt(cam, [enemy], x, y);
  assert.equal(hit.enemy, enemy);
  assert.equal(hit.critical, true);
});

test('首枪计分，暂停冻结战斗，换弹和切枪仅影响当前武器', () => {
  const { s, frame, scores } = game();
  frame({ fire: true });
  assert.deepEqual(scores, [145]);
  assert.deepEqual(s.ammo, [25, 7]);
  frame({ pause: true });
  const snapshot = [s.time, s.player.life, s.player.z, s.ammo[0]];
  for (let i = 0; i < 900; i++) frame({ fire: true, forward: 1 });
  assert.deepEqual([s.time, s.player.life, s.player.z, s.ammo[0]], snapshot);
  frame({ start: true });
  frame({ reload: true });
  assert.ok(s.reload > 0);
  for (let i = 0; i < 80; i++) frame();
  assert.equal(s.ammo[0], 26);
  frame({ switch: true });
  for (let i = 0; i < 20; i++) frame();
  frame({ fire: true });
  assert.deepEqual(s.ammo, [26, 6]);
});

test('从场地两侧迎战，三波共 14 台敌机，首领被击毁后只结算一次', () => {
  for (const advance of [0, 1]) {
    const { s, frame, results } = game();
    const counts: number[] = [];
    for (let i = 0; i < 3600 && s.mode === 'game'; i++) {
      if (counts.length < s.wave) {
        counts.push(s.enemies.length);
        if (s.wave === 3) assert.equal(s.enemies[0].kind, 'heavy');
        for (const e of s.enemies) {
          if (e.kind === 'fly') continue;
          for (const box of cover) {
            const dx = e.x - clamp(e.x, box.x0, box.x1), dz = e.z - clamp(e.z, box.z0, box.z1);
            assert.ok(Math.hypot(dx, dz) >= .59 * e.scale);
          }
        }
      }
      let shot = {};
      for (const e of s.enemies) {
        const [x, y, depth] = s.cam.project(e.x, e.y, e.z);
        if (depth > 0 && x >= 0 && x <= 1280 && y >= 0 && y <= 720 && targetAt(s.cam, s.enemies, x, y).enemy) {
          shot = { x, y, fire: true };
          break;
        }
      }
      frame({ ...shot, forward: s.wave === 1 ? advance : 0 });
    }
    frame({ fire: true });
    assert.deepEqual(counts, [4, 5, 5]);
    assert.equal(s.kills, 14);
    assert.deepEqual(results, [{ outcome: 'win', score: s.score }]);
  }
});

test('装甲耗尽后单次结算，再开一局恢复装甲与弹药', () => {
  const { s, frame, results } = game();
  for (let i = 0; i < 1800; i++) frame();
  assert.deepEqual(results, [{ outcome: 'lose', score: 0 }]);
  assert.equal(s.player.life, 0);
  const next = game();
  assert.equal(next.s.player.life, 100);
  assert.equal(next.s.score, 0);
  assert.deepEqual(next.s.ammo, [26, 7]);
});

test('三类战场使用不同网格，五波编队、装甲、首击和重开按各自设置结算',()=>{
  const meshes=['glacier','nocturne','canyon'].map(region=>world(region).data);
  assert.equal(new Set(meshes.map(mesh=>mesh.length)).size,3);
  for(const mesh of meshes)assert.ok(mesh.length%30===0&&mesh.every(Number.isFinite));
  for(const troops of ['mixed','drones','walkers']){
    for(const waves of [1,2,3,4,5]){
      for(const squad of [0,1,2,3,4,5,6]){
        const groups=campaign({troops,waves,squad});
        assert.equal(groups.length,waves);
        for(const [i,group] of groups.entries()){
          assert.equal(group.length,squad||(i?5:4));
          for(const [kind,x,z] of group){
            if(troops!=='mixed')assert.equal(kind,troops==='drones'?'fly':'bot');
            if(kind==='fly')continue;
            assert.ok(!cover.some(o=>x>o.x0&&x<o.x1&&z>o.z0&&z<o.z1));
          }
        }
      }
    }
  }
  for(const [troops,region,score] of [['drones','glacier',145],['walkers','nocturne',25]]){
    const {s,frame,scores}=game({troops,region,waves:2,squad:4,armor:120,rate:8});
    assert.equal(s.player.life,120);
    assert.equal(s.total,8);
    assert.equal(s.enemies.length,4);
    frame({fire:true});
    assert.equal(scores[0],score);
    assert.equal(s.cool,.125);
  }
  const original=game();
  assert.equal(original.s.player.life,100);
  assert.equal(original.s.total,14);
});
