export const paginate = async (query, { page, limit }, sort) => {
  const [items, total] = await Promise.all([
    query.sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    query.model.countDocuments(query.getFilter()),
  ]);

  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};
