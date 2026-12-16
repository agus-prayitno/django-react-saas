import fetch, { GlobalWithFetchMock, FetchMock } from "jest-fetch-mock";

const customGlobal: GlobalWithFetchMock =
  global as unknown as GlobalWithFetchMock;
const reactActGlobal = global as typeof global & {
  IS_REACT_ACT_ENVIRONMENT: boolean;
};
reactActGlobal.IS_REACT_ACT_ENVIRONMENT = true;
customGlobal.fetch = fetch as FetchMock;
customGlobal.fetchMock = customGlobal.fetch;

window.gettext = (str: string) => {
  const mystr = str;
  return mystr;
};

window.gettext_noop = (str: string) => {
  const mystr = str;
  return mystr;
};

window.interpolate = (str: string, ...args: any) => str;

window.matchMedia =
  window.matchMedia ||
  (() => {
    return {
      matches: false,
    };
  });

// jsdom does not implement element scrolling
if (!Element.prototype.scrollTo) {
  Element.prototype.scrollTo = (() => undefined) as any;
}

// jsdom does not implement these and logs a "Not implemented" error when
// code calls them, for example draft-js focus() scrolling or chart.js canvases
window.scrollTo = (() => undefined) as typeof window.scrollTo;
HTMLCanvasElement.prototype.getContext = (() =>
  null) as typeof HTMLCanvasElement.prototype.getContext;
