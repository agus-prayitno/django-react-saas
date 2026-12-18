import {
  makeObservable,
  action,
  observable,
  reaction,
  runInAction,
} from "mobx";
import { inject, observer } from "mobx-react";
import { Component } from "react";
import {
  IUserService,
  RelationshipData,
  RelationshipStatus,
  SearchResult,
  UserProfile,
} from "_common/services/UserService";
import { FilterModal } from "../Search/FilterModal";
import { InputView } from "../Search/InputView";
import style from "./Search.module.scss";
import { SearchCard } from "./SearchCard";
import { hasMorePages } from "_common/utils/SearchUtils";
import { InfiniteScroll } from "_common/components/InfiniteScroll";
import { Modal, Button } from "react-bootstrap";
import { UserStore } from "_common/stores/UserStore";
import { ViewStore } from "_common/stores/ViewStore";
import { TitleWithBorder } from "../Title/TitleWithBorder";
import { UserProfileDetail } from "../Profile/UserProfileDetail";

type SearchProperty = {
  user?: IUserService;
  addingManager?: boolean;
  relations?: RelationshipData;
  userStore?: UserStore;
  viewStore?: ViewStore;
};

@inject("user", "userStore", "viewStore")
@observer
export class Search extends Component<SearchProperty, any> {
  @observable searchResult: SearchResult | null = null;
  @observable searchText = "";
  @observable showFilter: boolean = false;
  @observable currentDepartment: string = "";
  @observable currentPage = 1;
  @observable perPage = 10;
  @observable inviteId: number | null = null;
  @observable cancelId: number | null = null;
  @observable userProfile: UserProfile | null = null;

  userService: IUserService;

  searchReaction: any;
  asManager: boolean = false;

  constructor(props: SearchProperty) {
    super(props);
    makeObservable(this);

    this.userService = this.props.user!;

    this.searchReaction = reaction(
      () => this.searchText,
      (text) => {
        this.currentPage = 1;
        void this.searchWithText(text);
      },
      { delay: 500 },
    );

    this.asManager = this.props.addingManager
      ? this.props.addingManager
      : false;
  }

  componentWillUnmount(): void {
    this.searchReaction();
  }

  /**
   * Execute the search and update results
   */
  @action
  async searchWithText(text: string, page: number = 1) {
    // Reset search results if empty string
    if (text === "") {
      this.searchResult = null;
      return;
    }

    const response = await this.userService.search(
      text,
      this.currentDepartment === "" ? undefined : this.currentDepartment,
      page,
    );

    // Update statuses for users we have relations with
    if (this.props.relations) {
      const relations = this.props.relations;

      response.results = response.results
        // Update status on the subordinates that are already in relations
        .map((p1) => {
          return this.updateStatusForProfile(p1, relations.subordinate);
        })
        // Update status on the managers that are already in relations
        .map((p1) => {
          return this.updateStatusForProfile(p1, relations.manager);
        });
    }

    // Everything after the await runs outside the action, so wrap it.
    runInAction(() => {
      if (page > 1) {
        this.searchResult = {
          departments: this.searchResult!.departments,
          result_count: this.searchResult!.result_count,
          results: this.searchResult!.results.concat(response.results),
        };
      } else {
        this.perPage =
          response.result_count >= response.results.length
            ? response.results.length
            : response.result_count;
        this.searchResult = response;
      }
    });
  }

  @action
  fetchMore = () => {
    this.currentPage += 1;
    void this.searchWithText(this.searchText, this.currentPage);
  };

  /**
   * Helper function to set profile status from one profile
   * to the same profile in a list of profiles
   */
  updateStatusForProfile(p1: UserProfile, profiles: UserProfile[]) {
    const intersect = profiles.find((p2) => p1.uuid === p2.uuid);
    if (intersect) {
      p1.status = intersect.status;
      p1.requester_id = intersect.requester_id;
    }
    return p1;
  }

  /**
   * Event handler for when text in the serach bar is updated
   */
  @action
  onChangeText = (e: React.ChangeEvent<HTMLInputElement>) => {
    this.searchText = e.target.value;
    this.currentDepartment = "";
  };

  /**
   * Resets the search and search results
   */
  @action
  onClearSearch = () => {
    this.searchText = "";
    this.searchResult = null;
  };

  /**
   * Updates the filtering settings
   */
  @action
  onChangeFilter = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    this.currentDepartment = (
      e.target as HTMLFormElement
    ).querySelector<HTMLInputElement>(":checked")!.value;
    void this.searchWithText(this.searchText);

    this.onCloseFilter();
  };

  /**
   * Closes the filter dialog
   */
  @action
  onCloseFilter = () => {
    this.showFilter = false;
  };

  /**
   * Opens the filter dialog
   */
  @action
  onOpenFilter = () => {
    this.showFilter = true;
  };

  @action
  onConfirmInvite = (profileId: number, event: unknown) => {
    this.inviteId = profileId;
  };

  @action
  onCloseConfirmation = () => {
    this.inviteId = null;
  };

  @action
  onConfirmCancel = (profileId: number, event: unknown) => {
    this.cancelId = profileId;
  };

  @action
  onCloseCancelConfirmation = () => {
    this.cancelId = null;
  };

  @action
  onCancelInvite = () => {
    if (this.searchResult !== null && this.searchResult.results !== undefined) {
      const p = this.searchResult.results.find(
        (profile) => profile.id === this.cancelId,
      );

      p!.status = RelationshipStatus.REJECTED;
      p!.requester_id = this.props.relations!.profile.id;
    }

    // XXX: MobX4. Need to update the whole array, but only in tests probably.
    this.searchResult!.results = this.searchResult!.results.slice();
    void this.props.userStore!.rejectInvite(this.cancelId!);
    this.cancelId = null;
  };

  /**
   * Event handler when user clicks invite
   */
  @action.bound onInvite = async (event: unknown) => {
    const profileId = this.inviteId!;
    const data = this.asManager
      ? { manager: profileId }
      : { subordinate: profileId };

    // Update the current status of the card, and prevent clicking it again
    if (this.searchResult !== null && this.searchResult.results !== undefined) {
      const p = this.searchResult.results.find(
        (profile) => profile.id === profileId,
      );

      p!.status = RelationshipStatus.SENT;
      p!.requester_id = this.props.relations!.profile.id;
    }

    // XXX: MobX4. Need to update the whole array, but only in tests probably.
    this.searchResult!.results = this.searchResult!.results.slice();

    await this.props.userStore!.sendInvite(data);

    runInAction(() => {
      this.inviteId = null;
    });
  };

  @action
  onProfileClick = (profile: UserProfile) => {
    this.userProfile = profile;
  };

  @action
  onCloseUserProfile = () => {
    this.userProfile = null;
  };

  render() {
    const showClearTextButton = this.searchText !== "";
    const showFilterButton =
      this.searchResult !== null && this.searchResult.departments.length > 1;

    return (
      <div className={style.searchBody}>
        {this.props.viewStore!.desktop && (
          <TitleWithBorder>
            {this.props.addingManager
              ? window.gettext("SEARCH_MANAGER_TITLE")
              : window.gettext("SEARCH_SUBORDINATE_TITLE")}
          </TitleWithBorder>
        )}
        <div className="d-flex">
          <InputView
            onChangeText={this.onChangeText}
            searchText={this.searchText}
            onClearSearch={this.onClearSearch}
            showClearTextButton={showClearTextButton}
            showFilterButton={showFilterButton}
            onOpenFilter={this.onOpenFilter}
          />
        </div>
        <div>
          {/* If there are results display a list of all the profiles found */}
          {this.searchResult && this.searchResult.result_count > 0 && (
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
                className={style.searchResults}
                isLoading={false}
                onLoadMore={this.fetchMore}
                style={{ marginBottom: "200px" }}
                hasMore={hasMorePages(
                  this.searchResult.result_count,
                  this.currentPage,
                  this.perPage,
                )}
              >
                {this.searchResult.results.map((s) => (
                  <SearchCard
                    key={s.uuid}
                    profile={s}
                    disabled={
                      s.status === RelationshipStatus.APPROVED ||
                      (s.status === RelationshipStatus.SENT &&
                        s.requester_id !== this.props.relations!.profile.id)
                    }
                    cancelable={
                      s.status === RelationshipStatus.SENT &&
                      s.requester_id === this.props.relations!.profile.id
                    }
                    onInvite={this.onConfirmInvite}
                    onCancel={this.onConfirmCancel}
                    onPhotoClick={this.onProfileClick}
                  />
                ))}
              </InfiniteScroll>
            </>
          )}

          {this.searchText !== "" &&
            this.searchResult !== null &&
            this.searchResult.result_count === 0 && (
              <div>
                <p>{window.gettext("SEARCH_RESULT_IS_EMPTY")}</p>
              </div>
            )}
        </div>

        {/* Dialog box for filtering */}
        <FilterModal
          show={this.showFilter}
          onClose={this.onCloseFilter}
          onChange={this.onChangeFilter}
          items={this.searchResult ? this.searchResult.departments : null}
          current={this.currentDepartment}
        />

        {/* Confirm before sending an invitation */}
        <Modal
          show={this.inviteId !== null}
          animation={false}
          dialogAs={Modal.Dialog}
          centered={true}
          onHide={this.onCloseConfirmation}
        >
          <Modal.Body>{window.gettext("SEARCH_CONFIRM_INVITATION")}</Modal.Body>
          <Modal.Footer>
            <Button variant="link" onClick={this.onCloseConfirmation}>
              {window.gettext("No")}
            </Button>
            <Button variant="link" onClick={(e) => void this.onInvite(e)}>
              {window.gettext("Yes")}
            </Button>
          </Modal.Footer>
        </Modal>

        {/* Confirm before canceling an invitation */}
        <Modal
          show={this.cancelId !== null}
          animation={false}
          dialogAs={Modal.Dialog}
          centered={true}
          onHide={this.onCloseCancelConfirmation}
        >
          <Modal.Body>{window.gettext("SEARCH_CONFIRM_CANCEL")}</Modal.Body>
          <Modal.Footer>
            <Button variant="link" onClick={this.onCloseCancelConfirmation}>
              {window.gettext("No")}
            </Button>
            <Button variant="link" onClick={this.onCancelInvite}>
              {window.gettext("Yes")}
            </Button>
          </Modal.Footer>
        </Modal>

        {/* Show user profiles */}
        <Modal
          show={this.userProfile !== null}
          animation={false}
          dialogAs={Modal.Dialog}
          centered={true}
          onHide={this.onCloseUserProfile}
        >
          <Modal.Body className="p-0">
            <UserProfileDetail
              className="p-0"
              uuid={this.userProfile ? this.userProfile.uuid : ""}
            />
          </Modal.Body>
        </Modal>
      </div>
    );
  }
}
