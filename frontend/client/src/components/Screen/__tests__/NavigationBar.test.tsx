import { render, screen } from "@testing-library/react";

import { MobileNavigationBar } from "../MobileNavigationBar";

import { ViewStore } from "_common/stores/ViewStore";

const MockViewStore = jest.fn<ViewStore, any>();

describe("NavigationBar", () => {
  it("has hamburger menu by default", () => {
    const { container } = render(
      <MobileNavigationBar
        viewStore={new MockViewStore()}
        editProfile={nop}
        logout={nop}
        titleText="__TEST__"
        viewDashboard={nop}
      />,
    );

    expect(container.querySelector(".fa-bars")).toBeTruthy();
  });

  it("has back button if needed", () => {
    render(
      <MobileNavigationBar
        viewStore={new MockViewStore()}
        editProfile={nop}
        goBack={nop}
        logout={nop}
        titleText="__TEST__"
        viewDashboard={nop}
      />,
    );

    expect(screen.getByText(window.gettext("BACK"))).toBeTruthy();
  });
});

function nop() {
  return;
}
