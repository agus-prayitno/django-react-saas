import gettext
from pathlib import Path


LOCALE_DIR = Path(__file__).parent / "locale"
DASHBOARD_MESSAGES = (
    "Dashboard",
    "%(count)s people found",
    "Search Employee",
    "Company Report",
    "Team session attendance",
    "Employees grouped by the number of sessions attended",
    "No report data available",
    "Employees",
    "Team session ratings",
    "Distribution of ratings for team sessions",
    "Team session statistics",
    "Number of sessions and average rating",
    "Rating",
    "Total sessions",
    "Weekly",
    "Monthly",
    "Open dashboard",
    "Dashboard FAQ",
)


def main():
    for language in ("ja", "zh"):
        catalog = gettext.translation(
            "djangojs",
            localedir=LOCALE_DIR,
            languages=[language],
        )
        missing = [
            message
            for message in DASHBOARD_MESSAGES
            if catalog.gettext(message) == message
        ]
        if missing:
            raise SystemExit(
                f"Missing {language} dashboard translations: {', '.join(missing)}"
            )
        print(f"Verified {len(DASHBOARD_MESSAGES)} dashboard translations for {language}.")


if __name__ == "__main__":
    main()
