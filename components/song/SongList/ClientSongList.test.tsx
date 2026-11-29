import type { ClientSong } from "@/prisma/models";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ClientSongList from "./ClientSongList";

const mockUseViewer = vi.fn();
const mockUseFetchSongs = vi.fn();

vi.mock("@/components/auth/ViewerProvider", () => ({
  useViewer: () => mockUseViewer(),
}));

vi.mock("#api-client", () => ({
  useFetchSongs: (...args: unknown[]) => mockUseFetchSongs(...args),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/components/song/SongsTable", () => ({
  default: ({
    songs,
    preserveOrder,
  }: {
    songs: ClientSong[];
    preserveOrder?: boolean;
  }) => (
    <div data-testid={preserveOrder ? "semantic-table" : "direct-table"}>
      {songs.map((s) => (
        <span key={s.slug}>{s.title}</span>
      ))}
    </div>
  ),
}));

const directSong = {
  id: 1,
  slug: "song-direct",
  title: "Direct Match",
  lyrics: "abc",
  isDeleted: false,
} as ClientSong;

const semanticSong = {
  id: 2,
  slug: "song-semantic",
  title: "Semantic Match",
  lyrics: "xyz",
  isDeleted: false,
} as ClientSong;

describe("ClientSongList semantic search behavior", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockUseViewer.mockReset();
    mockUseFetchSongs.mockReset();
    mockUseFetchSongs.mockReturnValue({ songs: [directSong], isLoading: false });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("never calls semantic-search for unauthenticated visitors", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    mockUseViewer.mockReturnValue({ authenticated: false, roles: [] });

    render(<ClientSongList query="consolo no luto" />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId("semantic-table")).toBeNull();
  });

  it("never calls semantic-search when query is shorter than 4 characters", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    mockUseViewer.mockReturnValue({ authenticated: true, roles: ["WORSHIP"] });

    render(<ClientSongList query="paz" />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("debounces rapid typing (2500ms) into a single request and deduplicates direct matches", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ songs: [directSong, semanticSong] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    mockUseViewer.mockReturnValue({ authenticated: true, roles: ["WORSHIP"] });

    const { rerender } = render(<ClientSongList query="cons" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    rerender(<ClientSongList query="conso" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    rerender(<ClientSongList query="consolo" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2400);
    });
    // Still before 2500ms after the last keystroke
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain(
      "/api/songs/semantic-search?query=consolo"
    );

    const semanticTable = screen.getByTestId("semantic-table");
    expect(semanticTable.textContent).toContain("Semantic Match");
    // directSong is deduplicated from the semantic section
    expect(semanticTable.textContent).not.toContain("Direct Match");
  });

  it("triggers semantic search immediately when semanticTrigger increments (Enter) without duplicating", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ songs: [semanticSong] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    mockUseViewer.mockReturnValue({ authenticated: true, roles: ["WORSHIP"] });

    const { rerender } = render(
      <ClientSongList query="consolo" semanticTrigger={0} />
    );
    // Debounce hasn't elapsed yet
    expect(fetchMock).not.toHaveBeenCalled();

    // User presses Enter -> semanticTrigger increments
    rerender(<ClientSongList query="consolo" semanticTrigger={1} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Pressing Enter again with the same query does not trigger a duplicate call
    rerender(<ClientSongList query="consolo" semanticTrigger={2} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
