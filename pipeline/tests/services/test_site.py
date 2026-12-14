import logging

import httpx
import pytest
import respx
from pydantic import SecretStr

from audio_scraper.config import Settings
from audio_scraper.services.site import refresh_site

REFRESH_URL = "https://site.example/api/refresh"


@pytest.fixture
def site(settings: Settings) -> Settings:
    return settings.model_copy(
        update={"site_url": "https://site.example/", "site_refresh_token": SecretStr("secret")}
    )


@respx.mock
def test_nothing_is_asked_without_a_site(settings: Settings) -> None:
    assert refresh_site(settings) is None
    assert not respx.calls


@respx.mock
def test_the_site_is_asked_with_its_token(site: Settings) -> None:
    route = respx.post(REFRESH_URL).mock(return_value=httpx.Response(204))
    assert refresh_site(site) is True
    assert route.calls.last.request.headers["Authorization"] == "Bearer secret"


@respx.mock
@pytest.mark.parametrize(
    "outcome",
    [httpx.Response(401), httpx.ConnectError("refused"), httpx.InvalidURL("port too big")],
    ids=["refused", "down", "rejected-on-send"],
)
def test_a_failed_refresh_is_reported_and_logged(
    site: Settings, outcome: httpx.Response | Exception, caplog: pytest.LogCaptureFixture
) -> None:
    respx.post(REFRESH_URL).mock(side_effect=[outcome])
    with caplog.at_level(logging.WARNING):
        assert refresh_site(site) is False
    assert [record.message for record in caplog.records] == ["site_refresh_failed"]
    assert "secret" not in caplog.text


@respx.mock
@pytest.mark.parametrize(
    "update",
    [
        {"site_url": "https://site.example"},
        {"site_refresh_token": SecretStr("secret")},
        {"site_url": "http://site.example", "site_refresh_token": SecretStr("secret")},
    ],
    ids=["no-token", "no-url", "plain-http"],
)
def test_a_wrongly_configured_site_is_reported_without_a_request(
    settings: Settings, update: dict[str, object]
) -> None:
    assert refresh_site(settings.model_copy(update=update)) is False
    assert not respx.calls


@respx.mock
def test_a_local_site_may_use_plain_http(settings: Settings) -> None:
    respx.post("http://localhost:3000/api/refresh").mock(return_value=httpx.Response(204))
    local = {"site_url": "http://localhost:3000", "site_refresh_token": SecretStr("secret")}
    assert refresh_site(settings.model_copy(update=local)) is True


@respx.mock
def test_a_malformed_address_is_reported_without_a_request(
    site: Settings, caplog: pytest.LogCaptureFixture
) -> None:
    bad = site.model_copy(update={"site_url": "https://site.example:abc"})
    with caplog.at_level(logging.WARNING):
        assert refresh_site(bad) is False
    assert [record.message for record in caplog.records] == ["site_refresh_bad_url"]
    assert not respx.calls


@respx.mock
@pytest.mark.parametrize("scheme", ["http", "https"])
def test_an_address_with_credentials_is_refused_without_logging_them(
    site: Settings, scheme: str, caplog: pytest.LogCaptureFixture
) -> None:
    with_credentials = site.model_copy(update={"site_url": f"{scheme}://admin:pw@site.example"})
    with caplog.at_level(logging.WARNING):
        assert refresh_site(with_credentials) is False
    assert [record.message for record in caplog.records] == ["site_refresh_url_has_credentials"]
    assert caplog.records[0].__dict__["site"] == "site.example"
    assert "pw" not in caplog.text
    assert not respx.calls
