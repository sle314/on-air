/** Adds `by`, one unless given, to `key`'s count. */
export const tally = <K>(counts: Map<K, number>, key: K, by = 1): void => {
  counts.set(key, (counts.get(key) ?? 0) + by);
};

/** How often the songs aired, all together. */
export const airingsOf = (songs: { plays: number }[]) =>
  songs.reduce((sum, song) => sum + song.plays, 0);
