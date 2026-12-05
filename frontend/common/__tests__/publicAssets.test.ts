import * as fs from "fs";
import * as path from "path";

const publicDir = path.resolve(__dirname, "../public");
const designDir = path.resolve(__dirname, "../../design");
const NAVY = "#1a1d6a";

const visibleFiles = (dir: string): string[] =>
  fs.readdirSync(dir).filter((name) => !name.startsWith("."));
const readSvg = (dir: string, name: string): string =>
  fs.readFileSync(path.join(dir, name), "utf8");

describe("shared images", () => {
  it("holds exactly the four expected files", () => {
    expect(visibleFiles(publicDir).sort()).toEqual(
      [
        "loading_spinner.svg",
        "team_sessions_logo.svg",
        "team_sessions_logo_icon.svg",
        "xbutton_03.png",
      ].sort(),
    );
  });

  const svgs: Array<[string, string, string]> = [
    [publicDir, "team_sessions_logo_icon.svg", "0 0 64 64"],
    [publicDir, "team_sessions_logo.svg", "0 0 280 64"],
    [publicDir, "loading_spinner.svg", "0 0 60 60"],
    [designDir, "xbutton_03.svg", "0 0 40 40"],
  ];

  it.each(svgs)(
    "%s/%s has the right viewBox and navy color",
    (dir, name, viewBox) => {
      const text = readSvg(dir, name);
      expect(text).toContain('xmlns="http://www.w3.org/2000/svg"');
      expect(text).toContain(`viewBox="${viewBox}"`);
      expect(text).toContain(NAVY);
    },
  );

  it("draws the spinner with 12 animated spokes", () => {
    const text = readSvg(publicDir, "loading_spinner.svg");
    expect(text.match(/<animate /g)).toHaveLength(12);
    expect(text).not.toMatch(/<style|\sid=/);
  });

  it("exports the close button PNG at 40x40", () => {
    const png = fs.readFileSync(path.join(publicDir, "xbutton_03.png"));
    expect(png.readUInt32BE(16)).toBe(40);
    expect(png.readUInt32BE(20)).toBe(40);
  });
});
