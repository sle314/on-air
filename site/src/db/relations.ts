import { relations } from "drizzle-orm/relations";
import { albumSongTracks, albumSongs, albums, analysisRuns, artistCountries, artistExternalIds, artistImages, artists, cities, detections, eventSets, eventSongs, events, series, tours, trackArtists, trackExternalIds, tracks, venues } from "./schema";

export const albumSongTracksRelations = relations(albumSongTracks, ({one}) => ({
	albumSong: one(albumSongs, {
		fields: [albumSongTracks.albumId],
		references: [albumSongs.albumId]
	}),
	track: one(tracks, {
		fields: [albumSongTracks.trackId],
		references: [tracks.id]
	}),
}));

export const albumSongsRelations = relations(albumSongs, ({one, many}) => ({
	album: one(albums, {
		fields: [albumSongs.albumId],
		references: [albums.id]
	}),
	albumSongTracks: many(albumSongTracks),
}));

export const albumsRelations = relations(albums, ({one, many}) => ({
	albumSongs: many(albumSongs),
	series: one(series, {
		fields: [albums.seriesId],
		references: [series.id]
	}),
}));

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
	artistCountries: many(artistCountries),
	artistExternalIds: many(artistExternalIds),
	artistImages: many(artistImages),
	series: many(series),
	trackArtists: many(trackArtists),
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
	eventSet: one(eventSets, {
		fields: [eventSongs.eventId],
		references: [eventSets.eventId]
	}),
	track: one(tracks, {
		fields: [eventSongs.trackId],
		references: [tracks.id]
	}),
}));

export const eventsRelations = relations(events, ({one, many}) => ({
	analysisRuns: many(analysisRuns),
	detections: many(detections),
	eventSets: many(eventSets),
	series: one(series, {
		fields: [events.seriesId],
		references: [series.id]
	}),
	tour: one(tours, {
		fields: [events.tourId],
		references: [tours.id]
	}),
	venue: one(venues, {
		fields: [events.venueId],
		references: [venues.id]
	}),
}));

export const seriesRelations = relations(series, ({one, many}) => ({
	albums: many(albums),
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
	artist: one(artists, {
		fields: [trackArtists.artistId],
		references: [artists.id]
	}),
	track: one(tracks, {
		fields: [trackArtists.trackId],
		references: [tracks.id]
	}),
}));

export const trackExternalIdsRelations = relations(trackExternalIds, ({one}) => ({
	track: one(tracks, {
		fields: [trackExternalIds.trackId],
		references: [tracks.id]
	}),
}));

export const tracksRelations = relations(tracks, ({many}) => ({
	albumSongTracks: many(albumSongTracks),
	detections: many(detections),
	eventSongs: many(eventSongs),
	trackArtists: many(trackArtists),
	trackExternalIds: many(trackExternalIds),
}));

export const venuesRelations = relations(venues, ({one, many}) => ({
	city: one(cities, {
		fields: [venues.cityId],
		references: [cities.id]
	}),
	events: many(events),
}));
