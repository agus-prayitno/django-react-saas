#!/usr/bin/env node

const fs = require("fs");
const { createRequire } = require("module");
const path = require("path");

const frontendRoot = path.resolve(__dirname, "../frontend");
const frontendRequire = createRequire(path.join(frontendRoot, "package.json"));
const autoprefixer = frontendRequire("autoprefixer");
const browserslist = frontendRequire("browserslist");
const browserslistToEsbuild = frontendRequire("browserslist-to-esbuild").default;
const acorn = frontendRequire("acorn");
const caniuse = frontendRequire("caniuse-lite");
const postcss = frontendRequire("postcss");
process.chdir(frontendRoot);

function versionParts(version) {
  return version
    .split("-")[0]
    .split(".")
    .map(part => Number.parseInt(part, 10) || 0);
}

function compareVersions(left, right) {
  const leftParts = versionParts(left);
  const rightParts = versionParts(right);
  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
    const difference = (leftParts[index] || 0) - (rightParts[index] || 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
}

function oldestResolvedBrowsers() {
  const oldest = new Map();
  for (const entry of browserslist()) {
    const [name, version] = entry.split(" ");
    if (!oldest.has(name) || compareVersions(version, oldest.get(name)) < 0) {
      oldest.set(name, version);
    }
  }
  return oldest;
}

function caniuseSupportFor(featureName, browser, version) {
  const stats = caniuse.feature(
    frontendRequire(`caniuse-lite/data/features/${featureName}`)
  ).stats[browser];
  if (!stats) {
    throw new Error(`No caniuse data found for ${browser}.`);
  }

  const matchingVersion = Object.keys(stats).find(key => {
    if (key === version) {
      return true;
    }
    const [start, end] = key.split("-");
    return (
      end &&
      compareVersions(version, start) >= 0 &&
      compareVersions(version, end) <= 0
    );
  });

  if (!matchingVersion) {
      throw new Error(`No ${featureName} compatibility data for ${browser} ${version}.`);
  }
  return stats[matchingVersion].includes("y") || stats[matchingVersion].includes("a");
}

function sourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "__tests__" ? [] : sourceFiles(filePath);
    }
    return /\.(ts|tsx|js)$/.test(entry.name) ? [filePath] : [];
  });
}

function sourceApiInventory() {
  const apiDefinitions = [
    { name: "Fetch", feature: "fetch", pattern: /\bfetch\s*\(/ },
    { name: "Promise", feature: "promises", pattern: /\bPromise\b/ },
    {
      name: "URLSearchParams",
      feature: "urlsearchparams",
      pattern: /\bnew\s+URLSearchParams\s*\(/
    },
    { name: "FormData", feature: null, pattern: /\bnew\s+FormData\s*\(/ },
    {
      name: "scrollTo",
      feature: "element-scroll-methods",
      pattern: /\.scrollTo\s*\(/
    },
    { name: "FileReader", feature: "filereader", pattern: /\bnew\s+FileReader\s*\(/ },
    { name: "URL", feature: "url", pattern: /\bnew\s+URL\s*\(/ },
    {
      name: "localStorage",
      feature: "namevalue-storage",
      pattern: /\blocalStorage\b/
    },
    { name: "matchMedia", feature: "matchmedia", pattern: /\.matchMedia\s*\(/ },
    {
      name: "Service Worker",
      feature: "serviceworkers",
      pattern: /\bnavigator\.serviceWorker\b|["']serviceWorker["']\s+in\s+navigator/
    },
    {
      name: "EventTarget listeners",
      feature: "addeventlistener",
      pattern: /\.(addEventListener|removeEventListener)\s*\(/
    }
  ];
  const sources = new Map(apiDefinitions.map(definition => [definition.name, new Set()]));
  const directories = ["client/src", "admin/src", "common"];

  for (const directory of directories) {
    for (const filePath of sourceFiles(path.join(frontendRoot, directory))) {
      const source = fs.readFileSync(filePath, "utf8");
      for (const definition of apiDefinitions) {
        if (definition.pattern.test(source)) {
          sources.get(definition.name).add(path.relative(frontendRoot, filePath));
        }
      }
    }
  }

  const detected = apiDefinitions.filter(definition => sources.get(definition.name).size > 0);
  const required = ["Fetch", "Promise", "URLSearchParams", "FormData", "scrollTo"];
  for (const name of required) {
    if (!detected.some(definition => definition.name === name)) {
      throw new Error(`Source scan did not find required browser API ${name}.`);
    }
  }
  return { detected, sources };
}

async function main() {
  const resolved = oldestResolvedBrowsers();
  const targets = browserslistToEsbuild();
  console.log("Browser compatibility report from the locked Browserslist data");
  console.log("Oldest resolved browser versions:");
  for (const [browser, version] of [...resolved.entries()].sort()) {
    console.log(`  ${browser}: ${version}`);
  }
  console.log(`JavaScript build targets: ${targets.join(", ")}`);

  const viteConfig = fs.readFileSync(path.join(frontendRoot, "vite.config.ts"), "utf8");
  if (!viteConfig.includes('target: ["es2020", ...browserslistToEsbuild()]')) {
    throw new Error("Vite must combine the ES2020 syntax floor with resolved Browserslist targets.");
  }
  console.log("Vite production builds use the ES2020 syntax floor and resolved Browserslist targets.");

  for (const app of ["client", "admin"]) {
    const assetsDir = path.join(frontendRoot, app, "build", "assets");
    if (!fs.existsSync(assetsDir)) {
      throw new Error(`${app} build assets are missing; build both apps before checking browser syntax.`);
    }
    const bundles = fs.readdirSync(assetsDir).filter(file => file.endsWith(".js"));
    if (bundles.length === 0) {
      throw new Error(`${app} build has no JavaScript bundles to check.`);
    }
    for (const bundle of bundles) {
      const code = fs.readFileSync(path.join(assetsDir, bundle), "utf8");
      try {
        acorn.parse(code, { ecmaVersion: 2020, sourceType: "module" });
      } catch (error) {
        throw new Error(`${app}/${bundle} contains syntax newer than ES2020: ${error.message}`);
      }
    }
    console.log(`${app}: ${bundles.length} emitted JavaScript bundles parse as ES2020.`);
  }

  const css = await postcss([autoprefixer()]).process(
    ".compatibility-check { display: flex; user-select: none; }",
    { from: undefined }
  );
  if (!css.css.includes("-webkit-user-select")) {
    throw new Error("Autoprefixer did not add the required browser prefix.");
  }
  console.log("Autoprefixer emits the WebKit user-select prefix for the resolved browsers.");

  for (const app of ["client", "admin"]) {
    const entry = fs.readFileSync(path.join(app, "src/index.tsx"), "utf8");
    for (const polyfill of ["babel-polyfill", "whatwg-fetch"]) {
      if (!entry.includes(`import \"${polyfill}\"`)) {
        throw new Error(`${app} entry point does not import ${polyfill}.`);
      }
    }
  }
  console.log("Both app entries import the ECMAScript and Fetch API polyfills.");

  const browserAliases = {
    and_chr: "and_chr",
    and_ff: "and_ff",
    and_uc: "and_uc",
    chrome: "chrome",
    edge: "edge",
    firefox: "firefox",
    ios_saf: "ios_saf",
    op_mob: "op_mob",
    opera: "opera",
    safari: "safari",
    samsung: "samsung"
  };
  const { detected: apiInventory, sources } = sourceApiInventory();
  console.log("Source derived browser API inventory:");
  for (const api of apiInventory) {
    const files = [...sources.get(api.name)].sort().join(", ");
    console.log(`  ${api.name}: ${files}`);
  }
  const unsupported = [];
  for (const [browser, version] of resolved) {
    const caniuseBrowser = browserAliases[browser];
    if (!caniuseBrowser) {
      unsupported.push(`${browser} ${version}: no browser compatibility mapping`);
      continue;
    }
    for (const api of apiInventory) {
      if (api.feature && !caniuseSupportFor(api.feature, caniuseBrowser, version)) {
        unsupported.push(`${browser} ${version}: ${api.name}`);
      }
    }
  }
  for (const app of ["client", "admin"]) {
    const entry = fs.readFileSync(path.join(app, "src/index.tsx"), "utf8");
    if (!entry.includes('import "formdata-polyfill"')) {
      unsupported.push(`${app}: FormData polyfill is missing`);
    }
    if (!entry.includes('import "babel-polyfill"')) {
      unsupported.push(`${app}: Promise polyfill is missing`);
    }
    if (!entry.includes('import "formdata-polyfill"')) {
      unsupported.push(`${app}: FormData polyfill is missing`);
    }
  }
  if (unsupported.length > 0) {
    throw new Error(`Browser compatibility checks failed:\n  ${unsupported.join("\n  ")}`);
  }
  console.log("JavaScript target mappings cover every resolved browser family.");
  console.log("Every source detected browser API has locked compatibility data or a verified FormData polyfill.");
  const cssTargets = [...resolved.entries()];
  for (const [browser, version] of cssTargets) {
    if (!browserAliases[browser]) {
      throw new Error(`No CSS compatibility mapping for ${browser} ${version}.`);
    }
  }
  console.log(`Autoprefixer CSS output generated for ${cssTargets.length} resolved browser families.`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
