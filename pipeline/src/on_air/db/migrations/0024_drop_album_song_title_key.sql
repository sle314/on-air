-- Load matches album songs to the songs played itself (album_song_tracks), and no live site
-- reads the folded title any more.
alter table album_songs drop column title_key;
