import { relations } from "drizzle-orm/relations";
import { analysisRuns, artistCountries, artistExternalIds, artistImages, artists, cities, detections, eventSets, eventSongs, events, series, tours, trackArtists, trackExternalIds, tracks, venues } from "./schema";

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
	series: many(series),
	artistImages: many(artistImages),
	trackArtists: many(trackArtists),
	artistExternalIds: many(artistExternalIds),
	artistCountries: many(artistCountries),
}));

export const citiesRelations = relations(cities, ({many}) => ({
	venues: many(venues),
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

export const eventSetsRelations = relations(eventSets, ({one, many}) => ({
	event: one(events, {
		fields: [eventSets.eventId],
		references: [events.id]
	}),
	eventSongs: many(eventSongs),
}));

export const eventSongsRelations = relations(eventSongs, ({one}) => ({
	track: one(tracks, {
		fields: [eventSongs.trackId],
		references: [tracks.id]
	}),
	eventSet: one(eventSets, {
		fields: [eventSongs.eventId],
		references: [eventSets.eventId]
	}),
}));

export const eventsRelations = relations(events, ({one, many}) => ({
	detections: many(detections),
	series: one(series, {
		fields: [events.seriesId],
		references: [series.id]
	}),
	venue: one(venues, {
		fields: [events.venueId],
		references: [venues.id]
	}),
	tour: one(tours, {
		fields: [events.tourId],
		references: [tours.id]
	}),
	analysisRuns: many(analysisRuns),
	eventSets: many(eventSets),
}));

export const seriesRelations = relations(series, ({one, many}) => ({
	artist: one(artists, {
		fields: [series.artistId],
		references: [artists.id]
	}),
	events: many(events),
	tours: many(tours),
}));

export const toursRelations = relations(tours, ({one, many}) => ({
	events: many(events),
	series: one(series, {
		fields: [tours.seriesId],
		references: [series.id]
	}),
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
	eventSongs: many(eventSongs),
}));

export const venuesRelations = relations(venues, ({one, many}) => ({
	events: many(events),
	city: one(cities, {
		fields: [venues.cityId],
		references: [cities.id]
	}),
}));
