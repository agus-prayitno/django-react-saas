import fetch, { GlobalWithFetchMock, FetchMock } from "jest-fetch-mock";

const customGlobal: GlobalWithFetchMock =
  global as unknown as GlobalWithFetchMock;
const reactActGlobal = global as typeof global & {
  IS_REACT_ACT_ENVIRONMENT: boolean;
};
reactActGlobal.IS_REACT_ACT_ENVIRONMENT = true;
customGlobal.fetch = fetch as FetchMock;
customGlobal.fetchMock = customGlobal.fetch;

window.gettext = (str) => {
  const mystr = str;
  return mystr;
};

window.gettext_noop = (str) => {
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
