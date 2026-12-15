import gettext
import unittest
from contextlib import redirect_stdout
from io import StringIO
from unittest import mock

import verify_dashboard_catalogs as checker


class FakeCatalog:
    def __init__(self, translated):
        self.translated = translated

    def gettext(self, message):
        return message + "!" if message in self.translated else message


MO_FILES = [
    checker.LOCALE_DIR / language / "LC_MESSAGES" / "djangojs.mo"
    for language in ("ja", "zh")
]


@unittest.skipUnless(
    all(path.exists() for path in MO_FILES),
    "compiled djangojs.mo catalogs are missing (they are gitignored and built "
    "by the Dockerfile); run msgfmt or rebuild the image",
)
class RealCatalogTests(unittest.TestCase):

    def test_shipped_ja_and_zh_catalogs_cover_every_dashboard_message(self):
        out = StringIO()

        with redirect_stdout(out):
            checker.main()

        count = len(checker.DASHBOARD_MESSAGES)
        self.assertIn("Verified {} dashboard translations for ja.".format(count), out.getvalue())
        self.assertIn("Verified {} dashboard translations for zh.".format(count), out.getvalue())

    def test_message_list_has_no_duplicates(self):
        messages = checker.DASHBOARD_MESSAGES

        self.assertEqual(len(messages), len(set(messages)))

    def test_locale_dir_points_at_the_app_locale_folder(self):
        self.assertTrue(checker.LOCALE_DIR.is_dir())
        self.assertTrue((checker.LOCALE_DIR / "ja" / "LC_MESSAGES" / "djangojs.mo").exists())


class MainFailureTests(unittest.TestCase):

    def run_main(self, catalogs):
        def fake_translation(domain, localedir, languages):
            self.assertEqual(domain, "djangojs")
            return catalogs[languages[0]]

        with mock.patch.object(gettext, "translation", fake_translation):
            out = StringIO()
            with redirect_stdout(out):
                checker.main()
        return out.getvalue()

    def test_exits_naming_the_language_and_missing_messages(self):
        everything = set(checker.DASHBOARD_MESSAGES)
        catalogs = {
            "ja": FakeCatalog(everything - {"Weekly", "Rating"}),
            "zh": FakeCatalog(everything),
        }

        with self.assertRaises(SystemExit) as caught:
            self.run_main(catalogs)

        message = str(caught.exception)
        self.assertIn("Missing ja dashboard translations", message)
        self.assertIn("Weekly", message)
        self.assertIn("Rating", message)

    def test_second_language_is_checked_after_the_first_passes(self):
        everything = set(checker.DASHBOARD_MESSAGES)
        catalogs = {
            "ja": FakeCatalog(everything),
            "zh": FakeCatalog(everything - {"Dashboard FAQ"}),
        }

        with self.assertRaises(SystemExit) as caught:
            self.run_main(catalogs)

        self.assertIn("Missing zh dashboard translations: Dashboard FAQ", str(caught.exception))

    def test_a_catalog_that_returns_the_source_text_counts_as_missing(self):
        catalogs = {"ja": FakeCatalog(set()), "zh": FakeCatalog(set())}

        with self.assertRaises(SystemExit) as caught:
            self.run_main(catalogs)

        for message in checker.DASHBOARD_MESSAGES:
            self.assertIn(message, str(caught.exception))

    def test_missing_catalog_file_raises_instead_of_passing(self):
        with mock.patch.object(checker, "LOCALE_DIR", checker.LOCALE_DIR / "nowhere"):
            with self.assertRaises(FileNotFoundError):
                checker.main()
