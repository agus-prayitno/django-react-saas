import json

from django.core.management.base import BaseCommand
from django.db import connection


class Command(BaseCommand):
    help = 'Write live database columns and constraints as JSON for schema comparison.'

    def add_arguments(self, parser):
        parser.add_argument('--output', required=True)

    def handle(self, *args, **options):
        introspection = connection.introspection
        tables = []
        with connection.cursor() as cursor:
            for table_name in sorted(introspection.table_names(cursor)):
                columns = []
                for field in introspection.get_table_description(cursor, table_name):
                    columns.append(
                        {
                            'name': field.name,
                            'type': introspection.get_field_type(field.type_code, field),
                            'null_ok': field.null_ok,
                            'default': field.default,
                        }
                    )
                tables.append(
                    {
                        'name': table_name,
                        'columns': columns,
                        'constraints': introspection.get_constraints(cursor, table_name),
                    }
                )

        snapshot = {
            'vendor': connection.vendor,
            'tables': tables,
        }
        with open(options['output'], 'w', encoding='utf-8') as output_file:
            json.dump(snapshot, output_file, indent=2, sort_keys=True, default=str)
            output_file.write('\n')
        self.stdout.write(
            self.style.SUCCESS('Captured {} tables to {}'.format(len(tables), options['output']))
        )
