# Blender、场景资产与岸线

[开发手册](README.md) · [渲染](rendering.md) · [交付](delivery.md)

## 选择编辑入口

| 要改的内容 | 源文件 | 如何生效 |
| --- | --- | --- |
| 船、建筑、岛、植被、码头、帆船 | [archipelago.py](../blender/archipelago.py) | Blender 在后台运行脚本，产出 [Tidewatch.blend](../blender/Tidewatch.blend) 和 [coast.glb](../public/art/coast.glb) |
| 原画天空 | [sky.png](../public/art/sky.png) 与[生成提示词](../blender/sky-prompt.txt) | [scene.js](../src/scene.js) 加载，着色器采样 |
| 水、远山、相机和材质 | [scene.js](../src/scene.js)、[paint.js](../src/paint.js) | 运行时生成 |
| 鸟、闪电、雨、飞沫、发光体、鱼和浮标 | [effects.js](../src/effects.js)、[fishing.js](../src/fishing.js) | 运行时生成 |

**覆盖风险**。脚本开头执行 `bpy.ops.wm.read_factory_settings(use_empty=True)`，结尾关闭保存备份并写入固定路径。使用独立的后台进程运行。若有人直接编辑了 BLEND 或 GLB，先保存工作副本并确认要保留哪些改动。只改 BLEND 不会自动更新网页，下一次脚本生成也不会读取这些手工改动。

## 重建场景

在 macOS 默认安装路径下运行以下命令。

```sh
npm run assets
```

其他系统或非默认路径可以直接调用 Blender 可执行文件。下例假设 `blender` 已加入 PATH。

```sh
blender -b --factory-startup --python-exit-code 1 -P blender/archipelago.py
```

脚本从自身位置解析项目根路径。检查进程退出码、十二个对象的顶点输出、BLEND 保存和 glTF 导出结束日志。仅看到保存成功时还不能确认 GLB 已更新。Blender 5.2.3 可能提示 `Material.use_nodes` 将弃用，升级 Blender 时再核对该调用。

### 网格与材质

- `begin()` 清空当前网格的顶点、面与颜色缓存。用 `loft/rod/box/blob` 等构件生成局部几何，`end(name, origin, bake)` 注册对象。把独立动画部件分成独立节点，设好旋转原点。
- 默认使用种子 49。部分细节会暂存并恢复随机状态。增加一处随机调用可能连带改变另一座岛，纯装饰修改可沿用局部保存与恢复方式。
- `end()` 用本对象的 BVH 估算遮蔽和方向光，把结果写到面角域浮点属性 `Pigment`。GLB 导出活动顶点色、法线和 Y 向上坐标，省略 Blender 材质。网页读取 `COLOR_0` 后使用自定义着色器。
- 目前十二个节点均为单个带索引的网格。运行时按精确名称获取对象，给顶层子节点直接赋材质。导出为多材质组、增加嵌套、合并动件或重命名时，同步修改读取逻辑和岸线输入。

### 节点与挂点

Blender 使用米，+Y 为北，+Z 朝上。导出后 Three.js 坐标为 `(X, Z, -Y)`，航行在 XZ 平面上。下表坐标已转换到运行时，岛心与任务浮标是两个独立位置。

| 节点 | 位置或职责 | 同步修改点 |
| --- | --- | --- |
| `Kestrel` | 船体原点在局部海面，船头朝负 Z | 船身沿纵横轴采样波高，鱼线起点为船体局部 `(1.587, 2.8, 2.115)`，窗灯有局部坐标范围 |
| `Trawler`、`Rescue`、`Corvette`、`Cruiser` | Blender 里并排停在 Y = -35，运行时清除位置并挂到 `world.boat` | `fleet()` 与 [船型表](../src/voyage.js) 的长、宽、甲板高、桅杆高须一致。新船的鱼线起点为 `(beam/2+0.7, deck+1.6, length×0.38)` |
| `Pennant` | 旗帜位于 `(0, 4.49, -0.18)` | 加载后挂在共用船组下，换船时更新高度与前后偏移，旗杆端保持局部 X 接近 0，旗面向负 X 延伸 |
| `Beacon` | 灯塔岛中心 `(-30, -61)`，浮标 `(-19, -34)` | 发光点与扫光中心 `(-31, 19.4, -61)` 在 `effects.js`，灯室着色范围在 `paint.js` |
| `Needle` | 石拱中心 `(62, -107)`，浮标 `(62, -94)` | 航道和相机均有拱顶高度例外，海图保留缺口 |
| `Mill` | 风车港中心 `(-43, -170)`，浮标 `(-33.5, -140)` | 调整岛位置时一并检查风车、码头和海图底色 |
| `Rotor` | 叶片轴心约 `(-43, 14.6, -167.77)` | 由 `place()` 绕本地 Z 旋转，风暴时加速 |
| `Skerries` | 所有离岸礁石共用网格 | 参与岸线和相机查询，新增礁石后重新跑实际航线 |
| `Sloop` | 远处帆船，初始位置 `(14, 0, -93)` | 每帧重算横向位置、波高和航向，不进静态岸线 |

在仓库根目录执行以下只读检查，可在启动游戏前发现节点遗漏或导出格式变化。新增节点时按设计扩充预期列表。

```sh
node --input-type=module <<'NODE'
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const raw = readFileSync('public/art/coast.glb')
assert.equal(raw.toString('ascii', 0, 4), 'glTF')
assert.equal(raw.readUInt32LE(4), 2)
const glb = JSON.parse(raw.toString('utf8', 20, 20 + raw.readUInt32LE(12)))
const roots = glb.scenes[glb.scene ?? 0].nodes.map(i => glb.nodes[i])
for (const name of ['Kestrel','Trawler','Rescue','Corvette','Cruiser','Pennant','Beacon','Needle','Mill','Rotor','Skerries','Sloop']) {
  const nodes = roots.filter(n => n.name === name)
  assert.equal(nodes.length, 1, name)
  const parts = glb.meshes[nodes[0].mesh].primitives
  assert.equal(parts.length, 1, name)
  assert.ok(Number.isInteger(parts[0].indices), name)
  for (const key of ['POSITION','NORMAL','COLOR_0']) {
    assert.ok(Number.isInteger(parts[0].attributes[key]), name + ' ' + key)
  }
  console.log(name, nodes[0].translation ?? [0, 0, 0])
}
NODE
```

## 岛礁与航道

[fields.js](../src/fields.js) 的 `coastline()` 在模型更新世界矩阵后执行一次。它将静态网格投影到 1024 × 1024 网格，覆盖以 `(0, -64)` 为中心、边长 384 米的区域，每格约 0.375 米。巡航边界是同心、半径 174 米的圆。移动静态几何后，重新加载才能重算缓存。

| 数据 | 消费者 | 注意事项 |
| --- | --- | --- |
| `shore.distance(x,z)` | 船舶碰撞、抛竿选点、海图 | 近似水平净距，单位米。陆地为 0，船体阈值为 2.52，大船增加四个纵向采样点，钓点阈值为 1 |
| `shore.elevation(x,z)` | 相机抬升 | 采样投影高程。普通陆地高处仍参与碰撞 |
| `shore.texture` | 水面颜色与近岸泡沫 | 单通道，每米 10 级，最大 25.5 米。`paint.js` 用 `(p + vec2(192., 256.)) / 384.` 取样 |

`fields.js` 三角形循环里的局部变量 `z` 表示插值后的**高度**。只对 `Needle`，碰撞忽略高度大于等于 4.9 米的三角形采样，相机高程忽略高度大于等于 6 米的采样。把此例外扩大到全图会让山顶被误识别为海面。

### 新增一座可巡岛屿

1. 在 Python 中生成独立静态网格，选择唯一 ID。按坐标转换计算岛心，在航区内给浮标留出进出航线。
2. 将节点加入 `makeScene()` 中传给 `coastline()` 的列表，并在导出的 `sites` 数组写入 ID、中文名及浮标坐标。钓具模块启动时据此创建实体浮标。
3. 更新 [map.js](../src/map.js) 的岛心映射和底色。海图轮廓来自净距采样，绿色中心另有手绘椭圆。若改变海域范围，还要对齐地图缩放、岸线采样、着色器 UV 以及 `sail()` 边界。
4. 依据[任务目标](gameplay.md)确定新岛是否必访，更新计数、日志、验收路线和玩家说明。重建资产、跑节点检查，再构建并测试。
5. 航行到新岛，验证浮标在水面、相机可转一圈、访问只记录一次、地图标记变色。复测石拱中央可通行，灯塔岛中心仍为陆地。

## 替换天空或增加文件

现有 PNG 为横向双层图集，上半晴空、下半雷暴。晚霞由晴空调色得到。检查上下分界、左右接缝、地平线和太阳位置，避免重复绘制太阳或闪电。若改变图集布局，对应调整 `skyMaterial()` 的 UV 与混色。

新增资源放入 `public/art/`，用 `getArt(name)` 读取，在 [standalone.mjs](../tools/standalone.mjs) 的资源表中注册同名文件与 MIME 类型。检查资源没有另外引用未内嵌的纹理、字体或缓冲区。最后在断网状态单独打开新生成的 HTML。
