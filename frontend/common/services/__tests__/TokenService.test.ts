import TokenService from "../TokenService";
import { Headers } from "../Headers";
import { ROUTES } from "../../Routes";

const response = (status: number, body: object = {}) =>
  new Response(JSON.stringify(body), { status });

const createService = (post: jest.Mock) =>
  new TokenService({ post } as any, new Headers());

describe("TokenService request retry", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("AC-3 refreshes an expired access token and retries the request", async () => {
    const post = jest.fn(async (url: string) =>
      url === ROUTES.TOKEN_REFRESH
        ? response(200, { access: "new-access" })
        : response(200),
    );
    const service = createService(post);
    service.token = { access: "old-access", refresh: "refresh-token" };
    const request = jest
      .fn<Promise<Response>, []>()
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200));

    const result = await service.requestWithRetry(request);

    expect(result.status).toBe(200);
    expect(request).toHaveBeenCalledTimes(2);
    expect(service.token).toEqual({
      access: "new-access",
      refresh: "refresh-token",
    });
    expect(post).toHaveBeenCalledWith(
      ROUTES.TOKEN_REFRESH,
      { refresh: "refresh-token" },
      expect.any(Object),
    );
  });

  it("AC-3 clears the session when refreshing an expired token fails", async () => {
    const post = jest.fn(async () => response(401));
    const service = createService(post);
    service.token = { access: "expired-access", refresh: "expired-refresh" };
    const request = jest
      .fn<Promise<Response>, []>()
      .mockResolvedValue(response(401));

    const result = await service.requestWithRetry(request);

    expect(result.status).toBe(401);
    expect(request).toHaveBeenCalledTimes(1);
    expect(service.token).toBeNull();
  });

  it("AC-3 retries concurrent requests after their refresh checks", async () => {
    const post = jest.fn(async (url: string) => {
      await Promise.resolve();
      return url === ROUTES.TOKEN_REFRESH
        ? response(200, { access: "new-access" })
        : response(200);
    });
    const service = createService(post);
    service.token = { access: "old-access", refresh: "refresh-token" };
    const firstRequest = jest
      .fn<Promise<Response>, []>()
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200));
    const secondRequest = jest
      .fn<Promise<Response>, []>()
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200));

    const results = await Promise.all([
      service.requestWithRetry(firstRequest),
      service.requestWithRetry(secondRequest),
    ]);

    expect(results.map(({ status }) => status)).toEqual([200, 200]);
    expect(firstRequest).toHaveBeenCalledTimes(2);
    expect(secondRequest).toHaveBeenCalledTimes(2);
    expect(
      post.mock.calls.filter(([url]) => url === ROUTES.TOKEN_REFRESH),
    ).toHaveLength(2);
  });
});
