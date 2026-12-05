import { RatingData } from "_common/services/GraphService";

import { FetchDataFunction } from "./Types";
import { StackedBarChart } from "./StackedBarChart";
import { DataView } from "./DataView";

import style from "./Dashboard.module.scss";

interface IPropsType {
  fetchData: FetchDataFunction<RatingData>;
}

export function RatingView(props: IPropsType): JSX.Element {
  return (
    <DataView
      canSwitchScale={true}
      className={style["rating-view"]}
      titleText={window.gettext("Team session ratings")}
      descriptionText={window.gettext(
        "Distribution of ratings for team sessions",
      )}
      fetchData={props.fetchData}
      renderChart={renderChart}
      isEmpty={isEmpty}
    />
  );
}

function renderChart(data: RatingData[]) {
  return (
    <StackedBarChart
      barColorList={["#e2e2e2", "#abb1ff", "#575bc9", "#343788", "#14154b"]}
      data={data}
    />
  );
}

function isEmpty(data: RatingData[]): boolean {
  return data.every(
    (a) => a.ratings.length <= 0 || a.ratings.every((b) => b <= 0),
  );
}
