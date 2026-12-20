// Construct a fresh query for every page so range/order cannot accumulate.
// A partial export or a partial record history must never look complete.
export async function allPages<T>(
  load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  size = 500,
) {
  const rows: T[] = [];
  if (!Number.isInteger(size) || size <= 0) throw Error("Invalid page size");
  for (let offset = 0; ; offset += size) {
    const { data, error } = await load(offset, offset + size - 1);
    if (error || !data) throw Error("Incomplete history");
    rows.push(...data);
    if (data.length < size) return rows;
  }
}
