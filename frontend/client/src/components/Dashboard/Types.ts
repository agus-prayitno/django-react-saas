import {
  Scale,
  OptionalOffsetType,
  IDataResponse,
} from "_common/services/GraphService";

export type FetchDataFunction<T> = (
  scale: Scale,
  offset: OptionalOffsetType,
) => Promise<IDataResponse<T[]>>;

// Unknown type, make a typedef to any for future refactoring.
export type ChartJSConfigType = any;
