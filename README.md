# FlipCoin

一个部署在 Cloudflare Workers 上的随机抛硬币网页应用，尽量还原了真实美分硬币质感和物理抛掷手感。

## 功能

- **3D 物理抛掷动画**：基于 `requestAnimationFrame` 驱动，带起抛蓄力、抛物线滞空、落地弹跳和地面动态阴影，硬币边缘做了多层金属厚度切片。
- **音效与手机端震动**：内置 Web Audio API 合成的起抛/落地/定果金属音效；移动端支持震动反馈（Android 走 `navigator.vibrate` 分正反面震动，iOS Safari 兼容原生 Switch 触觉反馈），顶部提供独立开关。
- **本地加密随机 & 云端多源真随机**：
  - 默认使用浏览器 `crypto.getRandomValues` 做 1-bit 无偏提取，离线可用。
  - 可在右上角「随机性与公平性实验室」切换至云端真随机模式：Worker 接口 `/api/flip` 会并行向 `drand` 分布式随机信标与 `RANDOM.ORG` 大气噪声取熵，再混合边缘节点随机字节做 `SHA-256` 白化；超时或断网时无缝回落本地。
- **公平性自检实验室**：支持一键模拟 `1,000` / `10,000` / `100,000` 次抛掷，绘制大数定律收敛曲线，并输出最长连胜与皮尔逊卡方检验结果（χ² 与 p-value）。

## 目录结构

```text
├── public/
│   ├── assets/
│   │   ├── heads.png
│   │   └── tails.png
│   ├── favicon.svg
│   └── index.html
├── src/
│   └── index.js
└── wrangler.toml
```

## 本地开发与部署

```bash
# 本地预览
npx wrangler dev

# 部署到 Cloudflare Workers
npx wrangler deploy
```
