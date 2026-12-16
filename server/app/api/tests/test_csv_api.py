import csv
import datetime
import io

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile

from api.models import Company
from api.tests.base_test import BaseTestCase

HEADER = (
    'Employee ID,Last Name,First Name,Furigana Last Name,Furigana First Name,E-mail,'
    'Language,Birth Date,Gender,Job Title,Department,Date of joining,Memo,Dashboard User,Hr'
)


def make_row(
    email='taro@example.test',
    last='Yamada',
    first='Taro',
    language='en',
    gender='M',
    dashboard='N',
    hr='N',
    birth='1990/01/02',
    joined='2020/04/01',
):
    return f',{last},{first},,,{email},{language},{birth},{gender},Engineer,Dev,{joined},,{dashboard},{hr}'


def make_csv(*rows, header=HEADER):
    return SimpleUploadedFile(
        'users.csv', '\n'.join([header, *rows]).encode('utf-8'), content_type='text/csv'
    )


class CsvTestCase(BaseTestCase):
    format = 'multipart'

    def setUp(self):
        today = datetime.date.today()
        base = {'from_date': today, 'to_date': today.replace(year=today.year + 1), 'volume': 10}
        self.company = Company.objects.create(name='Company A', enable_login_uuid=False, **base)
        self.other_company = Company.objects.create(
            name='Company B', enable_login_uuid=False, **base
        )
        self.hr = self.make_user('hr@example.test', self.company, 'hr_user')
        self.dashboard = self.make_user('dash@example.test', self.company, 'dashboard_user')
        self.admin = self.make_user('admin@example.test', self.company, 'demo_admin')
        self.other_hr = self.make_user('otherhr@example.test', self.other_company, 'hr_user')

    def make_user(self, email, company, group):
        user = get_user_model().objects.create_user(
            email=email, username=email, password='test1234', is_activated='active', company=company
        )
        user.groups.add(Group.objects.get(name=group))
        return user

    def upload(self, upload, company=None):
        company = company or self.company
        return self.client.post(
            f'/api/v1/upload_csv/{company.uuid}/', {'file': upload}, format='multipart'
        )

    def users_in(self, company):
        return get_user_model().objects.filter(company=company)


class UploadCsvTests(CsvTestCase):
    def test_hr_uploads_users_into_company(self):
        self.login(self.hr.email, 'test1234')
        response = self.upload(
            make_csv(make_row(), make_row(email='hanako@example.test', first='Hanako'))
        )

        self.assertEqual(200, response.status_code)
        self.assertEqual(2, len(response.data['user_ids']))
        created = self.users_in(self.company).get(email='taro@example.test')
        self.assertEqual('Yamada', created.last_name)
        self.assertEqual('not_yet_active', created.is_activated)
        self.assertTrue(self.users_in(self.company).filter(email='hanako@example.test').exists())

    def test_role_columns_assign_groups(self):
        self.login(self.hr.email, 'test1234')
        self.upload(make_csv(make_row(dashboard='Y', hr='y')))

        created = self.users_in(self.company).get(email='taro@example.test')
        names = set(created.groups.values_list('name', flat=True))
        self.assertEqual({'dashboard_user', 'hr_user'}, names)

    def test_uploading_same_email_updates_instead_of_duplicating(self):
        self.login(self.hr.email, 'test1234')
        self.upload(make_csv(make_row()))
        self.upload(make_csv(make_row(last='Suzuki')))

        matches = self.users_in(self.company).filter(email='taro@example.test')
        self.assertEqual(1, matches.count())
        self.assertEqual('Suzuki', matches.get().last_name)

    def test_demo_admin_can_upload(self):
        self.login(self.admin.email, 'test1234')
        response = self.upload(make_csv(make_row()))
        self.assertEqual(200, response.status_code)

    def test_dashboard_user_cannot_upload(self):
        self.login(self.dashboard.email, 'test1234')
        response = self.upload(make_csv(make_row()))
        self.assertEqual(403, response.status_code)
        self.assertFalse(self.users_in(self.company).filter(email='taro@example.test').exists())

    def test_anonymous_cannot_upload(self):
        response = self.upload(make_csv(make_row()))
        self.assertEqual(401, response.status_code)

    def test_invalid_row_rejects_whole_file(self):
        self.login(self.hr.email, 'test1234')
        response = self.upload(make_csv(make_row(), make_row(email='not-an-email', first='Bad')))

        self.assertEqual(400, response.status_code)
        self.assertIn('row 3', str(response.data))
        self.assertFalse(self.users_in(self.company).filter(email='taro@example.test').exists())

    def test_row_validation_errors(self):
        self.login(self.hr.email, 'test1234')
        cases = {
            'gender': make_row(gender='X'),
            'language': make_row(language='fr'),
            'dashboard flag': make_row(dashboard='maybe'),
            'hr flag': make_row(hr='maybe'),
            'missing last name': make_row(last=''),
            'bad date': make_row(joined='not a date'),
        }
        for name, row in cases.items():
            with self.subTest(name):
                response = self.upload(make_csv(row))
                self.assertEqual(400, response.status_code)
        self.assertEqual(0, self.users_in(self.company).filter(email='taro@example.test').count())

    def test_sample_data_is_rejected(self):
        self.login(self.hr.email, 'test1234')
        response = self.upload(make_csv(make_row(email='someone@sample.com')))
        self.assertEqual(400, response.status_code)

    def test_header_only_file_is_empty(self):
        self.login(self.hr.email, 'test1234')
        response = self.upload(make_csv())
        self.assertEqual(400, response.status_code)

    def test_unknown_column_is_rejected(self):
        self.login(self.hr.email, 'test1234')
        response = self.upload(make_csv(make_row(), header=HEADER + ',Shoe Size'))
        self.assertEqual(400, response.status_code)
        self.assertIn('Shoe Size', str(response.data))


class SampleCsvTests(CsvTestCase):
    def test_sample_has_header_and_one_example_row(self):
        self.login(self.hr.email, 'test1234')
        response = self.client.get('/api/v1/sample_csv/sample.csv')

        self.assertEqual(200, response.status_code)
        rows = list(csv.reader(io.StringIO(response.content.decode('utf-8-sig'))))
        self.assertEqual(2, len(rows))
        self.assertEqual(rows[0], HEADER.split(','))


class DownloadCsvTests(CsvTestCase):
    def download(self, company=None):
        company = company or self.company
        response = self.client.get(f'/api/v1/download_csv/{company.uuid}/')
        return response

    def parse(self, response):
        return list(csv.reader(io.StringIO(response.content.decode('utf-8-sig'))))

    def test_hr_downloads_own_company_users(self):
        self.login(self.hr.email, 'test1234')
        response = self.download()

        self.assertEqual(200, response.status_code)
        rows = self.parse(response)
        header, body = rows[0], rows[1:]
        self.assertEqual('E-mail', header[5])
        emails = {row[5] for row in body}
        self.assertEqual({'hr@example.test', 'dash@example.test', 'admin@example.test'}, emails)
        self.assertNotIn('otherhr@example.test', emails)

    def test_role_columns_report_y_and_n(self):
        self.login(self.hr.email, 'test1234')
        rows = {row[5]: row for row in self.parse(self.download())[1:]}
        header = self.parse(self.download())[0]
        hr_col = header.index('Hr')
        self.assertEqual('Y', rows['hr@example.test'][hr_col])
        self.assertEqual('N', rows['dash@example.test'][hr_col])

    def test_hr_cannot_download_other_company(self):
        self.login(self.hr.email, 'test1234')
        response = self.download(self.other_company)
        self.assertEqual(403, response.status_code)

    def test_dashboard_user_cannot_download(self):
        self.login(self.dashboard.email, 'test1234')
        response = self.download()
        self.assertEqual(403, response.status_code)

    def test_demo_admin_can_download_any_company(self):
        self.login(self.admin.email, 'test1234')
        response = self.download(self.other_company)
        self.assertEqual(200, response.status_code)
        emails = {row[5] for row in self.parse(response)[1:]}
        self.assertEqual({'otherhr@example.test'}, emails)

    def test_anonymous_cannot_download(self):
        response = self.download()
        self.assertEqual(401, response.status_code)

    def test_search_filters_rows(self):
        self.login(self.hr.email, 'test1234')
        response = self.client.get(f'/api/v1/download_csv/{self.company.uuid}/?search=dash@example')
        emails = {row[5] for row in self.parse(response)[1:]}
        self.assertEqual({'dash@example.test'}, emails)
