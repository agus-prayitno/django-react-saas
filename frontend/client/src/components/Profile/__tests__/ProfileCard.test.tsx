import { render } from "@testing-library/react";
import { ProfileCard } from "../../Profile/ProfileCard";
import { UserProfile, IUserService } from "_common/services/UserService";
import { ITokenService } from "_common/services/TokenService";
import { UserStore } from "_common/stores/UserStore";
import { IRelationshipService } from "_common/services/RelationshipService";
import { BrowserRouter as Router } from "react-router-dom";
import { ITranslationService } from "_common/services/TranslationService";
import { IRatingService } from "_common/services/RatingService";
import { ISessionMemoService } from "_common/services/SessionMemoService";

jest.mock("_common/stores/UserStore");

it("renders without crashing", () => {
  const mock = {};
  const userStore = new UserStore(
    mock as ITokenService,
    mock as IUserService,
    mock as IRelationshipService,
    mock as IRatingService,
    mock as ITranslationService,
    mock as ISessionMemoService,
  );

  const profile: UserProfile = {
    birth_date: "2001-01-18",
    company: null,
    date_joined: new Date("2019-02-22T10:01:40.019355+09:00"),
    department: "HR",
    email: "bert@example.test",
    employee_id: "123456",
    first_name: "",
    first_name_kana: "Bert",
    gender: "M",
    groups: [],
    hiring_date: "2013-09-01",
    id: 3,
    is_active: true,
    is_staff: false,
    is_superuser: false,
    job_title: "Director",
    language: "ja",
    last_login: null,
    last_name: "",
    last_name_kana: "Banan",
    memo: "",
    timezone: null,
    user_permissions: [],
    username: "bert@example.test",
    uuid: "uuid",
  };

  render(
    <Router>
      <ProfileCard
        profile={profile}
        onRemove={jest.fn}
        isManager={false}
        onViewDashboard={jest.fn}
        userStore={userStore}
      />
    </Router>,
  );
});
