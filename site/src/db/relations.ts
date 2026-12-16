import { relations } from "drizzle-orm/relations";
import { shows, episodes, plays, tracks, analysisRuns, artists, artistImages, trackArtists, artistExternalIds, artistCountries, trackExternalIds } from "./schema";

export const episodesRelations = relations(episodes, ({one, many}) => ({
	show: one(shows, {
		fields: [episodes.showId],
		references: [shows.id]
	}),
	plays: many(plays),
	analysisRuns: many(analysisRuns),
}));

export const showsRelations = relations(shows, ({many}) => ({
	episodes: many(episodes),
}));

export const playsRelations = relations(plays, ({one}) => ({
	episode: one(episodes, {
		fields: [plays.episodeId],
		references: [episodes.id]
	}),
	track: one(tracks, {
		fields: [plays.trackId],
		references: [tracks.id]
	}),
}));

export const tracksRelations = relations(tracks, ({many}) => ({
	plays: many(plays),
	trackArtists: many(trackArtists),
	trackExternalIds: many(trackExternalIds),
}));

export const analysisRunsRelations = relations(analysisRuns, ({one}) => ({
	episode: one(episodes, {
		fields: [analysisRuns.episodeId],
		references: [episodes.id]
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

export const artistExternalIdsRelations = relations(artistExternalIds, ({one}) => ({
	artist: one(artists, {
		fields: [artistExternalIds.artistId],
		references: [artists.id]
	}),
}));

export const artistCountriesRelations = relations(artistCountries, ({one}) => ({
	artist: one(artists, {
		fields: [artistCountries.artistId],
		references: [artists.id]
	}),
}));

export const trackExternalIdsRelations = relations(trackExternalIds, ({one}) => ({
	track: one(tracks, {
		fields: [trackExternalIds.trackId],
		references: [tracks.id]
	}),
}));