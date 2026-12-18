import * as common from "./Common";
// import "jest";

const findComponentById = (id: string) => {
  const componentId = id;
  return () => common.wrapper.find(`${componentId}`);
};

const simulateChange = async (
  locateComponent: () => any,
  value: string,
  event = "change",
) => {
  const component = locateComponent();
  if (component.length > 0) {
    await component.simulate(event, { target: { value } });
  }
};

const userFillsTheForm = async () => {
  common.createFn.mockReset();
  await simulateChange(
    findComponentById("input#formGridEmployeeNumber"),
    "11111",
  );
  await simulateChange(
    findComponentById("input#formGridFirstName"),
    "Miserable",
  );
  await simulateChange(findComponentById("input#formGridLastName"), "Trooper");
  await simulateChange(
    findComponentById("input#formGridHiraganaFirstName"),
    "めい",
  );
  await simulateChange(
    findComponentById("input#formGridHiraganaLastName"),
    "せい",
  );
  await simulateChange(
    findComponentById("input#formGridEmail"),
    "trooper@example.test",
  );
  await simulateChange(findComponentById("input#formGridGender"), "Male");
  await simulateChange(
    findComponentById("input#formGridBirthday"),
    "1999/09/09",
  );
  await simulateChange(findComponentById("input#formGridPosition"), "trooper");
  await simulateChange(
    findComponentById("input#formGridDepartment"),
    "in a galaxy far far away...",
  );
  await simulateChange(
    findComponentById("input#formGridHireDate"),
    "2018/01/01",
  );
  await simulateChange(
    findComponentById("input#formGridMemo"),
    "not enough midi-chlorians",
  );
};

const userSavesTheForm = async () => {
  await simulateChange(findComponentById("button#submitButton"), "", "click");
};

const userClearsField = async (id: string) => {
  await simulateChange(findComponentById(id), "");
  await userSavesTheForm();
};

const validation = (validationResult: boolean) => {
  const results = common.validationHandler.mock.results;
  expect(results[results.length - 1].value).toBe(validationResult);
};

const disabling = (disablingResult: boolean) => {
  expect(common.disablingHandler).toHaveBeenCalledWith(disablingResult);
};

const userServiceCallsCreate = () => {
  expect(common.createFn).toHaveBeenCalled();
};

const userServiceDoesNotCallCreate = () => {
  expect(common.createFn).not.toHaveBeenCalled();
};

const thePageShowsAnError = () => {
  expect(common.errorHandler).toHaveBeenCalled();
};

const createRequestFails = async () => {
  common.createFn.mockImplementation(() => {
    throw new Error("Error");
  });
  await userSavesTheForm();
};

describe("<UserDetail> saving", () => {
  describe("fails", () => {
    beforeEach(async () => {
      // Given
      await userFillsTheForm();
    });
    it("when first name is missing", async () => {
      // When
      await userClearsField("input#formGridFirstName");
      // Then
      validation(common.fails);
    });
    it("when last name is missing", async () => {
      // When
      await userClearsField("input#formGridLastName");
      // Then
      validation(common.fails);
    });
    it("when email is missing", async () => {
      // When
      await userClearsField("input#formGridEmail");
      // Then
      validation(common.fails);
    });
  });

  describe("succeeds", () => {
    beforeEach(async () => {
      // Given
      await userFillsTheForm();
    });
    it("when first hiragana is missing", async () => {
      // When
      await userClearsField("input#formGridHiraganaFirstName");
      // Then
      validation(common.succeeds);
    });
    it("when last hiragana is missing", async () => {
      // When
      await userClearsField("input#formGridHiraganaLastName");
      // Then
      validation(common.succeeds);
    });
    it("when gender is missing", async () => {
      // When
      await userClearsField("input#formGridGender");
      // Then
      validation(common.succeeds);
    });
    it("when birthday is missing", async () => {
      // When
      await userClearsField("input#formGridBirthday");
      // Then
      validation(common.succeeds);
    });
    it("when position is missing", async () => {
      // When
      await userClearsField("input#formGridPosition");
      // Then
      validation(common.succeeds);
    });
    it("when department is missing", async () => {
      // When
      await userClearsField("input#formGridDepartment");
      // Then
      validation(common.succeeds);
    });
    it("when hire date is missing", async () => {
      // When
      await userClearsField("input#formGridHireDate");
      // Then
      validation(common.succeeds);
    });
    it("when memo is missing", async () => {
      // When
      await userClearsField("input#formGridMemo");
      // Then
      validation(common.succeeds);
    });
  });

  describe("disables the button", () => {
    beforeEach(async () => {
      // Given
      await userFillsTheForm();
    });
    it("while waiting for response", async () => {
      // When
      await userSavesTheForm();
      // Then
      disabling(common.triggered);
    });
  });

  describe("enables the button", () => {
    beforeEach(async () => {
      // Given
      await userFillsTheForm();
    });
    it("when the request fails", async () => {
      // When
      await userSavesTheForm();
      // Then
      disabling(common.removed);
    });
  });
});

describe("<UserDetail> failed saving", () => {
  beforeEach(async () => {
    // Given
    await userFillsTheForm();
  });
  afterEach(() => {
    common.createFn.mockReset();
    common.historyFn.mockReset();
  });
  it("does not call the API to save the user", async () => {
    // When
    await userClearsField("input#formGridFirstName");
    // Then
    userServiceDoesNotCallCreate();
  });

  it("does not redirect to the company list", async () => {
    // When
    await userClearsField("input#formGridFirstName");
    // Then
    expect(common.historyFn).not.toHaveBeenCalled();
  });

  it("shows an error message if request failed", async () => {
    // When
    await createRequestFails();
    // Then
    thePageShowsAnError();
  });
});

describe("<UserDetail> successful saving", () => {
  beforeEach(async () => {
    // Given
    await userFillsTheForm();
  });
  it("calls the API to save the user", async () => {
    // When
    await userSavesTheForm();
    // Then
    userServiceCallsCreate();
  });

  it("redirects to the company list", async () => {
    // When
    await userSavesTheForm();
    // Then
    expect(common.historyFn).toHaveBeenCalled();
  });
});
