// These PostCSS plugins ship no type declarations; vite.config.ts only passes them along.
declare module "autoprefixer";
declare module "postcss-nesting";

// These two modules ship no types (an untyped npm package and a generated JS file).
declare module "smoothscroll-polyfill" {
  const smoothscroll: { polyfill: () => void };
  export default smoothscroll;
}
declare module "_common/utils/django_gettext" {
  export function init(globals: Window): void;
}

// chart.js 2.9 ships no types. This covers only what the dashboard charts use.
declare module "chart.js" {
  export interface ChartPoint {
    x: number;
    y: number;
  }
  export interface ChartElement {
    tooltipPosition(): ChartPoint;
    getCenterPoint(): ChartPoint;
  }
  export interface ChartDataset {
    label?: string;
    data: number[];
  }
  export interface ChartMeta {
    hidden?: boolean;
    type?: string;
    data: ChartElement[];
  }
  export class Chart {
    constructor(context: unknown, config: unknown);
    static helpers: {
      fontString(
        pixelSize: number,
        fontStyle: string,
        fontFamily: string,
      ): string;
    };
    ctx: CanvasRenderingContext2D;
    data: { datasets: ChartDataset[] };
    getDatasetMeta(datasetIndex: number): ChartMeta;
    update(): void;
    destroy(): void;
  }
}

declare module "downloadjs" {
  export default function download(
    data: string | Blob | ArrayBuffer,
    filename?: string,
    mimeType?: string,
  ): void;
}
