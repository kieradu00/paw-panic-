# Phase 4 状态

- 加入昵称、Quick Match、10 秒 AI 补位、独立 Solo Challenge、三轮计分、自动切图与结算领奖台。
- 冰面使用用户素材的表面纹理对齐原有方格边界，完整和裂纹两态可见。保留外围优先碎裂与连通性规则。
- 当前角色选项为 Kiko。小猫、小狐狸等可选角色尚缺四向素材。
- 公开部署、全班规模公网并发和最终视觉验收待做。部署需要授权外部托管与仓库。
- 本地八名真人客户端验证自动分成两间四人房，同时运行独立 Solo；另一名排队客户端验证 10 秒 AI 补位。完成 Ice → Disco → Boom 三轮和同步总分。Chrome 验证 Solo 入口与冰面资源实机渲染。
- 入场改为 Kiko 图片角色卡。Disco 保持场地尺寸，白框安全砖逐次收紧为 3、2、1 格。规则测试已确认同色但无白框的砖也会消失，AI 会争夺白框目标。
- Ice Panic 首次从边缘裂开，后续可以在中间开洞。剩余地砖必须经上下左右连成一片。开裂用冰蓝裂纹素材和浅色描边提示。100 次随机完整融冰模拟通过。
- Disco Panic 每块安全砖限一人。归零时以角色中心到砖心的距离排序，界面标出争夺中心点。已测试同格竞争和分别占格。
- 正式地图美术第一批接入 Disco 舞台和 Boom 嘉年华两张场景背景，并为可交互地砖增加倒角高光和厚度。用户提供的主页、冰场和舞池效果图作为后续美术参考。
- 独立大厅、视口比赛界面和最终领奖台。中途结算在地图内短暂浮层显示。Canvas 按设备像素比渲染，比赛中 Kiko 提至约 55 逻辑像素。
- Player-facing interface and server messages are in English, including matchmaking, arena instructions, and results.
- 使用用户提供的 23 张首页图片实现全英文大厅、六角色选卡、中央动画、三种模式、设置及玩法说明。好友房支持六码和由房主开赛。
- Chrome 验证图片、选卡、弹窗、等待大厅及 Solo 进场。本机联机验证好友房开赛权限、角色同步、四人 Quick Match 与 AI 外观分配。
- Kiko 使用四向比赛图。其余五位使用独立展示图，比赛中由脚底箭头提示方向，待四向比赛素材。
- 首页 V2 审核 23 个原始 PNG，保留原件，另存清理版。六角色情形分别设定落脚点，恢复木牌和英文副标题。素材补件清单随实机截图交付。
- 接入用户重制的 23 张 V2 PNG，并按 manifest 校对校验和、可见轮廓和脚底锚点。采用素材内嵌的英文副标题并保留独立木牌。Chrome 验证六个角色、三种窗口和 Solo 进场，本机协议验证三个模式。
- V2.1 接入新版 Logo、共用紫色按钮底图和独立书本与齿轮图标。顶部控件使用真实英文标签及相同文字样式。
- Kiko 立绘整体向右平移，双脚中点对准台面中心。切换等待图像解码，再播放脚底锚定的弹跳和呼吸。
- Ice Panic 接入极光海面、扬雪、碎冰与水花原包素材，以及 16:9 斜俯视和实时 HUD。先按素材包建议保留服务器方格，地砖与角色同一投影。六边形地砖素材待独立确认地形迁移后使用。
- Ice Panic 迁移为围绕中心三圈、37 格的尖顶轴向六边形网格。落水、连通、AI 与客户端使用同一格心和半径。正常与预警采用原包厚冰砖，角色仅在冰图适当放大。
- 冰面静态层只在冰砖状态、素材就绪或画布尺寸变化时重画。角色位置用浏览器帧插值，键盘状态改变立即发送。Chrome 本机实测帧间隔 P95 16.7 ms，按下和松开到发起请求均约 1 ms，采样期间静态层没有重复重画。
- Ice Panic 第二轮美术：共享投影下移 10/360 并等比缩小 3%；角色按脚底排序、使用柔和接触阴影、移动起伏与冲撞反馈；精简英文 HUD、统一榜单和紫色按钮。赛事物理保持原参数。

## 已确认的后续开发项

- 冲撞手感。保留点按 Space 朝面向立即冲刺，通过走位、角度和时机打出重撞。拉开普通接触、冲刺正面命中、双冲正撞和侧擦的反馈差异。优先让正面命中的对手沿受力方向明显滑退，配合冲刺起势、雪尾、后仰和命中音效。先在 Ice Panic 验收场中央受击后的回位机会，以及边缘命中的落水表现。
- 音乐。为游戏准备一条能贯穿整体风格的主题，覆盖首页与赛后场景。Ice Panic、Disco Panic 和 Boom Tag 分别有自己的地图配乐。试玩时检查地图切换时的音乐衔接，以及配乐是否盖住撞击、破冰和炸弹提示音。
- Solo AI。用户实测三名 AI 会扎堆并长时间停在原位。为各地图加入分散、重新走位和卡住后的脱离逻辑。Ice Panic 保持避开破冰与缺口，Disco 保持争夺安全格，Boom Tag 保持追逃。验收时让真人短时间不操作，观察 AI 能否主动走位并继续完成地图目标。
- Ice Panic 冲撞试玩：正面冲刺有独立强击退，双冲正撞双方弹开，侧擦沿用轻击退。强撞附冰屑和程序合成短音，参数待真人试玩。
- Ice Panic 重撞试玩第二版。正面击退速度上限由 7.1 提至 9.4，双冲对撞由 5.8 提至 7.2，加入短促扩散光环并增强冰屑和受击姿态。
- Ice Panic 碎冰节奏加快。第一块在 3.5 秒开裂，之后每约 1.83 秒开裂一块，保留 1.5 秒预警及连通约束。
- 用户验收 Ice Panic。Solo AI 加入拥挤时持续换位、舞池目标分配及炸弹逃跑时队友避让。
- Ice Panic HUD 对照原确认图优化 Logo、标题、倒计时、轮次、榜单、玩家标签与键帽提示。Chrome 验证真实开局及并列/独占领先渲染。
- Ice Panic HUD 接入 V1 原包七张 PNG，沿用 V1.1 锚点与真实比赛数值。皇冠继续使用现有渲染。
- Color Dance 采用素材包的舞台、四种地砖、目标框及高亮，保留 8×4 与每格限一人。舞砖和角色统一透视。
- Bomb Pass 接入第三轮正式背景、标题、炸弹及爆炸图，沿用既有服务器碰撞和传递规则。映射现有边界到舞台，未放置无碰撞道具。
- Bomb Pass 新增三个带真实碰撞的道具、独立 BOMB 倒计时与末段红闪、按方向携带炸弹，并减弱脚底标识。
- Color Dance 新增 3–2–1–GO、首轮 7 秒找色和递减时限、目标砖呼吸描边、判定前熄灯，舞池投影放大下移。
- 接入三套后续界面素材。真人好友准备状态由服务器同步、回合过渡使用权威读秒、结算按累计积分和并列名次显示。Chrome 实测从等待到三轮结算及 Play Again。
- 新增首页主题和三图原创合成音乐，切图交叉淡化，撞击、碎冰、临爆与爆炸提示主动压低音乐。设置可关闭音乐。
- 用 Kevin MacLeod 的 CC BY 4.0 曲目录音片段替换四首原创配乐。保留交叉淡化和提示音压低。Settings 的 Background Music 可开关，并列出音乐署名。

## V3 playtest
- Implemented authoritative intros, Ice pacing, Color Dance lives and target feedback, and four Bomb Pass stages with touch hysteresis.
- Integrated nine supplied PNGs and a persistent music-only toggle.
- Local three-round Solo and two-client score synchronization exercised. Five live Ice samples finished in 21.4–60.0 s, with three below the 35 s target.
- Separate crown PNG was absent from the source packs. See the accompanying V3 test report for coverage.

## V3 playtest follow-up
- Reworked round introductions around the reference composition using supplied assets. Round previews and previous scores remain dynamic.
- Anchored music and lobby controls together in the arena, centered leaderboard leader art, and used one button treatment for both final actions.
- Color Dance now reduces safe tile capacity from six to one. Each tile awards one safe spot to the player closest to its center, with slot order resolving identical positions.
- Bomb Pass uses a 21-tick blast intermission for all four bombs. Each new bomb gets its own 10-second timer and the last blast resolves before final standings.

## Local UI polish
- Friends Create Room CTA uses the original gold art at its native aspect ratio.
- Private rooms display a compact live room code with clipboard feedback and a centered Start Match action.
- Shared arena standings show Spectating below the local player's name only while eliminated. Browser verification confirmed the Ice badge clears when Color Dance starts.

## Lobby audio and Quick Match
- When autoplay is blocked, the first speaker click starts enabled music. Later clicks toggle mute.
- Quick Match starts at four humans immediately, or fills open seats after the oldest player in the group waits 30 seconds. Local tests covered a fourth arrival at 15 seconds and a simultaneous burst of 13 clients.
