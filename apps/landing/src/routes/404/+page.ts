// No hydration: Caddy serves this page at whatever URL was missing, and the client router would
// re-render it there as an unknown route (with the header and footer the 404 card leaves out).
export const csr = false;
