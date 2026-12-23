-- Concerts load from the bands' own files alone, which name no service and no address: a
-- concert keeps no address, and its rows are labelled by those files, not by a service.

alter table events
    alter column url drop not null,
    add constraint events_radio_url_check check (kind <> 'radio' or url is not null);

update events set url = null where kind = 'concert';

-- Relabelled, not reloaded, so every row keeps its id and the pages their addresses.
update events set source = 'concerts' where kind = 'concert' and source = 'setlistfm';
update series set source = 'concerts' where kind = 'live' and source = 'setlistfm';
update cities set source = 'concerts' where source = 'setlistfm';
update venues set source = 'concerts' where source = 'setlistfm';
