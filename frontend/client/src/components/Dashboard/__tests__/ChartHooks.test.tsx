import { StrictMode } from "react";
import { render } from "@testing-library/react";

import { useChart } from "../ChartHooks";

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

function Probe(props: { data: number[] }) {
  const canvas = useChart({
    createConfig: () => ({ type: "bar" }),
    data: props.data,
    transformData: (d: number[]) => ({ datasets: [{ data: d }], labels: [] }),
  });
  return <canvas ref={canvas} />;
}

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

describe("useChart", () => {
  it("destroys the chart when the component unmounts", () => {
    const { unmount } = render(<Probe data={[1]} />);
    const chart = mockCharts[0];

    unmount();

    expect(chart.destroy).toHaveBeenCalledTimes(1);
  });

  it("does not destroy the chart while the data changes", () => {
    const { rerender } = render(<Probe data={[1]} />);
    const chart = mockCharts[0];

    rerender(<Probe data={[2]} />);

    expect(chart.destroy).not.toHaveBeenCalled();
    expect(chart.update).toHaveBeenCalled();
  });

  it("does not fail on unmount when no chart was created", () => {
    getContextSpy.mockReturnValue(null);
    const { unmount } = render(<Probe data={[1]} />);

    expect(mockCharts).toHaveLength(0);
    expect(() => unmount()).not.toThrow();
  });

  it("keeps working when React runs the effects twice in strict mode", () => {
    const { unmount } = render(
      <StrictMode>
        <Probe data={[1]} />
      </StrictMode>,
    );

    const live = mockCharts[mockCharts.length - 1];
    unmount();

    // every chart that was created is destroyed exactly once
    mockCharts.forEach((c) => expect(c.destroy).toHaveBeenCalledTimes(1));
    expect(live.destroy).toHaveBeenCalledTimes(1);
  });
});
