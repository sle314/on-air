import { Artwork } from "@/artwork/artwork";
import { RowFavorite } from "@/favorites/row-favorite";
import {
  BandTileBody,
  BandTileBox,
  BandTileFacts,
  BandTileName,
  BandTiles,
} from "@/live/band-grid.style";
import type { BandTile } from "@/live/live-bands.helpers";
import { ListLoadError } from "@/marks/list-load-error";

/** Bands as small tiles, several to a row; `scrolls` keeps a long page in a box of its own. */
export function BandGrid({ tiles, scrolls = false }: { tiles: BandTile[]; scrolls?: boolean }) {
  return (
    <>
      <ListLoadError of="favorites" />
      <BandTiles scrolls={scrolls}>
        {tiles.map((tile) => (
          <BandTileBox key={tile.key}>
            <Artwork
              src={tile.image}
              alt=""
              sizes="40px"
              portrait
              logo={tile.logo}
              placement="rowThumbnail"
            />
            <BandTileBody>
              <BandTileName href={tile.href}>{tile.name}</BandTileName>
              {tile.facts && <BandTileFacts>{tile.facts}</BandTileFacts>}
            </BandTileBody>
            <RowFavorite favorite={tile.favorite} />
          </BandTileBox>
        ))}
      </BandTiles>
    </>
  );
}
