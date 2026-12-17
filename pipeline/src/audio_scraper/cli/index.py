from audio_scraper.cli.runtime import console, run
from audio_scraper.config import Settings
from audio_scraper.services.learning import learn_from_runs


def index_command() -> None:
    """Fingerprint the songs of every analysed episode, so repeats are recognised locally."""
    settings = Settings()
    learned = run(settings, learn_from_runs)
    console.print(f"Indexed {learned} new recordings.")
