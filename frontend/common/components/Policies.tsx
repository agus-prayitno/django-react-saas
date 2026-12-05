import { config } from "_common/config";
import style from "./Policies.module.scss";

const root = config.ADMIN_ROOT;

export const Policies = () => (
  <div className={style.policies}>
    <a href={`${root}/licenses.html`} target="_blank">
      {window.gettext("Licenses")}
    </a>
  </div>
);
