export function validRepository(name: string) {
  return /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/(?!\.{1,2}$)[a-zA-Z0-9._-]{1,100}$/.test(
    name,
  );
}
export function validRef(name: string) {
  return (
    name.length > 0 &&
    name.length <= 255 &&
    !/[\s\p{Cc}~^:?*[\\]/u.test(name) &&
    !name.includes("..") &&
    !name.includes("@{") &&
    !name.startsWith("-") &&
    name !== "@" &&
    name
      .split("/")
      .every(
        (part) =>
          part &&
          !part.startsWith(".") &&
          !part.endsWith(".") &&
          !part.endsWith(".lock"),
      )
  );
}
