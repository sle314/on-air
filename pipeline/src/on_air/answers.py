from pydantic import BaseModel, ConfigDict, JsonValue

type Record = dict[str, JsonValue]


class Lenient(BaseModel):
    """An outside service's answer, read for the fields we use and nothing else."""

    model_config = ConfigDict(extra="ignore", populate_by_name=True)


def as_record(value: JsonValue) -> Record:
    if not isinstance(value, dict):
        message = f"expected a JSON object, got {type(value).__name__}"
        raise TypeError(message)
    return value
