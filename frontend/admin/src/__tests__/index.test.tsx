export {};

const mockApp = () => null;
const mockRender = jest.fn();
const mockCreateRoot = jest.fn((_el: Element) => ({ render: mockRender }));
const mockSentryInit = jest.fn();
const mockGettextInit = jest.fn();
const mockSmoothscrollPolyfill = jest.fn();
const mockUnregister = jest.fn();
const mockConfig = { ADMIN_ROOT: "", NODE_ENV: "test", SENTRY_DSN: "" };

jest.mock("react-dom/client", () => ({
  createRoot: (el: Element) => mockCreateRoot(el),
}));
jest.mock("@sentry/browser", () => ({
  init: (opts: unknown) => mockSentryInit(opts),
}));
jest.mock("smoothscroll-polyfill", () => ({
  __esModule: true,
  default: { polyfill: () => mockSmoothscrollPolyfill() },
}));
jest.mock("_common/config", () => ({ config: mockConfig }));
jest.mock("_common/utils/django_gettext", () => ({
  init: (win: Window) => mockGettextInit(win),
}));
jest.mock("../components/App", () => ({
  __esModule: true,
  default: mockApp,
}));
jest.mock("../serviceWorker", () => ({
  unregister: () => mockUnregister(),
}));
jest.mock("babel-polyfill", () => ({}));
jest.mock("whatwg-fetch", () => ({}));
jest.mock("url-search-params-polyfill", () => ({}));
jest.mock("formdata-polyfill", () => ({}));

const loadEntry = () => {
  jest.isolateModules(() => {
    // The entry point runs on import, so each test needs a fresh load.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("../index");
  });
};

describe("admin entry point", () => {
  let root: HTMLDivElement;

  beforeEach(() => {
    jest.clearAllMocks();
    mockConfig.SENTRY_DSN = "";
    root = document.createElement("div");
    root.id = "root";
    document.body.appendChild(root);
  });

  afterEach(() => {
    root.remove();
  });

  it("mounts the App into the #root element", () => {
    loadEntry();

    expect(mockCreateRoot).toHaveBeenCalledTimes(1);
    expect(mockCreateRoot).toHaveBeenCalledWith(root);
    expect(mockRender).toHaveBeenCalledTimes(1);
    expect(mockRender.mock.calls[0][0].type).toBe(mockApp);
  });

  it("sets up gettext on the window", () => {
    loadEntry();

    expect(mockGettextInit).toHaveBeenCalledWith(window);
  });

  it("installs the smooth scroll polyfill", () => {
    loadEntry();

    expect(mockSmoothscrollPolyfill).toHaveBeenCalledTimes(1);
  });

  it("unregisters the service worker so no stale cache is served", () => {
    loadEntry();

    expect(mockUnregister).toHaveBeenCalledTimes(1);
  });

  it("does not start Sentry when no DSN is configured", () => {
    loadEntry();

    expect(mockSentryInit).not.toHaveBeenCalled();
  });

  it("starts Sentry with the configured DSN and the environment", () => {
    mockConfig.SENTRY_DSN = "https://key@example.ingest.sentry.io/1";

    loadEntry();

    expect(mockSentryInit).toHaveBeenCalledTimes(1);
    expect(mockSentryInit).toHaveBeenCalledWith({
      dsn: "https://key@example.ingest.sentry.io/1",
      environment: "test",
    });
  });
});
