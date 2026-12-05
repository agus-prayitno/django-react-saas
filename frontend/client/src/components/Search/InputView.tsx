import React from "react";
import { InputGroup, FormControl, Button } from "react-bootstrap";

import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { Tooltip } from "_common/components/Tooltip";

import style from "./InputView.module.scss";

interface IPropsType {
  className?: string;
  searchText: string;
  showClearTextButton: boolean;
  showFilterButton: boolean;

  onChangeText(event: any): void;
  onClearSearch(event: React.MouseEvent<HTMLButtonElement>): void;
  onOpenFilter(event: React.MouseEvent<HTMLButtonElement>): void;
}

export function InputView(props: IPropsType): JSX.Element {
  return (
    <InputGroup className={`${style.searchBar} ${props.className || ""}`}>
      <FormControl
        placeholder={window.gettext("Type a name, email or department")}
        aria-label={window.gettext("Search")}
        aria-describedby="basic-addon2"
        onChange={props.onChangeText}
        value={props.searchText}
      />
      <InputGroup.Append>
        {/* Display X button only if there is some search text */}
        {props.showClearTextButton && (
          <Tooltip
            id="tooltip-clear"
            placement="bottom"
            text={window.gettext("TOOLTIP.SEARCH_CLEAR")}
          >
            <Button
              variant="outline-secondary"
              onClick={props.onClearSearch}
              disabled={!props.showClearTextButton}
            >
              <FontAwesomeIcon icon={"fa-times"} />
            </Button>
          </Tooltip>
        )}

        {/* Enable filter button only if there are some departments in the search results */}
        <Tooltip
          id="tooltip-filter"
          placement="bottom"
          text={window.gettext("TOOLTIP.SEARCH_FILTER")}
        >
          <Button
            className="filterButton"
            variant="outline-secondary"
            disabled={!props.showFilterButton}
            onClick={props.onOpenFilter}
          >
            <FontAwesomeIcon
              icon={`${props.showFilterButton ? "fas" : ""} fa-filter`}
            />
          </Button>
        </Tooltip>
      </InputGroup.Append>
    </InputGroup>
  );
}
