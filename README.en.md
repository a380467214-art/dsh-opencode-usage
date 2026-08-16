# dsh-opencode-usage

Opencode usage bar for the DSH sidebar (visual only, no interaction logic beyond the click menu).

![preview](docs/preview.png)

- Host half (`lib/index.js`): queries `GET https://opencode.ai/zen/go/v1/usage` via curl through the subprocess service, reads `OPENCODE_API_KEY` from `~/.dsh/.credentials.yaml`, and serves the `/api/opencode-usage` route (loopback only).
- Browser half (`lib/client.js`): registers in `shell.overlay`, renders a color-coded usage bar in the sidebar filled by usage percentage (≤30% green / ≤70% blue / >70% red), refreshed every 60s.
- Click the bar to open a menu: switch between rolling / weekly / monthly usage, show reset times; the selection is remembered in localStorage.

Uninstall restores the stock look. MIT
