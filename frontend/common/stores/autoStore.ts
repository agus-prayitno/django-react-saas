import { autorun, toJS, set } from "mobx";

/**
 * Auto store observables on an object
 * @param self Replaces values with observables on this object
 * @param key Unique identifier
 * @param load Callback function that retreives some JS object
 * @param save Callback function to be run when an observable changes, ie. store the value somewhere with `key`
 */
export const autoStore = (self: any, key: any, load: any, save: any) => {
  let firstRun = true;

  autorun(() => {
    // When observables are accessed on _this, this whole function will be run.
    // Make the observable a normal JS object.
    const data = toJS(self);

    // Function is automatically run after this, check if it is the first time
    // ie. loading the value from existing store
    if (firstRun) {
      // Callback to load some value from somewhere.
      const existingStore = load(key);
      if (existingStore) {
        // Set the value on it's parent
        set(self, existingStore);
      }
      firstRun = false;
    } else {
      // Store the value somewhere with a key
      save(key, data);
    }
  });
};

/**
 * Loads an item from the localStorage
 */
export function loadLocalStorage(key: string): any {
  const data = JSON.parse(localStorage.getItem(key) as string);
  return data;
}

/**
 * Saves an item to localStorage
 * @param key Key for the value to store
 * @param data Data that will be converted to a string and stored
 */
export function saveLocalStorage(key: string, value: any): void {
  localStorage.setItem(key, JSON.stringify(value));
}
