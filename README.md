# dsh-opencode-usage

DSH 侧边栏 opencode 用量条（纯视觉，无交互逻辑）。

- 宿主侧（`lib/index.js`）：经 subprocess 调 curl 查 `GET https://opencode.ai/zen/go/v1/usage`，从 `~/.dsh/.credentials.yaml` 读 `OPENCODE_API_KEY`，提供 `/api/opencode-usage` 路由（仅回环可访问）。
- 浏览器侧（`lib/client.js`）：注册 `shell.overlay`，在侧边栏底部（设置上方）渲染一条红色用量条，按周用量百分比填充，60 秒刷新。

卸载即恢复。MIT
