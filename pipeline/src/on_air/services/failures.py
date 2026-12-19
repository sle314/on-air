import httpx
from yt_dlp.utils import DownloadError

from on_air.audio.ffmpeg import FFmpegError
from on_air.sources.registry import UnsupportedSourceError
from on_air.storage import UnsafeEpisodeIdError

# What one unreachable or broken episode raises: a removed upload, a dead link, a corrupt or
# moved file, an id that names no safe folder.
EPISODE_ERRORS = (
    DownloadError,
    FFmpegError,
    httpx.HTTPError,
    OSError,
    UnsupportedSourceError,
    UnsafeEpisodeIdError,
)
