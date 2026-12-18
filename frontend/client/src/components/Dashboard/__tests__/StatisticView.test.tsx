import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import {
  Scale,
  StatisticDataResponse,
  OptionalOffsetType,
} from "_common/services/GraphService";

import { StatisticView } from "../StatisticView";

// make css class name great again
jest.mock("../Dashboard.module.scss", () => {
  return {
    "page-btn": "page-btn",
  };
});

describe("StatisticView", () => {
  it("renders without crashing", async () => {
    const mock = jest.fn(fetchData);

    render(<StatisticView fetchData={mock} />);
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(1));

    // must load initial data
    expect(mock).toHaveBeenCalledTimes(1);

    mock.mockClear();
  });

  it("can switch scale", async () => {
    const mock = jest.fn(fetchData);

    render(<StatisticView fetchData={mock} />);
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(1));
    // re-render

    // find the weekly/monthly buttons
    const buttons = screen.queryAllByRole("radio");
    expect(buttons).toHaveLength(2);

    fireEvent.click(buttons[0]);
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(2));

    // must load initial data and load weekly data
    expect(mock).toHaveBeenCalledTimes(2);

    mock.mockClear();
  });

  it("can switch page", async () => {
    const mock = jest.fn(fetchData);

    const { container } = render(<StatisticView fetchData={mock} />);
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(1));
    // re-render

    // find the next/prev buttons
    let buttons =
      container.querySelectorAll<HTMLButtonElement>("button.page-btn");
    expect(buttons).toHaveLength(2);

    let prev = buttons[0];
    let next = buttons[1];

    // correctly disabled buttons
    await waitFor(() => expect(prev.disabled).toBe(false));
    expect(next.disabled).toBeTruthy();

    fireEvent.click(prev);
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(2));

    // must load initial data and load weekly data
    expect(mock).toHaveBeenCalledTimes(2);

    // get the new reference
    buttons = container.querySelectorAll<HTMLButtonElement>("button.page-btn");
    prev = buttons[0];
    next = buttons[1];

    await waitFor(() => expect(prev.disabled).toBe(false));
    expect(next.disabled).toBeFalsy();

    mock.mockClear();
  });
});

const FAKE_DATA = {
  [Scale.Weekly]: {
    1: {
      data: [
        { count: 2256, label: "May", rating: 2 },
        { count: 1193, label: "April", rating: 3 },
        { count: 3527, label: "April", rating: 1 },
        { count: 4489, label: "June", rating: 1 },
        { count: 1954, label: "February", rating: 4 },
        { count: 2263, label: "April", rating: 3 },
      ],
      next: 2,
      offset: 1,
      prev: null,
      range_name: "AAA ~ BBB",
      source_name: "Company",
    },
    2: {
      data: [
        { count: 683, label: "April", rating: 4 },
        { count: 845, label: "January", rating: 1 },
        { count: 2470, label: "February", rating: 4 },
        { count: 2857, label: "May", rating: 4 },
        { count: 3349, label: "April", rating: 3 },
        { count: 2141, label: "March", rating: 3 },
      ],
      next: 3,
      offset: 2,
      prev: 1,
      range_name: "BBB ~ CCC",
      source_name: "Company",
    },
    3: {
      data: [
        { count: 4025, label: "March", rating: 2 },
        { count: 2358, label: "March", rating: 4 },
        { count: 3653, label: "May", rating: 5 },
        { count: 4255, label: "June", rating: 2 },
        { count: 600, label: "January", rating: 2 },
        { count: 1572, label: "May", rating: 4 },
      ],
      next: null,
      offset: 3,
      prev: 2,
      range_name: "CCC ~ DDD",
      source_name: "Company",
    },
  },
  [Scale.Monthly]: {
    1: {
      data: [
        { count: 515, label: "January", rating: 0 },
        { count: 1660, label: "June", rating: 1 },
        { count: 1954, label: "June", rating: 1 },
        { count: 4872, label: "January", rating: 3 },
        { count: 192, label: "April", rating: 3 },
        { count: 1899, label: "June", rating: 3 },
      ],
      next: 2,
      offset: 1,
      prev: null,
      range_name: "AAA ~ BBB",
      source_name: "Company",
    },
    2: {
      data: [
        { count: 4772, label: "April", rating: 2 },
        { count: 3192, label: "March", rating: 4 },
        { count: 155, label: "January", rating: 4 },
        { count: 2062, label: "January", rating: 0 },
        { count: 2906, label: "February", rating: 2 },
        { count: 4414, label: "May", rating: 5 },
      ],
      next: 3,
      offset: 2,
      prev: 1,
      range_name: "BBB ~ CCC",
      source_name: "Company",
    },
    3: {
      data: [
        { count: 3364, label: "May", rating: 3 },
        { count: 2270, label: "March", rating: 1 },
        { count: 1889, label: "February", rating: 3 },
        { count: 1584, label: "April", rating: 3 },
        { count: 1666, label: "March", rating: 5 },
        { count: 3101, label: "February", rating: 1 },
      ],
      next: null,
      offset: 3,
      prev: 2,
      range_name: "CCC ~ DDD",
      source_name: "Company",
    },
  },
};

async function fetchData(
  scale: Scale,
  offset: OptionalOffsetType,
): Promise<StatisticDataResponse> {
  if (!offset) {
    return FAKE_DATA[scale][3];
  }
  return (FAKE_DATA[scale] as Record<number, StatisticDataResponse>)[offset];
}
