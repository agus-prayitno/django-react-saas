import { IHttpService } from "../HttpService";
import { IHeaders } from "../Headers";
import TokenService from "_common/services/TokenService";

const mock = {};

describe("Session", () => {
  it("saves the token to localStorage", () => {
    localStorage.clear();

    const s1 = new TokenService(mock as IHttpService<any>, mock as IHeaders);
    s1.token = { access: "secret", refresh: "supersecret" };

    const s2 = new TokenService(mock as IHttpService<any>, mock as IHeaders);
    const token = s2.token;
    expect(token).toEqual({ access: "secret", refresh: "supersecret" });
  });

  it("logs user out", () => {
    const s1 = new TokenService(mock as IHttpService<any>, mock as IHeaders);
    s1.token = { access: "secret", refresh: "supersecret" };

    s1.logout();

    const s2 = new TokenService(mock as IHttpService<any>, mock as IHeaders);
    expect(s1.token).toEqual(null);
    expect(s2.token).toEqual(null);
  });
});
