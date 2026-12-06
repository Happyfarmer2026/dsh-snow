# dsh-snow

给 DeepSeek Harness Web GUI 加的冬日 / 秋日氛围插件：全窗口飘雪或落叶，加上输入框上沿的雪檐、冰霜、圣诞树、雪人和礼物盒。

纯前端 canvas 绘制，不用任何图片素材。

## 效果

- **粒子层**
  - 雪：六臂雪晶，主枝 + 两对分叉，缓慢自转；
  - 落叶：赭红、橙、橄榄、金四色，边转边左右摆着落，带一条叶脉；
  - 也可以直接关掉。
- **装饰层**
  - 输入框卡片上沿的雪檐（两端渐隐、不压圆角）；
  - 上角和两侧的冰霜亮边、白雾、冰晶点与短霜线；
  - 右侧的圣诞树（三层松枝、枝头积雪、金色顶星）；
  - 旁边的雪人（两个雪球、胡萝卜鼻、红围巾、黑礼帽、树枝手、纽扣）；
  - 树和雪人脚下的礼物盒。
- **开关**：右下角 ❄ 按钮打开面板，粒子层和装饰层分别开关，选择存在 `localStorage`。
- **跟随**：深浅主题按实际底色亮度选色；窗口缩放、输入框卡片移动都跟着走；页面切到后台自动暂停动画。

## 交互

| 操作 | 结果 |
|---|---|
| 点右下角 ❄ | 打开 / 收起图层面板 |
| 面板里的雪花 / 叶子 / 斜杠图标 | 切换粒子层：雪 / 落叶 / 关 |
| 面板里的拨杆 | 开关装饰层（树、雪人、雪檐、冰霜、礼物盒） |

选择会存进 `localStorage` 的 `dsh-snowfall:flags`，键形如：

```json
{ "particle": "snow", "decor": true }
```

想恢复默认，在浏览器控制台执行：

```js
localStorage.removeItem('dsh-snowfall:flags')
```

## 安装

这是一个本地 DSH bundle，不是 npm 包。

1. 把本仓库放到本地任意目录，例如 `D:\DSH project\70-工具与补丁\dsh-snowfall`；
2. 在 DSH 里装进当前 profile：

```bash
plugin_manager install_bundle target="<本目录绝对路径>"
```

返回 `application: applied` 即宿主端已生效。也可以手动在 profile 的 `package.json` 里加：

```json
"@local/dsh-snowfall": "link:<本目录绝对路径>"
```

再把 `@local/dsh-snowfall` 加进 `dsh.profile.bundles`。

3. 刷新页面（`Ctrl+Shift+R`）加载客户端模块。

## 卸载

```bash
plugin_manager remove_bundle target="@local/dsh-snowfall"
```

或在「设置 → 插件」里禁用 / 移除，刷新页面后装饰消失。

## 源码里可调的参数

改完 `client.js` 后刷新页面即可，不需要重新安装 bundle。

| 想改什么 | 位置 / 变量 |
|---|---|
| 雪晶数量 | `COUNT`（默认 34） |
| 雪晶大小、透明度 | `seed()` 里 `parts.snow.push({ R: ..., a: ... })` |
| 落叶数量、颜色 | `seed()` 里的 `for (let i = 0; i < 22; i++)` 与 `leafColors` |
| 雪檐最大高度、两侧渐隐 | `ridge()` 里的 `Math.min(8, t)`、`taper()` 的 `te` |
| 冰霜晶粒 / 霜线数量 | `makeFrost()` 里的 `84` 与 `30` |
| 冰边长度、侧雾宽度 | `drawFrost()` 里的 `r + 34`、`fillRect(..., 12, ...)` |
| 树 / 雪人位置 | `drawDecor()` 里的 `xRight - 40`、`xRight - 92` |
| 开关面板位置 | `client.js` 里 `.snowctl-wrap` 的 `right` / `bottom` |

## 文件结构

| 文件 | 作用 |
|---|---|
| `client.js` | 全部绘制逻辑：canvas 挂在 `shell.overlay` 槽，粒子、雪檐、冰霜、树、雪人、礼物盒、控制面板都在这里 |
| `index.js` | 宿主端空壳，只为让 profile 能加载这个 bundle |
| `cordis.patch.yml` | 往 profile 插入 `snowfall` 行 |
| `package.json` | bundle 清单：`dsh.bundle.patch` 与 `dsh.client` |
| `README.md` | 本文件 |
| `.gitignore` | 忽略依赖、缓存和备份文件 |

## 实现要点

- 客户端模块通过 `window.__ModuleLoader__.load` 注册，`apply` 里往 `shell.overlay`（`{ kind: 'list', scope: 'root' }`）注册 `Snowfall` 组件。
- 一个全屏 canvas 负责所有绘制；`pointer-events: none` 不挡任何点击，只有右下角控制面板自己打开指针事件。
- 每个元素都按 `[data-composer-card]` 的 `getBoundingClientRect()` 定位，所以输入框移动、窗口缩放都会自动跟随。
- 主题色不猜 class 名，而是用探针读 `--dsw-alias-bg-base` 的实际亮度决定白 / 灰蓝。
- 动画封顶 30fps；`visibilitychange` 切后台时停止 `requestAnimationFrame`。

## 已知限制

- 只作用于 DSH 的 Web 界面（Electron / 浏览器），不影响原生窗口和系统界面。
- 装饰层是画在内容之上的覆盖层；极端窄窗口下树和雪人会主动隐藏，避免压到输入框。
- `client.js` 是手写 ES module，没有构建步骤；改完必须刷新页面才会生效。
- 没有做多语言文案，面板文字是中文。

## 仓库

- GitHub：<https://github.com/Happyfarmer2026/dsh-snow>
- 本地：`D:\DSH project\70-工具与补丁\dsh-snowfall`
