import { BSON, ObjectId } from "mongodb";
export function encode(value: unknown): unknown {
  if (value instanceof ObjectId) return { $oid: value.toHexString() };
  if (value instanceof Date) return { $date: value.toISOString() };
  if (value instanceof BSON.Timestamp) throw Error();
  if (value instanceof BSON.Long) return { $numberLong: value.toString() };
  if (value instanceof BSON.Decimal128)
    return { $numberDecimal: value.toString() };
  if (typeof value === "number" && !Number.isFinite(value)) throw Error();
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === "object") {
    if (Object.getPrototypeOf(value) !== Object.prototype) throw Error();
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => {
        if (Object.hasOwn(Object.prototype, key) || key === "prototype")
          throw Error();
        return [key, encode(v)];
      }),
    );
  }
  return value;
}
