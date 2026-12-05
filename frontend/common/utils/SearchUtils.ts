export const hasMorePages = (
  total: number,
  page: number,
  resultsPerPage: number,
) => {
  return total - page * resultsPerPage > 0;
};
