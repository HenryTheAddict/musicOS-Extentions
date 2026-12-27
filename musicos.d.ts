/** The API every musicOS extension gets as the global `musicos`. */
declare namespace musicos {
  interface Song {
    id: number; title: string; artist: string; album: string; albumArtist: string | null;
    genre: string; year: number; /** Seconds */ duration: number;
    trackNumber: number; discNumber: number; favorite: boolean; available: boolean;
  }
  interface PlaybackState { song: Song | null; playing: boolean; /** Seconds */ position: number; speed: number }
  interface Theme { colors: Record<string, string>; dark: boolean; scale: number }
  interface Lyrics {
    instrumental: boolean; plain: string;
    /** Empty when the lyrics have no timing. Times are in seconds. */
    lines: { text: string; start: number; end: number | null }[];
  }

  /** Runs now with the latest value, then on every change. Returns a function that stops it. */
  function on(event: 'playback', handler: (state: PlaybackState) => void): () => void;
  function on(event: 'theme', handler: (theme: Theme) => void): () => void;

  const playback: {
    /** Needs "playback". */ get(): Promise<PlaybackState>;
    /** The live position in seconds, cheap enough to call every frame. Needs "playback". */ position(): number;
    /** The playing cover as an image address, or null. Needs "playback". */ artwork(): Promise<string | null>;
    /** The rest need "playback-control". */
    play(): Promise<void>; pause(): Promise<void>; next(): Promise<void>; previous(): Promise<void>;
    seek(seconds: number): Promise<void>;
    playSongs(ids: number[], start?: number): Promise<void>;
    queue(id: number): Promise<void>;
  };
  /** Needs "library". */
  const library: {
    search(text: string, limit?: number): Promise<Song[]>;
    /** Up to 1000 songs at a time. */
    songs(offset?: number, limit?: number): Promise<{ total: number; /** Albums in the whole library. */ albums: number; songs: Song[] }>;
  };
  /** Needs "lyrics". */
  const lyrics: { get(): Promise<Lyrics | null> };
  /** Saved for your extension only, up to 1 MB. Removed with the extension. */
  const storage: {
    get<T>(key: string, fallback?: T): Promise<T>;
    set(key: string, value: unknown): Promise<void>;
    remove(key: string): Promise<void>;
  };
  const ui: {
    toast(text: string): Promise<void>;
    /** Closes your panel. */ close(): Promise<void>;
    /** One of the app's icons as SVG text that follows the text color. */ icon(name: string): Promise<string>;
  };
  /** Needs "translator": true. Return exactly one line for each line you receive. */
  function translate(handler: (request: { lines: string[]; /** For example "en" or "zh-Hant" */ target: string }) => Promise<string[]> | string[]): void;
}
