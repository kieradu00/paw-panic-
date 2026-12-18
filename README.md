# Paw Panic! · Phase 4

在本目录运行 node server.js，打开 http://localhost:3004/。使用 Node.js 24，无需安装依赖。

输入昵称，选现有角色 Kiko，点击 Quick Match 或 Solo Challenge。Quick Match 满四位立即开始，每组最早入队的玩家等满 30 秒则以 AI 补齐空位。Solo 直接开始一场独立的三轮比赛。移动用 WASD 或方向键，Space 朝面向冲刺。

一场比赛依次进行冰面、舞池、炸弹三轮，每轮最多 60 秒。单轮按存活与淘汰先后排名，名次分为 100、70、40、20。同帧淘汰者并列。到时仍存活的玩家并列第一。并列按占据的最高名次给分，例如 1、1、3、4。三轮累计同分则并列，最高分者并列冠军。回合结果保留约 5 秒，再自动切图。断线由 AI 接替，该席位保留原积分。

本机外可通过同一 Wi-Fi 的局域网地址访问。公开部署需要授权托管和仓库。若使用 Render Web Service，Start Command 为 node server.js，Build Command 可用 node --check server.js，健康检查为 /health。服务读取 PORT，默认 3004。
