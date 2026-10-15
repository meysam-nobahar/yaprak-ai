import { createHash } from 'node:crypto'

/** A short fingerprint of the two texts: what a customer accepted is recorded by this, so a later edit is visible. */
export const legalVersion = (l: { terms: string; privacy: string }) => createHash('sha1').update(`${l.terms}\n${l.privacy}`).digest('hex').slice(0, 8)
