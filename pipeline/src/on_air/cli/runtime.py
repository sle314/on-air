import asyncio
import logging
from collections.abc import Awaitable, Callable

import typer
from rich.console import Console

from on_air.cli.logs import console_handler
from on_air.config import Settings
from on_air.context import Context, open_context
from on_air.recognition.base import RecognizerUnavailableError

console = Console()


def configure_logging() -> None:
    logging.basicConfig(level=logging.INFO, handlers=[console_handler(console)])


def run[T](settings: Settings, work: Callable[[Context], Awaitable[T]]) -> T:
    configure_logging()

    async def main() -> T:
        async with open_context(settings) as context:
            return await work(context)

    try:
        return asyncio.run(main())
    except RecognizerUnavailableError as error:
        console.print(outage_message(error))
        raise typer.Exit(1) from error


def outage_message(error: RecognizerUnavailableError) -> str:
    return f"{error} keeps failing; progress is saved, so run this again later."
