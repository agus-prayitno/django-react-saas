import * as common from "./Common";
// import "jest";

const findComponentById = (id) => {
  const componentId = id;
  return () => common.wrapper.find(`${componentId}`);
};

const simulateChange = (locateComponent, value, event = "change") => {
  const component = locateComponent();
  if (component.length > 0) {
    component.simulate(event, { target: { value } });
  }
};

const userFillsTheForm = () => {
  common.createFn.mockReset();
  simulateChange(findComponentById("input#formGridEmployeeNumber"), "11111");
  simulateChange(findComponentById("input#formGridFirstName"), "Miserable");
  simulateChange(findComponentById("input#formGridLastName"), "Trooper");
  simulateChange(findComponentById("input#formGridHiraganaFirstName"), "めい");
  simulateChange(findComponentById("input#formGridHiraganaLastName"), "せい");
  simulateChange(
    findComponentById("input#formGridEmail"),
    "trooper@example.test",
  );
  simulateChange(findComponentById("input#formGridGender"), "Male");
  simulateChange(findComponentById("input#formGridBirthday"), "1999/09/09");
  simulateChange(findComponentById("input#formGridPosition"), "trooper");
  simulateChange(
    findComponentById("input#formGridDepartment"),
    "in a galaxy far far away...",
  );
  simulateChange(findComponentById("input#formGridHireDate"), "2018/01/01");
  simulateChange(
    findComponentById("input#formGridMemo"),
    "not enough midi-chlorians",
  );
};

const userSavesTheForm = () => {
  simulateChange(findComponentById("button#submitButton"), "", "click");
};

const userClearsField = (id) => {
  simulateChange(findComponentById(id), "");
  userSavesTheForm();
};

const validation = (validationResult) => {
  const results = common.validationHandler.mock.results;
  expect(results[results.length - 1].value).toBe(validationResult);
};

const disabling = (disablingResult) => {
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

const createRequestFails = () => {
  common.createFn.mockImplementation(() => {
    throw new Error("Error");
  });
  userSavesTheForm();
};

describe("<UserDetail> saving", () => {
  describe("fails", () => {
    beforeEach(() => {
      // Given
      userFillsTheForm();
    });
    it("when first name is missing", () => {
      // When
      userClearsField("input#formGridFirstName");
      // Then
      validation(common.fails);
    });
    it("when last name is missing", () => {
      // When
      userClearsField("input#formGridLastName");
      // Then
      validation(common.fails);
    });
    it("when email is missing", () => {
      // When
      userClearsField("input#formGridEmail");
      // Then
      validation(common.fails);
    });
  });

  describe("succeeds", () => {
    beforeEach(() => {
      // Given
      userFillsTheForm();
    });
    it("when first hiragana is missing", () => {
      // When
      userClearsField("input#formGridHiraganaFirstName");
      // Then
      validation(common.succeeds);
    });
    it("when last hiragana is missing", () => {
      // When
      userClearsField("input#formGridHiraganaLastName");
      // Then
      validation(common.succeeds);
    });
    it("when gender is missing", () => {
      // When
      userClearsField("input#formGridGender");
      // Then
      validation(common.succeeds);
    });
    it("when birthday is missing", () => {
      // When
      userClearsField("input#formGridBirthday");
      // Then
      validation(common.succeeds);
    });
    it("when position is missing", () => {
      // When
      userClearsField("input#formGridPosition");
      // Then
      validation(common.succeeds);
    });
    it("when department is missing", () => {
      // When
      userClearsField("input#formGridDepartment");
      // Then
      validation(common.succeeds);
    });
    it("when hire date is missing", () => {
      // When
      userClearsField("input#formGridHireDate");
      // Then
      validation(common.succeeds);
    });
    it("when memo is missing", () => {
      // When
      userClearsField("input#formGridMemo");
      // Then
      validation(common.succeeds);
    });
  });

  describe("disables the button", () => {
    beforeEach(() => {
      // Given
      userFillsTheForm();
    });
    it("while waiting for response", () => {
      // When
      userSavesTheForm();
      // Then
      disabling(common.triggered);
    });
  });

  describe("enables the button", () => {
    beforeEach(() => {
      // Given
      userFillsTheForm();
    });
    it("when the request fails", () => {
      // When
      userSavesTheForm();
      // Then
      disabling(common.removed);
    });
  });
});

describe("<UserDetail> failed saving", () => {
  beforeEach(() => {
    // Given
    userFillsTheForm();
  });
  afterEach(() => {
    common.createFn.mockReset();
    common.historyFn.mockReset();
  });
  it("does not call the API to save the user", () => {
    // When
    userClearsField("input#formGridFirstName");
    // Then
    userServiceDoesNotCallCreate();
  });

  it("does not redirect to the company list", () => {
    // When
    userClearsField("input#formGridFirstName");
    // Then
    expect(common.historyFn).not.toHaveBeenCalled();
  });

  it("shows an error message if request failed", () => {
    // When
    createRequestFails();
    // Then
    thePageShowsAnError();
  });
});

describe("<UserDetail> successful saving", () => {
  beforeEach(() => {
    // Given
    userFillsTheForm();
  });
  it("calls the API to save the user", () => {
    // When
    userSavesTheForm();
    // Then
    userServiceCallsCreate();
  });

  it("redirects to the company list", () => {
    // When
    userSavesTheForm();
    // Then
    expect(common.historyFn).toHaveBeenCalled();
  });
});
