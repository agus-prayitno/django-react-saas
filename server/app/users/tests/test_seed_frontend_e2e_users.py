from io import StringIO

from django.contrib.auth.models import Group
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from api.models import Company
from users.models import AuthUser

PASSWORD = 'LocalOnly-Test-2468'
COMPANY_NAME = 'Frontend Browser Test Company'


class SeedFrontendE2EUsersTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_demo_roles', verbosity=0)

    def seed(self):
        out = StringIO()
        call_command('seed_frontend_e2e_users', stdout=out)
        return out.getvalue()

    def test_creates_the_company_with_expected_values(self):
        self.seed()

        company = Company.all_objects.get(name=COMPANY_NAME)
        self.assertEqual(company.volume, 25)
        self.assertEqual(company.order_id, 'frontend-e2e-local')
        self.assertIsNone(company.to_date)
        self.assertFalse(company.is_deleted)

    def test_creates_admin_and_client_accounts_in_the_company(self):
        self.seed()

        company = Company.all_objects.get(name=COMPANY_NAME)
        for email in ('e2e-admin@example.test', 'e2e-client@example.test'):
            user = AuthUser.all_objects.get(email=email)
            self.assertEqual(user.company_id, company.id)
            self.assertTrue(user.is_active)
            self.assertEqual(user.is_activated, 'active')

    def test_each_account_gets_exactly_its_own_role(self):
        self.seed()

        admin = AuthUser.all_objects.get(email='e2e-admin@example.test')
        client = AuthUser.all_objects.get(email='e2e-client@example.test')
        self.assertEqual([g.name for g in admin.groups.all()], ['demo_admin'])
        self.assertEqual([g.name for g in client.groups.all()], ['dashboard_user'])

    def test_accounts_can_log_in_through_the_api_with_the_local_password(self):
        self.seed()

        response = self.client.post(
            '/api/v1/login/',
            {'email': 'e2e-admin@example.test', 'password': PASSWORD},
        )

        self.assertEqual(response.status_code, 200)
        self.assertIn('access', response.data)

    def test_wrong_password_is_rejected(self):
        self.seed()

        response = self.client.post(
            '/api/v1/login/',
            {'email': 'e2e-admin@example.test', 'password': 'nope'},
        )

        self.assertEqual(response.status_code, 401)

    def test_running_twice_does_not_duplicate_rows(self):
        self.seed()
        self.seed()

        self.assertEqual(Company.all_objects.filter(name=COMPANY_NAME).count(), 1)
        self.assertEqual(
            AuthUser.all_objects.filter(
                email__endswith='@example.test', email__startswith='e2e-'
            ).count(),
            2,
        )

    def test_rerun_restores_a_soft_deleted_account_and_resets_password(self):
        self.seed()
        user = AuthUser.all_objects.get(email='e2e-client@example.test')
        user.set_password('changed')
        user.save()
        # A real soft delete renames the email and moves it into old_email.
        AuthUser.objects.filter(pk=user.pk).delete()
        user.refresh_from_db()
        self.assertTrue(user.is_deleted)
        self.assertNotEqual(user.email, 'e2e-client@example.test')

        self.seed()

        user.refresh_from_db()
        self.assertFalse(user.is_deleted)
        self.assertEqual(user.email, 'e2e-client@example.test')
        self.assertTrue(user.is_active)
        self.assertTrue(user.check_password(PASSWORD))
        self.assertEqual(AuthUser.all_objects.filter(employee_id='e2e-client').count(), 1)

    def test_rerun_restores_a_soft_deleted_company(self):
        self.seed()
        Company.all_objects.filter(name=COMPANY_NAME).update(is_deleted=True)

        self.seed()

        self.assertFalse(Company.all_objects.get(name=COMPANY_NAME).is_deleted)

    def test_prints_progress_and_success_messages(self):
        output = self.seed()

        self.assertIn('Creating isolated frontend test accounts.', output)
        self.assertIn('Frontend test accounts are ready.', output)

    def test_missing_roles_roll_back_everything(self):
        Group.objects.all().delete()

        with self.assertRaises((KeyError, CommandError)):
            self.seed()

        self.assertFalse(Company.all_objects.filter(name=COMPANY_NAME).exists())
        self.assertFalse(AuthUser.all_objects.filter(email='e2e-admin@example.test').exists())
