# 图表依赖

`charts.min.js` 是浏览器可直接加载的 ES 模块，基于 Apache ECharts 5.6.0、zrender 5.6.1 与 tslib 2.3.0。页面在图表进入视口时初始化实例。许可证与 ECharts NOTICE 保存在本目录。

模块注册折线、柱状、饼图、仪表、地图、流线及散点，导出 `init`、`registerMap`、`getMap` 和 `graphic`。更新依赖时可在临时目录安装上述版本与 esbuild 0.25.12，将仓库的 `scripts/chart-entry.js` 复制到该目录，然后执行以下命令，将产物及相应许可证复制回本目录。

```sh
npx esbuild chart-entry.js --bundle --minify --legal-comments=eof --format=esm --outfile=charts.min.js
```
