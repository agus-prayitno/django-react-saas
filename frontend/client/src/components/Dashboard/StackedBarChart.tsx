import { useChart, makeFontString } from "./ChartHooks";

import { RatingData } from "_common/services/GraphService";

import type { Chart } from "chart.js";
import { ChartJSConfigType } from "./Types";

interface IPropsType {
  data: RatingData[];
  barColorList: [string, string, string, string, string];
}

export function StackedBarChart(props: IPropsType): JSX.Element {
  const transform = (data: RatingData[]): ChartJSConfigType =>
    transformData(props, data);
  const canvas = useChart({
    createConfig,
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

function createConfig(): ChartJSConfigType {
  return {
    options: {
      aspectRatio: 4 / 3,
      legend: {
        display: true,
        labels: {
          // fontColor: props.legendColor,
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
            stacked: true,
            ticks: {
              min: 0,
              precision: 0,
            },
          },
        ],
        yAxes: [
          {
            stacked: true,
            ticks: {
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
        intersect: false,
        mode: "index",
      },
    },
    plugins: [
      new ChartPlugin({
        color: "white",
        fontFamily: "sans-serif",
        fontSize: 11,
        fontStyle: "normal",
      }),
    ],
    type: "bar",
  };
}

function transformData(
  props: IPropsType,
  data: RatingData[],
): ChartJSConfigType {
  const labels = data.map((rd) => rd.label);
  const ratings = data.map((rd) => rd.ratings);
  const rv = {
    datasets: [
      {
        backgroundColor: props.barColorList[4],
        data: [],
        label: "5",
      },
      {
        backgroundColor: props.barColorList[3],
        data: [],
        label: "4",
      },
      {
        backgroundColor: props.barColorList[2],
        data: [],
        label: "3",
      },
      {
        backgroundColor: props.barColorList[1],
        data: [],
        label: "2",
      },
      {
        backgroundColor: props.barColorList[0],
        data: [],
        label: "1",
      },
    ],
    labels,
  };
  // rotate the matrix to fit the chart format
  for (let column = 0; column < labels.length; ++column) {
    const rating = ratings[column];
    for (let row = 0; row < rating.length; ++row) {
      const d: number[] = rv.datasets[row].data;
      d.push(rating[row]);
    }
  }
  return rv;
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
      if (dataset.label !== "4" && dataset.label !== "5") {
        return;
      }
      meta.data.forEach((element, index) => {
        const dataNumber: number = Math.round(dataset.data[index]);
        if (dataNumber <= 0) {
          return;
        }
        const dataString = `${dataNumber}%`;

        ctx.fillStyle = this.color;
        ctx.font = makeFontString(
          this.fontSize,
          this.fontStyle,
          this.fontFamily,
        );

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const position = element.getCenterPoint();
        ctx.fillText(dataString, position.x, position.y);
      });
    });
  }
}
