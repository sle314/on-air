import { bigint, boolean, check, date, doublePrecision, foreignKey, index, integer, jsonb, pgTable, pgView, primaryKey, smallint, text, timestamp, unique } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const airings = pgView("airings", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	episodeId: bigint("episode_id", { mode: "number" }),
	recording: text(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }),
	startS: doublePrecision("start_s"),
	endS: doublePrecision("end_s"),
	hits: integer(),
}).as(sql`WITH heard AS ( SELECT p.id, p.episode_id, p.track_id, p.start_s, p.end_s, p.hits, t.recording, COALESCE((r.params ->> 'step_s'::text)::double precision, 60::double precision) AS step_s, COALESCE((r.params ->> 'clip_s'::text)::double precision, 12::double precision) AS clip_s, COALESCE(((r.params -> 'aggregation'::text) ->> 'max_gap'::text)::integer, 3) AS max_gap, COALESCE(((r.params -> 'aggregation'::text) ->> 'min_hits'::text)::integer, 2) AS min_hits FROM plays p JOIN tracks t ON t.id = p.track_id LEFT JOIN analysis_runs r ON r.episode_id = p.episode_id ), reached AS ( SELECT heard.id, heard.episode_id, heard.track_id, heard.start_s, heard.end_s, heard.hits, heard.recording, heard.step_s, heard.clip_s, heard.max_gap, heard.min_hits, max(heard.end_s) OVER (earlier ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS reached_s, lag(heard.track_id) OVER earlier AS previous_copy, lag(heard.end_s) OVER earlier AS previous_end, heard.step_s * (heard.max_gap + 1)::double precision - heard.clip_s AS bridged_s, heard.step_s * (heard.min_hits - 1)::double precision + heard.clip_s AS shortest_play_s FROM heard WINDOW earlier AS (PARTITION BY heard.episode_id, heard.recording ORDER BY heard.start_s, heard.id) ), flagged AS ( SELECT reached.id, reached.episode_id, reached.track_id, reached.start_s, reached.end_s, reached.hits, reached.recording, reached.step_s, reached.clip_s, reached.max_gap, reached.min_hits, reached.reached_s, reached.previous_copy, reached.previous_end, reached.bridged_s, reached.shortest_play_s, reached.reached_s IS NULL OR reached.start_s > (reached.reached_s + reached.bridged_s) OR reached.previous_copy = reached.track_id AND reached.reached_s <= reached.previous_end OR (EXISTS ( SELECT FROM plays other JOIN tracks o ON o.id = other.track_id WHERE other.episode_id = reached.episode_id AND o.recording <> reached.recording AND (LEAST(other.end_s, reached.start_s - reached.step_s + reached.clip_s) - GREATEST(other.start_s, reached.reached_s + reached.step_s - reached.clip_s)) >= reached.shortest_play_s)) AS starts_airing FROM reached ), numbered AS ( SELECT flagged.id, flagged.episode_id, flagged.track_id, flagged.start_s, flagged.end_s, flagged.hits, flagged.recording, flagged.step_s, flagged.clip_s, flagged.max_gap, flagged.min_hits, flagged.reached_s, flagged.previous_copy, flagged.previous_end, flagged.bridged_s, flagged.shortest_play_s, flagged.starts_airing, count(*) FILTER (WHERE flagged.starts_airing) OVER (PARTITION BY flagged.episode_id, flagged.recording ORDER BY flagged.start_s, flagged.id) AS airing FROM flagged ) SELECT episode_id, recording, (array_agg(track_id ORDER BY numbered.hits DESC, numbered.track_id))[1] AS track_id, min(start_s) AS start_s, max(end_s) AS end_s, sum(hits)::integer AS hits FROM numbered GROUP BY episode_id, recording, airing`);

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
			foreignColumns: [episodes.id],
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
	primaryKey({ columns: [table.country, table.artistId], name: "artist_countries_pkey"}),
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
	primaryKey({ columns: [table.provider, table.artistId], name: "artist_external_ids_pkey"}),
	unique("artist_external_ids_provider_external_id_key").on(table.provider, table.externalId),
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
}, (table) => [
	foreignKey({
			columns: [table.artistId],
			foreignColumns: [artists.id],
			name: "artist_images_artist_id_fkey"
		}).onDelete("cascade"),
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

export const detections = pgView("detections", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	eventId: bigint("event_id", { mode: "number" }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }),
	startS: doublePrecision("start_s"),
	endS: doublePrecision("end_s"),
	hits: integer(),
}).as(sql`SELECT id, episode_id AS event_id, track_id, start_s, end_s, hits FROM plays`);

export const episodes = pgTable("episodes", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "episodes_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	showId: bigint("show_id", { mode: "number" }),
	source: text().notNull(),
	externalId: text("external_id").notNull(),
	url: text().notNull(),
	title: text().notNull(),
	publishedAt: timestamp("published_at", { withTimezone: true, mode: 'string' }).notNull(),
	airedOn: date("aired_on"),
	durationS: doublePrecision("duration_s").notNull(),
	tags: text().array().default([""]).notNull(),
	imageUrl: text("image_url"),
}, (table) => [
	index("episodes_show_aired").using("btree", table.showId.asc().nullsLast().op("date_ops"), table.airedOn.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.showId],
			foreignColumns: [shows.id],
			name: "episodes_show_id_fkey"
		}).onDelete("set null"),
	unique("episodes_source_external_id_key").on(table.source, table.externalId),
]);

export const events = pgView("events", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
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
}).as(sql`SELECT id, show_id AS series_id, source, external_id, url, title, published_at, aired_on, duration_s, tags, image_url FROM episodes`);

export const plays = pgTable("plays", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "plays_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	episodeId: bigint("episode_id", { mode: "number" }).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }).notNull(),
	startS: doublePrecision("start_s").notNull(),
	endS: doublePrecision("end_s").notNull(),
	hits: integer().notNull(),
}, (table) => [
	index("plays_episode_start").using("btree", table.episodeId.asc().nullsLast().op("float8_ops"), table.startS.asc().nullsLast().op("float8_ops")),
	index("plays_track").using("btree", table.trackId.asc().nullsLast().op("int8_ops")),
	foreignKey({
			columns: [table.episodeId],
			foreignColumns: [episodes.id],
			name: "plays_episode_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.trackId],
			foreignColumns: [tracks.id],
			name: "plays_track_id_fkey"
		}),
	check("plays_check", sql`end_s >= start_s`),
	check("plays_hits_check", sql`hits > 0`),
]);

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
}).as(sql`SELECT id, series_id, source, external_id, url, title, published_at, aired_on, duration_s, tags, image_url FROM events`);

export const radioPlays = pgView("radio_plays", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	eventId: bigint("event_id", { mode: "number" }),
	recording: text(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	trackId: bigint("track_id", { mode: "number" }),
	startS: doublePrecision("start_s"),
	endS: doublePrecision("end_s"),
	hits: integer(),
}).as(sql`SELECT episode_id AS event_id, recording, track_id, start_s, end_s, hits FROM airings`);

export const recordingCountries = pgTable("recording_countries", {
	recording: text().notNull(),
	country: text().notNull(),
	former: boolean().notNull(),
}, (table) => [
	index("recording_countries_country").using("btree", table.country.asc().nullsLast().op("text_ops")),
	primaryKey({ columns: [table.recording, table.country], name: "recording_countries_pkey"}),
]);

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
	primaryKey({ columns: [table.slug, table.kind], name: "retired_slugs_pkey"}),
	check("retired_slugs_kind_check", sql`kind = ANY (ARRAY['artist'::text, 'song'::text])`),
]);

export const series = pgView("series", {	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }),
	slug: text(),
	name: text(),
	source: text(),
	account: text(),
	weekday: smallint(),
	description: text(),
	imageUrl: text("image_url"),
}).as(sql`SELECT id, slug, name, source, account, weekday, description, image_url FROM shows`);

export const shows = pgTable("shows", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "shows_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	slug: text().notNull(),
	name: text().notNull(),
	source: text().notNull(),
	account: text().notNull(),
	weekday: smallint(),
	description: text(),
	imageUrl: text("image_url"),
}, (table) => [
	unique("shows_slug_key").on(table.slug),
	check("shows_weekday_check", sql`(weekday >= 0) AND (weekday <= 6)`),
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
	primaryKey({ columns: [table.trackId, table.artistId], name: "track_artists_pkey"}),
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
	primaryKey({ columns: [table.trackId, table.provider, table.kind], name: "track_external_ids_pkey"}),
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
