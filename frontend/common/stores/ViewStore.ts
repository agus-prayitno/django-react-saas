import { makeObservable, observable, action, computed } from "mobx";

export class ViewStore {
  @observable isDesktop: boolean = false;
  @observable showSidebar: boolean = false;

  constructor() {
    makeObservable(this);
    this.onResizeWindow();

    window.addEventListener("resize", this.onResizeWindow);
  }

  dispose() {
    window.removeEventListener("resize", this.onResizeWindow);
  }

  @action onResizeWindow = () => {
    this.isDesktop = window.matchMedia("(min-width: 992px)").matches;
  };

  @computed get desktop() {
    return this.isDesktop;
  }

  /**
   * Event handler for when menu is toggled
   */
  @action onToggleSidebar = () => {
    this.showSidebar = !this.showSidebar;
  };
}
