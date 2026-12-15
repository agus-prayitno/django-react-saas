import { render } from "@testing-library/react";

import { StackedBarChart } from "../StackedBarChart";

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

const barColorList: [string, string, string, string, string] = [
  "#c1",
  "#c2",
  "#c3",
  "#c4",
  "#c5",
];

// each row is the share of ratings for one label, ordered 5 stars first,
// the same order the server sends them in
const sample: any[] = [
  { label: "Jan", ratings: [15, 25, 30, 20, 10] },
  { label: "Feb", ratings: [20, 30, 50, 0, 0] },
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

describe("StackedBarChart", () => {
  it("renders a canvas inside a wrapper so chart.js can resize it", () => {
    const { container } = render(
      <StackedBarChart data={sample} barColorList={barColorList} />,
    );

    const wrapper = container.querySelector("div.bar.chart");
    expect(wrapper).not.toBeNull();
    expect(wrapper!.querySelector("canvas")).not.toBeNull();
  });

  it("creates a stacked bar chart on both axes", () => {
    render(<StackedBarChart data={sample} barColorList={barColorList} />);

    const { config } = mockCharts[0];
    expect(config.type).toBe("bar");
    expect(config.options.scales.xAxes[0].stacked).toBe(true);
    expect(config.options.scales.yAxes[0].stacked).toBe(true);
  });

  it("turns each label's ratings into one stack segment per rating", () => {
    render(<StackedBarChart data={sample} barColorList={barColorList} />);

    const { data } = mockCharts[0].config;
    expect(data.labels).toEqual(["Jan", "Feb"]);
    const byLabel = Object.fromEntries(
      data.datasets.map((d: any) => [d.label, d.data]),
    );
    expect(byLabel["1"]).toEqual([10, 0]);
    expect(byLabel["2"]).toEqual([20, 0]);
    expect(byLabel["3"]).toEqual([30, 50]);
    expect(byLabel["4"]).toEqual([25, 30]);
    expect(byLabel["5"]).toEqual([15, 20]);
  });

  it("assigns each rating its own color from the list", () => {
    render(<StackedBarChart data={sample} barColorList={barColorList} />);

    const { datasets } = mockCharts[0].config.data;
    const colorOf = (label: string) =>
      datasets.find((d: any) => d.label === label).backgroundColor;
    expect(colorOf("1")).toBe("#c1");
    expect(colorOf("2")).toBe("#c2");
    expect(colorOf("3")).toBe("#c3");
    expect(colorOf("4")).toBe("#c4");
    expect(colorOf("5")).toBe("#c5");
  });

  it("keeps five empty datasets when there is no data", () => {
    render(<StackedBarChart data={[]} barColorList={barColorList} />);

    const { data } = mockCharts[0].config;
    expect(data.labels).toEqual([]);
    expect(data.datasets).toHaveLength(5);
    data.datasets.forEach((d: any) => expect(d.data).toEqual([]));
  });

  it("does not create a chart when the canvas has no 2d context", () => {
    getContextSpy.mockReturnValue(null);

    render(<StackedBarChart data={sample} barColorList={barColorList} />);

    expect(mockCharts).toHaveLength(0);
  });

  it("updates the same chart with new data instead of creating another", () => {
    const { rerender } = render(
      <StackedBarChart data={sample} barColorList={barColorList} />,
    );
    const chart = mockCharts[0];
    chart.update.mockClear();

    rerender(
      <StackedBarChart
        data={[{ label: "Mar", ratings: [1, 2, 3, 4, 5] } as any]}
        barColorList={barColorList}
      />,
    );

    expect(mockCharts).toHaveLength(1);
    expect(chart.config.data.labels).toEqual(["Mar"]);
    expect(chart.update).toHaveBeenCalledTimes(1);
  });
});

describe("StackedBarChart percentage labels plugin", () => {
  function getPlugin() {
    render(<StackedBarChart data={sample} barColorList={barColorList} />);
    return mockCharts[0].config.plugins[0];
  }

  const center = (x: number, y: number) => ({
    getCenterPoint: () => ({ x, y }),
  });

  function chartWith(ctx: any, datasets: any[], metas: any[]) {
    return {
      ctx,
      data: { datasets },
      getDatasetMeta: (i: number) => metas[i],
    };
  }

  it("labels only the 4 and 5 star segments with a rounded percent", () => {
    const plugin = getPlugin();
    const ctx = { fillText: jest.fn() } as any;
    const datasets = [
      { label: "5", data: [20.4] },
      { label: "4", data: [30.6] },
      { label: "3", data: [40] },
    ];
    const metas = [
      { hidden: false, data: [center(1, 2)] },
      { hidden: false, data: [center(3, 4)] },
      { hidden: false, data: [center(5, 6)] },
    ];

    plugin.afterDatasetsDraw(chartWith(ctx, datasets, metas));

    expect(ctx.fillText).toHaveBeenCalledTimes(2);
    expect(ctx.fillText).toHaveBeenCalledWith("20%", 1, 2);
    expect(ctx.fillText).toHaveBeenCalledWith("31%", 3, 4);
    expect(ctx.fillStyle).toBe("white");
  });

  it("skips segments that round to zero", () => {
    const plugin = getPlugin();
    const ctx = { fillText: jest.fn() } as any;

    plugin.afterDatasetsDraw(
      chartWith(
        ctx,
        [{ label: "5", data: [0, 0.4] }],
        [{ hidden: false, data: [center(1, 1), center(2, 2)] }],
      ),
    );

    expect(ctx.fillText).not.toHaveBeenCalled();
  });

  it("skips hidden datasets", () => {
    const plugin = getPlugin();
    const ctx = { fillText: jest.fn() } as any;

    plugin.afterDatasetsDraw(
      chartWith(
        ctx,
        [{ label: "5", data: [50] }],
        [{ hidden: true, data: [center(1, 1)] }],
      ),
    );

    expect(ctx.fillText).not.toHaveBeenCalled();
  });
});
