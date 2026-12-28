// A file of an older version that is not there any more. Without this the "not found" would be kept for a year like the
// files themselves (vercel.json), and stay broken after going back to that version.
export default function handler(_req: unknown, res: { setHeader(k: string, v: string): void; status(n: number): { send(s: string): void } }) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.status(404).send('Not found')
}
