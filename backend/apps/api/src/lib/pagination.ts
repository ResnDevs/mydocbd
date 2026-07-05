export function parsePagination(
  query: { page?: string; limit?: string; offset?: string },
  defaultLimit = 50,
  maxLimit = 500,
) {
  const limit = Math.min(Math.max(Number(query.limit) || defaultLimit, 1), maxLimit);
  const page = Math.max(Number(query.page) || 1, 1);
  const offset =
    query.offset !== undefined ? Math.max(Number(query.offset) || 0, 0) : (page - 1) * limit;
  return { limit, offset, page };
}

export function paginatedResponse<T>(items: T[], total: number, limit: number, offset: number) {
  return {
    items,
    total,
    limit,
    offset,
    page: Math.floor(offset / limit) + 1,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    hasMore: offset + items.length < total,
  };
}
