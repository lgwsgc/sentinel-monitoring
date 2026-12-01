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
│   └── index.html
├── backend/
│   └── app.mjs           # 演示后端 API（设备列表 / 事件流 / 种子数据）
├── docs/
│   └── app_cmd_commands.md   # 设备端 JSON 命令接口协议文档
└── README.md
```

## 演示站点

👉 https://ws-f427172ef30a72c1.lightvela.tech/

当前为 MVP 演示（模拟数据）。数据契约已按真实设备上报格式建模，后续只需接入 MQTT 桥接服务即可切换为真实数据流。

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
