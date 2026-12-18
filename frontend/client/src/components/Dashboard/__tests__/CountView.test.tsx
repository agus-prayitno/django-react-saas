import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import {
  Scale,
  CountDataResponse,
  OptionalOffsetType,
} from "_common/services/GraphService";

import { CountView } from "../CountView";

// make css class name great again
jest.mock("../Dashboard.module.scss", () => {
  return {
    "page-btn": "page-btn",
  };
});

describe("CountView", () => {
  it("renders without crashing", async () => {
    const mock = jest.fn(fetchData);

    render(<CountView fetchData={mock} />);
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(1));

    // must load initial data
    expect(mock).toHaveBeenCalledTimes(1);

    mock.mockClear();
  });

  it("cannot switch scale", async () => {
    const mock = jest.fn(fetchData);

    render(<CountView fetchData={mock} />);
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(1));

    // find the weekly/monthly buttons
    const buttons = screen.queryAllByRole("radio");
    expect(buttons).toHaveLength(0);

    mock.mockClear();
  });

  it("can switch page", async () => {
    const mock = jest.fn(fetchData);

    const { container } = render(<CountView fetchData={mock} />);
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
        { count: 4612, label: "January" },
        { count: 4819, label: "April" },
        { count: 2548, label: "June" },
        { count: 866, label: "March" },
        { count: 4021, label: "March" },
        { count: 4494, label: "April" },
      ],
      next: 2,
      offset: 1,
      prev: null,
      range_name: "AAA ~ BBB",
      source_name: "Company",
    },
    2: {
      data: [
        { count: 4048, label: "April" },
        { count: 1298, label: "March" },
        { count: 4567, label: "March" },
        { count: 1302, label: "January" },
        { count: 3504, label: "April" },
        { count: 4377, label: "June" },
      ],
      next: 3,
      offset: 2,
      prev: 1,
      range_name: "BBB ~ CCC",
      source_name: "Company",
    },
    3: {
      data: [
        { count: 3019, label: "March" },
        { count: 3365, label: "January" },
        { count: 2829, label: "January" },
        { count: 995, label: "June" },
        { count: 1034, label: "February" },
        { count: 1454, label: "April" },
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
        { count: 4941, label: "March" },
        { count: 468, label: "April" },
        { count: 2466, label: "May" },
        { count: 826, label: "February" },
        { count: 1807, label: "February" },
        { count: 1462, label: "May" },
      ],
      next: 2,
      offset: 1,
      prev: null,
      range_name: "AAA ~ BBB",
      source_name: "Company",
    },
    2: {
      data: [
        { count: 523, label: "January" },
        { count: 4520, label: "June" },
        { count: 3494, label: "March" },
        { count: 2463, label: "April" },
        { count: 1496, label: "May" },
        { count: 2676, label: "June" },
      ],
      next: 3,
      offset: 2,
      prev: 1,
      range_name: "BBB ~ CCC",
      source_name: "Company",
    },
    3: {
      data: [
        { count: 828, label: "January" },
        { count: 3567, label: "February" },
        { count: 688, label: "January" },
        { count: 3453, label: "May" },
        { count: 2407, label: "February" },
        { count: 2415, label: "March" },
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
): Promise<CountDataResponse> {
  if (!offset) {
    return FAKE_DATA[scale][3];
  }
  return (FAKE_DATA[scale] as Record<number, CountDataResponse>)[offset];
}
