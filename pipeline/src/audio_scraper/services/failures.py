import httpx
from yt_dlp.utils import DownloadError

from audio_scraper.audio.ffmpeg import FFmpegError
from audio_scraper.sources.registry import UnsupportedSourceError

# What one unreachable or broken episode raises: a removed upload, a dead link, a corrupt or
# moved file.
EPISODE_ERRORS = (DownloadError, FFmpegError, httpx.HTTPError, OSError, UnsupportedSourceError)
