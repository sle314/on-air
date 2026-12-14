from typing import Self

from audio_scraper.domain.models import Model


class AggregationParams(Model):
    min_hits: int = 2
    max_gap: int = 3
    min_density: float = 0.5


class AnalysisParams(Model):
    step_s: float = 60.0
    clip_s: float = 12.0
    stride: int = 1
    aggregation: AggregationParams = AggregationParams()

    def with_overrides(self, **values: float | None) -> Self:
        given = {key: value for key, value in values.items() if value is not None}
        nested = {k: v for k, v in given.items() if k in AggregationParams.model_fields}
        top = {k: v for k, v in given.items() if k in type(self).model_fields}
        aggregation = self.aggregation.model_copy(update=nested)
        return self.model_copy(update={**top, "aggregation": aggregation})
