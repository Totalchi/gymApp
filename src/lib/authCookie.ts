/** Leest alleen de lokale gebruikers-id uit de sessiecookie. Geen controle van de login. */
export function cookieOwner(cookies: string, key: string) {
  try {
    const parts = new Map(
      cookies.split(";").map((part) => {
        const at = part.indexOf("=");
        return [part.slice(0, at).trim(), decodeURIComponent(part.slice(at + 1).trim())] as const;
      }),
    );
    let raw = parts.get(key) ?? "";
    // Grote sessies worden over genummerde cookies verdeeld.
    if (!raw) for (let i = 0; parts.has(key + "." + i); i++) raw += parts.get(key + "." + i);
    if (!raw) return "";
    if (raw.startsWith("base64-")) {
      const binary = atob(raw.slice(7).replace(/-/g, "+").replace(/_/g, "/"));
      raw = new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
    }
    const id = JSON.parse(raw).user?.id;
    return typeof id === "string" ? id : "";
  } catch {
    return "";
  }
}
