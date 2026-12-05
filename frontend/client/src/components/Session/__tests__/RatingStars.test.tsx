import { fireEvent, render, screen } from "@testing-library/react";
import { RatingStars } from "../RatingStars";

describe("RatingStars", () => {
  it("renders five stars and reports the selected rating by default", () => {
    const onChangeRating = jest.fn();

    render(<RatingStars rating={0} onChangeRating={onChangeRating} />);

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(5);

    fireEvent.click(buttons[4]);
    expect(onChangeRating).toHaveBeenCalledWith(5);
  });
});
