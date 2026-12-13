import * as fs from "fs";
import * as path from "path";
import { render, screen } from "@testing-library/react";
import { Alert } from "react-bootstrap";

// react-bootstrap 1.x <Alert> turns itself on through defaultProps, which
// React 19 ignores. Without an explicit `show`, it renders nothing, so error
// banners silently disappear.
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

const alertTags = (text: string): string[] =>
  text.match(/<Alert(\s[^>]*)?>/g) ?? [];

describe("<Alert> usage", () => {
  const files = appDirs.flatMap((dir) => sourceFiles(path.join(root, dir)));

  it("finds the app sources", () => {
    expect(files.length).toBeGreaterThan(10);
    expect(
      files.filter((f) => alertTags(fs.readFileSync(f, "utf8")).length > 0)
        .length,
    ).toBeGreaterThan(0);
  });

  it.each(files.map((f) => [path.relative(root, f), f]))(
    "%s passes show to every <Alert>",
    (_name, file) => {
      const tags = alertTags(fs.readFileSync(file, "utf8"));
      const missing = tags.filter((tag) => !/\sshow(\s|=|>|\/)/.test(tag));
      expect(missing).toEqual([]);
    },
  );

  it("renders the message when show is passed", () => {
    render(
      <Alert show variant="danger">
        Something went wrong
      </Alert>,
    );
    expect(screen.getByRole("alert").textContent).toBe("Something went wrong");
  });
});
