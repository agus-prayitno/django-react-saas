import json
import os
import tempfile
from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection
from django.test import TestCase


class CaptureSchemaTests(TestCase):

    def capture(self):
        handle, path = tempfile.mkstemp(suffix=".json")
        os.close(handle)
        self.addCleanup(os.remove, path)
        out = StringIO()
        call_command("capture_schema", output=path, stdout=out)
        with open(path, encoding="utf-8") as snapshot_file:
            raw = snapshot_file.read()
        return json.loads(raw), raw, out.getvalue()

    def test_snapshot_records_the_database_vendor(self):
        snapshot, _, _ = self.capture()

        self.assertEqual(snapshot["vendor"], connection.vendor)

    def test_snapshot_lists_tables_in_sorted_order(self):
        snapshot, _, _ = self.capture()

        names = [table["name"] for table in snapshot["tables"]]
        self.assertEqual(names, sorted(names))
        self.assertIn("users_authuser", names)

    def test_table_columns_carry_name_type_null_and_default(self):
        snapshot, _, _ = self.capture()

        table = next(t for t in snapshot["tables"] if t["name"] == "users_authuser")
        columns = {column["name"]: column for column in table["columns"]}
        self.assertEqual(
            set(columns["email"]), {"name", "type", "null_ok", "default"}
        )
        self.assertIn("id", columns)
        self.assertIn("company_id", columns)
        self.assertIsInstance(columns["email"]["null_ok"], bool)

    def test_table_constraints_include_the_primary_key(self):
        snapshot, _, _ = self.capture()

        table = next(t for t in snapshot["tables"] if t["name"] == "users_authuser")
        primary_keys = [
            c for c in table["constraints"].values() if c.get("primary_key")
        ]
        self.assertEqual(len(primary_keys), 1)

    def test_file_is_stable_sorted_json_ending_with_a_newline(self):
        _, raw, _ = self.capture()

        self.assertTrue(raw.endswith("}\n"))
        self.assertEqual(raw, json.dumps(json.loads(raw), indent=2, sort_keys=True) + "\n")

    def test_two_captures_of_the_same_database_are_identical(self):
        _, first, _ = self.capture()
        _, second, _ = self.capture()

        self.assertEqual(first, second)

    def test_command_reports_table_count_and_path(self):
        snapshot, _, message = self.capture()

        self.assertIn("Captured {} tables".format(len(snapshot["tables"])), message)

    def test_output_option_is_required(self):
        with self.assertRaises(CommandError):
            call_command("capture_schema")

    def test_unwritable_output_path_raises(self):
        with tempfile.TemporaryDirectory() as folder:
            missing = os.path.join(folder, "missing", "schema.json")
            with self.assertRaises((OSError, CommandError)):
                call_command("capture_schema", output=missing, stdout=StringIO())
