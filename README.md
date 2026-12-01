# SENTINEL — 端云协同 AI 振动倾角智能监测系统

> Edge-Cloud Collaborative AI Vibration & Tilt Monitoring System

![Demo](https://img.shields.io/badge/演示站点-ws--f427172ef30a72c1.lightvela.tech-5eead4)
![Status](https://img.shields.io/badge/阶段-MVP_Demo-fbbf24)

## 我们在做什么

SENTINEL 是一套面向**结构健康监测（SHM）与工业资产守护**的端云协同智能监测系统：

**硬件终端（边缘）**
- STM32 + 高精度 6 轴传感器（三轴倾角 + 三轴加速度）
- 6 通道独立阈值触发录制：事件前 3s 回溯 + 后 7s 跟踪，完整保留上下文
- 低功耗休眠唤醒 + 周期心跳，电池长效运行，无人值守部署
- 全参数远程配置：采样频率（≤200Hz）、增益、零偏、阈值、量程、服务器地址等（MQTT JSON 命令协议，见 `docs/app_cmd_commands.md`）

**数据通道（管）**
- 4G/Cat.1 无线回传，标准 MQTT 协议
- 秒级事件上报 + 小时级心跳，JSON 数据契约清晰

**云端 AI 平台（云）**
- FFT 时频联合分析
- 边缘 + 云端深度学习模型：自动区分冲击 / 倾斜 / 跌落 / 持续振动
- 集群级态势大屏、跨节点基线对比与趋势预测
- 分级告警与维护建议输出

## 目标场景

| 场景 | 说明 |
|------|------|
| 🌉 桥梁与结构健康 | 塔筒倾斜、基础沉降、共振传导长期监测 |
| 🚚 运输冲击监测 | 变压器/精密设备物流全程记录，责任界定有据 |
| ⚡ 电力资产守护 | 杆塔倾斜、GIS 振动异常，野外无供电环境适配 |
| 🏭 工业预测维护 | 旋转机械/储罐/管线振动趋势，AI 提前预警 |

## 仓库结构

```
├── public/               # 前端演示站（暗色工业风，ECharts 集群地图/波形/FFT）
│   ├── index.html        # 共用导航与页面入口
│   └── assets/          # 原生 JS 页面、样式、地图与本地图表模块
├── backend/
│   └── app.mjs           # Vela ESM Worker，集群、事件、统计与演示库初始化
├── docs/
│   └── app_cmd_commands.md   # 设备端 JSON 命令接口协议文档
└── README.md
```

## 演示站点

👉 https://ws-f427172ef30a72c1.lightvela.tech/

当前为 MVP 演示（模拟数据）。数据契约已按真实设备上报格式建模，后续只需接入 MQTT 桥接服务即可切换为真实数据流。

## 页面与本地预览

在仓库目录运行 `python -m http.server 8000 --directory public`，打开 [本地演示](http://localhost:8000/?demo=1#/)。演示模式使用内存中的七天设备事件，支持详情、频谱、检索、回放及配置命令预览。所有前端资源随仓库提供，无需安装前端依赖。

| 路由 | 页面 |
| --- | --- |
| `#/` | 产品首页、集群地图与最近诊断 |
| `#/console` | 设备树、六通道滚动波形、频谱、健康分与事件时间线 |
| `#/device/:iccid` | 固件档案、触发配置、健康趋势、事件回放与配置演示 |
| `#/analysis` | 类型、时间和峰值统计，事件排序筛选与侧滑报告 |
| `#/about` | 项目背景、技术路线与联系方式占位 |

![集群控制台与事件判读](docs/screenshots/console.webp)

其他页面实拍：[首页](docs/screenshots/home.webp) · [设备详情](docs/screenshots/device.webp) · [数据分析](docs/screenshots/analysis.webp) · [关于团队](docs/screenshots/about.webp)

桥梁和采集终端图片为场景示意。集群底图沿用原站的 [DataV 中国行政区边界](https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json)，在仓库中保存了精简坐标的本地副本。

移动端可在控制台切换设备列表、实时监测和 AI 洞察。配置面板只在浏览器中生成预览，`intervalTime` 按固件协议只读。

## 演示 API

平台将静态入口指向 `public/`，将 `/api/` 请求转发到 `backend/app.mjs`，并提供 `env.RIVET_STORAGE.sql.exec`。管理员可对演示实例调用一次 `POST /api/seed`，增量初始化表和索引，补齐 10 台演示设备和 84 条跨七天的事件。已有记录会保留，多次调用可重试。页面访问只读。API 暂不可用时，页面标注 `DEMO DATA` 并启用本地样例。

| 方法与路径 | 返回内容 |
| --- | --- |
| `GET /api/devices` | 集群设备、状态与配置 |
| `GET /api/devices/:iccid` | 设备档案与该设备的历史事件 |
| `GET /api/events?limit=20&iccid=…` | 最新事件，ICCID 可选，默认 20 条、最多 100 条 |
| `GET /api/events/:id` | 事件、上报字段与 200 × 6 采样矩阵 |
| `GET /api/stats` | 总设备数、在线数（含告警）、告警数、24 小时事件数、平均健康分及类型分布 |

演示采样率为 20 Hz，每个数据包有 20 点。事件回放拼接 10 秒窗口，索引 60 为触发点，横轴对应 −3.00 至 +6.95 秒。加速度以 mg 表示，倾角以度表示，频谱从该段采样计算。配置项与下发能力以 [设备命令协议](docs/app_cmd_commands.md) 为准。

## 本地验收

在已初始化演示库的本地 HTTP 服务上，使用 Chrome 158 与 Lighthouse 12.8.2 的移动端模拟设置逐页冷启动。性能分数依次为首页 90、控制台 94、设备详情 100、数据分析 95、关于我们 99。五页的可访问性均为 100，CLS 均为 0。该结果取决于运行环境，线上发布后需在实际域名重新测量。

## 数据契约（真实设备上报示例）

```json
{
  "iccid": "8986...",
  "type": "triggerData",
  "unixtime": 1796037096,
  "batVol": 4.00, "chargeVol": 0.00,
  "data": [[xAngle,yAngle,zAngle,xAcc,yAcc,zAcc], ...]  // 20 点/条 @ 20Hz
}
```

## Roadmap

- [x] 硬件 MVP：6 轴触发采集 + MQTT 上报 + 远程配置
- [x] 演示站 v2：集群地图 / 设备面板 / AI 诊断视图 / 事件流
- [ ] MQTT 桥接服务：真实设备数据接入演示站
- [ ] 边缘 DL 模型部署（事件分类）
- [ ] 集群基线对比与趋势预测算法
- [ ] 多租户 SaaS 化

## 对标产品

宏集 iQunet（无线振动/倾角传感 + 平台）、博感科技、Rasber RWIN030（倾角+振动一体机）、BeanAir WiLow X-INC。我们的差异化：**端云协同 AI 判读 + 集群级智能预警**。

---
© 2026 SENTINEL Team
