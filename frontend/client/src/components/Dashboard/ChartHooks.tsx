import React from "react";
import { Chart } from "chart.js";

import { ChartJSConfigType } from "./Types";

interface IUseChartParam<DataType> {
  data: DataType;
  createConfig(): ChartJSConfigType;
  transformData(data: DataType): ChartJSConfigType;
}

export function useChart<T>(
  args: IUseChartParam<T>,
): React.RefObject<HTMLCanvasElement | null> {
  const canvas = React.useRef<HTMLCanvasElement | null>(null);
  const chart = React.useRef<Chart>(null);
  const dataset = React.useRef<ChartJSConfigType>(null);

  // componentDidMount
  React.useEffect(() => {
    dataset.current = args.createConfig();
    dataset.current.data = args.transformData(args.data);

    const context = getCanvas2DContext(canvas);
    if (context) {
      chart.current = new Chart(context, dataset.current);
    }

    // componentWillUnmount: release the canvas, listeners and resize observer
    return () => {
      if (chart.current) {
        chart.current.destroy();
        chart.current = null;
      }
    };
  }, []);

  // componentDidUpdate
  React.useEffect(() => {
    const context = getCanvas2DContext(canvas);
    if (context) {
      dataset.current.data = args.transformData(args.data);
      chart.current.update();
    }
  }, [args.data]);

  return canvas;
}

function getCanvas2DContext(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
): RenderingContext | null {
  const canvas = canvasRef.current;
  if (!canvas) {
    return null;
  }
  return canvas.getContext("2d");
}

export const makeFontString: (
  pixelSize: number,
  fontStyle: string,
  fontFamily: string,
) => string = Chart.helpers.fontString;
