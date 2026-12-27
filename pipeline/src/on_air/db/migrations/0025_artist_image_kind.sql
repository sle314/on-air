-- A band's logo is drawn on a plain backdrop, as it may have none of its own; a photo fills its
-- frame.
alter table artist_images add column kind text not null default 'photo'
    check (kind in ('photo', 'logo'));
