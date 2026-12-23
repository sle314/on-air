import { relations } from "drizzle-orm/relations";
import { analysisRuns, artistCountries, artistExternalIds, artistImages, artists, detections, events, series, trackArtists, trackExternalIds, tracks } from "./schema";

export const analysisRunsRelations = relations(analysisRuns, ({one}) => ({
	event: one(events, {
		fields: [analysisRuns.episodeId],
		references: [events.id]
	}),
}));

export const artistCountriesRelations = relations(artistCountries, ({one}) => ({
	artist: one(artists, {
		fields: [artistCountries.artistId],
		references: [artists.id]
	}),
}));

export const artistExternalIdsRelations = relations(artistExternalIds, ({one}) => ({
	artist: one(artists, {
		fields: [artistExternalIds.artistId],
		references: [artists.id]
	}),
}));

export const artistImagesRelations = relations(artistImages, ({one}) => ({
	artist: one(artists, {
		fields: [artistImages.artistId],
		references: [artists.id]
	}),
}));

export const artistsRelations = relations(artists, ({many}) => ({
	artistImages: many(artistImages),
	trackArtists: many(trackArtists),
	artistExternalIds: many(artistExternalIds),
	artistCountries: many(artistCountries),
}));

export const detectionsRelations = relations(detections, ({one}) => ({
	event: one(events, {
		fields: [detections.eventId],
		references: [events.id]
	}),
	track: one(tracks, {
		fields: [detections.trackId],
		references: [tracks.id]
	}),
}));

export const eventsRelations = relations(events, ({one, many}) => ({
	series: one(series, {
		fields: [events.seriesId],
		references: [series.id]
	}),
	detections: many(detections),
	analysisRuns: many(analysisRuns),
}));

export const seriesRelations = relations(series, ({many}) => ({
	events: many(events),
}));

export const trackArtistsRelations = relations(trackArtists, ({one}) => ({
	track: one(tracks, {
		fields: [trackArtists.trackId],
		references: [tracks.id]
	}),
	artist: one(artists, {
		fields: [trackArtists.artistId],
		references: [artists.id]
	}),
}));

export const trackExternalIdsRelations = relations(trackExternalIds, ({one}) => ({
	track: one(tracks, {
		fields: [trackExternalIds.trackId],
		references: [tracks.id]
	}),
}));

export const tracksRelations = relations(tracks, ({many}) => ({
	detections: many(detections),
	trackArtists: many(trackArtists),
	trackExternalIds: many(trackExternalIds),
}));
