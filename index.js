/**
 * Host half of the snowfall decoration.
 *
 * The whole feature lives in the browser module (`client.js`); the Host only
 * needs a row so the profile loads it. `apply` stays empty on purpose.
 *
 * 全流程：
 *   01 DSH 启动 → profile 载入本 bundle 的 cordis.patch.yml
 *   02 补丁插入 id=snowfall 的 Host 行 → 调用本文件 apply()（空）
 *   03 浏览器端按 package.json 的 dsh.client 载入 client.js  ← 本文件是 02
 *   04 client.js 往 shell.overlay 槽注册飘雪组件
 *   跑法：无需单独运行；由 DSH 启动时加载。
 */
export const inject = []

export function apply() {}
