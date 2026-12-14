import logging

import httpx
from pydantic import SecretStr

from audio_scraper.config import Settings
from audio_scraper.http import USER_AGENT

LOG = logging.getLogger(__name__)
LOCAL_HOSTS = frozenset(["localhost", "127.0.0.1", "::1"])


def refresh_site(settings: Settings) -> bool | None:
    """Ask the site to read everything afresh, so it shows what was just loaded. None when no
    site is configured, False when it is configured wrongly, could not be reached or refused."""
    url, token = settings.site_url, settings.site_refresh_token
    if not (url or token):
        return None
    target = _target(url, token)
    if not (target and token):
        return False
    site = {"site": target.host}
    try:
        httpx.post(
            f"{str(target).rstrip('/')}/api/refresh",
            headers={
                "Authorization": f"Bearer {token.get_secret_value()}",
                "User-Agent": USER_AGENT,
            },
            timeout=30,
        ).raise_for_status()
    except httpx.HTTPError, httpx.InvalidURL:
        LOG.warning("site_refresh_failed", extra=site, exc_info=True)
        return False
    LOG.info("site_refreshed", extra=site)
    return True


def _target(url: str | None, token: SecretStr | None) -> httpx.URL | None:
    """The site's address when the token may be sent to it; None, with the reason logged."""
    if not (url and token):
        LOG.warning("site_refresh_half_configured", extra={"has_url": bool(url)})
        return None
    try:
        target = httpx.URL(url)
    except httpx.InvalidURL:
        LOG.warning("site_refresh_bad_url", exc_info=True)
        return None
    site = {"site": target.host}
    if target.userinfo:
        # httpx would send them as Basic auth in place of the token, and errors quote the URL.
        LOG.warning("site_refresh_url_has_credentials", extra=site)
        return None
    # The token lets anyone empty the site's cache, so it travels only encrypted or locally.
    if target.scheme != "https" and target.host not in LOCAL_HOSTS:
        LOG.warning("site_refresh_needs_https", extra=site)
        return None
    return target
