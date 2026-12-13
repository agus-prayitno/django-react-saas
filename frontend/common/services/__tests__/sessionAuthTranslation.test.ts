import AuthServices from "../AuthService";
import SessionService from "../SessionService";
import TokenService from "../TokenService";
import TranslationService from "../TranslationService";
import { Headers } from "../Headers";
import { ROUTES } from "../../Routes";

const response = (status: number, body: object = {}) =>
  new Response(JSON.stringify(body), { status });

describe("SessionService", () => {
  const build = () => {
    const http: any = {
      get: jest.fn().mockResolvedValue("get"),
      post: jest.fn().mockResolvedValue("post"),
      patch: jest.fn().mockResolvedValue("patch"),
      put: jest.fn().mockResolvedValue("put"),
    };
    const headers: any = { createHeaders: jest.fn().mockReturnValue({ h: 1 }) };
    const tokens: any = {
      token: { access: "a" },
      requestWithRetry: jest.fn((cb: () => any) => cb()),
    };
    return {
      http,
      headers,
      tokens,
      session: new SessionService(http, headers, tokens),
    };
  };

  it("sends authenticated requests through the retry wrapper", async () => {
    const { session, http, tokens } = build();
    expect(await session.get("/g", true, { q: 1 })).toBe("get");
    expect(await session.patch("/pa", {})).toBe("patch");
    expect(await session.post("/po", {})).toBe("post");
    expect(await session.put("/pu", {})).toBe("put");
    expect(tokens.requestWithRetry).toHaveBeenCalledTimes(4);
    expect(http.get).toHaveBeenCalledWith("/g", { h: 1 }, { q: 1 });
  });

  it("skips the retry wrapper when auth is off", async () => {
    const { session, tokens } = build();
    await session.get("/g", false);
    await session.patch("/pa", {}, false);
    await session.post("/po", {}, false);
    await session.put("/pu", {}, false);
    await session.delete("/d", false);
    expect(tokens.requestWithRetry).not.toHaveBeenCalled();
  });

  it("turns delete into a post with the method override header", async () => {
    const { session, http, headers } = build();
    await session.delete("/d", true, { X: "1" });
    expect(http.post).toHaveBeenCalledWith("/d", {}, { h: 1 });
    expect(headers.createHeaders).toHaveBeenCalledWith(
      true,
      { access: "a" },
      {
        X: "1",
        X_HTTP_METHOD_OVERRIDE: "DELETE",
      },
    );
  });
});

describe("TokenService", () => {
  beforeEach(() => localStorage.clear());
  const create = (post: jest.Mock) =>
    new TokenService({ post } as any, new Headers());

  it("logs in and stores the token", async () => {
    const post = jest.fn(async () =>
      response(200, { access: "a", refresh: "r" }),
    );
    const service = create(post);
    expect(service.isLoggedIn).toBe(false);
    await service.login("a@example.test", "pw", false);
    expect(service.isLoggedIn).toBe(true);
    expect(service.token).toEqual({ access: "a", refresh: "r" });
    service.logout();
    expect(service.isLoggedIn).toBe(false);
  });

  it("explains a rejected email login", async () => {
    const service = create(jest.fn(async () => response(401)));
    await expect(service.login("a", "b", false)).rejects.toThrow(
      "Wrong e-mail or password",
    );
  });

  it("explains a login blocked by the ip allowlist", async () => {
    const service = create(jest.fn(async () => response(403)));
    await expect(service.login("a", "b", true)).rejects.toThrow(
      "Access from your current environment",
    );
  });

  it("logs in with a company id", async () => {
    const post = jest.fn(async (_url: string) =>
      response(200, { access: "a", refresh: "r" }),
    );
    const service = create(post);
    await service.loginWithCompanyId("c1", "e1", "pw", false);
    expect(post.mock.calls[0][0]).toBe(ROUTES.LOGIN_COMPANY("c1"));
    expect(service.isLoggedIn).toBe(true);
    const bad = create(jest.fn(async () => response(401)));
    await expect(bad.loginWithCompanyId("c", "e", "p", false)).rejects.toThrow(
      "Wrong employee id or password",
    );
  });

  it("does not refresh without a token", async () => {
    const post = jest.fn();
    expect(await create(post).refreshToken()).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it("keeps the old refresh token when only an access token comes back", async () => {
    const service = create(
      jest.fn(async () => response(200, { access: "new" })),
    );
    service.token = { access: "old", refresh: "keep" };
    expect(await service.refreshToken()).toBe(true);
    expect(service.token).toEqual({ access: "new", refresh: "keep" });
  });

  it("reports a failed refresh", async () => {
    const service = create(jest.fn(async () => response(401)));
    service.token = { access: "old", refresh: "r" };
    expect(await service.refreshToken()).toBe(false);
  });

  it("logs out when the token cannot be refreshed", async () => {
    const service = create(jest.fn(async () => response(401)));
    service.token = { access: "old", refresh: "r" };
    const first = response(401);
    const result = await service.requestWithRetry(async () => first);
    expect(result).toBe(first);
    expect(service.isLoggedIn).toBe(false);
  });

  it("logs out when the ip check fails after a refresh", async () => {
    const post = jest.fn(async (url: string) => {
      if (url === ROUTES.TOKEN_REFRESH) return response(200, { access: "new" });
      return response(403);
    });
    const service = create(post);
    service.token = { access: "old", refresh: "r" };
    const request = jest
      .fn()
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200));
    await service.requestWithRetry(request);
    expect(service.isLoggedIn).toBe(false);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("retries once on other failures and returns successes untouched", async () => {
    const service = create(jest.fn());
    const request = jest
      .fn()
      .mockResolvedValueOnce(response(500))
      .mockResolvedValueOnce(response(200));
    expect((await service.requestWithRetry(request)).status).toBe(200);
    const ok = response(200);
    expect(await service.requestWithRetry(async () => ok)).toBe(ok);
  });

  it("posts without auth headers when auth is off", async () => {
    const post = jest.fn(async () => response(200));
    const service = create(post);
    await service.post("/x", {}, false);
    expect(post).toHaveBeenCalledTimes(1);
  });
});

describe("AuthServices", () => {
  it("posts the reset flow requests and returns the json", async () => {
    const post = jest.fn(async () => ({ json: async () => ({ ok: 1 }) }));
    const session: any = { post: jest.fn().mockResolvedValue("changed") };
    const auth = new AuthServices({ post } as any, session);
    expect(await auth.resetRequest({ email: "a" })).toEqual({ ok: 1 });
    expect(await auth.validateDjangoToken({ t: 1 })).toEqual({ ok: 1 });
    expect(await auth.resetPassword({ p: 1 })).toEqual({ ok: 1 });
    expect(post.mock.calls.map((c: any) => c[0])).toEqual([
      ROUTES.AUTH.RESET_REQUEST,
      ROUTES.TOKEN_VALIDATE,
      ROUTES.AUTH.RESET,
    ]);
    expect(await auth.changePassword({ n: 1 })).toBe("changed");
  });
});

describe("TranslationService", () => {
  beforeEach(() => {
    window.django = {};
    window.history.pushState({}, "", "/");
  });
  const json = (body: object) => ({ json: async () => body });

  it("loads the catalog into the page", async () => {
    const session: any = {
      get: jest.fn().mockResolvedValue(json({ catalog: { a: "b" } })),
    };
    const service = new TranslationService(session);
    await service.refreshLanguage();
    expect(window.django.catalog).toEqual({ a: "b" });
    expect(session.get).toHaveBeenCalledWith(
      ROUTES.LANGUAGE.GET_LANGUAGE_CATALOG,
    );
  });

  it("asks for the language named in the url", async () => {
    window.history.pushState({}, "", "/?language=ja");
    const session: any = {
      get: jest.fn().mockResolvedValue(json({ catalog: {} })),
    };
    await new TranslationService(session).getLanguageCatalog();
    expect(session.get).toHaveBeenCalledWith(
      `${ROUTES.LANGUAGE.GET_LANGUAGE_CATALOG}?language=ja`,
    );
  });

  it("changes the language, keeps the message and reloads the catalog", async () => {
    const session: any = {
      patch: jest.fn().mockResolvedValue(json({ detail: "Saved" })),
      get: jest.fn().mockResolvedValue(json({ catalog: { x: "y" } })),
    };
    const service = new TranslationService(session);
    await service.changeLanguage({ language: "ja" });
    expect(service.message).toBe("Saved");
    expect(window.django.catalog).toEqual({ x: "y" });
  });

  it("lists the languages", async () => {
    const session: any = { get: jest.fn().mockResolvedValue("list") };
    expect(await new TranslationService(session).getLanguages()).toBe("list");
  });
});
