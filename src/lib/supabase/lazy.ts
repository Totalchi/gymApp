/**
 * De databasebibliotheek is zwaar en meestal pas na een tik nodig. Zo wordt ze
 * apart opgehaald in plaats van bij elke paginastart. Kan falen zonder verbinding.
 */
export async function openDb() {
  const { createClient } = await import("./client");
  return createClient();
}
