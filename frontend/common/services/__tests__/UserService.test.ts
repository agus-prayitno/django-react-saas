import SessionService from "../SessionService";
import UserService, { UserProfile } from "../UserService";
import TokenService from "../TokenService";
import { HttpService } from "../HttpService";
import { Headers } from "../Headers";

const USER_REQUEST_BODY = {
  birth_date: "birth_date",
  company: "1",
  department: "department",
  email: "email",
  employee_id: "employee_id",
  first_name: "first_name",
  first_name_kana: "first_name_kana",
  gender: "gender",
  hiring_date: "hiring_date",
  id: 1,
  job_title: "job_title",
  last_name: "last_name",
  last_name_kana: "last_name_kana",
  memo: "memo",
  uuid: "uuid",
};

describe("UserService", () => {
  beforeEach(() => {
    fetchMock.resetMocks();
  });

  it("create", async () => {
    fetchMock.mockResponseOnce(JSON.stringify("__SENT__"));

    const http = new HttpService();
    const headers = new Headers();
    const service = new UserService(
      new SessionService(http, headers, new TokenService(http, headers)),
    );

    const user: UserProfile = {
      birth_date: "birth_date",
      company: "1",
      department: "department",
      email: "email",
      employee_id: "employee_id",
      first_name: "first_name",
      first_name_kana: "first_name_kana",
      gender: "gender",
      hiring_date: "hiring_date",
      id: 1,
      job_title: "job_title",
      last_name: "last_name",
      last_name_kana: "last_name_kana",
      memo: "memo",
      uuid: "uuid",
    };
    const rv = await service.create(user);

    expect(fetchMock.mock.calls.length).toBe(1);

    const BODY_KEY = "body";
    const body = JSON.parse(fetchMock.mock.calls[0][1][BODY_KEY]);
    expect(body).toEqual(USER_REQUEST_BODY);

    expect(rv).toBe("__SENT__");
  });
});
