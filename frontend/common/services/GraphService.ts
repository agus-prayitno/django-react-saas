import { ISessionService } from "./SessionService";
import { ROUTES } from "../Routes";

export enum Scale {
  Monthly = "monthly",
  Weekly = "weekly",
}

export type OffsetType = number;
export type OptionalOffsetType = OffsetType | null;

export interface IDataResponse<T> {
  data: T;
  next: OptionalOffsetType;
  offset: OffsetType;
  prev: OptionalOffsetType;
  range_name: string;
  source_name: string;
}

export type StatisticData = {
  count: number;
  label: string;
  rating: number;
};

export type StatisticDataResponse = IDataResponse<StatisticData[]>;

export type RatingData = {
  label: string;
  ratings: number[];
};

export type RatingDataResponse = IDataResponse<RatingData[]>;

export type CountData = {
  count: number;
  label: string;
};

export type CountDataResponse = IDataResponse<CountData[]>;

type RequestParams = {
  offset?: OffsetType;
  scale: Scale;
};

export interface IGraphService {
  getStats(
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<StatisticDataResponse>;
  getUserStats(
    uuid: string,
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<StatisticDataResponse>;
  getRatings(
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<RatingDataResponse>;
  getCounts(
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<CountDataResponse>;
}

export class GraphService implements IGraphService {
  private session: ISessionService;

  constructor(session: ISessionService) {
    this.session = session;
  }

  async getStats(
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<StatisticDataResponse> {
    const args: RequestParams = {
      scale,
    };
    if (offset) {
      args.offset = offset;
    }
    const rv = await this.session.get(ROUTES.GRAPH.STATS(), true, args);
    return rv.json();
  }

  async getUserStats(
    uuid: string,
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<StatisticDataResponse> {
    const args: RequestParams = {
      scale,
    };
    if (offset) {
      args.offset = offset;
    }
    const rv = await this.session.get(ROUTES.GRAPH.STATS(uuid), true, args);
    return rv.json();
  }

  async getRatings(
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<RatingDataResponse> {
    const args: RequestParams = {
      scale,
    };
    if (offset) {
      args.offset = offset;
    }
    const rv = await this.session.get(ROUTES.GRAPH.RATINGS, true, args);
    return rv.json();
  }

  async getCounts(
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<CountDataResponse> {
    const args: RequestParams = {
      scale,
    };
    if (offset) {
      args.offset = offset;
    }
    const rv = await this.session.get(ROUTES.GRAPH.COUNTS, true, args);
    return rv.json();
  }
}
