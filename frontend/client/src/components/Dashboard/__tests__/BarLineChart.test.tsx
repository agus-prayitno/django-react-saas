import { render } from "@testing-library/react";

import { BarLineChart } from "../BarLineChart";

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
  reverseColor: "#000001",
  axesColor: "#111111",
  barColor: "#222222",
  legendColor: "#333333",
  lineColor: "#555555",
  tickColor: "#444444",
};

const sample: any[] = [
  { label: "Mon", rating: 4.5, count: 10 },
  { label: "Tue", rating: 3, count: 2 },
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

describe("BarLineChart", () => {
  it("renders a canvas inside a wrapper so chart.js can resize it", () => {
    const { container } = render(<BarLineChart {...colors} data={sample} />);

    const wrapper = container.querySelector("div.bar.line.chart");
    expect(wrapper).not.toBeNull();
    expect(wrapper!.querySelector("canvas")).not.toBeNull();
  });

  it("draws ratings as a line and session counts as bars", () => {
    render(<BarLineChart {...colors} data={sample} />);

    const { config } = mockCharts[0];
    expect(config.type).toBe("bar");
    expect(config.data.labels).toEqual(["Mon", "Tue"]);
    const [line, bar] = config.data.datasets;
    expect(line.type).toBe("line");
    expect(line.data).toEqual([4.5, 3]);
    expect(line.label).toBe("Rating");
    expect(line.borderColor).toBe(colors.lineColor);
    expect(bar.type).toBe("bar");
    expect(bar.data).toEqual([10, 2]);
    expect(bar.label).toBe("Total sessions");
    expect(bar.backgroundColor).toBe(colors.barColor);
  });

  it("puts the rating line on its own hidden 0 to 5 axis", () => {
    render(<BarLineChart {...colors} data={sample} />);

    const { config } = mockCharts[0];
    const [line, bar] = config.data.datasets;
    const axes = config.options.scales.yAxes;
    const ratingAxis = axes.find((a: any) => a.id === line.yAxisID);
    const countAxis = axes.find((a: any) => a.id === bar.yAxisID);
    expect(ratingAxis).toBeDefined();
    expect(countAxis).toBeDefined();
    expect(ratingAxis).not.toBe(countAxis);
    expect(ratingAxis.display).toBe(false);
    expect(ratingAxis.ticks.min).toBe(0);
    expect(ratingAxis.ticks.max).toBe(5);
  });

  it("applies the color props to legend, ticks and grid", () => {
    render(<BarLineChart {...colors} data={sample} />);

    const { options } = mockCharts[0].config;
    expect(options.legend.labels.fontColor).toBe(colors.legendColor);
    expect(options.scales.xAxes[0].ticks.fontColor).toBe(colors.tickColor);
    const countAxis = options.scales.yAxes.find(
      (a: any) => a.id === "count-axis",
    );
    expect(countAxis.ticks.fontColor).toBe(colors.tickColor);
    expect(countAxis.gridLines.color).toBe(colors.axesColor);
  });

  it("renders empty datasets when there is no data", () => {
    render(<BarLineChart {...colors} data={[]} />);

    const { data } = mockCharts[0].config;
    expect(data.labels).toEqual([]);
    expect(data.datasets[0].data).toEqual([]);
    expect(data.datasets[1].data).toEqual([]);
  });

  it("renders empty datasets when data is undefined", () => {
    render(<BarLineChart {...colors} data={undefined as any} />);

    const { data } = mockCharts[0].config;
    expect(data.labels).toEqual([]);
    expect(data.datasets[1].data).toEqual([]);
  });

  it("does not create a chart when the canvas has no 2d context", () => {
    getContextSpy.mockReturnValue(null);

    render(<BarLineChart {...colors} data={sample} />);

    expect(mockCharts).toHaveLength(0);
  });

  it("updates the same chart with new data instead of creating another", () => {
    const { rerender } = render(<BarLineChart {...colors} data={sample} />);
    const chart = mockCharts[0];
    chart.update.mockClear();

    rerender(
      <BarLineChart
        {...colors}
        data={[{ label: "Wed", rating: 5, count: 1 } as any]}
      />,
    );

    expect(mockCharts).toHaveLength(1);
    expect(chart.config.data.labels).toEqual(["Wed"]);
    expect(chart.config.data.datasets[1].data).toEqual([1]);
    expect(chart.update).toHaveBeenCalledTimes(1);
  });
});

describe("BarLineChart value labels plugin", () => {
  function getPlugin() {
    render(<BarLineChart {...colors} data={sample} />);
    return mockCharts[0].config.plugins[0];
  }

  function chartWith(ctx: any, datasets: any[], metas: any[]) {
    return {
      ctx,
      data: { datasets },
      getDatasetMeta: (i: number) => metas[i],
    };
  }

  const at = (x: number, y: number) => ({
    tooltipPosition: () => ({ x, y }),
  });

  it("draws the count above each bar in white", () => {
    const plugin = getPlugin();
    const ctx = { fillText: jest.fn() } as any;
    const chart = chartWith(
      ctx,
      [{ data: [12] }],
      [{ hidden: false, type: "bar", data: [at(10, 100)] }],
    );

    plugin.afterDatasetsDraw(chart);

    expect(ctx.fillText).toHaveBeenCalledWith("12", 10, 88);
    expect(ctx.fillStyle).toBe("white");
  });

  it("uses the reverse color and draws below when the bar touches the top", () => {
    const plugin = getPlugin();
    const ctx = { fillText: jest.fn() } as any;
    const chart = chartWith(
      ctx,
      [{ data: [5] }],
      [{ hidden: false, type: "bar", data: [at(7, 6)] }],
    );

    plugin.afterDatasetsDraw(chart);

    expect(ctx.fillText).toHaveBeenCalledWith("5", 7, 18);
    expect(ctx.fillStyle).toBe(colors.reverseColor);
  });

  it("does not label the rating line dataset", () => {
    const plugin = getPlugin();
    const ctx = { fillText: jest.fn() } as any;
    const chart = chartWith(
      ctx,
      [{ data: [4.5] }],
      [{ hidden: false, type: "line", data: [at(10, 100)] }],
    );

    plugin.afterDatasetsDraw(chart);

    expect(ctx.fillText).not.toHaveBeenCalled();
  });

  it("does not label a hidden bar dataset", () => {
    const plugin = getPlugin();
    const ctx = { fillText: jest.fn() } as any;
    const chart = chartWith(
      ctx,
      [{ data: [4] }],
      [{ hidden: true, type: "bar", data: [at(10, 100)] }],
    );

    plugin.afterDatasetsDraw(chart);

    expect(ctx.fillText).not.toHaveBeenCalled();
  });
});
