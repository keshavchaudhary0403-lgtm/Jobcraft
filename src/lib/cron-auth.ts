/** Requests from Vercel Cron or the Mac catch-up carry "Authorization: Bearer <CRON_SECRET>". */
export function cronAllowed(req: Request) {
  const secret = process.env.CRON_SECRET;
  return !!secret && req.headers.get("authorization") === `Bearer ${secret}`;
}
