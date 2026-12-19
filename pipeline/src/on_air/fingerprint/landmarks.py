import numpy as np
from scipy.ndimage import maximum_filter
from scipy.signal import stft

FFT_SIZE, HOP = 1024, 256
PEAK_AREA = (21, 21)
PEAK_PERCENTILE = 90
FAN_OUT, MAX_DT, MAX_DF = 5, 63, 63
# How many later peaks to consider when looking for an anchor's FAN_OUT partners.
SEARCH = 40
# About one pair in this many is kept, chosen by hash, so index and query keep the same ones.
KEEP_ONE_IN = 4
# Bump on any change to which hashes are made or kept: an index built otherwise matches poorly.
FORMAT = 2
# Knuth's multiplicative hash; it spreads every field of a pair's hash into the bits thinned on.
_MIX = np.uint64(2654435761)


class Landmarks:
    """Pairs of spectrogram peaks hashed as (frequency, frequency step, time step), with
    the time of each pair's first peak: the same method Shazam's fingerprints use."""

    def __init__(self, hashes: np.ndarray, times: np.ndarray) -> None:
        self.hashes = hashes
        self.times = times

    def __len__(self) -> int:
        return len(self.hashes)


def landmarks(samples: np.ndarray) -> Landmarks:
    hashes, starts = _pairs(*_peaks(samples))
    kept = thinned(hashes)
    return Landmarks(hashes[kept].astype(np.int32), starts[kept])


def thinned(hashes: np.ndarray) -> np.ndarray:
    """Which pairs to keep: a plain `hash % n` would only look at the time step, the low bits."""
    mixed = (hashes.astype(np.uint64) * _MIX) & np.uint64(0xFFFFFFFF)
    return (mixed >> np.uint64(16)) % KEEP_ONE_IN == 0


def _peaks(samples: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    if len(samples) < FFT_SIZE:
        return np.empty(0, np.int64), np.empty(0, np.int64)
    _, _, spectrum = stft(samples, nperseg=FFT_SIZE, noverlap=FFT_SIZE - HOP)
    level = np.log1p(np.abs(spectrum))
    is_peak = (maximum_filter(level, size=PEAK_AREA) == level) & (
        level > np.percentile(level, PEAK_PERCENTILE)
    )
    freqs, times = np.nonzero(is_peak)
    order = np.argsort(times, kind="stable")
    return freqs[order].astype(np.int64), times[order].astype(np.int64)


def _pairs(freqs: np.ndarray, times: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Pairs each peak with the first FAN_OUT later peaks inside its target zone."""
    count = len(times)
    later = np.arange(count)[:, None] + np.arange(1, SEARCH + 1)[None, :]
    inside = later < count
    later = np.minimum(later, max(count - 1, 0))
    dt, df = times[later] - times[:, None], freqs[later] - freqs[:, None]
    ok = inside & (dt >= 1) & (dt <= MAX_DT) & (np.abs(df) <= MAX_DF)
    ok &= np.cumsum(ok, axis=1) <= FAN_OUT
    anchor = np.broadcast_to(np.arange(count)[:, None], ok.shape)[ok]
    hashed = (freqs[anchor] << 15) | ((df[ok] + MAX_DF + 1) << 7) | dt[ok]
    return hashed, times[anchor].astype(np.int32)
