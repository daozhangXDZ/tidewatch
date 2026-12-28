# 测试、逐帧调试与排错

[开发手册](README.md) · [玩法](gameplay.md) · [资产](assets.md) · [构建与交付](delivery.md)

## 验证顺序

```sh
npm run build
npm test
```

[测试驱动](../tools/browser.mjs) 自行启动本地 Vite 开发服务，以实际分配的地址加 `?capture` 运行。无需预先执行 `npm run dev`。最后的离线用例直接打开仓库根目录已存在的 HTML，所以开发页面通过也要检查离线包是否刚刚重建。浏览器脚本异常和控制台 error 都会导致测试失败。

[verify.mjs](../tools/verify.mjs) 的覆盖范围如下。数值是当前设计约束，改规则时同时审视相应断言。

| 场景 | 自动检查 | 还需按任务补验 |
| --- | --- | --- |
| 巡航 | 初始 W 前进 4.6 秒，开关海图，用输入事件依次抵达三岛。途中采样净距大于 1.9 米，石拱中心大于 3 米，灯塔岛中心等于 0 | 真实穿拱、擦礁脱离、贴岸掉头、越界返回 |
| 捕鱼与结算 | 高速停船、等待超时、连续收鱼五次、结算、继续和重开 | 提前收竿、双侧落点被挡、暂停中等待、先钓后巡 |
| 天气 | 菜单选择海啸，波峰采样大于 10 米，检查浪推、镜头和自动循环阶段 | 雨幕淡出、灯光接缝、过浪时船体轮廓、雷声时序 |
| 生涯 | [voyage.mjs](../tools/voyage.mjs) 从零资源开始，验证打捞失手、超时、冷却、夜鱼、交货、全部船型与两次巡洋舰改装，重载后驾驶巡洋舰穿拱 | 深海箱与风暴叠加、四季过渡、极光、镜头和不同船的舱灯 |
| 比赛与记录 | 海图报名，按键驾驶穿过九道门，检验奖励、按船型保存的纪录与重载 | 中途退出、比赛期间手动改变天气、横屏 HUD |
| 性能 | 人工调用 `world.measure()` 模拟低帧率和恢复 | 目标设备的真实帧率、内存和触控延迟 |
| 触屏 | 390 × 844 模拟环境点按摇杆、抛竿、打捞、切换船型预览、选择星夜 | 持续拖动时的船速、转向、松手回中、多指环视和横屏 |
| 离线 | 禁网后打开单文件，检查加载层消失、航海历休整和刷新、船坞预览、按 3 切雷暴、按 F 出现钓鱼状态 | 完整任务、首次交互音效、资源是否另发请求、静态服务器子目录访问 |

## 可重复地推进一局

在 `npm run dev` 打印的地址末尾加 `?capture`。例如端口为 5173 时，打开 `http://127.0.0.1:5173/?capture`。加载完成后页面停在首帧。仅开发环境提供 `window.tide`，生产版和离线版使用正常帧循环。

默认 `?capture` 不读写存档。带 `&persist` 会启用真实本地保存，使用临时上下文进行验证。

在该页面的开发者控制台执行以下代码，观察初始位置切换海啸 3 秒后的波峰值。

```js
{
  const { actions, frame, state, world } = window.tide
  actions.reset()
  actions.weather(4)
  for (let i = 0; i < 120; i++) frame(1 / 40, false)
  frame(0)
  const { waveDir, front } = world.u
  const x = waveDir.value.x * front.value
  const z = waveDir.value.y * front.value
  console.table({ mode: state.active, seconds: state.time, crest: world.height(x, z) })
}
```

预期 `mode` 为 4，`seconds` 约为 3，`crest` 超过 10。此处沿波前法向取点，适用于横竖屏不同的初始镜头。使用许多小步可以保留阻尼、碰撞和粒子更新过程。直接改 `state.time` 无法同步 `weatherTime`、钓鱼等待点和特效内部计时。

- `frame(dt, false)` 推进模拟、动画与声音，略过 HUD 更新和两次场景绘制。`frame(0)` 执行一次零步长更新并绘制，仍可能触发条件判断和镜头重新定位。
- 比较重开行为用 `actions.reset()`。需要完整初始环境时重新打开页面，清掉旧的特效、弹窗、按键与闭包状态。
- 模拟按键使用 `down` → 推进时间 → `up`。测试暂停时观察普通页面的时间是否冻结，手动 `frame` 会绕过自动暂停判断。

## 实际穿过石拱的可执行示例

以下命令只在测试页挪动初始船位，再使用真实 W 键驶过石拱。它同时检查离岸距离、是否穿到另一侧及巡访计数。改动拱洞、船体或转向后，可将这个用例并入自动回归。

```sh
node --input-type=module <<'NODE'
import { strict as assert } from 'node:assert'
import { browserTest } from './tools/browser.mjs'
await browserTest(async (url, newPage) => {
  const page = await newPage()
  await page.goto(url)
  await page.waitForFunction(() => Boolean(window.tide))
  await page.evaluate(() => {
    const { state, frame } = window.tide
    Object.assign(state, { x: 62, z: -91, yaw: 0, orbit: 0, mode: 1 })
    frame(0)
  })
  await page.keyboard.down('w')
  const result = await page.evaluate(() => {
    const { state, world, frame } = window.tide
    let clearance = Infinity
    for (let i = 0; i < 184; i++) {
      frame(0.025, false)
      clearance = Math.min(clearance, world.shore.distance(state.x, state.z))
    }
    frame(0)
    return { z: state.z, visits: state.visited, clearance }
  })
  await page.keyboard.up('w')
  console.log(result)
  assert.ok(result.z < -117 && result.clearance > 2.52)
  assert.deepEqual(result.visits, ['Needle'])
})
NODE
```

## 画面与操作复查

1. **桌面**。以 1440 × 900 起步，对照[首航界面](../storyboard/游戏界面.jpg)。查看灯塔、甲板、浮标和按钮。拖动环视一圈，滚轮拉近、拉远，双击回正。确认天空接缝和镜面反射没有明显跳变。
2. **天气**。用 1–4 逐个切换，等待权重收敛。海啸至少观察一次浪头接近、抬船、越过和退去。按 0 回到自动。测试对闪光敏感时可固定晴朗，改用自动采样记录其他天气。
3. **触屏**。在 390 × 844 和 844 × 390 分别试左手摇杆、右手环视、松手、抛竿、海图与暂停。检查横屏下菜单可点，浮标文字不挡操作，退出观景能恢复 HUD。
4. **音效与恢复**。首次点按后检查声效，切静音再开、暂停再继续、切走标签页再返回。检查持续声音没有叠加，操作没有卡住。
5. **交付**。测试静态预览和断网单文件。记录浏览器、视口、路径、触发步骤、预期与实际结果。截图或日志先放在已忽略的 `.test-output/`，确认需要交付再纳入仓库。

## 故障定位

| 表现 | 优先检查 | 如何确认修复 |
| --- | --- | --- |
| 页面一直停在加载层 | 查看首条控制台错误。检查 WebGL 2、GLB 与天空请求、文件名大小写和[节点检查](assets.md) | 普通 URL 有动态海面，加载层已移除 |
| 页面有画面但不动 | 检查 `?capture`、弹窗、页面可见性。先区分手动步进与正常运行 | 普通 URL 下船随波动，按 W 产生位移 |
| 开发版正常，离线版黑屏 | 对照 [打包脚本](../tools/standalone.mjs) 与 `dist/index.html` 的标签格式，检查额外 chunk、静态路径和遗漏的资源 | 将 HTML 单独复制到空目录，浏览器断网后再打开 |
| 船脱离海面或浪冠穿舱 | 对齐 JS 和 GLSL 波高，检查轴向、时间、近船修正和镜头高度 | 在晴天、风暴及越浪前后对照录制帧 |
| 岛上能开船，拱下撞空气墙 | 检查模型世界矩阵、索引、`Needle` 专属高度例外及岛心/浮标混用 | 跑 `npm test` 和上面的穿拱示例 |
| 偶发错过咬钩 | 比较最迟咬钩与最早脱钩时间，检查是否仍有油门输入 | 测等待区间上下界、提前收竿和脱钩 |
| 浏览器启动失败 | 检查本机 Chrome，或运行 `npx playwright install chromium` 准备回退浏览器。启动成功但 WebGL 失败时另查图形支持 | 在同一运行环境中重跑测试并核对控制台 |
