import logging

from rich.console import Console
from rich.logging import RichHandler

_STANDARD = set(vars(logging.makeLogRecord({}))) | {"message", "asctime"}


class ExtraFormatter(logging.Formatter):
    """Log calls put their data in `extra`; show it after the event name as key=value."""

    def format(self, record: logging.LogRecord) -> str:
        extra = {k: v for k, v in vars(record).items() if k not in _STANDARD}
        message = super().format(record)
        return " ".join([message, *(f"{key}={value}" for key, value in extra.items())])


def console_handler(console: Console) -> logging.Handler:
    handler = RichHandler(console=console)
    handler.setFormatter(ExtraFormatter())
    return handler
