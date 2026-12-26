import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const filmDesignGuide = readFileSync(new URL('../design/crew-film.md', import.meta.url), 'utf8');
export const filmDesignRevision = createHash('sha256').update(filmDesignGuide).digest('hex');
export const filmInstructions = `${filmDesignGuide}

append_film 输出约定：输出一个完整工具调用。design 首段填写，续段填 null。elements 只添加新对象，先写父 group 再写子元素，x/y 相对 parent。group 关联 member 或 null；rect/ellipse 可使用圆角、描边；path 自由绘制；text 左上角定位，width 换行，weight 控制字重。
新顶层或加入旧 group 的元素默认 opacity=0，需动画入场；新 group 内的子元素初始可见。组装成整体的对象尽量一起移动。tracks 格式 {target,property,ease,keys:[[秒,值],...]}，property 为 x/y/scale/rotation/opacity/draw。每个 target/property 全段只能出现一条轨道，所有动作合并在该轨道里。时间从 0.2 秒开始填写，例如 [[0.2,0.3],[1.6,1]]，首项的秒数严格大于零。系统自动插入第零秒初态。camera 为全场镜头。每轨 2–4 个目标点，充分复用已有对象，每段总输出争取 1400–2200 tokens，避免重复静态字段和不必要的关键帧，duration<=8，keys<=duration。
系统自动将 events 绑定到片段前 65% 的时间内，后段留给观众查看成果。务必为 requiredMembers 的每位成员保留有姓名的可见形体，持续到片段末尾。至少一条 x 或 y 轨道在两秒内移动 40 像素。真实成员的 id 和姓名沿用 members，隐藏的作者保持幕后。`;
