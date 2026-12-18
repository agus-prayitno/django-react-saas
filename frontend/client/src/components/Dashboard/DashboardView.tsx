import type { RouteComponentProps } from "react-router-dom";
import React from "react";
import {
  makeObservable,
  reaction,
  IReactionDisposer,
  observable,
  action,
  runInAction,
} from "mobx";
import { inject, observer } from "mobx-react";

import { IUserService, SearchResult } from "_common/services/UserService";
import {
  IGraphService,
  Scale,
  OptionalOffsetType,
  StatisticDataResponse,
  StatisticData,
  RatingDataResponse,
  RatingData,
  CountDataResponse,
  CountData,
} from "_common/services/GraphService";

import { UserDashboardView } from "./UserDashboardView";
import { StatisticView } from "./StatisticView";
import { RatingView } from "./RatingView";
import { CountView } from "./CountView";
import { InputView } from "../Search/InputView";
import { FilterModal } from "../Search/FilterModal";
import { SearchCard } from "./SearchCard";
import { FetchDataFunction } from "./Types";

import style from "./Dashboard.module.scss";
import searchStyle from "../People/Search.module.scss";
import { hasMorePages } from "_common/utils/SearchUtils";
import { InfiniteScroll } from "_common/components/InfiniteScroll";
import { ViewStore } from "_common/stores/ViewStore";
import { TitleWithBorder } from "../Title/TitleWithBorder";
import { NavigationBar } from "../Screen/NavigationBar";

const SEARCH_TIMEOUT_MS: number = 500;

export const DashboardViewNavbar = (props: RouteComponentProps) => (
  <NavigationBar
    {...props}
    mobileBack={true}
    desktopBack={false}
    title={window.gettext("Dashboard")}
  />
);

interface IPropsType {
  viewStore: ViewStore;
  user?: IUserService;
  graph?: IGraphService;
}

@inject("user", "graph", "viewStore")
@observer
export class DashboardView extends React.Component<IPropsType> {
  // Every decorated field needs an initializer, or mobx does not make it
  // observable (the field does not exist yet when makeObservable runs).
  @observable searchText: string = "";
  @observable currentFilter: string = "";
  @observable currentUserId: string = "";
  @observable searchResult: SearchResult | null = null;
  @observable showFilter: boolean = false;
  @observable showUser: boolean = false;
  @observable currentPage = 1;
  @observable perPage = 10;

  searchReaction: IReactionDisposer;

  constructor(props: IPropsType) {
    super(props);
    makeObservable(this);

    this.searchReaction = reaction(
      () => this.searchText,
      (text) => {
        this.currentPage = 1;
        void this.searchWithText(text);
      },
      { delay: SEARCH_TIMEOUT_MS },
    );
  }

  componentWillUnmount() {
    this.searchReaction();
  }

  render(): JSX.Element {
    return (
      <div className={`${style.dashboardView} ${searchStyle.searchBody}`}>
        {this.renderInput()}
        {this.renderBody()}
        <FilterModal
          show={this.showFilter}
          onClose={this.onCloseFilter}
          items={this.searchResult ? this.searchResult.departments : null}
          current={this.currentFilter}
          onChange={this.onFilterChange}
        />
        <UserDashboardView
          show={this.showUser}
          onClose={this.closeProfile}
          // tslint:disable-next-line: jsx-no-lambda
          fetchData={(
            scale: Scale,
            offset: OptionalOffsetType,
          ): Promise<StatisticDataResponse> =>
            this.fetchUserStats(this.currentUserId, scale, offset)
          }
        />
      </div>
    );
  }

  renderInput(): JSX.Element {
    const showClearTextButton = this.searchText !== "";
    const showFilterButton =
      this.searchResult !== null && this.searchResult.departments.length > 1;
    if (this.props.viewStore.desktop) {
      return (
        <DesktopSearchInputView
          onChangeText={this.onChangeText}
          searchText={this.searchText}
          onClearSearch={this.onClearSearch}
          showClearTextButton={showClearTextButton}
          showFilterButton={showFilterButton}
          onOpenFilter={this.onOpenFilter}
        />
      );
    }
    return (
      <MobileSearchInputView
        onChangeText={this.onChangeText}
        searchText={this.searchText}
        onClearSearch={this.onClearSearch}
        showClearTextButton={showClearTextButton}
        showFilterButton={showFilterButton}
        onOpenFilter={this.onOpenFilter}
      />
    );
  }

  renderBody(): JSX.Element | null {
    if (this.searchText) {
      return this.renderSearch();
    } else {
      return this.renderData();
    }
  }

  renderSearch(): JSX.Element | null {
    if (!this.searchResult || this.searchResult.result_count <= 0) {
      return null;
    }
    return (
      <>
        <div className="d-flex">
          <p>
            {window.interpolate(
              window.gettext("%(count)s people found"),
              {
                count: this.searchResult.result_count,
              },
              true,
            )}
          </p>
        </div>

        <InfiniteScroll
          className={searchStyle.searchResults}
          isLoading={false}
          threshold={200}
          onLoadMore={this.fetchMore}
          style={{ marginBottom: "200px", justifyContent: "space-between" }}
          hasMore={hasMorePages(
            this.searchResult.result_count,
            this.currentPage,
            this.perPage,
          )}
        >
          {this.searchResult.results.map((profile) => (
            <SearchCard
              key={profile.id}
              profile={profile}
              // tslint:disable-next-line: jsx-no-lambda
              openDashboard={() => this.openProfile(profile.uuid)}
            />
          ))}
        </InfiniteScroll>
      </>
    );
  }

  renderData(): JSX.Element {
    if (!this.props.viewStore.desktop) {
      return (
        <MobileDataView
          fetchStats={this.fetchStats}
          fetchRatings={this.fetchRatings}
          fetchCounts={this.fetchCounts}
        />
      );
    }
    return (
      <DesktopDataView
        fetchStats={this.fetchStats}
        fetchRatings={this.fetchRatings}
        fetchCounts={this.fetchCounts}
      />
    );
  }

  @action
  onChangeText = (event: React.FormEvent<HTMLInputElement>): void => {
    this.searchText = event.currentTarget.value;
    if (!this.searchText) {
      this.searchResult = null;
    }
  };

  @action
  onClearSearch = (event: React.MouseEvent<HTMLButtonElement>): void => {
    this.searchText = "";
    this.searchResult = null;
  };

  @action
  searchWithText = async (text: string, page: number = 1): Promise<void> => {
    if (!text) {
      return;
    }

    const userService = this.props.user!;
    const department = this.currentFilter ? this.currentFilter : undefined;
    const rv = await userService.search(text, department, page);
    runInAction(() => {
      if (page > 1) {
        this.searchResult = {
          departments: this.searchResult!.departments,
          result_count: this.searchResult!.result_count,
          results: this.searchResult!.results.concat(rv.results),
        };
      } else {
        this.perPage =
          rv.result_count >= rv.results.length
            ? rv.results.length
            : rv.result_count;
        this.searchResult = rv;
      }
    });
  };

  @action
  fetchMore = () => {
    this.currentPage += 1;
    void this.searchWithText(this.searchText, this.currentPage);
  };

  @action
  openProfile = (userId: string): void => {
    this.currentUserId = userId;
    this.showUser = true;
  };

  @action
  closeProfile = (): void => {
    this.currentUserId = "";
    this.showUser = false;
  };

  @action
  onOpenFilter = (event: React.MouseEvent<HTMLButtonElement>): void => {
    this.showFilter = true;
  };

  @action
  onCloseFilter = (): void => {
    this.showFilter = false;
  };

  @action
  onFilterChange = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();

    const el: HTMLFormElement = event.currentTarget;
    const rv: HTMLInputElement | null = el.querySelector(":checked");
    if (!rv) {
      return;
    }

    this.currentFilter = rv.value;
    void this.searchWithText(this.searchText);

    this.onCloseFilter();
  };

  fetchStats = async (
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<StatisticDataResponse> => {
    const graph = this.props.graph!;
    return graph.getStats(scale, offset);
  };

  fetchUserStats = async (
    userId: string,
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<StatisticDataResponse> => {
    const graph = this.props.graph!;
    return graph.getUserStats(userId, scale, offset);
  };

  fetchRatings = async (
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<RatingDataResponse> => {
    const graph = this.props.graph!;
    return graph.getRatings(scale, offset);
  };

  fetchCounts = async (
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<CountDataResponse> => {
    const graph = this.props.graph!;
    return graph.getCounts(scale, offset);
  };
}

interface ISearchInputPropsType {
  onChangeText: (event: any) => void;
  onClearSearch: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenFilter: (event: React.MouseEvent<HTMLButtonElement>) => void;
  searchText: string;
  showClearTextButton: boolean;
  showFilterButton: boolean;
}

function MobileSearchInputView(props: ISearchInputPropsType): JSX.Element {
  return (
    <>
      <div className="d-flex">
        <InputView
          onChangeText={props.onChangeText}
          onClearSearch={props.onClearSearch}
          onOpenFilter={props.onOpenFilter}
          searchText={props.searchText}
          showClearTextButton={props.showClearTextButton}
          showFilterButton={props.showFilterButton}
        />
      </div>
    </>
  );
}

function DesktopSearchInputView(props: ISearchInputPropsType): JSX.Element {
  return (
    <>
      <TitleWithBorder>{window.gettext("Search Employee")}</TitleWithBorder>
      <div className="d-flex">
        <InputView
          onChangeText={props.onChangeText}
          onClearSearch={props.onClearSearch}
          onOpenFilter={props.onOpenFilter}
          searchText={props.searchText}
          showClearTextButton={props.showClearTextButton}
          showFilterButton={props.showFilterButton}
        />
      </div>
    </>
  );
}

interface IDataViewProps {
  fetchStats: FetchDataFunction<StatisticData>;
  fetchRatings: FetchDataFunction<RatingData>;
  fetchCounts: FetchDataFunction<CountData>;
}

function MobileDataView(props: IDataViewProps): JSX.Element {
  return (
    <>
      <div className="d-flex">
        <StatisticView fetchData={props.fetchStats} />
      </div>
      <div className="d-flex">
        <RatingView fetchData={props.fetchRatings} />
      </div>
      <div className="d-flex">
        <CountView fetchData={props.fetchCounts} />
      </div>
    </>
  );
}

function DesktopDataView(props: IDataViewProps): JSX.Element {
  return (
    <>
      <TitleWithBorder>{window.gettext("Company Report")}</TitleWithBorder>
      <div className="d-flex flex-wrap justify-content-between">
        <div className={`d-flex ${style["data-view-wrapper"]}`}>
          <StatisticView fetchData={props.fetchStats} />
        </div>
        <div className={`d-flex ${style["data-view-wrapper"]}`}>
          <RatingView fetchData={props.fetchRatings} />
        </div>
        <div className={`d-flex ${style["data-view-wrapper"]}`}>
          <CountView fetchData={props.fetchCounts} />
        </div>
      </div>
    </>
  );
}
