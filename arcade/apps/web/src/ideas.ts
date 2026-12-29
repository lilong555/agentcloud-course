import neon from './art/neon.png';
import garden from './art/garden.png';
import lunar from './art/lunar.png';
import snow from './art/snow.webp';

export const ideas = [
  { id: 'space', image: neon, title: '太空闪避', detail: '驾驶飞船，穿过陨石带',
    message: '做一个躲陨石的太空游戏，用方向键驾驶飞船，收集星星得分，坚持 60 秒获胜。' },
  { id: 'lantern', image: garden, title: '花灯解谜', detail: '翻转花灯，点亮整片夜空',
    message: '做一个翻转花灯的解谜游戏，点击花灯时切换自己和相邻花灯的亮暗，在限定步数内点亮全部花灯。' },
  { id: 'jump', image: lunar, title: '星星跳跃', detail: '把握时机，跃向下一颗星',
    message: '做一个靠跳跃收集星星的游戏，点击画面或按空格跳跃，避开障碍，收集 10 颗星星获胜。' },
  { id: 'arena', image: snow, title: '雪谷射击', detail: '在 3D 雪谷迎战无人机',
    message: '做一款 3D 第一人称射击游戏《寒霜哨站》。雪谷里迎战两波无人机，每波四架。初始装甲 120 点，每秒八发，新手难度。' },
];
