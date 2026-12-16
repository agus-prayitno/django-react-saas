import csv

import chardet
from dateutil.parser import parse
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.utils.encoding import force_str
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import ParseError, ValidationError
from rest_framework.parsers import BaseParser
from rest_framework_csv.orderedrows import OrderedRows


class CsvParser(BaseParser):
    def __init__(self, language='ja'):
        self.HEADERS = [
            {'field': 'employee_id', 'name': _('Employee ID'), 'default': '12345'},
            {
                'field': 'last_name',
                'name': _('Last Name'),
                'default': _('CSV.SAMPLE_LAST_NAME'),
                'required': True,
            },
            {
                'field': 'first_name',
                'name': _('First Name'),
                'default': _('CSV.SAMPLE_FIRST_NAME'),
                'required': True,
            },
            {
                'field': 'last_name_kana',
                'name': _('Furigana Last Name'),
                'default': _('CSV.SAMPLE_FURIGANA_FIRST_NAME'),
            },
            {
                'field': 'first_name_kana',
                'name': _('Furigana First Name'),
                'default': _('CSV.SAMPLE_FURIGANA_LAST_NAME'),
            },
            {
                'field': 'email',
                'name': _('E-mail'),
                'default': _('CSV.SAMPLE_MAIL'),
                'required': True,
            },
            {'field': 'language', 'name': _('Language'), 'default': language},
            {
                'field': 'birth_date',
                'name': _('Birth Date'),
                'default': '1953/05/30',
                'format': '%Y/%m/%d',
            },
            {'field': 'gender', 'name': _('Gender'), 'default': 'M'},
            {'field': 'job_title', 'name': _('Job Title'), 'default': _('CSV.SAMPLE_JOB_TITLE')},
            {'field': 'department', 'name': _('Department'), 'default': _('CSV.SAMPLE_DEPARTMENT')},
            {
                'field': 'hiring_date',
                'name': _('Date of joining'),
                'default': '1990/04/30',
                'format': '%Y/%m/%d',
            },
            {'field': 'memo', 'name': _('Memo'), 'default': _('CSV.SAMPLE_MEMO')},
            {'field': 'dashboard_user', 'name': _('Dashboard User'), 'default': 'N'},
            {'field': 'hr_user', 'name': _('Hr'), 'default': 'N'},
        ]

        HEADERS_DOWNLOAD = self.HEADERS.copy()
        HEADERS_TEMP = [
            {
                'field': 'last_login',
                'name': _('Last Login Time'),
                'type': 'date',
                'format': '%Y/%m/%d %H:%M:%S',
            },
            {
                'field': 'hierarchy_subordinate',
                'name': _('Number of Managers'),
                'filter': {'status': 'approved'},
                'related': True,
            },
            {
                'field': 'hierarchy_manager',
                'name': _('Number of Subordinates'),
                'filter': {'status': 'approved'},
                'related': True,
            },
            {
                'field1': 'hierarchy_manager',
                'field2': 'hierarchy_subordinate',
                'name': _('Awaiting Approval'),
                'related': True,
                'merge': True,
                'field': 'awaiting_approval',
                'filter': {'status': 'sent'},
            },
            {
                'field1': 'hierarchy_manager',
                'field2': 'hierarchy_subordinate',
                'name': _('Not yet approved'),
                'related': True,
                'merge': True,
                'require_user': True,
                'field': 'not_yet_approved',
                'filter': {'status': 'sent'},
            },
            {
                'field1': 'manager_sessions',
                'field2': 'subordinate_sessions',
                'name': _('Last Session'),
                'related': True,
                'merge': True,
                'field': 'manager_subordinate_session',
                'values': 'date',
                'order_by': '-date',
                'type': 'date',
                'format': '%Y/%m/%d %H:%M:%S',
            },
        ]

        self.HEADERS_DOWNLOAD = HEADERS_DOWNLOAD + HEADERS_TEMP

        self.required_headers = [
            header for header in self.HEADERS if 'required' in header and header['required']
        ]

    file_field_mappings = {}

    def unicode_csv_reader(self, csv_data, dialect=csv.excel, **kwargs):
        csv_reader = csv.reader(csv_data, dialect=dialect, **kwargs)
        yield from csv_reader

    def universal_newlines(self, stream):
        yield from stream.splitlines()

    def validate_required_header(self, header):
        diff = set([header['field'] for header in self.required_headers]).difference(set(header))
        if bool(list(diff)):
            raise ValidationError(
                _('Required header {diff} not in csv').format(diff=','.join(diff))
            )

    def map_fields(self):
        self.fields = {}

    def validate_required_fields(self, row, row_number):
        role_valid_values = ['', 'Y', 'N', 'n', 'y']
        csv_row = row_number + 2

        for header in self.required_headers:
            if not row[header['field']]:
                raise ValidationError(
                    _('Required fields {fields} not in csv at row {csv_row}').format(
                        fields=header['name'], csv_row=csv_row
                    )
                )

        try:
            validate_email(row['email'])
        except DjangoValidationError as err:
            raise ValidationError(
                _('E-mail is invalid for row {csv_row}').format(csv_row=csv_row)
            ) from err

        if 'dashboard_user' in row and (row['dashboard_user'] not in role_valid_values):
            raise ValidationError(
                _('Dashboard user value is invalid for row {csv_row}').format(csv_row=csv_row)
            )
        if 'hr_user' in row and (row['hr_user'] not in role_valid_values):
            raise ValidationError(
                _('Hr user value is invalid for row {csv_row}').format(csv_row=csv_row)
            )
        if 'email' in row and ('@sample.com' in row['email'] or row['email'] == 'test@test.com'):
            raise ParseError(
                _('CSV parse error - it seems you have uploaded a file with sample data.')
            )
        if 'gender' in row and row['gender'].lower() not in ['m', 'f', '']:
            raise ValidationError(_('Gender is invalid for row {csv_row}').format(csv_row=csv_row))
        if (
            'language' in row
            and row['language']
            and row['language'] not in dict(settings.LANGUAGES)
        ):
            raise ValidationError(
                _('Language does not match allowed languages at row {csv_row}: {language}').format(
                    csv_row=csv_row, language=row['language']
                )
            )
        if 'hiring_date' in row and bool(row['hiring_date']):
            try:
                row['hiring_date'] = parse(row['hiring_date'])
            except ValueError as err:
                raise ValidationError(
                    _(
                        'Date has an invalid format for row {csv_row}, should be YYYY-MM-DD or YYYY/MM/DD'
                    ).format(csv_row=csv_row)
                ) from err

        if 'birth_date' in row and bool(row['birth_date']):
            try:
                row['birth_date'] = parse(row['birth_date'])
            except ValueError as err:
                raise ValidationError(
                    _(
                        'Date has an invalid format for row {csv_row}, should be YYYY-MM-DD or YYYY/MM/DD'
                    ).format(csv_row=csv_row)
                ) from err
        return row

    def __call__(self, file):

        parser_context = None or {}
        delimiter = parser_context.get('delimiter', ',')

        try:
            strdata = file.read()
            encoding = chardet.detect(strdata)['encoding']
            if encoding in ['SHIFT_JIS', 'ISO-2022-JP', 'CP932']:
                strdata = force_str(strdata, encoding=encoding)
            else:
                strdata = force_str(strdata, encoding='utf-8-sig')
            binary = self.universal_newlines(strdata)
            rows = self.unicode_csv_reader(binary, delimiter=delimiter)
            data = OrderedRows(next(rows))
        except Exception as err:
            raise ParseError(_('CSV parse error - file format seems to be invalid')) from err

        if len(strdata.splitlines()) <= 1:
            raise ParseError(_('CSV parse error - file seems empty'))

        if 'Eメール' in data.header:
            self.lang = 'ja'
        elif 'E-mail' in data.header:
            self.lang = 'en'
        elif '电子邮件' in data.header:
            self.lang = 'zh'
        else:
            self.lang = 'ja'

        header_name = [header['name'] for header in self.HEADERS_DOWNLOAD]
        header_field = [header['field'] for header in self.HEADERS]
        for val in data.header:
            if val not in header_name:
                raise ValidationError(_('CSV column is invalid: {k}').format(k=val))

        self.validate_required_header(header_field)

        for counter, row in enumerate(rows):
            row_data = dict(zip(header_field, row, strict=False))
            row_data = self.validate_required_fields(row_data, counter)
            data.append({k: v for k, v in row_data.items() if (v != '' and v is not None)})
        return data
