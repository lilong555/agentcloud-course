# ArcadeForge · 课程演示环境

## 公网入口

打开[游戏大厅](https://arcade.liyinlong.me/)或用手机扫描[二维码](../docs/course/diagrams/arcade-qr.png)即可试玩。公开游戏链接可直接分享。进入[创作台](https://arcade.liyinlong.me/create)后，玩家可写下想法，获授权的创作者可提交任务、上传素材和发布作品。登录支持邮箱和 GitHub。

[《赤砂前哨》](https://arcade.liyinlong.me/play/d9bba31a-0672-442e-a3c9-1416afd6b9a5)是一款[内置的原创 3D 射击游戏](examples/red-dune/)。击退三波机甲，守住 07 号前哨。点击战场后，WASD 移动，鼠标指向核心并按住左键射击，移至边缘或拖动右键转向。Q 切枪，R 装填，P 暂停。触屏推荐横屏，左侧摇杆移动，按住目标开火。

公网 Web、API、后台任务、数据库、对象存储和隔离浏览器运行在阿里云。Caddy 管理两个域名的 HTTPS 证书。主站处理会话和创作，`games.liyinlong.me` 提供独立游戏资源。后台任务经服务器间的鉴权通道请求 `cannlab` 上的 Qwen4-35B-A3B。已发布游戏直接从持久化的版本包加载。公网服务独立运行，演示电脑可以关闭。

公网库和独立课程库分别保存后续创作。公网库保留历史作品、账号和笔试交付页。两套环境可按同一个任务编号找到星港和邮差的课堂样例。公网登录、访问控制和文件核验见[测试报告](../docs/course/TESTING.md#公网试玩与创作授权)。

## 从试玩到改编

在[七日热玩](https://arcade.liyinlong.me/?order=popular)或作者页找到公开游戏。进入《赤砂前哨》后，创作者选择「制作我的版本」并确认，工位会创建一份标明原作的独立草稿。授权范围是作者选定的公开版本，原作对话、私人附件和任务记录留在原工位。

在支持调参的草稿中打开「边玩边调」。编辑开场标题可以预览游戏封面。滑动射速、切换战场或更换角色后，预览按新配置重开。「对比原稿」可往返查看两个效果。「保存为新版本」会重新检查，原稿和大厅版都保留。改编与调参使用游戏已有资源，模型请求数为零。

发布时可为当前版本勾选「允许其他创作者改编」。关闭授权后，后续请求会重新核对，已经交付的独立作品可以继续使用。玩家在试玩页打开「分享海报」即可保存带二维码的 PNG。[授权、预览和分享验收](../docs/course/TESTING.md#授权改编与边玩边调)

## 从一句话到可玩草稿

在创作台写下“方向键驾驶飞船躲陨石，收集星星得分，坚持 60 秒获胜”，就能在「创作现场」看见主创分工、设计关卡、绘制场景和浏览器试玩。草稿出现后直接点画面开始，按住右方向键或 D 拾取第一颗星。需要调整时长时，从满意的版本继续创作。

- Qwen 根据操作与胜负规则设计关卡。12 类 [2D 玩法](examples/studio/rules/)包括点选、闪光记忆、格子寻物、双人连线、长尾收集、射击、自由收集、翻灯、跳跃、限时生存、弹球消砖和限时点选。模型决定布局、角色、节奏和场景细节，制作工具核对用户指定的角色、收集物与数值。
- 例如输入「做一款 3D 第一人称射击游戏《寒霜哨站》，极地雪谷，两波无人机，每波四架，初始装甲 120 点，每秒八发，新手难度」。模型规划战场和编队，[原创 3D 模块](examples/red-dune/)负责渲染、射击、掩体和结算。
- 特殊玩法可由模型编写独立的更新、绘制和初始化逻辑，或直接使用游戏 SDK。单张授权图片可用作点击目标，支持点中后换位置。已有作品与绑定图片保留源码编辑入口。
- [制作工具](apps/worker/src/studio.ts)输出可编辑的 JavaScript。每份候选都经过静态检查、隔离浏览器实操、重开复验和画面测量。试玩条件在制作前确定，修复阶段沿用同一组操作。作者试玩后自行决定是否发布。

[同题创作实测](../docs/course/TESTING.md#qwen-同题创作) · [玩法测试](tests/worker/studio.test.mjs)

## 独立课程环境

独立课程版部署在 `cannlab`。浏览器从 [localhost:13080](http://localhost:13080) 进入工作台，从 `127.0.0.1:14100` 加载游戏。主站使用 `localhost` 以保持来源、会话和预览签名匹配。模型请求只在 `cannlab` 发往 `http://127.0.0.1:18440/v1/responses`，模型名为 `Qwen4-35B-A3B`。验证游戏的 Chromium 由 `aliyun` 的私网容器提供。

### 连接课程演示库

从课程仓库根目录运行。`open` 是默认操作，启动已安装的远端服务、建立 SSH 连接并检查环境。已有通道时会复用。首次建立通道的终端需要在演示期间保持连接。

```sh
python3 scripts/arcade.py
```

打开大厅即可试玩。进入「创作台」选择邮箱注册或登录。使用已有演示账号可以查看两款游戏的任务历史。新账号从「新建游戏」开始，[规则样例](examples/live-input/lantern.md)可直接上传。播放既有作品和预览草稿只读取已保存资源，点击「发送创作」「继续创作」「重试」或申请影片会启动对应生成任务。

| 根目录命令 | 作用 |
| --- | --- |
| `python3 scripts/arcade.py check --brief` | 现场核验模型、真实运行记录、独立浏览器、匿名访问、草稿保护及公开游戏包。省略 `--brief` 输出完整 JSON |
| `python3 scripts/arcade.py validate` | 在 `cannlab` 运行静态检查、类型检查、单元测试、构建、数据库集成与 Worker 回归 |
| `python3 scripts/arcade.py deploy` | 同步课程应用，安装锁定依赖并重启 API、Web 与 Worker。选在创作任务结束后执行 |
| `python3 scripts/arcade.py stop` | 停止课程服务和私有数据库，数据保存在远端用户目录。演示终端用 Ctrl+C 断开其创建的通道 |

## 从源码部署

**演示终端**　Linux 或 WSL2，Python 3.10+、OpenSSH、rsync 和浏览器。配置 `ssh cannlab` 与 `ssh aliyun` 免交互登录，允许本地与远端端口转发。主站与游戏的本地端口分别为 13080、14100。

**模型与应用主机**　`cannlab` 为 Linux ARM64，需 Python 3.10+、npm、rsync、tmux、curl、dpkg-deb，具备下载依赖的网络。已部署的模型服务应在该机的 `127.0.0.1:18440/v1/models` 列出 `Qwen4-35B-A3B` 并支持 Responses 工具调用。预留回环端口 13080、13081、14100、15432、19000。OpenSSH 需支持 Unix 套接字转发。验证器经私有目录下的 `verifier.sock` 连接，每次重连都会切换到新套接字。

**验证主机**　`aliyun` 需具备 Docker Compose 和支持 Chromium 沙箱的 Linux 内核，SSH 用户能读取验证容器 IP。现有环境复用 `arcadeforge-verifier-1`。如使用空白验证主机，将 `arcade/` 的源码和 `.env.example` 放在该机的独立目录，在这个目录只启动验证服务。该命令适用于全新主机。

```sh
docker compose --env-file .env.example -p arcadeforge up -d --build verifier
docker compose --env-file .env.example -p arcadeforge ps verifier
```

**安装课程应用**　回到演示终端，从仓库根目录执行。部署脚本自带课程运行配置，密钥首次运行时随机生成。首次安装会从 npm 获取 Node 22.22.0、pnpm 10.34.9 和 PostgreSQL 16 的 ARM64 包，校验 RustFS 1.1.0 安装包摘要，使用 `pnpm-lock.yaml` 安装应用。API 启动时创建数据表和样例。

```sh
python3 scripts/arcade.py deploy
python3 scripts/arcade.py open
```

另一个终端运行 `python3 scripts/arcade.py check --brief`。空库将导入《霓虹快递》《星轨花园》《赤砂前哨》三款内置游戏、《月壤温室》历史作品与《点亮星港》公开包。`examples/imported-live/` 保存原作品的历史来源，`examples/cannlab-live/` 保存本次公开版本的来源。空库的 `runs` 初始为空，已导入的公开包只提供试玩。使用自己的账号新建游戏后可以查看本人任务、分工和私有草稿。

**复现首个创作流程**　注册后进入「新建游戏」，上传 [lantern.md](examples/live-input/lantern.md)，粘贴[现场输入](../docs/course/DEMO.md#现场输入)中的「星港首稿」要求。第一次进入「创作现场」即可查看实时成员，交接发生后可打开协作影片。草稿就绪后点画面开始，再点中央灯塔，核对舞台下方的 1 分。点击「发布此版本」，填写独立标题，确认后从隐私窗口进入大厅试玩。从第一次回复选择「从这里继续」，输入改稿要求。新稿生成后，在作者窗口试玩并通过「试玩大厅版 v1」核对公开版本。再次启动时登录同一账号查看历史。

**复现计分规则**　新建另一款游戏，上传 [beacons.md](examples/live-input/beacons.md)，使用[《夜幕信号》的创作要求](../docs/course/DEMO.md#现场输入)。开始后先点未轮到的目标，再点中央并重复点击。核对 0、1、1 分，按顺序激活六座后再重开。[实机结果](../docs/evidence/arcade-acceptance.json#L153-L237)

## 运行与排查

`cannlab` 下的 `~/.local/share/agentcloud-arcade/` 存放独立工具链、应用、数据库、对象和私有配置。通过 `tmux -L arcadeforge-course ls` 可查看 `objects`、`api`、`web`、`worker`。服务日志位于同目录的各自 `.log` 文件。保持启动终端打开，SSH 断线后脚本会重新建立转发并复查服务。若启动终端已退出，重新运行 `open`。恢复后先从任务历史查原任务，按需重新加载播放器或重试未完成的任务。

| 现象 | 检查入口 |
| --- | --- |
| 能看到大厅，游戏资源加载失败 | 在演示终端确认转发端口 14100 可用，核对运行诊断和 `check` 中的版本及摘要 |
| 新作停在试玩检查 | 在 `cannlab` 运行 `curl --unix-socket ~/.local/share/agentcloud-arcade/verifier.sock http://localhost/healthz`，核对 `ok` 和 `chromiumSandbox` 均为真。若连接失败，检查 SSH 转发和 `aliyun` 验证容器 |
| 模型调用失败 | 在 `cannlab` 检查 18440 的模型列表与 Worker 日志。恢复后查原任务，再由作者决定是否重试 |
| 影片提示制作中断 | 切回「分工记录」查看每次委托与检查。可用时点击「重试影片」继续已有片段。播放器连接超时可直接点「重新加载播放器」 |

`compose.yml` 给出整套容器配置，默认关闭模型创作。仅在容器网络可直达 `cannlab` 的模型服务时设置 `CANNLAB_ADDRESS` 与 `CANNLAB_ENABLED=true`。[容器验收](https://github.com/lilong555/agentcloud-course/actions/runs/51939461187/job/160586442796)从空库启动服务，检查大厅、隔离浏览器、试玩和页面交互。另在 `cannlab` 独立目录使用新工具链、空数据库和新对象存储，实测了真实创作、发布、改稿和完整服务重启。模型及独立验证容器由既有环境提供。[复现记录](../docs/course/TESTING.md#独立环境复现)

## 工程资料

| 内容 | 课程版依据 | 复用项目的设计来源 |
| --- | --- | --- |
| 产品与架构 | [产品故事](../docs/course/PRODUCT_STORY.md) · [决策](../docs/adr/0004-0006-arcade.md) | [01 产品与架构](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/01-product-and-architecture.md) |
| 多 Agent 创作 | [委托与复验](../models/arcade.md#uc-22-分工与复验) · [测量](apps/worker/src/frame-metrics.ts) | [02 Agent 执行器](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/02-agent-harness.md) |
| 运行与隔离 | [运行包](packages/runtime/src/) · [舞台](apps/web/src/scene.tsx) | [03 运行时](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/03-runtime-and-security.md) |
| 数据与接口 | [构件与接口](../models/arcade.md#构件与接口) · [迁移](packages/db/migrations/) | [04 数据与 API](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/04-data-api-and-telemetry.md) |
| 交付 | [演示](../docs/course/DEMO.md) · [测试](../docs/course/TESTING.md) | [05 执行与交付](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/05-execution-and-delivery.md) |
| 贡献与复核 | [AI 使用报告](../docs/course/AI_USAGE.md) · [分工](../docs/course/TEAM.md) | [06 协作记录](https://github.com/lilong555/ArcadeForge/blob/e02b6f43645ae46614f9df8cad5cfbd8d50b18e7/docs/06-ai-collaboration-and-submission.md) |
