import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route } from "react-router-dom";
import * as Sentry from "@sentry/browser";
import { DateInputGroup } from "../Form/DateInputGroup";
import { DropdownInputGroup } from "../Form/DropdownInputGroup";
import { EmailInputGroup } from "../Form/EmailInputGroup";
import { FormField } from "../Form/FormField";
import { InputGroupShell } from "../Form/InputGroupShell";
import { TextAreaInputGroup } from "../Form/TextAreaInputGroup";
import { TextInputGroup } from "../Form/TextInputGroup";
import ImageUpload from "../ImageUpload/ImageUpload";
import InfiniteScroll from "../InfiniteScroll";
import { PrivateRoute } from "../PrivateRoute";
import { SentryErrorBoundary } from "../SentryErrorBoundary";
import { Tooltip } from "../Tooltip";
import { Policies } from "../Policies";
import { NotFound } from "../ErrorPages/NotFound";
import { NotFound as ServerError } from "../ErrorPages/ServerError";
import { LoginMethod } from "../../stores/UserStore";

jest.mock("@sentry/browser", () => ({
  withScope: jest.fn((cb: any) => cb({ setExtra: jest.fn() })),
  captureException: jest.fn(),
  showReportDialog: jest.fn(),
}));

describe("form groups", () => {
  it("renders a label with a required star only when required", () => {
    const { rerender } = render(
      <InputGroupShell controlId="a" labelText="Name" required={true}>
        <input />
      </InputGroupShell>,
    );
    expect(screen.getByText("*")).toBeTruthy();
    rerender(
      <InputGroupShell controlId="a" labelText="Name" required={false} as="div">
        <input />
      </InputGroupShell>,
    );
    expect(screen.queryByText("*")).toBeNull();
    rerender(
      <InputGroupShell controlId="a" required={false}>
        <input />
      </InputGroupShell>,
    );
    expect(screen.queryByText("Name")).toBeNull();
  });

  it("text, email, textarea and dropdown groups report changes", () => {
    const onChange = jest.fn();
    render(
      <div>
        <TextInputGroup
          controlId="t"
          labelText="Text"
          required={true}
          value="a"
          onChange={onChange}
          maxLength={5}
          style={{}}
        />
        <TextInputGroup
          controlId="t2"
          labelText="Plain"
          required={false}
          value=""
          onChange={onChange}
        />
        <EmailInputGroup
          controlId="e"
          labelText="Email"
          required={false}
          value=""
          onChange={onChange}
        />
        <TextAreaInputGroup
          controlId="a"
          labelText="Area"
          required={false}
          value=""
          onChange={onChange}
        />
        <DropdownInputGroup
          controlId="d"
          labelText="Pick"
          required={false}
          value="1"
          onChange={onChange}
          options={[
            { text: "One", value: "1" },
            { text: "Two", value: "2" },
          ]}
        />
      </div>,
    );
    expect(screen.getByLabelText(/Text/).getAttribute("maxlength")).toBe("5");
    expect(screen.getByLabelText("Plain").getAttribute("maxlength")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Text/), { target: { value: "b" } });
    fireEvent.change(screen.getByLabelText("Plain"), {
      target: { value: "c" },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "x@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Area"), {
      target: { value: "long" },
    });
    fireEvent.change(screen.getByLabelText("Pick"), { target: { value: "2" } });
    expect(onChange).toHaveBeenCalledTimes(5);
  });

  it("FormField wraps its children", () => {
    render(<FormField className="extra">child</FormField>);
    expect(screen.getByText("child").className).toContain("extra");
  });

  describe("DateInputGroup", () => {
    const props = { controlId: "d", labelText: "Date", required: false };

    it("shows an empty box for no date and saves a string", () => {
      const onChange = jest.fn();
      render(
        <DateInputGroup
          {...props}
          value=""
          onChange={onChange}
          language="en"
        />,
      );
      expect((screen.getByLabelText("Date") as HTMLInputElement).value).toBe(
        "",
      );
      fireEvent.click(screen.getByLabelText("Date"));
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
      expect(onChange).toHaveBeenCalledWith(
        expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      );
      expect(screen.queryByRole("button", { name: "OK" })).toBeNull();
    });

    it("shows a formatted date, can save a Date object and can be reset", () => {
      const onChange = jest.fn();
      const onReset = jest.fn();
      const { container } = render(
        <DateInputGroup
          {...props}
          value="2026-05-12"
          asString={false}
          onChange={onChange}
          canReset={true}
          onReset={onReset}
          language="en"
        />,
      );
      expect(
        (screen.getByLabelText("Date") as HTMLInputElement).value,
      ).toContain("2026");
      fireEvent.change(screen.getByLabelText("Date"), {
        target: { value: "x" },
      });
      fireEvent.click(screen.getByLabelText("Date"));
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      fireEvent.click(screen.getByLabelText("Date"));
      fireEvent.click(screen.getByRole("button", { name: "OK" }));
      expect(onChange.mock.calls[0][0]).toBeInstanceOf(Date);
      fireEvent.click(container.querySelector("button.btn-danger")!);
      expect(onReset).toHaveBeenCalled();
    });
  });
});

describe("ImageUpload", () => {
  const pick = (container: HTMLElement, file: File) => {
    const input = container.querySelector(
      "input[type=file]",
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
  };
  const sized = (name: string, megabytes: number) => {
    const file = new File(["x"], name, { type: "image/png" });
    Object.defineProperty(file, "size", { value: megabytes * 1024 * 1024 });
    return file;
  };

  it("rejects files that are not images", () => {
    const onError = jest.fn();
    const { container } = render(
      <ImageUpload
        onError={onError}
        onImageSelected={jest.fn()}
        onImageRemoved={jest.fn()}
      />,
    );
    pick(container, new File(["x"], "notes.txt"));
    pick(container, new File(["x"], "noextension"));
    expect(onError).toHaveBeenCalledTimes(2);
    expect(onError.mock.calls[0][0].message).toBe(
      "The selected file is not an image file.",
    );
  });

  it("rejects images over 5 MB", async () => {
    const onError = jest.fn();
    const onImageSelected = jest.fn();
    const { container } = render(
      <ImageUpload
        onError={onError}
        onImageSelected={onImageSelected}
        onImageRemoved={jest.fn()}
      />,
    );
    pick(container, sized("big.PNG", 6));
    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(onError.mock.calls[0][0].message).toBe(
      "The file must not be bigger than 5 MB",
    );
    expect(onImageSelected).not.toHaveBeenCalled();
  });

  it("sends a good image, previews it and lets the user remove it", async () => {
    const onImageSelected = jest.fn();
    const onImageRemoved = jest.fn();
    const { container } = render(
      <ImageUpload
        onError={jest.fn()}
        onImageSelected={onImageSelected}
        onImageRemoved={onImageRemoved}
      />,
    );
    pick(container, sized("me.jpg", 1));
    await waitFor(() => expect(onImageSelected).toHaveBeenCalled());
    const form: FormData = onImageSelected.mock.calls[0][0];
    expect((form.get("registration_photo") as File).name).toBe("me.jpg");
    const preview = await screen.findByAltText("me.jpg");
    await waitFor(() => expect(preview.getAttribute("src")).toContain("data:"));
    fireEvent.click(container.querySelector(".delete")!);
    expect(onImageRemoved).toHaveBeenCalled();
    expect(container.querySelector("input[type=file]")).toBeTruthy();
  });
});

describe("InfiniteScroll", () => {
  const rect = (top: number) =>
    jest
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockReturnValue({ top } as any);
  afterEach(() => jest.restoreAllMocks());

  it("loads more when the sentinel is near the viewport", () => {
    rect(0);
    const onLoadMore = jest.fn();
    render(
      <InfiniteScroll
        hasMore={true}
        isLoading={false}
        onLoadMore={onLoadMore}
        className="c"
        style={{}}
      >
        rows
      </InfiniteScroll>,
    );
    fireEvent.scroll(window);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("does nothing while loading, when nothing is left, or when far away", () => {
    const onLoadMore = jest.fn();
    rect(0);
    const loading = render(
      <InfiniteScroll
        hasMore={true}
        isLoading={true}
        onLoadMore={onLoadMore}
      />,
    );
    fireEvent.scroll(window);
    loading.unmount();
    const done = render(
      <InfiniteScroll
        hasMore={false}
        isLoading={false}
        onLoadMore={onLoadMore}
      />,
    );
    fireEvent.scroll(window);
    done.unmount();
    rect(100000);
    render(
      <InfiniteScroll
        hasMore={true}
        isLoading={false}
        onLoadMore={onLoadMore}
      />,
    );
    fireEvent(window, new Event("resize"));
    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it("stops listening after unmount", () => {
    rect(0);
    const onLoadMore = jest.fn();
    const view = render(
      <InfiniteScroll
        hasMore={true}
        isLoading={false}
        onLoadMore={onLoadMore}
      />,
    );
    view.unmount();
    fireEvent.scroll(window);
    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it("supports a render prop and a wrapper component", () => {
    const view = render(
      <InfiniteScroll
        hasMore={false}
        isLoading={false}
        onLoadMore={jest.fn()}
        render={({ sentinel, children }: any) => (
          <section data-testid="r">
            {children}
            {sentinel}
          </section>
        )}
      >
        inside
      </InfiniteScroll>,
    );
    expect(screen.getByTestId("r").textContent).toBe("inside");
    view.unmount();
    const Wrapper = ({ sentinel, children, className }: any) => (
      <article className={className} data-testid="w">
        {children}
        {sentinel}
      </article>
    );
    render(
      <InfiniteScroll
        hasMore={false}
        isLoading={false}
        onLoadMore={jest.fn()}
        component={Wrapper}
        className="k"
      >
        wrapped
      </InfiniteScroll>,
    );
    expect(screen.getByTestId("w").className).toBe("k");
  });
});

describe("PrivateRoute", () => {
  const mount = (store: any) =>
    render(
      <MemoryRouter initialEntries={["/secret"]}>
        <PrivateRoute
          userStore={store}
          path="/secret"
          render={() => <div>secret page</div>}
        />
        <Route exact path="/" render={() => <div>home</div>} />
        <Route
          path="/login/:id"
          render={({ match }) => <div>login {match.params.id}</div>}
        />
      </MemoryRouter>,
    );

  it("shows the page to a signed in user", () => {
    mount({ isLoggedIn: true });
    expect(screen.getByText("secret page")).toBeTruthy();
  });

  it("sends a signed out user home", () => {
    mount({ isLoggedIn: false, loginMethod: LoginMethod.EMAIL });
    expect(screen.getByText("home")).toBeTruthy();
  });

  it("sends a company id user to their company login", () => {
    mount({
      isLoggedIn: false,
      loginMethod: LoginMethod.COMPANY,
      companyId: "co9",
    });
    expect(screen.getByText("login co9")).toBeTruthy();
  });
});

describe("SentryErrorBoundary", () => {
  const Boom = () => {
    throw new Error("render failed");
  };

  it("renders children when nothing fails", () => {
    render(
      <SentryErrorBoundary userStore={{ logout: jest.fn() } as any}>
        <p>fine</p>
      </SentryErrorBoundary>,
    );
    expect(screen.getByText("fine")).toBeTruthy();
  });

  it("reports the error, logs the user out and offers a feedback link", () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const logout = jest.fn();
    render(
      <SentryErrorBoundary userStore={{ logout } as any}>
        <Boom />
      </SentryErrorBoundary>,
    );
    expect(Sentry.captureException).toHaveBeenCalled();
    expect(logout).toHaveBeenCalled();
    fireEvent.click(screen.getByText("Report feedback"));
    expect(Sentry.showReportDialog).toHaveBeenCalled();
    jest.restoreAllMocks();
  });
});

describe("small components", () => {
  it("shows the tooltip text on hover and hides it again", async () => {
    render(
      <Tooltip id="t" placement="top" text="Helpful">
        <button>hover me</button>
      </Tooltip>,
    );
    const target = screen.getByText("hover me").parentElement!;
    fireEvent.mouseEnter(target);
    expect(await screen.findByText("Helpful")).toBeTruthy();
    fireEvent.mouseLeave(target);
    await waitFor(() => expect(screen.queryByText("Helpful")).toBeNull());
    await act(async () => {
      fireEvent.focus(screen.getByText("hover me"));
    });
    expect(await screen.findByText("Helpful")).toBeTruthy();
    fireEvent.blur(screen.getByText("hover me"));
  });

  it("shows the licenses link", () => {
    render(<Policies />);
    expect(screen.getByText("Licenses").getAttribute("href")).toContain(
      "/licenses.html",
    );
  });

  it("renders the error pages", () => {
    render(<NotFound />);
    expect(screen.getByText("404")).toBeTruthy();
    render(<ServerError />);
    expect(screen.getByText("500")).toBeTruthy();
  });
});
