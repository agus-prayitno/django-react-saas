import { CountData } from "_common/services/GraphService";

import { FetchDataFunction } from "./Types";
import { BarChart } from "./BarChart";
import { DataView } from "./DataView";

import style from "./Dashboard.module.scss";

interface IPropsType {
  fetchData: FetchDataFunction<CountData>;
}

export function CountView(props: IPropsType): JSX.Element {
  return (
    <DataView
      canSwitchScale={false}
      className={style["count-view"]}
      titleText={window.gettext("Team session attendance")}
      descriptionText={window.gettext(
        "Employees grouped by the number of sessions attended",
      )}
      fetchData={props.fetchData}
      renderChart={renderChart}
      isEmpty={isEmpty}
    />
  );
}

function renderChart(data: CountData[]): JSX.Element {
  return (
    <BarChart
      barColor="#e2e3ff"
      axesColor="#e2e3ff"
      tickColor="#e2e3ff"
      legendColor="#e2e3ff"
      data={data}
    />
  );
}

function isEmpty(data: CountData[]): boolean {
  return data.every((value) => value.count <= 0);
}
