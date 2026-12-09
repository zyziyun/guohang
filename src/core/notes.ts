// Primary links for product context notes. The note text itself lives in messages/<locale>.json under "notes".
// The links live in notes.json, so the weekly freshness check reads the same list the pages show.
import data from './notes.json';
export type NoteLinks = { links: { label: string; url: string; date: string }[] };
export const NOTES: Record<string, NoteLinks> = data.notes;
