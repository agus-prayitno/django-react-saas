import * as fs from "fs";
import * as path from "path";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DesktopNavigationBar } from "../../client/src/components/Screen/DesktopNavigationBar";

// react-bootstrap 1.x <Dropdown.Item> and <Nav.Link> get their element type
// (`as`) from defaultProps, which React 19 ignores. Without an explicit `as`,
// the component throws "Element type is invalid" when it renders or opens.
const root = path.resolve(__dirname, "../..");
const appDirs = ["admin/src", "client/src", "common"];

const sourceFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "__tests__" || entry.name === "node_modules"
        ? []
        : sourceFiles(full);
    }
    return full.endsWith(".tsx") ? [full] : [];
  });

// Ignore anything inside comments so commented out menu items do not count.
const withoutComments = (text: string) =>
  text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const itemTags = (text: string): string[] =>
  withoutComments(text).match(
    /<(?:(?:Nav)?Dropdown\.Item|Nav\.Link)(?:\s[^>]*)?>/g,
  ) ?? [];

describe("Dropdown.Item and Nav.Link usage", () => {
  const files = appDirs.flatMap((dir) => sourceFiles(path.join(root, dir)));

  it("finds menu items to check", () => {
    const total = files.reduce(
      (n, f) => n + itemTags(fs.readFileSync(f, "utf8")).length,
      0,
    );
    expect(total).toBeGreaterThan(10);
  });

  it.each(files.map((f) => [path.relative(root, f), f]))(
    "%s passes `as` to every Dropdown.Item and Nav.Link",
    (_name, file) => {
      const missing = itemTags(fs.readFileSync(file, "utf8")).filter(
        (tag) => !/\sas=/.test(tag),
      );
      expect(missing).toEqual([]);
    },
  );
});

describe("navigation menu", () => {
  it("opens and runs the chosen action", () => {
    const handlers = {
      logout: jest.fn(),
      editProfile: jest.fn(),
      resetPassword: jest.fn(),
      faq: jest.fn(),
    };
    render(
      <MemoryRouter initialEntries={["/home"]}>
        <DesktopNavigationBar currentLocation="/home" {...handlers} />
      </MemoryRouter>,
    );
    fireEvent.click(document.querySelector("#nav-set-btn")!);
    fireEvent.click(screen.getByText("PROFILE_EDIT"));
    fireEvent.click(document.querySelector("#nav-set-btn")!);
    fireEvent.click(screen.getByText("RESET_YOUR_PASSWORD"));
    fireEvent.click(document.querySelector("#nav-set-btn")!);
    fireEvent.click(screen.getByText("FAQ"));
    fireEvent.click(document.querySelector("#nav-set-btn")!);
    fireEvent.click(screen.getByText("LOGOUT"));
    expect(handlers.editProfile).toHaveBeenCalledTimes(1);
    expect(handlers.resetPassword).toHaveBeenCalledTimes(1);
    expect(handlers.faq).toHaveBeenCalledTimes(1);
    expect(handlers.logout).toHaveBeenCalledTimes(1);
  });
});
