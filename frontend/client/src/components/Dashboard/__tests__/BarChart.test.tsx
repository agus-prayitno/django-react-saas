import { render } from "@testing-library/react";

import { BarChart } from "../BarChart";

const mockCharts: any[] = [];

jest.mock("chart.js", () => {
  const Chart: any = jest.fn(function (this: any, ctx: any, config: any) {
    this.ctx = ctx;
    this.config = config;
    this.update = jest.fn();
    this.destroy = jest.fn();
    mockCharts.push(this);
  });
  Chart.helpers = {
    fontString: (size: number, style: string, family: string) =>
      `${style} ${size}px ${family}`,
  };
  return { Chart };
});

const colors = {
  axesColor: "#111111",
  barColor: "#222222",
  legendColor: "#333333",
  tickColor: "#444444",
};

const sample: any[] = [
  { label: "Jan", count: 3 },
  { label: "Feb", count: 7 },
];

let getContextSpy: jest.SpyInstance;

beforeEach(() => {
  mockCharts.length = 0;
  getContextSpy = jest
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue({} as any);
});

afterEach(() => {
  getContextSpy.mockRestore();
});

describe("BarChart", () => {
  it("renders a canvas inside a wrapper so chart.js can resize it", () => {
    const { container } = render(<BarChart {...colors} data={sample} />);

    const wrapper = container.querySelector("div.bar.chart");
    expect(wrapper).not.toBeNull();
    expect(wrapper!.querySelector("canvas")).not.toBeNull();
  });

  it("creates one bar chart with the labels and counts from data", () => {
    render(<BarChart {...colors} data={sample} />);

    expect(mockCharts).toHaveLength(1);
    const { config } = mockCharts[0];
    expect(config.type).toBe("bar");
    expect(config.data.labels).toEqual(["Jan", "Feb"]);
    expect(config.data.datasets).toHaveLength(1);
    expect(config.data.datasets[0].data).toEqual([3, 7]);
    expect(config.data.datasets[0].label).toBe("Employees");
  });

  it("applies the color props to bars, legend, ticks and grid", () => {
    render(<BarChart {...colors} data={sample} />);

    const { config } = mockCharts[0];
    expect(config.data.datasets[0].backgroundColor).toBe(colors.barColor);
    expect(config.options.legend.labels.fontColor).toBe(colors.legendColor);
    expect(config.options.scales.xAxes[0].ticks.fontColor).toBe(
      colors.tickColor,
    );
    expect(config.options.scales.yAxes[0].ticks.fontColor).toBe(
      colors.tickColor,
    );
    expect(config.options.scales.yAxes[0].gridLines.color).toBe(
      colors.axesColor,
    );
  });

  it("renders an empty chart when there is no data", () => {
    render(<BarChart {...colors} data={[]} />);

    const { config } = mockCharts[0];
    expect(config.data.labels).toEqual([]);
    expect(config.data.datasets[0].data).toEqual([]);
  });

  it("does not create a chart when the canvas has no 2d context", () => {
    getContextSpy.mockReturnValue(null);

    render(<BarChart {...colors} data={sample} />);

    expect(mockCharts).toHaveLength(0);
  });

  it("updates the same chart with new data instead of creating another", () => {
    const { rerender } = render(<BarChart {...colors} data={sample} />);
    const chart = mockCharts[0];
    chart.update.mockClear();

    rerender(
      <BarChart {...colors} data={[{ label: "Mar", count: 9 } as any]} />,
    );

    expect(mockCharts).toHaveLength(1);
    expect(chart.config.data.labels).toEqual(["Mar"]);
    expect(chart.config.data.datasets[0].data).toEqual([9]);
    expect(chart.update).toHaveBeenCalledTimes(1);
  });
});

describe("BarChart value labels plugin", () => {
  function makeCtx() {
    return { fillText: jest.fn() } as any;
  }

  function makeChart(ctx: any, datasets: any[], metas: any[]): { chart: any } {
    return {
      chart: {
        ctx,
        data: { datasets },
        getDatasetMeta: (i: number) => metas[i],
      },
    };
  }

  function getPlugin() {
    render(<BarChart {...colors} data={sample} />);
    return mockCharts[0].config.plugins[0];
  }

  it("draws each count above its bar in white", () => {
    const plugin = getPlugin();
    const ctx = makeCtx();
    const meta = {
      hidden: false,
      data: [{ tooltipPosition: () => ({ x: 10, y: 100 }) }],
    };
    const { chart } = makeChart(ctx, [{ data: [42] }], [meta]);

    plugin.afterDatasetsDraw(chart);

    expect(ctx.fillText).toHaveBeenCalledWith("42", 10, 88);
    expect(ctx.fillStyle).toBe("white");
    expect(ctx.textAlign).toBe("center");
  });

  it("draws the count below a bar that touches the top, in black", () => {
    const plugin = getPlugin();
    const ctx = makeCtx();
    const meta = {
      hidden: false,
      data: [{ tooltipPosition: () => ({ x: 5, y: 8 }) }],
    };
    const { chart } = makeChart(ctx, [{ data: [1] }], [meta]);

    plugin.afterDatasetsDraw(chart);

    expect(ctx.fillText).toHaveBeenCalledWith("1", 5, 20);
    expect(ctx.fillStyle).toBe("black");
  });

  it("draws a zero count instead of skipping it", () => {
    const plugin = getPlugin();
    const ctx = makeCtx();
    const meta = {
      hidden: false,
      data: [{ tooltipPosition: () => ({ x: 5, y: 100 }) }],
    };
    const { chart } = makeChart(ctx, [{ data: [0] }], [meta]);

    plugin.afterDatasetsDraw(chart);

    expect(ctx.fillText).toHaveBeenCalledWith("0", 5, 88);
  });

  it("draws nothing for a hidden dataset", () => {
    const plugin = getPlugin();
    const ctx = makeCtx();
    const meta = {
      hidden: true,
      data: [{ tooltipPosition: () => ({ x: 5, y: 100 }) }],
    };
    const { chart } = makeChart(ctx, [{ data: [3] }], [meta]);

    plugin.afterDatasetsDraw(chart);

    expect(ctx.fillText).not.toHaveBeenCalled();
  });
});
