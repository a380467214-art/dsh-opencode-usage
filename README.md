# dsh-opencode-usage

[English](README.en.md) | 简体中文

DSH 侧边栏 opencode 用量条（纯视觉，无交互逻辑）。

![preview](docs/preview.png)

- 宿主侧（`lib/index.js`）：经 subprocess 调 curl 查 `GET https://opencode.ai/zen/go/v1/usage`，从 `~/.dsh/.credentials.yaml` 读 `OPENCODE_API_KEY`，提供 `/api/opencode-usage` 路由（仅回环可访问）。
- 浏览器侧（`lib/client.js`）：注册 `shell.overlay`，在侧边栏渲染彩色用量条，按用量百分比填充（≤30% 绿 / ≤70% 蓝 / >70% 红），60 秒刷新。
- 点击进度条弹出菜单：切换滚动 / 周 / 月用量，显示重置时间，选择记忆在 localStorage。

卸载即恢复。MIT
