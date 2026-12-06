# dsh-snow

DeepSeek Harness Web GUI 的冬日装饰插件：全窗口飘雪 / 落叶，加上输入框上沿的雪檐、冰霜、圣诞树、雪人和礼物盒。

## 功能

- **粒子层**：雪（六臂雪晶）/ 落叶 / 关，三选
- **装饰层**：输入框上沿雪檐、上角冰霜、圣诞树、雪人、礼物盒
- **开关**：右下角 ❄ 按钮打开面板，两层分别开关，选择存在 `localStorage`
- 深浅主题自适应；切到后台自动暂停动画

## 安装

把本目录作为本地 bundle 装进 DSH profile：

```bash
# 在 DSH 里
plugin_manager install_bundle target="<本目录绝对路径>"
```

或手动：profile 的 `package.json` 加 `"@local/dsh-snowfall": "link:<本目录>"`，再把包名加进 `dsh.profile.bundles`。

装完刷新页面（Ctrl+Shift+R）。

## 文件

| 文件 | 作用 |
|---|---|
| `client.js` | 全部绘制逻辑（`shell.overlay` 槽里的 canvas） |
| `index.js` | 宿主端空壳，只为让 profile 加载本 bundle |
| `cordis.patch.yml` | 往 profile 插入 `snowfall` 行 |
