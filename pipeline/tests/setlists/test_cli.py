from pathlib import Path

import pytest
import respx
from typer.testing import CliRunner

from on_air.cli import app, runtime
from tests.setlists.test_fetch import MBID, ROUTE, page, setlist

runner = CliRunner()


@pytest.fixture
def bands(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    bands_dir = tmp_path / "bands"
    bands_dir.mkdir()
    (bands_dir / "the-invented.toml").write_text(f'slug = "the-invented"\nmbid = "{MBID}"\n')
    monkeypatch.setenv("AUDIO_SCRAPER_BANDS_DIR", str(bands_dir))
    monkeypatch.setenv("AUDIO_SCRAPER_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("AUDIO_SCRAPER_SETLISTFM_INTERVAL_S", "0")
    monkeypatch.setattr(runtime.console, "width", 200)
    return tmp_path


@pytest.mark.usefixtures("bands")
def test_setlists_needs_a_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AUDIO_SCRAPER_SETLISTFM_API_KEY", raising=False)
    result = runner.invoke(app, ["setlists"])
    assert result.exit_code == 1
    assert "SETLISTFM_API_KEY" in result.output


@respx.mock
def test_setlists_saves_each_band_and_counts_requests(
    bands: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("AUDIO_SCRAPER_SETLISTFM_API_KEY", "key")
    respx.get(ROUTE).respond(json=page(1, 1, [setlist(1)]))
    result = runner.invoke(app, ["setlists"], terminal_width=200)
    assert result.exit_code == 0, result.output
    assert "The Invented" in result.output
    assert "requests in the last 24 hours: 1 of 1400" in result.output
    assert (bands / "data" / "concerts" / "the-invented.json").exists()
    assert (bands / "data" / "setlists" / "the-invented" / "versions.json").exists()


@respx.mock
@pytest.mark.usefixtures("bands")
def test_setlists_fails_when_a_fetch_comes_up_short(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AUDIO_SCRAPER_SETLISTFM_API_KEY", "key")
    respx.get(ROUTE).respond(json=page(1, 5, [setlist(1)]))
    result = runner.invoke(app, ["setlists", "the-invented"], terminal_width=200)
    assert result.exit_code == 1
    assert "said 5 setlists, the pages held 1" in result.output


@respx.mock
def test_setlists_leaves_out_a_band_written_by_hand(
    bands: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("AUDIO_SCRAPER_SETLISTFM_API_KEY", "key")
    (bands / "bands" / "the-invented.toml").write_text(
        f'slug = "the-invented"\nmbid = "{MBID}"\nsync = false\n'
    )
    route = respx.get(ROUTE).respond(json=page(1, 1, [setlist(1)]))
    result = runner.invoke(app, ["setlists"], terminal_width=200)
    assert result.exit_code == 0, result.output
    assert not route.called
