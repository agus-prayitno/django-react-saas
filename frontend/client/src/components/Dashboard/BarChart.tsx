import { CountData } from "_common/services/GraphService";

import { useChart, makeFontString } from "./ChartHooks";
import type { Chart } from "chart.js";
import { ChartJSConfigType } from "./Types";

interface IPropsType {
  axesColor: string;
  barColor: string;
  data: CountData[];
  legendColor: string;
  tickColor: string;
}

export function BarChart(props: IPropsType): JSX.Element {
  const create = (): ChartJSConfigType => createConfig(props);
  const transform = (data: CountData[]): ChartJSConfigType =>
    transformData(props, data);
  const canvas = useChart({
    createConfig: create,
    data: props.data,
    transformData: transform,
  });
  // chart.js will inject an invisible div for monitoring screen size, so we
  // need to wrap the canvas.
  return (
    <div className="bar chart w-100">
      <canvas ref={canvas} />
    </div>
  );
}

function createConfig(props: IPropsType): ChartJSConfigType {
  return {
    options: {
      aspectRatio: 4 / 3,
      legend: {
        display: true,
        labels: {
          fontColor: props.legendColor,
        },
        position: "bottom",
      },
      responsive: true,
      scales: {
        xAxes: [
          {
            gridLines: {
              display: false,
            },
            maxBarThickness: 25,
            ticks: {
              fontColor: props.tickColor,
              min: 0,
              precision: 0,
            },
          },
        ],
        yAxes: [
          {
            gridLines: {
              color: props.axesColor,
              drawBorder: false,
            },
            ticks: {
              fontColor: props.tickColor,
              min: 0,
              precision: 0,
            },
          },
        ],
      },
      title: {
        display: false,
      },
      tooltips: {
        intersect: true,
        mode: "index",
      },
    },
    plugins: [
      new ChartPlugin({
        color: "white",
        fontFamily: "sans-serif",
        fontSize: 12,
        fontStyle: "normal",
      }),
    ],
    type: "bar",
  };
}

function transformData(
  props: IPropsType,
  data: CountData[],
): ChartJSConfigType {
  const labels = data.map((sd) => sd.label);
  const counts = data.map((sd) => sd.count);
  return {
    datasets: [
      {
        backgroundColor: props.barColor,
        data: counts,
        label: window.gettext("Employees"),
      },
    ],
    labels,
  };
}

interface IChartPluginOptionType {
  color: string;
  fontFamily: string;
  fontSize: number;
  fontStyle: string;
}

class ChartPlugin {
  private color: string;
  private fontFamily: string;
  private fontSize: number;
  private fontStyle: string;

  constructor(options: IChartPluginOptionType) {
    this.color = options.color;
    this.fontFamily = options.fontFamily;
    this.fontSize = options.fontSize;
    this.fontStyle = options.fontStyle;
  }

  afterDatasetsDraw(chart: Chart): void {
    const ctx: CanvasRenderingContext2D = chart.ctx;
    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) {
        return;
      }
      meta.data.forEach((element, index) => {
        const dataNumber: number = dataset.data[index];
        const dataString = dataNumber.toString();

        ctx.fillStyle = this.color;
        ctx.font = makeFontString(
          this.fontSize,
          this.fontStyle,
          this.fontFamily,
        );

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const position = element.tooltipPosition();
        const y =
          position.y > this.fontSize
            ? position.y - this.fontSize
            : position.y + this.fontSize;
        if (position.y <= this.fontSize) {
          ctx.fillStyle = "black";
        }
        ctx.fillText(dataString, position.x, y);
      });
    });
  }
}
