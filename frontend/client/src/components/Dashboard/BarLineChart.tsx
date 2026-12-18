import { StatisticData } from "_common/services/GraphService";

import { useChart, makeFontString } from "./ChartHooks";
import type { Chart } from "chart.js";
import { ChartJSConfigType } from "./Types";

interface IPropsType {
  reverseColor: string;
  axesColor: string;
  barColor: string;
  data: StatisticData[];
  legendColor: string;
  lineColor: string;
  tickColor: string;
}

export function BarLineChart(props: IPropsType): JSX.Element {
  const create = (): ChartJSConfigType => createConfig(props);
  const transform = (data: StatisticData[]): ChartJSConfigType =>
    transformData(props, data);
  const canvas = useChart({
    createConfig: create,
    data: props.data,
    transformData: transform,
  });
  // chart.js will inject an invisible div for monitoring screen size, so we
  // need to wrap the canvas.
  return (
    <div className="bar line chart w-100">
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
          usePointStyle: true,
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
            display: false,
            gridLines: {
              display: false,
            },
            id: "rating-axis",
            ticks: {
              max: 5,
              min: 0,
              precision: 0,
            },
            type: "linear",
          },
          {
            gridLines: {
              color: props.axesColor,
              drawBorder: false,
            },
            id: "count-axis",
            ticks: {
              fontColor: props.tickColor,
              min: 0,
              precision: 0,
            },
            type: "linear",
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
        reverseColor: props.reverseColor,
      }),
    ],
    type: "bar",
  };
}

function transformData(
  props: IPropsType,
  data: StatisticData[],
): ChartJSConfigType {
  const labels = data === undefined ? [] : data.map((sd) => sd.label);
  const ratings = data === undefined ? [] : data.map((sd) => sd.rating);
  const counts = data === undefined ? [] : data.map((sd) => sd.count);
  return {
    datasets: [
      {
        borderColor: props.lineColor,
        borderWidth: 2,
        data: ratings,
        fill: false,
        label: window.gettext("Rating"),
        lineTension: 0,
        type: "line",
        yAxisID: "rating-axis",
      },
      {
        backgroundColor: props.barColor,
        data: counts,
        label: window.gettext("Total sessions"),
        pointStyle: "rect",
        type: "bar",
        yAxisID: "count-axis",
      },
    ],
    labels,
  };
}

interface IChartPluginOptionType {
  color: string;
  reverseColor: string;
  fontFamily: string;
  fontSize: number;
  fontStyle: string;
}

class ChartPlugin {
  private color: string;
  private reverseColor: string;
  private fontFamily: string;
  private fontSize: number;
  private fontStyle: string;

  constructor(options: IChartPluginOptionType) {
    this.color = options.color;
    this.reverseColor = options.reverseColor;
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
      if (meta.type !== "bar") {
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
          ctx.fillStyle = this.reverseColor;
        }
        ctx.fillText(dataString, position.x, y);
      });
    });
  }
}
