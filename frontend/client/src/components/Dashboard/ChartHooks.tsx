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
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const chartRef = React.useRef<Chart>(null);
  const datasetRef = React.useRef<ChartJSConfigType>(null);

  // componentDidMount
  React.useEffect(() => {
    datasetRef.current = args.createConfig();
    datasetRef.current.data = args.transformData(args.data);

    const context = getCanvas2DContext(canvasRef);
    if (context) {
      chartRef.current = new Chart(context, datasetRef.current);
    }

    // componentWillUnmount: release the canvas, listeners and resize observer
    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
    // Runs once on mount; later data changes are handled by the update effect below.
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, []);

  // componentDidUpdate
  React.useEffect(() => {
    const context = getCanvas2DContext(canvasRef);
    if (context) {
      datasetRef.current.data = args.transformData(args.data);
      chartRef.current!.update();
    }
    // Only a new data set should redraw; args.transformData is not a trigger.
    // eslint-disable-next-line @eslint-react/exhaustive-deps
  }, [args.data]);

  return canvasRef;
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
