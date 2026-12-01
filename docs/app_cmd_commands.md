# app_cmd JSON 命令接口说明

本文档根据 `app_cmd.c` 整理，用于上位机下发设备配置、查询配置、OTA 升级和重启等命令。

## 通信格式

设备接收一段 JSON 对象。一个 JSON 中可以同时包含多个字段，设备会按 `app_cmd.c` 中的解析顺序逐项处理。

```json
{
  "frequency": 100,
  "gain": [1, 1, 1, 1, 1, 1],
  "offset": [0, 0, 0, 0, 0, 0]
}
```

说明：

- JSON 根节点必须是对象。
- 未包含的字段不会修改原配置。
- 类型不匹配的字段会被忽略。
- 大部分配置处理完成后会调用 `saveDeviceConfig(mainDeviceConfig)` 保存配置。
- 代码中数组长度使用 `CHANNELS_MAX`，结合 `deviceconfig.c` 当前固件为 6 通道，所以上位机数组字段应发送 6 个元素。

## 字段总览

| 字段 | 类型 | 作用 | 备注 |
| --- | --- | --- | --- |
| `frequency` | number | 设置采样频率 | 有效范围：`0 < frequency <= 200` |
| `gain` | number array | 设置各通道增益 | 数组长度：6 |
| `offset` | number array | 设置各通道偏移 | 数组长度：6 |
| `threshold` | number array | 设置各通道触发阈值 | 数组长度：6 |
| `isTrigger` | boolean/number array | 设置各通道是否参与触发 | 数组长度：6，`true/false` 或 `1/0` |
| `zero` | number array | 指定通道清零 | 数组长度：6，非 0 表示对该通道执行清零 |
| `beforeTime` | number | 设置触发前记录时间 | 保存为 `uint32_t` |
| `afterTime` | number | 设置触发后记录时间 | 保存为 `uint32_t` |
| `accRange` | number | 设置加速度量程 | 保存为 `uint32_t` |
| `isOn` | boolean/number array | 设置各通道开关 | 数组长度：6，`true/false` 或 `1/0` |
| `address` | string | 设置业务服务器地址 | 修改后会通知网络线程 |
| `port` | number | 设置业务服务器端口 | 修改后会通知网络线程 |
| `username` | string | 设置业务服务器用户名 | 修改后会通知网络线程 |
| `password` | string | 设置业务服务器密码 | 修改后会通知网络线程 |
| `config_address` | string | 设置配置服务器地址 | 修改后会通知网络线程 |
| `config_port` | number | 设置配置服务器端口 | 修改后会通知网络线程 |
| `config_username` | string | 设置配置服务器用户名 | 修改后会通知网络线程 |
| `config_password` | string | 设置配置服务器密码 | 修改后会通知网络线程 |
| `update_crc` | string | OTA 文件 CRC | 需要配合 `update_url` 使用，16 进制字符串 |
| `update_url` | string | OTA 文件下载地址 | 需要配合 `update_crc` 使用 |
| `config` | boolean | 查询当前配置 | `true` 时设备返回当前配置 JSON |
| `reboot` | boolean | 重启设备 | `true` 时执行系统复位 |

注意：

- `app_cmd.c` 实时命令处理字段以上表为准。
- `deviceconfig.c` 中的配置 JSON 还包含 `iccid` 和 `intervalTime`，这两个字段会在 `config:true` 查询返回中出现；但当前 `app_cmd.c` 没有处理 `iccid`、`intervalTime` 下发命令。

## 默认配置示例（已脱敏）

以下示例根据 `deviceconfig.c` 中的默认配置整理。服务器地址、端口、用户名、密码和 SIM 卡 ICCID 已替换为示例值或占位符，不代表实际连接信息；其余采集参数保留原值。文档其他 JSON 示例也使用相同的脱敏规则，实际使用时请填入自己的配置：

```json
{
  "address": "mqtt.example.com",
  "port": 1883,
  "username": "<USERNAME>",
  "password": "<PASSWORD>",
  "config_address": "config.example.com",
  "config_port": 1883,
  "config_username": "<CONFIG_USERNAME>",
  "config_password": "<CONFIG_PASSWORD>",
  "frequency": 100,
  "gain": [1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
  "offset": [0.0, 0.0, 0.0, 0.0, 0.0, -984.261],
  "iccid": "<ICCID>",
  "threshold": [10.0, 10.0, 10.0, 300.0, 300.0, 300.0],
  "isTrigger": [1, 1, 0, 1, 1, 1],
  "beforeTime": 3,
  "afterTime": 7,
  "intervalTime": 3600,
  "accRange": 2,
  "isOn": [1, 1, 1, 1, 1, 1]
}
```

## 配置类命令

### 设置采样频率：`frequency`

```json
{
  "frequency": 100
}
```

处理逻辑：

- 字段必须是数字。
- 仅当 `frequency > 0 && frequency <= 200` 时生效。
- 生效后会更新 `mainDeviceConfig.frequency`，并调用 `setFrequency()`。

### 设置通道增益：`gain`

```json
{
  "gain": [1.0, 1.0, 1.0, 1.0, 1.0, 1.0]
}
```

处理逻辑：

- 字段必须是数组。
- 每个数组元素必须是数字。
- 按数组下标写入对应通道的 `mainDeviceConfig.gain[i]`。

### 设置通道偏移：`offset`

```json
{
  "offset": [0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
}
```

处理逻辑：

- 字段必须是数组。
- 每个数组元素必须是数字。
- 按数组下标写入对应通道的 `mainDeviceConfig.offset[i]`。

### 设置触发阈值：`threshold`

```json
{
  "threshold": [10.0, 10.0, 10.0, 300.0, 300.0, 300.0]
}
```

处理逻辑：

- 字段必须是数组。
- 每个数组元素必须是数字。
- 按数组下标写入对应通道的 `mainDeviceConfig.threshold[i]`。

### 设置触发通道：`isTrigger`

```json
{
  "isTrigger": [true, true, false, true, true, true]
}
```

也可以使用数字：

```json
{
  "isTrigger": [1, 1, 0, 1, 1, 1]
}
```

处理逻辑：

- 字段必须是数组。
- 元素可以是布尔值或数字。
- 布尔值：`true` 写入 `1`，`false` 写入 `0`。
- 数字：直接转换为整数写入。

### 设置通道开关：`isOn`

```json
{
  "isOn": [true, true, true, true, true, true]
}
```

也可以使用数字：

```json
{
  "isOn": [1, 1, 1, 1, 1, 1]
}
```

处理逻辑：

- 字段必须是数组。
- 元素可以是布尔值或数字。
- 布尔值：`true` 写入 `1`，`false` 写入 `0`。
- 数字：直接转换为整数写入。

### 通道清零：`zero`

```json
{
  "zero": [1, 0, 1, 0, 0, 0]
}
```

处理逻辑：

- 字段必须是数组。
- 每个数组元素必须是数字。
- 非 0 的通道会执行清零。
- 清零时设备会等待一段时间采集平均值，然后将对应通道 `offset[ch]` 设置为 `-averages[ch]`。
- 等待时间计算方式：

```c
1000 / mainDeviceConfig.frequency * SENSOR_DATA_HISTORY_SIZE + 100 ms
```

### 设置触发前记录时间：`beforeTime`

```json
{
  "beforeTime": 1000
}
```

处理逻辑：

- 字段必须是数字。
- 写入 `mainDeviceConfig.beforeTime`。
- 代码中未限制范围，由上位机按业务约束控制。

### 设置触发后记录时间：`afterTime`

```json
{
  "afterTime": 2000
}
```

处理逻辑：

- 字段必须是数字。
- 写入 `mainDeviceConfig.afterTime`。
- 代码中未限制范围，由上位机按业务约束控制。

### 设置加速度量程：`accRange`

```json
{
  "accRange": 16
}
```

处理逻辑：

- 字段必须是数字。
- 写入 `mainDeviceConfig.accRange`。
- 代码中未限制枚举值，由上位机按固件支持的量程控制。

## 网络参数命令

以下字段用于设置业务服务器连接参数：

```json
{
  "address": "mqtt.example.com",
  "port": 1883,
  "username": "<USERNAME>",
  "password": "<PASSWORD>"
}
```

字段说明：

| 字段 | 类型 | 作用 |
| --- | --- | --- |
| `address` | string | 业务服务器地址 |
| `port` | number | 业务服务器端口 |
| `username` | string | 业务服务器用户名 |
| `password` | string | 业务服务器密码 |

处理逻辑：

- 任意一个字段被成功解析后，都会置位网络参数变更标志。
- 配置保存后，如果网络参数变更标志被置位，会调用 `osThreadFlagsSet(eg800zThreadHandle, 0x1U)` 通知网络线程。

## 配置服务器参数命令

以下字段用于设置配置服务器连接参数：

```json
{
  "config_address": "config.example.com",
  "config_port": 1883,
  "config_username": "<CONFIG_USERNAME>",
  "config_password": "<CONFIG_PASSWORD>"
}
```

字段说明：

| 字段 | 类型 | 作用 |
| --- | --- | --- |
| `config_address` | string | 配置服务器地址 |
| `config_port` | number | 配置服务器端口 |
| `config_username` | string | 配置服务器用户名 |
| `config_password` | string | 配置服务器密码 |

处理逻辑：

- 任意一个字段被成功解析后，都会置位网络参数变更标志。
- 配置保存后，如果网络参数变更标志被置位，会调用 `osThreadFlagsSet(eg800zThreadHandle, 0x1U)` 通知网络线程。

## 查询当前配置：`config`

```json
{
  "config": true
}
```

处理逻辑：

- 字段必须是布尔值 `true`。
- 设备会调用 `deviceConfig2json(&mainDeviceConfig)` 生成当前配置 JSON。
- 当前配置 JSON 会通过以下方式输出：
  - RTT：`SEGGER_RTT_Write()`
  - 串口：`HAL_UART_Transmit(&hlpuart1, ...)`

返回 JSON 字段由 `deviceconfig.c` 的 `deviceConfig2json()` 生成，包含：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `address` | string | 业务服务器地址 |
| `port` | number | 业务服务器端口 |
| `username` | string | 业务服务器用户名 |
| `password` | string | 业务服务器密码 |
| `config_address` | string | 配置服务器地址 |
| `config_port` | number | 配置服务器端口 |
| `config_username` | string | 配置服务器用户名 |
| `config_password` | string | 配置服务器密码 |
| `frequency` | number | 采样频率 |
| `gain` | number array | 6 通道增益 |
| `offset` | number array | 6 通道偏移 |
| `iccid` | string | SIM 卡 ICCID |
| `threshold` | number array | 6 通道触发阈值 |
| `isTrigger` | number array | 6 通道触发使能 |
| `accRange` | number | 加速度量程 |
| `afterTime` | number | 触发后记录时间 |
| `beforeTime` | number | 触发前记录时间 |
| `intervalTime` | number | 间隔时间 |
| `isOn` | number array | 6 通道开关 |

返回示例：

```json
{
  "address": "mqtt.example.com",
  "port": 1883,
  "username": "<USERNAME>",
  "password": "<PASSWORD>",
  "config_address": "config.example.com",
  "config_port": 1883,
  "config_username": "<CONFIG_USERNAME>",
  "config_password": "<CONFIG_PASSWORD>",
  "frequency": 100,
  "gain": [1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
  "offset": [0.0, 0.0, 0.0, 0.0, 0.0, -984.261],
  "iccid": "<ICCID>",
  "threshold": [10.0, 10.0, 10.0, 300.0, 300.0, 300.0],
  "isTrigger": [1, 1, 0, 1, 1, 1],
  "accRange": 2,
  "afterTime": 7,
  "beforeTime": 3,
  "intervalTime": 3600,
  "isOn": [1, 1, 1, 1, 1, 1]
}
```

## OTA 升级命令

```json
{
  "update_crc": "1234abcd",
  "update_url": "https://example.com/firmware.bin"
}
```

处理逻辑：

- `update_crc` 必须是字符串，按 16 进制转换为 `uint64_t`。
- `update_url` 必须是字符串。
- 只有同时包含合法的 `update_crc` 和 `update_url` 时，OTA 命令才会生效。
- 生效后设备会：
  - 擦除升级信息 Flash 页。
  - 写入升级 URL。
  - 写入升级文件 CRC。
  - 写入升级模式 `MODE_URL`。
  - 调用 `NVIC_SystemReset()` 重启设备。

注意：

- `update_url` 在代码中使用 256 字节静态缓冲区保存，建议上位机限制 URL 长度不超过 255 字符。
- `update_crc` 建议使用不带 `0x` 前缀的 16 进制字符串。

## 重启命令：`reboot`

```json
{
  "reboot": true
}
```

处理逻辑：

- 字段必须是布尔值 `true`。
- 设备保存配置后调用 `NVIC_SystemReset()` 重启。

## 组合命令示例

### 初始化常用采集参数

```json
{
  "frequency": 100,
  "gain": [1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
  "offset": [0.0, 0.0, 0.0, 0.0, 0.0, -984.261],
  "threshold": [10.0, 10.0, 10.0, 300.0, 300.0, 300.0],
  "isTrigger": [1, 1, 0, 1, 1, 1],
  "isOn": [1, 1, 1, 1, 1, 1],
  "beforeTime": 3,
  "afterTime": 7,
  "accRange": 2
}
```

### 修改服务器参数并查询配置

```json
{
  "address": "mqtt.example.com",
  "port": 1883,
  "username": "<USERNAME>",
  "password": "<PASSWORD>",
  "config": true
}
```

### 清零第 1、3 通道

```json
{
  "zero": [1, 0, 1, 0, 0, 0]
}
```

### OTA 后自动重启

```json
{
  "update_crc": "1234abcd",
  "update_url": "https://example.com/firmware.bin"
}
```

## 上位机实现建议

- 数组字段统一按固件通道顺序发送，当前固件为 6 通道，长度固定按 6 个元素组织。
- 布尔数组建议统一发送 `1/0`，兼容当前固件解析逻辑。
- 修改网络参数后，设备会在保存配置后通知网络线程，建议上位机预留重连等待时间。
- OTA 命令会立即写入升级信息并重启，不建议和其他普通配置字段混合发送。
- 发送 `config: true` 后，上位机应等待并解析设备返回的配置 JSON。
- `config:true` 返回中包含 `iccid`、`intervalTime`，但当前 `app_cmd.c` 不支持通过实时命令修改这两个字段。
- 当前固件没有统一返回 ACK/错误码；上位机需要通过查询配置或观察设备状态确认命令是否生效。
