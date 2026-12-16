import React from "react";
import { Container } from "react-bootstrap";
import { OptionalOffsetType, Scale } from "_common/services/GraphService";
import { EmptyBlock } from "../Session/EmptyBlock";
import style from "./Dashboard.module.scss";
import { Toolbar } from "./Toolbar";
import { FetchDataFunction } from "./Types";

interface IPropsType<T> {
  canSwitchScale: boolean;
  className: string;
  descriptionText: string;
  titleText: string;

  fetchData: FetchDataFunction<T>;
  renderChart(data: T[]): JSX.Element;
  isEmpty(data: T[]): boolean;
}

interface IStateType<T> {
  data: T[];
  loading: boolean;
  next: OptionalOffsetType;
  prev: OptionalOffsetType;
  rangeName: string;
  scale: Scale;
  sourceName: string;
}

export class DataView<T> extends React.Component<IPropsType<T>, IStateType<T>> {
  constructor(props: IPropsType<T>) {
    super(props);

    this.state = {
      data: [],
      loading: false,
      next: null,
      prev: null,
      rangeName: "",
      scale: Scale.Monthly,
      sourceName: "",
    };
  }

  componentDidMount(): void {
    void this.updateData(this.state.scale, null);
  }

  render(): JSX.Element {
    const {
      canSwitchScale,
      className,
      descriptionText,
      isEmpty,
      renderChart,
      titleText,
    } = this.props;
    const { data, loading, rangeName, sourceName, scale, next, prev } =
      this.state;

    if (!loading && isEmpty(data) && !next && !prev) {
      return (
        <EmptyBlock
          icon="fa-chart-bar"
          text={window.gettext("No report data available")}
        />
      );
    }

    if (data === undefined) {
      return (
        <EmptyBlock
          icon="fa-chart-bar"
          text={window.gettext("No report data available")}
        />
      );
    }

    return (
      <Container fluid={true} className={`${style["data-view"]} ${className}`}>
        <div className="d-flex">
          <Toolbar
            title={titleText}
            description={descriptionText}
            rangeName={rangeName}
            sourceName={sourceName}
            canSwitchScale={canSwitchScale}
            scale={scale}
            onScaleChanged={(value) => void this.onChangeScale(value)}
            nextData={() => void this.goToNext()}
            prevData={() => void this.goToPrev()}
            hasNext={!!next}
            hasPrev={!!prev}
          />
        </div>

        <div className="d-flex">{renderChart(data)}</div>
      </Container>
    );
  }

  onChangeScale = async (value: Scale): Promise<void> => {
    await this.updateData(value, null);
  };

  goToNext = async (): Promise<void> => {
    await this.updateData(this.state.scale, this.state.next);
  };

  goToPrev = async (): Promise<void> => {
    await this.updateData(this.state.scale, this.state.prev);
  };

  async updateData(scale: Scale, offset: OptionalOffsetType): Promise<void> {
    const { fetchData } = this.props;
    this.setState({
      loading: true,
    });
    const rv = await fetchData(scale, offset);
    this.setState({
      data: rv.data,
      loading: false,
      next: rv.next,
      prev: rv.prev,
      rangeName: rv.range_name,
      scale,
      sourceName: rv.source_name,
    });
  }
}
