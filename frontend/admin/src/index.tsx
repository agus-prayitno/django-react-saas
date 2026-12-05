// tslint:disable-next-line: no-submodule-imports
import "@fortawesome/fontawesome-free/css/all.css";
import "whatwg-fetch";
import "url-search-params-polyfill";
import "babel-polyfill";
import "formdata-polyfill";
import smoothscroll from "smoothscroll-polyfill";

import * as Sentry from "@sentry/browser";
import { createRoot } from "react-dom/client";
import App from "./components/App";
import * as serviceWorker from "./serviceWorker";

import { config } from "_common/config";
import { init } from "_common/utils/django_gettext";

// Setup gettext
init(window);

// Setup Sentry
if (config.SENTRY_DSN) {
  Sentry.init({ dsn: config.SENTRY_DSN, environment: config.NODE_ENV });
}

smoothscroll.polyfill();

createRoot(document.getElementById("root") as HTMLElement).render(<App />);

// If you want your app to work offline and load faster, you can change
// unregister() to register() below. Note this comes with some pitfalls.
// Learn more about service workers: http://bit.ly/CRA-PWA
serviceWorker.unregister();
