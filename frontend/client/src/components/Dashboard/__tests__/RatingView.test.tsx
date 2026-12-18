import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import {
  Scale,
  RatingDataResponse,
  OptionalOffsetType,
} from "_common/services/GraphService";

import { RatingView } from "../RatingView";

// make css class name great again
jest.mock("../Dashboard.module.scss", () => {
  return {
    "page-btn": "page-btn",
  };
});

describe("RatingView", () => {
  it("renders without crashing", async () => {
    const mock = jest.fn(fetchData);

    render(<RatingView fetchData={mock} />);
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(1));

    // must load initial data
    expect(mock).toHaveBeenCalledTimes(1);

    mock.mockClear();
  });

  it("can switch scale", async () => {
    const mock = jest.fn(fetchData);

    render(<RatingView fetchData={mock} />);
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

    const { container } = render(<RatingView fetchData={mock} />);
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
        { label: "May", ratings: [7, 10, 17, 22, 44] },
        { label: "June", ratings: [13, 7, 9, 10, 61] },
        { label: "April", ratings: [21, 7, 23, 7, 42] },
        { label: "June", ratings: [14, 14, 25, 5, 42] },
        { label: "April", ratings: [9, 21, 5, 21, 44] },
        { label: "January", ratings: [15, 8, 24, 15, 38] },
      ],
      next: 2,
      offset: 1,
      prev: null,
      range_name: "AAA ~ BBB",
      source_name: "Company",
    },
    2: {
      data: [
        { label: "June", ratings: [24, 15, 21, 12, 28] },
        { label: "April", ratings: [17, 15, 14, 9, 45] },
        { label: "May", ratings: [18, 9, 12, 10, 51] },
        { label: "March", ratings: [16, 13, 18, 15, 38] },
        { label: "June", ratings: [16, 19, 9, 19, 37] },
        { label: "April", ratings: [14, 15, 7, 23, 41] },
      ],
      next: 3,
      offset: 2,
      prev: 1,
      range_name: "BBB ~ CCC",
      source_name: "Company",
    },
    3: {
      data: [
        { label: "January", ratings: [16, 8, 14, 22, 40] },
        { label: "February", ratings: [14, 20, 17, 19, 30] },
        { label: "February", ratings: [11, 25, 15, 17, 32] },
        { label: "May", ratings: [6, 18, 11, 18, 47] },
        { label: "January", ratings: [7, 8, 22, 13, 50] },
        { label: "February", ratings: [11, 15, 23, 14, 37] },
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
        { label: "April", ratings: [17, 8, 17, 20, 38] },
        { label: "May", ratings: [8, 5, 21, 24, 42] },
        { label: "April", ratings: [20, 18, 5, 7, 50] },
        { label: "June", ratings: [24, 14, 23, 17, 22] },
        { label: "January", ratings: [17, 6, 18, 10, 49] },
        { label: "January", ratings: [22, 13, 7, 18, 40] },
      ],
      next: 2,
      offset: 1,
      prev: null,
      range_name: "AAA ~ BBB",
      source_name: "Company",
    },
    2: {
      data: [
        { label: "March", ratings: [21, 19, 9, 16, 35] },
        { label: "May", ratings: [13, 18, 15, 22, 32] },
        { label: "April", ratings: [16, 22, 6, 10, 46] },
        { label: "March", ratings: [9, 25, 17, 12, 37] },
        { label: "March", ratings: [24, 13, 18, 20, 25] },
        { label: "April", ratings: [19, 13, 6, 20, 42] },
      ],
      next: 3,
      offset: 2,
      prev: 1,
      range_name: "BBB ~ CCC",
      source_name: "Company",
    },
    3: {
      data: [
        { label: "June", ratings: [16, 17, 24, 20, 23] },
        { label: "May", ratings: [15, 8, 11, 23, 43] },
        { label: "March", ratings: [10, 14, 18, 5, 53] },
        { label: "January", ratings: [17, 12, 17, 23, 31] },
        { label: "April", ratings: [12, 12, 13, 8, 55] },
        { label: "April", ratings: [22, 17, 17, 9, 35] },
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
): Promise<RatingDataResponse> {
  if (!offset) {
    return FAKE_DATA[scale][3];
  }
  return (FAKE_DATA[scale] as Record<number, RatingDataResponse>)[offset];
}
