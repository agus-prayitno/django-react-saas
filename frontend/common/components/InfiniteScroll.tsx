import * as React from "react";

import { throttle } from "lodash";

export interface InfiniteScrollProps {
  /**
   * Does the resource have more entities
   */
  hasMore: boolean;

  /**
   * Should show loading
   */
  isLoading: boolean;

  /**
   * Callback to load more entities
   */
  onLoadMore: () => void;

  /**
   * Scroll threshold
   */
  threshold?: number;

  /**
   * Throttle rate
   */
  throttle?: number;

  /** Children */
  children?: any;

  /**
   * Callback for convenient inline rendering and wrapping
   */
  render?: (a: object) => any;

  /**
   * A React component to act as wrapper
   */
  component?: any;

  /**
   * Classes to append
   */
  className?: string;

  /**
   * Styles to append
   */
  style?: any;
}

export class InfiniteScroll extends React.Component<InfiniteScrollProps, {}> {
  public static defaultProps: Pick<
    InfiniteScrollProps,
    "threshold" | "throttle"
  > = {
    threshold: 100,
    throttle: 64,
  };
  private sentinel: HTMLDivElement | null = null;
  private scrollHandler!: () => void;
  private resizeHandler!: () => void;

  componentDidMount() {
    this.scrollHandler = throttle(this.checkWindowScroll, this.props.throttle);
    this.resizeHandler = throttle(this.checkWindowScroll, this.props.throttle);

    window.addEventListener("scroll", this.scrollHandler);
    window.addEventListener("resize", this.resizeHandler);
  }

  componentWillUnmount() {
    window.removeEventListener("scroll", this.scrollHandler);
    window.removeEventListener("resize", this.resizeHandler);
  }

  checkWindowScroll = () => {
    if (this.props.isLoading) {
      return;
    }

    if (
      this.props.hasMore &&
      this.sentinel!.getBoundingClientRect().top - window.innerHeight <
        this.props.threshold!
    ) {
      this.props.onLoadMore();
    }
  };

  render() {
    const sentinel = (
      <div
        ref={(i) => {
          this.sentinel = i;
        }}
      />
    );

    if (this.props.render) {
      return this.props.render({
        sentinel,
        // tslint:disable-next-line: object-literal-sort-keys
        children: this.props.children,
      });
    }

    if (this.props.component) {
      const Container = this.props.component;
      return (
        <Container
          sentinel={sentinel}
          className={this.props.className}
          style={this.props.style}
        >
          {this.props.children}
        </Container>
      );
    }

    return (
      <div className={this.props.className} style={this.props.style}>
        {this.props.children}
        {sentinel}
      </div>
    );
  }
}

export default InfiniteScroll;
