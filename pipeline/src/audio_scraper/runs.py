from audio_scraper.domain.models import Model
from audio_scraper.params import AnalysisParams


class RunRecord(Model):
    """What a finished analysis used and how it went, so a backfill can skip it next time."""

    params: AnalysisParams
    clips: int
    failed: int
    from_index: int = 0
    failed_at: tuple[float, ...] = ()
    """Where each clip that couldn't be checked starts; empty in runs recorded before this was
    kept, even when some failed."""

    def completes(self, params: AnalysisParams) -> bool:
        return self.failed == 0 and self.params == params
