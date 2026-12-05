import { StatisticData } from "_common/services/GraphService";

import { FetchDataFunction } from "./Types";
import { BarLineChart } from "./BarLineChart";
import { DataView } from "./DataView";

import style from "./Dashboard.module.scss";

interface IPropsType {
  className?: string;
  chartTextColor?: string;
  chartTextReverseColor?: string;
  chartBackgroundColor?: string;
  chartLineColor?: string;
  fetchData: FetchDataFunction<StatisticData>;
}

export function StatisticView(props: IPropsType): JSX.Element {
  const classes = [style["statistic-view"]];
  if (props.className) {
    classes.push(props.className);
  }
  return (
    <DataView
      canSwitchScale={true}
      className={classes.join(" ")}
      titleText={window.gettext("Team session statistics")}
      descriptionText={window.gettext("Number of sessions and average rating")}
      fetchData={props.fetchData}
      renderChart={(data) =>
        renderChart(
          props.chartTextColor,
          props.chartTextReverseColor,
          props.chartBackgroundColor,
          props.chartLineColor,
          data,
        )
      }
      isEmpty={isEmpty}
    />
  );
}

function renderChart(
  textColor: string | undefined,
  textReverseColor: string | undefined,
  backgroundColor: string | undefined,
  lineColor: string | undefined,
  data: StatisticData[],
): JSX.Element {
  if (!textColor) {
    textColor = "white";
  }
  if (!textReverseColor) {
    textReverseColor = "black";
  }
  if (!backgroundColor) {
    backgroundColor = "#bbdfff";
  }
  if (!lineColor) {
    lineColor = textColor;
  }
  return (
    <BarLineChart
      reverseColor={textReverseColor}
      axesColor={textColor}
      barColor={backgroundColor}
      legendColor={textColor}
      lineColor={lineColor}
      tickColor={textColor}
      data={data}
    />
  );
}

function isEmpty(data: StatisticData[]): boolean {
  if (data === undefined) {
    return true;
  }
  return data.every((value) => value.count <= 0 && value.rating <= 0);
}
