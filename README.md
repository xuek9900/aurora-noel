# Aurora Noël · 极光圣诞小镇

一个可交互的圣诞雪景网站：在极光下转动水晶雪球，看看暖灯小屋、圣诞树和飘雪，再把心愿变成天空中的星星。

## 运行

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
npm run preview
```

## 功能

- Three.js 实时 3D 雪球小镇、动态极光、落雪、点击星光与泛光效果
- 拖动旋转、滚轮缩放、方向按钮、键盘方向键和视角重置
- 心愿提交、心愿清单、场景加星及浏览器本地保存
- 自定义首页祝福、三套极光配色、音乐、全屏和减少动态效果支持
- 桌面与移动端自适应布局

心愿与祝福仅保存在当前浏览器的 `localStorage`，不会上传，也不会跨设备同步。

## 实现与许可

- Three.js — MIT
- Lucide 图标 — ISC
- Cormorant Garamond、DM Sans（Fontsource 本地字体）— SIL Open Font License
- 场景几何、粒子、着色器、界面与合成音乐均在本项目中生成，无外部图片或音频请求
