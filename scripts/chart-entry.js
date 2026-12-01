import { use } from 'echarts/core';
import { BarChart, LineChart, PieChart, GaugeChart, ScatterChart, EffectScatterChart, MapChart, LinesChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, MarkAreaComponent, GeoComponent, GraphicComponent, AriaComponent, DataZoomComponent, TitleComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
use([BarChart,LineChart,PieChart,GaugeChart,ScatterChart,EffectScatterChart,MapChart,LinesChart,GridComponent,TooltipComponent,LegendComponent,MarkLineComponent,MarkAreaComponent,GeoComponent,GraphicComponent,AriaComponent,DataZoomComponent,TitleComponent,VisualMapComponent,CanvasRenderer]);
export { init, registerMap, getMap, graphic } from 'echarts/core';
