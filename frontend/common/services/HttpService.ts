export interface IHttpService<T> {
  /**
   * DELETE data from a URL.
   * @param url to be requested
   * @param headers This request"s headers
   */
  delete(
    url: string,
    headers: Headers | [string, string][] | Record<string, string>,
  ): Promise<Response>;

  /**
   * GET data from a URL.
   * @param url to be requested
   * @param headers This request"s headers
   */
  get(
    url: string,
    headers: Headers | [string, string][] | Record<string, string>,
    params?: object,
  ): Promise<Response>;

  /**
   * PATCH data to a URL.
   * @param url to be requested
   * @param data an object that will become the request payload
   * @param headers This request"s headers
   */
  patch(
    url: string,
    data: T,
    headers: Headers | [string, string][] | Record<string, string>,
  ): Promise<Response>;

  /**
   * POST data to a URL.
   * @param url to be requested
   * @param data an object that will become the request payload
   * @param headers This request"s headers
   */
  post(
    url: string,
    data: T,
    headers: Headers | [string, string][] | Record<string, string>,
  ): Promise<Response>;

  /**
   * PUT data to a URL.
   * @param url to be requested
   * @param data an object that will become the request payload
   * @param headers This request"s headers
   */
  put(
    url: string,
    data: T,
    headers: Headers | [string, string][] | Record<string, string>,
  ): Promise<Response>;
}

export class HttpService<
  T extends
    | Blob
    | Int8Array
    | Int16Array
    | Int32Array
    | Uint8Array
    | Uint16Array
    | Uint32Array
    | Uint8ClampedArray
    | Float32Array
    | Float64Array
    | DataView
    | ArrayBuffer
    | FormData
    | string
    | null,
> implements IHttpService<T> {
  async delete(
    url: string,
    headers: Headers | [string, string][] | Record<string, string>,
  ) {
    return fetch(url, {
      headers,
      method: "DELETE",
    });
  }

  async get(
    url: string,
    headers: Headers | [string, string][] | Record<string, string>,
    params?: object,
  ) {
    const searchParams = new URLSearchParams();
    if (params) {
      Object.keys(params).forEach((key) => {
        searchParams.append(key, (params as Record<string, string>)[key]);
      });
      url = url + "?" + searchParams.toString();
    }
    return fetch(url, {
      headers,
      method: "GET",
    });
  }

  async patch(
    url: string,
    data: T,
    headers: Headers | [string, string][] | Record<string, string>,
  ) {
    return fetch(url, {
      body: JSON.stringify(data),
      headers,
      method: "PATCH",
    });
  }

  async post(
    url: string,
    data: T,
    headers: Headers | [string, string][] | Record<string, string>,
  ) {
    return fetch(url, {
      body: JSON.stringify(data),
      headers,
      method: "POST",
    });
  }

  async put(
    url: string,
    data: T,
    headers: Headers | [string, string][] | Record<string, string>,
  ) {
    return fetch(url, {
      body: JSON.stringify(data),
      headers,
      method: "PUT",
    });
  }
}

/**
 * A specific implementation of the service above which is not
 * serializing the payload into a string
 */
export class HttpFormDataService extends HttpService<FormData> {
  async patch(
    url: string,
    data: FormData,
    headers: Headers | [string, string][] | Record<string, string>,
  ) {
    return fetch(url, {
      body: data,
      headers,
      method: "PATCH",
    });
  }

  async put(
    url: string,
    data: FormData,
    headers: Headers | [string, string][] | Record<string, string>,
  ) {
    return fetch(url, {
      body: data,
      headers,
      method: "PUT",
    });
  }

  async post(
    url: string,
    data: FormData,
    headers: Headers | [string, string][] | Record<string, string>,
  ) {
    return fetch(url, {
      body: data,
      headers,
      method: "POST",
    });
  }
}
