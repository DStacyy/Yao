import {
  AlbumGroup,
  ArtistGroup,
  GenreGroup,
  SortDirection,
  SortField,
  SuggestedMix,
  Track,
} from "../types/music";
import { deterministicStringHue } from "./formatters";

export function filterAndSortTracks(
  tracks: Track[],
  options: {
    query?: string;
    sortField?: SortField;
    sortDir?: SortDirection;
    favoritesOnly?: boolean;
    favoriteSet?: Set<string>;
    formatFilter?: string;
  }
): Track[] {
  const q = (options.query || "").trim().toLowerCase();
  const sortField = options.sortField || "title";
  const sortDir = options.sortDir || "asc";
  const mult = sortDir === "asc" ? 1 : -1;

  const filtered = tracks.filter((t) => {
    if (options.favoritesOnly && options.favoriteSet && !options.favoriteSet.has(t.path)) {
      return false;
    }
    if (
      options.formatFilter &&
      options.formatFilter !== "ALL" &&
      t.format.toUpperCase() !== options.formatFilter.toUpperCase()
    ) {
      return false;
    }
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q) ||
      t.fileName.toLowerCase().includes(q)
    );
  });

  filtered.sort((a, b) => {
    let cmp = 0;
    switch (sortField) {
      case "title":
        cmp = a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
        break;
      case "artist":
        cmp =
          a.artist.localeCompare(b.artist, undefined, { sensitivity: "base" }) ||
          a.album.localeCompare(b.album, undefined, { sensitivity: "base" }) ||
          (a.trackNumber || 999) - (b.trackNumber || 999);
        break;
      case "album":
        cmp =
          a.album.localeCompare(b.album, undefined, { sensitivity: "base" }) ||
          (a.trackNumber || 999) - (b.trackNumber || 999) ||
          a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
        break;
      case "duration":
        cmp = a.durationSec - b.durationSec;
        break;
      case "recentlyAdded":
        cmp = a.addedAtMs - b.addedAtMs;
        break;
    }
    return cmp * mult;
  });

  return filtered;
}

export function groupTracksByAlbum(tracks: Track[]): AlbumGroup[] {
  const map = new Map<string, AlbumGroup>();
  for (const t of tracks) {
    const albumName = t.album || "Unknown Album";
    const albumArtist = t.albumArtist || t.artist || "Unknown Artist";
    const key = `${albumName.toLowerCase()}::${albumArtist.toLowerCase()}`;
    let grp = map.get(key);
    if (!grp) {
      grp = {
        key,
        name: albumName,
        artist: albumArtist,
        year: t.year ?? null,
        artworkPath: t.artworkPath ?? null,
        tracks: [],
        totalDurationSec: 0,
      };
      map.set(key, grp);
    }
    if (!grp.artworkPath && t.artworkPath) {
      grp.artworkPath = t.artworkPath;
    }
    if (!grp.year && t.year) {
      grp.year = t.year;
    }
    grp.tracks.push(t);
    grp.totalDurationSec += t.durationSec || 0;
  }

  const list = Array.from(map.values());
  for (const g of list) {
    g.tracks.sort(
      (a, b) =>
        (a.trackNumber ?? 9999) - (b.trackNumber ?? 9999) ||
        a.title.localeCompare(b.title, undefined, { sensitivity: "base" })
    );
  }
  list.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
  return list;
}

export function groupTracksByArtist(tracks: Track[]): ArtistGroup[] {
  const map = new Map<string, Track[]>();
  for (const t of tracks) {
    const artistName = t.artist || "Unknown Artist";
    const key = artistName.toLowerCase();
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(t);
    } else {
      map.set(key, [t]);
    }
  }

  const groups: ArtistGroup[] = [];
  for (const [key, artistTracks] of map.entries()) {
    const displayName = artistTracks[0].artist || "Unknown Artist";
    const albums = groupTracksByAlbum(artistTracks);
    const artwork =
      artistTracks.find((t) => Boolean(t.artworkPath))?.artworkPath ?? null;
    const totalDurationSec = artistTracks.reduce(
      (acc, t) => acc + (t.durationSec || 0),
      0
    );
    groups.push({
      key,
      name: displayName,
      artworkPath: artwork,
      albums,
      tracks: [...artistTracks].sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: "base" })
      ),
      totalDurationSec,
    });
  }

  groups.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
  return groups;
}

export function groupTracksByGenre(tracks: Track[]): GenreGroup[] {
  const map = new Map<string, Track[]>();
  for (const t of tracks) {
    const genreName = t.genre || "Uncategorized";
    const key = genreName.toLowerCase();
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(t);
    } else {
      map.set(key, [t]);
    }
  }

  const groups: GenreGroup[] = [];
  for (const [key, genreTracks] of map.entries()) {
    const displayName = genreTracks[0].genre || "Uncategorized";
    const artwork =
      genreTracks.find((t) => Boolean(t.artworkPath))?.artworkPath ?? null;
    const totalDurationSec = genreTracks.reduce(
      (acc, t) => acc + (t.durationSec || 0),
      0
    );
    groups.push({
      key,
      name: displayName,
      accentHue: deterministicStringHue(displayName),
      artworkPath: artwork,
      tracks: [...genreTracks].sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: "base" })
      ),
      totalDurationSec,
    });
  }

  groups.sort((a, b) => b.tracks.length - a.tracks.length || a.name.localeCompare(b.name));
  return groups;
}

export function buildSuggestedLocalMixes(
  tracks: Track[],
  playCounts: Record<string, number>,
  favoriteSet: Set<string>
): SuggestedMix[] {
  if (tracks.length === 0) return [];
  const mixes: SuggestedMix[] = [];

  // 1. Heavy Rotation
  const heavy = [...tracks]
    .filter((t) => (playCounts[t.path] || 0) > 0)
    .sort((a, b) => (playCounts[b.path] || 0) - (playCounts[a.path] || 0))
    .slice(0, 20);
  if (heavy.length >= 2) {
    mixes.push({
      id: "mix_heavy_rotation",
      title: "Heavy Rotation",
      subtitle: "Your most replayed local tracks",
      badge: "AUTO MIX",
      accent: "#5B8CFF",
      tracks: heavy,
    });
  }

  // 2. Top Genre Mix
  const genres = groupTracksByGenre(tracks).filter(
    (g) => g.name.toLowerCase() !== "uncategorized" && g.tracks.length >= 2
  );
  if (genres.length > 0) {
    const topGenre = genres[0];
    mixes.push({
      id: `mix_genre_${topGenre.key}`,
      title: `${topGenre.name} Essentials`,
      subtitle: `${topGenre.tracks.length} tracks from your ${topGenre.name} collection`,
      badge: "GENRE MIX",
      accent: "#8B6DFF",
      tracks: topGenre.tracks.slice(0, 25),
    });
  }

  // 3. Fresh Additions
  const fresh = [...tracks]
    .sort((a, b) => b.addedAtMs - a.addedAtMs)
    .slice(0, 20);
  if (fresh.length > 0) {
    mixes.push({
      id: "mix_fresh_arrivals",
      title: "Fresh Arrivals",
      subtitle: "Recently added to your Yao library",
      badge: "NEW",
      accent: "#34D399",
      tracks: fresh,
    });
  }

  // 4. Rediscover / Unplayed Gems
  const unplayed = tracks.filter(
    (t) => !playCounts[t.path] || playCounts[t.path] === 0
  );
  if (unplayed.length >= 3) {
    mixes.push({
      id: "mix_rediscover",
      title: "Unplayed Gems",
      subtitle: "Tracks waiting for their first spin",
      badge: "DISCOVER",
      accent: "#F59E42",
      tracks: unplayed.slice(0, 25),
    });
  } else if (favoriteSet.size > 0) {
    const favTracks = tracks.filter((t) => favoriteSet.has(t.path));
    if (favTracks.length > 0) {
      mixes.push({
        id: "mix_favorites",
        title: "Pure Favorites",
        subtitle: "Handpicked tracks you loved",
        badge: "FAVORITES",
        accent: "#F45B7A",
        tracks: favTracks,
      });
    }
  }

  return mixes.slice(0, 4);
}
