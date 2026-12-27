import { bigint, boolean, check, date, doublePrecision, foreignKey, index, integer, jsonb, pgTable, pgView, primaryKey, smallint, text, timestamp, unique } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const albumSongTracks = pgTable("album_song_tracks", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	albumId: bigint("album_id", { mode: "number" }).notNull(),
	ord: integer().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.trackId],
			foreignColumns: [tracks.id],
			name: "album_song_tracks_track_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.albumId, table.ord],
			foreignColumns: [albumSongs.albumId, albumSongs.ord],
			name: "album_song_tracks_album_id_ord_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.albumId, table.ord, table.trackId], name: "album_song_tracks_pkey"}),
]);

export const albumSongs = pgTable("album_songs", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	albumId: bigint("album_id", { mode: "number" }).notNull(),
	ord: integer().notNull(),
	title: text().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.albumId],
			foreignColumns: [albums.id],
			name: "album_songs_album_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.albumId, table.ord], name: "album_songs_pkey"}),
]);

export const albums = pgTable("albums", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "albums_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	seriesId: bigint("series_id", { mode: "number" }).notNull(),
	sourceId: text("source_id").notNull(),
	title: text().notNull(),
	released: text(),
	ord: integer().notNull(),
	kind: text().default('album').notNull(),
}, (table) => [
	foreignKey({
			columns: [table.seriesId],
			foreignColumns: [series.id],
			name: "albums_series_id_fkey"
		}).onDelete("cascade"),
	unique("albums_series_id_source_id_key").on(table.seriesId, table.sourceId),
	check("albums_kind_check", sql`kind = ANY (ARRAY['album'::text, 'ep'::text])`),
]);

export const analysisRuns = pgTable("analysis_runs", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	episodeId: bigint("episode_id", { mode: "number" }).primaryKey().notNull(),
	params: jsonb().notNull(),
	clips: integer().notNull(),
	failed: integer().notNull(),
	recall: doublePrecision(),
	precision: doublePrecision(),
	loadedAt: timestamp("loaded_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	clipsFromIndex: integer("clips_from_index").default(0).notNull(),
	failedAt: doublePrecision("failed_at").array().default([]).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.episodeId],
			foreignColumns: [events.id],
			name: "analysis_runs_episode_id_fkey"
		}).onDelete("cascade"),
]);

export const artistCountries = pgTable("artist_countries", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	artistId: bigint("artist_id", { mode: "number" }).notNull(),
	country: text().notNull(),
	former: boolean().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.artistId],
			foreignColumns: [artists.id],
			name: "artist_countries_artist_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.artistId, table.country], name: "artist_countries_pkey"}),
]);

export const artistExternalIds = pgTable("artist_external_ids", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	artistId: bigint("artist_id", { mode: "number" }).notNull(),
	provider: text().notNull(),
	externalId: text("external_id").notNull(),
}, (table) => [
	foreignKey({
			columns: [table.artistId],
			foreignColumns: [artists.id],
			name: "artist_external_ids_artist_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.artistId, table.provider], name: "artist_external_ids_pkey"}),
	unique("artist_external_ids_provider_external_id_key").on(table.externalId, table.provider),
]);

export const artistImages = pgTable("artist_images", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	artistId: bigint("artist_id", { mode: "number" }).primaryKey().notNull(),
	url: text().notNull(),
	pageUrl: text("page_url").notNull(),
	source: text().notNull(),
	author: text(),
	licence: text(),
	licenceUrl: text("licence_url"),
	kind: text().default('photo').notNull(),
}, (table) => [
	foreignKey({
			columns: [table.artistId],
			foreignColumns: [artists.id],
			name: "artist_images_artist_id_fkey"
		}).onDelete("cascade"),
	check("artist_images_kind_check", sql`kind = ANY (ARRAY['photo'::text, 'logo'::text])`),
]);

export const artists = pgTable("artists", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "artists_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	key: text().notNull(),
	name: text().notNull(),
	nameKey: text("name_key").notNull(),
	country: text(),
	slug: text(),
}, (table) => [
	index("artists_name_key").using("btree", table.nameKey.asc().nullsLast().op("text_ops")),
	unique("artists_key_key").on(table.key),
	unique("artists_slug_key").on(table.slug),
]);

export const cities = pgTable("cities", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "cities_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: text().notNull(),
	state: text(),
	country: text(),
	source: text().notNull(),
	externalId: text("external_id").notNull(),
}, (table) => [
	unique("cities_source_external_id_key").on(table.externalId, table.source),
]);

export const concertMarks = pgTable("concert_marks", {
	person: text().notNull(),
	source: text().notNull(),
	externalId: text("external_id").notNull(),
	markedAt: timestamp("marked_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	primaryKey({ columns: [table.externalId, table.person, table.source], name: "concert_marks_pkey"}),
]);

export const countedEvents = pgView("counted_events", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	seriesId: bigint("series_id", { mode: "number" }),
	kind: text(),
}).as(sql`SELECT id, series_id, kind FROM events e WHERE kind = 'radio'::text AND (EXISTS ( SELECT FROM analysis_runs r WHERE r.episode_id = e.id)) OR kind = 'concert'::text AND (EXISTS ( SELECT FROM live_plays p WHERE p.event_id = e.id))`);

export const detections = pgTable("detections", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "detections_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	eventId: bigint("event_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }).notNull(),
	startS: doublePrecision("start_s").notNull(),
	endS: doublePrecision("end_s").notNull(),
	hits: integer().notNull(),
}, (table) => [
	index("detections_event_start").using("btree", table.eventId.asc().nullsLast().op("float8_ops"), table.startS.asc().nullsLast().op("float8_ops")),
	index("detections_track").using("btree", table.trackId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.eventId],
			foreignColumns: [events.id],
			name: "detections_event_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.trackId],
			foreignColumns: [tracks.id],
			name: "detections_track_id_fkey"
		}),
	check("detections_check", sql`end_s >= start_s`),
	check("detections_hits_check", sql`hits > 0`),
]);

export const eventSets = pgTable("event_sets", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	eventId: bigint("event_id", { mode: "number" }).notNull(),
	number: smallint().notNull(),
	name: text(),
	encore: smallint(),
}, (table) => [
	foreignKey({
			columns: [table.eventId],
			foreignColumns: [events.id],
			name: "event_sets_event_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.eventId, table.number], name: "event_sets_pkey"}),
	check("event_sets_encore_check", sql`encore > 0`),
]);

export const eventSongs = pgTable("event_songs", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	eventId: bigint("event_id", { mode: "number" }).notNull(),
	position: smallint().notNull(),
	setNumber: smallint("set_number").notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }),
	title: text().notNull(),
	artist: text(),
	tape: boolean().default(false).notNull(),
	guest: text(),
	note: text(),
}, (table) => [
	index("event_songs_track").using("btree", table.trackId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.trackId],
			foreignColumns: [tracks.id],
			name: "event_songs_track_id_fkey"
		}),
	foreignKey({
			columns: [table.eventId, table.setNumber],
			foreignColumns: [eventSets.eventId, eventSets.number],
			name: "event_songs_event_id_set_number_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.eventId, table.position], name: "event_songs_pkey"}),
]);
export const recordings = pgView("recordings", {	recording: text(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }),
	title: text(),
	artist: text(),
	album: text(),
	coverUrl: text("cover_url"),
	previewUrl: text("preview_url"),
}).as(sql`SELECT DISTINCT ON (recording) recording, id AS track_id, title, artist, album, cover_url, preview_url FROM tracks WHERE recording IS NOT NULL ORDER BY recording, (cover_url IS NULL), id`);

export const events = pgTable("events", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "events_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	seriesId: bigint("series_id", { mode: "number" }),
	source: text().notNull(),
	externalId: text("external_id").notNull(),
	url: text(),
	title: text().notNull(),
	publishedAt: timestamp("published_at", { withTimezone: true, mode: 'string' }),
	airedOn: date("aired_on"),
	durationS: doublePrecision("duration_s"),
	tags: text().array().default([""]).notNull(),
	imageUrl: text("image_url"),
	kind: text().default('radio').notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	venueId: bigint("venue_id", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	tourId: bigint("tour_id", { mode: "number" }),
	dayOrder: smallint("day_order"),
	note: text(),
}, (table) => [
	index("events_series_aired").using("btree", table.seriesId.asc().nullsLast().op("date_ops"), table.airedOn.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.seriesId],
			foreignColumns: [series.id],
			name: "events_series_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.venueId],
			foreignColumns: [venues.id],
			name: "events_venue_id_fkey"
		}),
	foreignKey({
			columns: [table.tourId],
			foreignColumns: [tours.id],
			name: "events_tour_id_fkey"
		}).onDelete("set null"),
	unique("events_source_external_id_key").on(table.externalId, table.source),
	check("events_kind_check", sql`kind = ANY (ARRAY['radio'::text, 'concert'::text])`),
	check("events_radio_check", sql`(kind <> 'radio'::text) OR ((published_at IS NOT NULL) AND (duration_s IS NOT NULL))`),
	check("events_radio_url_check", sql`(kind <> 'radio'::text) OR (url IS NOT NULL)`),
	check("events_source_has_no_colon", sql`POSITION((':'::text) IN (source)) = 0`),
]);

export const favorites = pgTable("favorites", {
	person: text().notNull(),
	kind: text().notNull(),
	ref: text().notNull(),
	favoritedAt: timestamp("favorited_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	primaryKey({ columns: [table.kind, table.person, table.ref], name: "favorites_pkey"}),
	check("favorites_kind_check", sql`kind = ANY (ARRAY['song'::text, 'artist'::text, 'show'::text, 'episode'::text, 'concert'::text])`),
]);

export const livePlays = pgView("live_plays", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	eventId: bigint("event_id", { mode: "number" }),
	recording: text(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }),
	position: smallint(),
}).as(sql`SELECT s.event_id, t.recording, s.track_id, s."position" FROM event_songs s JOIN tracks t ON t.id = s.track_id WHERE NOT s.tape`);

export const plays = pgView("plays", {	kind: text(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	eventId: bigint("event_id", { mode: "number" }),
	recording: text(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }),
	ord: doublePrecision(),
	startS: doublePrecision("start_s"),
	endS: doublePrecision("end_s"),
	hits: integer(),
}).as(sql`SELECT 'radio'::text AS kind, radio_plays.event_id, radio_plays.recording, radio_plays.track_id, radio_plays.start_s AS ord, radio_plays.start_s, radio_plays.end_s, radio_plays.hits FROM radio_plays UNION ALL SELECT 'live'::text AS kind, live_plays.event_id, live_plays.recording, live_plays.track_id, live_plays."position"::double precision AS ord, NULL::double precision AS start_s, NULL::double precision AS end_s, NULL::integer AS hits FROM live_plays`);

export const radioEvents = pgView("radio_events", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	seriesId: bigint("series_id", { mode: "number" }),
	source: text(),
	externalId: text("external_id"),
	url: text(),
	title: text(),
	publishedAt: timestamp("published_at", { withTimezone: true, mode: 'string' }),
	airedOn: date("aired_on"),
	durationS: doublePrecision("duration_s"),
	tags: text(),
	imageUrl: text("image_url"),
}).as(sql`SELECT id, series_id, source, external_id, url, title, published_at, aired_on, duration_s, tags, image_url FROM events WHERE kind = 'radio'::text`);

export const radioPlays = pgView("radio_plays", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	eventId: bigint("event_id", { mode: "number" }),
	recording: text(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }),
	startS: doublePrecision("start_s"),
	endS: doublePrecision("end_s"),
	hits: integer(),
}).as(sql`WITH heard AS ( SELECT p.id, p.event_id, p.track_id, p.start_s, p.end_s, p.hits, t.recording, COALESCE((r.params ->> 'step_s'::text)::double precision, 60::double precision) AS step_s, COALESCE((r.params ->> 'clip_s'::text)::double precision, 12::double precision) AS clip_s, COALESCE(((r.params -> 'aggregation'::text) ->> 'max_gap'::text)::integer, 3) AS max_gap, COALESCE(((r.params -> 'aggregation'::text) ->> 'min_hits'::text)::integer, 2) AS min_hits FROM detections p JOIN tracks t ON t.id = p.track_id LEFT JOIN analysis_runs r ON r.episode_id = p.event_id ), reached AS ( SELECT heard.id, heard.event_id, heard.track_id, heard.start_s, heard.end_s, heard.hits, heard.recording, heard.step_s, heard.clip_s, heard.max_gap, heard.min_hits, max(heard.end_s) OVER (earlier ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS reached_s, lag(heard.track_id) OVER earlier AS previous_copy, lag(heard.end_s) OVER earlier AS previous_end, heard.step_s * (heard.max_gap + 1)::double precision - heard.clip_s AS bridged_s, heard.step_s * (heard.min_hits - 1)::double precision + heard.clip_s AS shortest_play_s FROM heard WINDOW earlier AS (PARTITION BY heard.event_id, heard.recording ORDER BY heard.start_s, heard.id) ), flagged AS ( SELECT reached.id, reached.event_id, reached.track_id, reached.start_s, reached.end_s, reached.hits, reached.recording, reached.step_s, reached.clip_s, reached.max_gap, reached.min_hits, reached.reached_s, reached.previous_copy, reached.previous_end, reached.bridged_s, reached.shortest_play_s, reached.reached_s IS NULL OR reached.start_s > (reached.reached_s + reached.bridged_s) OR reached.previous_copy = reached.track_id AND reached.reached_s <= reached.previous_end OR (EXISTS ( SELECT FROM detections other JOIN tracks o ON o.id = other.track_id WHERE other.event_id = reached.event_id AND o.recording <> reached.recording AND (LEAST(other.end_s, reached.start_s - reached.step_s + reached.clip_s) - GREATEST(other.start_s, reached.reached_s + reached.step_s - reached.clip_s)) >= reached.shortest_play_s)) AS starts_airing FROM reached ), numbered AS ( SELECT flagged.id, flagged.event_id, flagged.track_id, flagged.start_s, flagged.end_s, flagged.hits, flagged.recording, flagged.step_s, flagged.clip_s, flagged.max_gap, flagged.min_hits, flagged.reached_s, flagged.previous_copy, flagged.previous_end, flagged.bridged_s, flagged.shortest_play_s, flagged.starts_airing, count(*) FILTER (WHERE flagged.starts_airing) OVER (PARTITION BY flagged.event_id, flagged.recording ORDER BY flagged.start_s, flagged.id) AS airing FROM flagged ) SELECT event_id, recording, (array_agg(track_id ORDER BY numbered.hits DESC, numbered.track_id))[1] AS track_id, min(start_s) AS start_s, max(end_s) AS end_s, sum(hits)::integer AS hits FROM numbered GROUP BY event_id, recording, airing`);

export const radioSeries = pgView("radio_series", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }),
	slug: text(),
	name: text(),
	source: text(),
	account: text(),
	weekday: smallint(),
	description: text(),
	imageUrl: text("image_url"),
}).as(sql`SELECT id, slug, name, source, account, weekday, description, image_url FROM series WHERE kind = 'radio'::text`);

export const recordingCountries = pgTable("recording_countries", {
	recording: text().notNull(),
	country: text().notNull(),
	former: boolean().notNull(),
}, (table) => [
	index("recording_countries_country").using("btree", table.country.asc().nullsLast().op("text_ops")),
	primaryKey({ columns: [table.country, table.recording], name: "recording_countries_pkey"}),
]);

export const recordingCovers = pgTable("recording_covers", {
	recording: text().primaryKey().notNull(),
	url: text().notNull(),
	pageUrl: text("page_url").notNull(),
	source: text().notNull(),
});

export const recordingSlugs = pgTable("recording_slugs", {
	recording: text().primaryKey().notNull(),
	slug: text().notNull(),
}, (table) => [
	unique("recording_slugs_slug_key").on(table.slug),
]);

export const retiredSlugs = pgTable("retired_slugs", {
	kind: text().notNull(),
	slug: text().notNull(),
	was: text().notNull(),
}, (table) => [
	primaryKey({ columns: [table.kind, table.slug], name: "retired_slugs_pkey"}),
	check("retired_slugs_kind_check", sql`kind = ANY (ARRAY['artist'::text, 'song'::text])`),
]);

export const series = pgTable("series", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "series_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	slug: text().notNull(),
	name: text().notNull(),
	source: text().notNull(),
	account: text().notNull(),
	weekday: smallint(),
	description: text(),
	imageUrl: text("image_url"),
	kind: text().default('radio').notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	artistId: bigint("artist_id", { mode: "number" }),
}, (table) => [
	foreignKey({
			columns: [table.artistId],
			foreignColumns: [artists.id],
			name: "series_artist_id_fkey"
		}).onDelete("set null"),
	unique("series_slug_key").on(table.slug),
	check("series_weekday_check", sql`(weekday >= 0) AND (weekday <= 6)`),
	check("series_kind_check", sql`kind = ANY (ARRAY['radio'::text, 'live'::text])`),
]);

export const tours = pgTable("tours", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "tours_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	seriesId: bigint("series_id", { mode: "number" }).notNull(),
	name: text().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.seriesId],
			foreignColumns: [series.id],
			name: "tours_series_id_fkey"
		}).onDelete("cascade"),
	unique("tours_series_id_name_key").on(table.name, table.seriesId),
]);

export const trackArtists = pgTable("track_artists", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	artistId: bigint("artist_id", { mode: "number" }).notNull(),
	position: smallint().notNull(),
}, (table) => [
	index("track_artists_artist").using("btree", table.artistId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.trackId],
			foreignColumns: [tracks.id],
			name: "track_artists_track_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.artistId],
			foreignColumns: [artists.id],
			name: "track_artists_artist_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.artistId, table.trackId], name: "track_artists_pkey"}),
]);

export const trackExternalIds = pgTable("track_external_ids", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }).notNull(),
	provider: text().notNull(),
	kind: text().notNull(),
	externalId: text("external_id").notNull(),
}, (table) => [
	index("track_external_ids_lookup").using("btree", table.provider.asc().nullsLast().op("text_ops"), table.kind.asc().nullsLast().op("text_ops"), table.externalId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.trackId],
			foreignColumns: [tracks.id],
			name: "track_external_ids_track_id_fkey"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.kind, table.provider, table.trackId], name: "track_external_ids_pkey"}),
]);

export const tracks = pgTable("tracks", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "tracks_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	key: text().notNull(),
	title: text().notNull(),
	artist: text().notNull(),
	isrc: text(),
	album: text(),
	label: text(),
	released: text(),
	url: text(),
	genre: text(),
	coverUrl: text("cover_url"),
	previewUrl: text("preview_url"),
	recording: text(),
	songKey: text("song_key"),
	versionKey: text("version_key"),
	firstReleased: text("first_released"),
	firstReleasedIn: text("first_released_in"),
}, (table) => [
	index("tracks_recording").using("btree", table.recording.asc().nullsLast().op("text_ops")),
	index("tracks_version_key").using("btree", table.versionKey.asc().nullsLast().op("text_ops")),
	unique("tracks_key_key").on(table.key),
	check("tracks_keys_set", sql`(recording IS NOT NULL) AND (song_key IS NOT NULL)`),
]);

export const venues = pgTable("venues", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "venues_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	name: text().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	cityId: bigint("city_id", { mode: "number" }),
	source: text().notNull(),
	externalId: text("external_id").notNull(),
}, (table) => [
	foreignKey({
			columns: [table.cityId],
			foreignColumns: [cities.id],
			name: "venues_city_id_fkey"
		}),
	unique("venues_source_external_id_key").on(table.externalId, table.source),
]);
