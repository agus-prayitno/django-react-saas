import CompanyService from "../CompanyService";
import { CommentService, compareCommentsByDate } from "../CommentService";
import { RatingService, compareRatingsByDate } from "../RatingService";
import { GraphService, Scale } from "../GraphService";
import { RelationshipService } from "../RelationshipService";
import { SessionMemoService } from "../SessionMemoService";
import { SuggestionService } from "../SuggestionService";
import UserService, {
  UserFormService,
  UserServiceFactory,
  createUserFormData,
  createUserFormDataWithoutGroup,
  genderTranslated,
  newProfileData,
  sortProfilesByStatus,
  RelationshipStatus,
} from "../UserService";
import { HttpService, HttpFormDataService } from "../HttpService";
import { Headers, FormHeaders } from "../Headers";
import { ROUTES } from "../../Routes";

const reply = (status: number, body: any = { ok: true }) => ({
  status,
  statusText: "Bad Request",
  json: async () => body,
});

function fakeSession(status: number, body: any = { ok: true }) {
  return {
    get: jest.fn().mockResolvedValue(reply(status, body)),
    post: jest.fn().mockResolvedValue(reply(status, body)),
    put: jest.fn().mockResolvedValue(reply(status, body)),
    patch: jest.fn().mockResolvedValue(reply(status, body)),
    delete: jest.fn().mockResolvedValue(reply(status, body)),
  } as any;
}

type Case = {
  name: string;
  run: (session: any) => Promise<any>;
  verb: "get" | "post" | "put" | "patch" | "delete";
  ok: number[];
  bad: number;
};

const company: any = { name: "c", volume: 1 };
const users: any[] = [{ uuid: "u1" }, { uuid: "u2" }];

const makeCases = (): Record<string, Case[]> => ({
  CompanyService: [
    {
      name: "create",
      run: (s) => new CompanyService(s).create(company),
      verb: "post",
      ok: [200, 201],
      bad: 500,
    },
    {
      name: "edit",
      run: (s) => new CompanyService(s).edit(1, company),
      verb: "patch",
      ok: [200, 201],
      bad: 500,
    },
    {
      name: "get",
      run: (s) => new CompanyService(s).get(1),
      verb: "get",
      ok: [200],
      bad: 404,
    },
    {
      name: "getCompanies",
      run: (s) => new CompanyService(s).getCompanies(),
      verb: "get",
      ok: [200],
      bad: 500,
    },
    {
      name: "getCompanyHistory",
      run: (s) => new CompanyService(s).getCompanyHistory(1),
      verb: "get",
      ok: [200],
      bad: 500,
    },
    {
      name: "bulkReactivate",
      run: (s) => new CompanyService(s).bulkReactivate(users),
      verb: "get",
      ok: [200, 204],
      bad: 500,
    },
    {
      name: "getUsersByCompany",
      run: (s) => new CompanyService(s).getUsersByCompany(1, { a: 1 }),
      verb: "get",
      ok: [200],
      bad: 500,
    },
    {
      name: "getPaginatedUsersByCompany",
      run: (s) => new CompanyService(s).getPaginatedUsersByCompany(1, 2),
      verb: "get",
      ok: [200],
      bad: 500,
    },
    {
      name: "bulkDeleteCompany",
      run: (s) => new CompanyService(s).bulkDeleteCompany([{ uuid: 1 } as any]),
      verb: "delete",
      ok: [200, 204],
      bad: 500,
    },
    {
      name: "bulkActivate",
      run: (s) => new CompanyService(s).bulkActivate(1, users),
      verb: "patch",
      ok: [200, 204, 400],
      bad: 500,
    },
  ],
  CommentService: [
    {
      name: "list",
      run: (s) => new CommentService(s).list("s1"),
      verb: "get",
      ok: [200],
      bad: 500,
    },
    {
      name: "create",
      run: (s) => new CommentService(s).create({ comment: "x" }),
      verb: "post",
      ok: [200, 201],
      bad: 500,
    },
    {
      name: "get",
      run: (s) => new CommentService(s).get("c1"),
      verb: "get",
      ok: [200],
      bad: 404,
    },
    {
      name: "delete",
      run: (s) => new CommentService(s).delete("c1"),
      verb: "delete",
      ok: [204],
      bad: 500,
    },
    {
      name: "edit",
      run: (s) => new CommentService(s).edit("c1", { comment: "y" }),
      verb: "patch",
      ok: [200],
      bad: 500,
    },
  ],
  RatingService: [
    {
      name: "list",
      run: (s) => new RatingService(s).list({ manager_id__uuid: "m 1" }),
      verb: "get",
      ok: [200],
      bad: 500,
    },
    {
      name: "create",
      run: (s) => new RatingService(s).create({ date: "d", length: 1 }),
      verb: "post",
      ok: [200, 201],
      bad: 500,
    },
    {
      name: "get",
      run: (s) => new RatingService(s).get("r1"),
      verb: "get",
      ok: [200],
      bad: 404,
    },
    {
      name: "delete",
      run: (s) => new RatingService(s).delete("r1"),
      verb: "delete",
      ok: [204],
      bad: 500,
    },
    {
      name: "edit",
      run: (s) =>
        new RatingService(s).edit({ uuid: "r1", date: "d", length: 1 }),
      verb: "patch",
      ok: [200],
      bad: 500,
    },
  ],
  RelationshipService: [
    {
      name: "create",
      run: (s) => new RelationshipService(s).create({ manager: 1 }),
      verb: "post",
      ok: [200, 201],
      bad: 500,
    },
    {
      name: "changeStatus approve",
      run: (s) => new RelationshipService(s).changeStatus(1, true),
      verb: "patch",
      ok: [200, 201],
      bad: 500,
    },
    {
      name: "changeStatus reject",
      run: (s) => new RelationshipService(s).changeStatus(1, false),
      verb: "patch",
      ok: [200],
      bad: 500,
    },
    {
      name: "resendInvite",
      run: (s) => new RelationshipService(s).resendInvite(1),
      verb: "patch",
      ok: [200, 201],
      bad: 500,
    },
  ],
  SessionMemoService: [
    {
      name: "post",
      run: (s) => new SessionMemoService(s).post({ session: "s", memo: "m" }),
      verb: "post",
      ok: [200],
      bad: 500,
    },
    {
      name: "get",
      run: (s) => new SessionMemoService(s).get("s"),
      verb: "get",
      ok: [200],
      bad: 500,
    },
  ],
  SuggestionService: [
    {
      name: "list",
      run: (s) => new SuggestionService(s).list("en"),
      verb: "get",
      ok: [200],
      bad: 500,
    },
  ],
  UserService: [
    {
      name: "create",
      run: (s) => new UserService(s).create({} as any),
      verb: "post",
      ok: [200, 201],
      bad: 500,
    },
    {
      name: "createWithForm",
      run: (s) => new UserService(s).createWithForm(new FormData()),
      verb: "post",
      ok: [201],
      bad: 500,
    },
    {
      name: "edit",
      run: (s) => new UserService(s).edit(1, {} as any),
      verb: "put",
      ok: [200, 201],
      bad: 500,
    },
    {
      name: "get",
      run: (s) => new UserService(s).get("u"),
      verb: "get",
      ok: [200],
      bad: 404,
    },
    {
      name: "getUsers",
      run: (s) => new UserService(s).getUsers(),
      verb: "get",
      ok: [200],
      bad: 500,
    },
    {
      name: "uploadPhoto",
      run: (s) => new UserService(s).uploadPhoto(new FormData()),
      verb: "post",
      ok: [201],
      bad: 500,
    },
  ],
  UserFormService: [
    {
      name: "updateWithForm",
      run: (s) => new UserFormService(s).updateWithForm("u", new FormData()),
      verb: "patch",
      ok: [200, 201, 204],
      bad: 500,
    },
    {
      name: "createWithForm",
      run: (s) => new UserFormService(s).createWithForm(new FormData()),
      verb: "post",
      ok: [200, 201, 204],
      bad: 500,
    },
    {
      name: "uploadPhoto",
      run: (s) => new UserFormService(s).uploadPhoto(new FormData()),
      verb: "post",
      ok: [200, 201, 204],
      bad: 500,
    },
  ],
});

describe.each(Object.entries(makeCases()))("%s", (_service, cases) => {
  it.each(cases.map((c) => [c.name, c] as [string, Case]))(
    "%s succeeds on the expected statuses and fails otherwise",
    async (_name, c) => {
      for (const status of c.ok) {
        const session = fakeSession(status);
        await c.run(session);
        expect(session[c.verb]).toHaveBeenCalledTimes(1);
      }
      const failing = fakeSession(c.bad);
      await expect(c.run(failing)).rejects.toThrow();
    },
  );
});

describe("CompanyService details", () => {
  it("builds the uuid query for bulk reactivate and omits it without users", async () => {
    const s = fakeSession(200);
    await new CompanyService(s).bulkReactivate(users);
    expect(s.get).toHaveBeenCalledWith(`${ROUTES.REACTIVATE_USERS}?uuid=u1,u2`);
    const s2 = fakeSession(200);
    await new CompanyService(s2).bulkReactivate();
    expect(s2.get).toHaveBeenCalledWith(ROUTES.REACTIVATE_USERS);
  });

  it("gets a company by its uuid string", async () => {
    const s = fakeSession(200);
    await new CompanyService(s).get("3f2a-uuid");
    expect(s.get).toHaveBeenCalledWith(ROUTES.COMPANY("3f2a-uuid"));
    expect(ROUTES.COMPANY("3f2a-uuid")).toMatch(/\/company\/3f2a-uuid\/$/);
  });

  it("computes the page count for paginated users", async () => {
    const s = fakeSession(200, { count: 250, results: [] });
    const json = await new CompanyService(s).getPaginatedUsersByCompany(1, 3, {
      q: "x",
    });
    expect(json.pageCount).toBe(3);
    expect(s.get.mock.calls[0][2]).toEqual({
      q: "x",
      page_number: 3,
      results_per_page: 100,
    });
  });

  it("builds the uuid query for bulk delete of companies", async () => {
    const s = fakeSession(204);
    await new CompanyService(s).bulkDeleteCompany([
      { uuid: 1 } as any,
      { uuid: 2 } as any,
    ]);
    expect(s.delete).toHaveBeenCalledWith(`${ROUTES.COMPANY_DELETE}?uuid=1,2`);
    await new CompanyService(s).bulkDeleteCompany();
    expect(s.delete).toHaveBeenLastCalledWith(ROUTES.COMPANY_DELETE);
  });

  it("bulkDelete returns the server message on failure and nothing on success", async () => {
    const bad = fakeSession(400, { detail: "nope" });
    expect(await new CompanyService(bad).bulkDelete(1, users)).toEqual({
      detail: "nope",
    });
    expect(bad.delete.mock.calls[0][0]).toContain("?uuid=u1,u2");
    const good = fakeSession(204);
    expect(await new CompanyService(good).bulkDelete(1)).toBeUndefined();
  });

  it("bulkActivate marks users active and passes the activation date", async () => {
    const s = fakeSession(200);
    await new CompanyService(s).bulkActivate(1, users, "2030-01-01T00:00:00");
    expect(s.patch).toHaveBeenCalledWith(ROUTES.ACTIVATE_USERS, {
      users: [
        { uuid: "u1", is_activated: "active" },
        { uuid: "u2", is_activated: "active" },
      ],
      activation_date: "2030-01-01T00:00:00",
    });
    const s2 = fakeSession(200);
    await new CompanyService(s2).bulkActivate(1);
    expect(s2.patch).toHaveBeenCalledWith(ROUTES.ACTIVATE_USERS, { users: [] });
  });

  it("bulkDeactivate returns the server message on failure", async () => {
    const bad = fakeSession(400, { detail: "nope" });
    expect(await new CompanyService(bad).bulkDeactivate(1, users)).toEqual({
      detail: "nope",
    });
    expect(bad.patch.mock.calls[0][1].users[0].is_activated).toBe(
      "deactivated",
    );
    const good = fakeSession(200);
    expect(await new CompanyService(good).bulkDeactivate(1)).toBeUndefined();
  });
});

describe("GraphService", () => {
  const calls: Array<[string, (g: GraphService) => Promise<any>]> = [
    ["getStats", (g) => g.getStats(Scale.Weekly, 2)],
    ["getUserStats", (g) => g.getUserStats("u1", Scale.Weekly, 2)],
    ["getRatings", (g) => g.getRatings(Scale.Weekly, 2)],
    ["getCounts", (g) => g.getCounts(Scale.Weekly, 2)],
  ];

  it.each(calls)("%s sends scale and offset", async (_n, call) => {
    const s = fakeSession(200, { data: [] });
    await expect(call(new GraphService(s))).resolves.toEqual({ data: [] });
    expect(s.get.mock.calls[0][2]).toEqual({ scale: "weekly", offset: 2 });
  });

  it.each([
    ["getStats", (g: GraphService) => g.getStats(Scale.Monthly, null)],
    [
      "getUserStats",
      (g: GraphService) => g.getUserStats("u", Scale.Monthly, null),
    ],
    ["getRatings", (g: GraphService) => g.getRatings(Scale.Monthly, null)],
    ["getCounts", (g: GraphService) => g.getCounts(Scale.Monthly, null)],
  ])("%s leaves the offset out when there is none", async (_n, call) => {
    const s = fakeSession(200, {});
    await call(new GraphService(s));
    expect(s.get.mock.calls[0][2]).toEqual({ scale: "monthly" });
  });
});

describe("UserService extras", () => {
  it("getProfile returns the body only on 200", async () => {
    expect(
      await new UserService(fakeSession(200, { a: 1 })).getProfile(),
    ).toEqual({ a: 1 });
    expect(await new UserService(fakeSession(401, {})).getProfile()).toBeNull();
  });

  it("isHRUser reads the hr flag and is false on errors or missing flag", async () => {
    expect(
      await new UserService(
        fakeSession(200, { profile: { hr_user: true } }),
      ).isHRUser(),
    ).toBe(true);
    expect(
      await new UserService(fakeSession(200, { profile: {} })).isHRUser(),
    ).toBe(false);
    expect(await new UserService(fakeSession(401, {})).isHRUser()).toBe(false);
  });

  it("search posts the filters and returns null on errors", async () => {
    const ok = fakeSession(200, { results: [] });
    expect(await new UserService(ok).search("ann", "Dev")).toEqual({
      results: [],
    });
    expect(ok.post).toHaveBeenCalledWith(ROUTES.SEARCH_USER(0), {
      department: "Dev",
      text: "ann",
    });
    expect(
      await new UserService(fakeSession(500, {})).search("a", undefined, 2),
    ).toBeNull();
  });

  it("the factory builds a form service", () => {
    const service = new UserServiceFactory().build(
      new HttpService(),
      new Headers(),
      { token: null } as any,
    );
    expect(service).toBeInstanceOf(UserFormService);
  });

  it("translates genders", () => {
    expect(genderTranslated("F")).toBe("Female");
    expect(genderTranslated("M")).toBe("Male");
    expect(genderTranslated("")).toBe("Not selected");
  });

  it("sorts approved profiles ahead of sent and rejected ones", () => {
    const p = (status: RelationshipStatus) => ({ status }) as any;
    expect(
      sortProfilesByStatus(
        p(RelationshipStatus.SENT),
        p(RelationshipStatus.SENT),
      ),
    ).toBe(0);
    expect(
      sortProfilesByStatus(
        p(RelationshipStatus.APPROVED),
        p(RelationshipStatus.SENT),
      ),
    ).toBe(-1);
    expect(
      sortProfilesByStatus(
        p(RelationshipStatus.APPROVED),
        p(RelationshipStatus.REJECTED),
      ),
    ).toBe(-1);
    expect(
      sortProfilesByStatus(
        p(RelationshipStatus.SENT),
        p(RelationshipStatus.APPROVED),
      ),
    ).toBe(1);
  });

  it("creates a blank profile", () => {
    const profile = newProfileData();
    expect(profile.is_activated).toBe("not_yet_active");
    expect(profile.groups).toEqual([]);
  });

  describe("form data builders", () => {
    const user: any = {
      employee_id: "e1",
      first_name: "A",
      last_name: "B",
      first_name_kana: "a",
      last_name_kana: "b",
      email: "a@example.test",
      gender: "F",
      birth_date: "1990-01-01",
      job_title: "J",
      department: "D",
      hiring_date: "2020-01-01",
      memo: "m",
      company: 7,
      language: "en",
      hr_user: true,
      dashboard_user: false,
    };
    it("includes every optional field when present", () => {
      const fd = createUserFormData(user);
      expect(fd.get("gender")).toBe("F");
      expect(fd.get("company")).toBe("7");
      expect(fd.get("language")).toBe("en");
      expect(fd.get("hr_user")).toBe("true");
      expect(fd.get("dashboard_user")).toBe("false");
      expect(createUserFormDataWithoutGroup(user).get("hr_user")).toBeNull();
    });
    it("falls back to empty dates and skips missing optional fields", () => {
      const bare = {
        ...user,
        gender: "",
        birth_date: "",
        hiring_date: "",
        company: null,
        language: undefined,
      };
      for (const build of [
        createUserFormData,
        createUserFormDataWithoutGroup,
      ]) {
        const fd = build(bare);
        expect(fd.get("birth_date")).toBe("");
        expect(fd.get("hiring_date")).toBe("");
        expect(fd.has("gender")).toBe(false);
        expect(fd.has("company")).toBe(false);
        expect(fd.has("language")).toBe(false);
      }
    });
  });
});

describe("compare helpers", () => {
  it("orders comments and ratings by date", () => {
    expect(
      compareCommentsByDate(
        { created_at: "2020-01-02" } as any,
        { created_at: "2020-01-01" } as any,
      ),
    ).toBeGreaterThan(0);
    expect(
      compareRatingsByDate(
        { date: "2020-01-01" } as any,
        { date: "2020-01-02" } as any,
      ),
    ).toBeLessThan(0);
  });
});

describe("http and header helpers", () => {
  beforeEach(() => fetchMock.resetMocks());

  it("HttpService sends each verb with a json body", async () => {
    fetchMock.mockResponse("{}");
    const http = new HttpService<string>();
    await http.delete("/d", {});
    await http.get("/g", {}, { a: "1", b: "2" });
    await http.get("/g2", {});
    await http.patch("/p", "x" as any, {});
    await http.post("/po", "y" as any, {});
    await http.put("/pu", "z" as any, {});
    const urls = fetchMock.mock.calls.map((c) => [c[0], (c[1] as any).method]);
    expect(urls).toEqual([
      ["/d", "DELETE"],
      ["/g?a=1&b=2", "GET"],
      ["/g2", "GET"],
      ["/p", "PATCH"],
      ["/po", "POST"],
      ["/pu", "PUT"],
    ]);
    expect((fetchMock.mock.calls[3][1] as any).body).toBe('"x"');
  });

  it("HttpFormDataService sends the form data untouched", async () => {
    fetchMock.mockResponse("{}");
    const http = new HttpFormDataService();
    const fd = new FormData();
    await http.patch("/p", fd, {});
    await http.post("/po", fd, {});
    await http.put("/pu", fd, {});
    for (const call of fetchMock.mock.calls) {
      expect((call[1] as any).body).toBe(fd);
    }
  });

  it("Headers add the bearer token only when asked and available", () => {
    const token: any = { access: "abc" };
    expect(
      new Headers().createHeaders(true, token, { X: "1" }).Authorization,
    ).toBe("Bearer abc");
    expect(
      new Headers().createHeaders(false, token).Authorization,
    ).toBeUndefined();
    expect(
      new Headers().createHeaders(true, null as any).Authorization,
    ).toBeUndefined();
    expect(new FormHeaders().createHeaders(true, token).Authorization).toBe(
      "Bearer abc",
    );
    expect(
      new FormHeaders().createHeaders(true, token)["Content-type"],
    ).toBeUndefined();
    expect(new FormHeaders().createHeaders(false, token, { Y: "2" }).Y).toBe(
      "2",
    );
  });
});
