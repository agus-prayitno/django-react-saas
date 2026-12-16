import datetime

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from api.models import Company, CompanyIpList, ip_validator
from api.tests.base_test import BaseTestCase


class IpValidatorTests(SimpleTestCase):
    def test_accepts_ipv4_addresses(self):
        for address in ('10.0.0.1', '255.255.255.255'):
            with self.subTest(address=address):
                ip_validator(address)

    def test_accepts_ipv6_addresses(self):
        for address in (
            '::1',
            '2001:db8::1',
            'fe80::1ff:fe23:4567:890a',
            '2001:0db8:0000:0000:0000:ff00:0042:8329',
            '::ffff:192.0.2.128',
        ):
            with self.subTest(address=address):
                ip_validator(address)

    def test_rejects_text_that_is_not_an_address(self):
        for address in (
            '',
            '10.0.0',
            '300.1.1.1',
            'hello',
            '10.0.0.1/24',
            '2001:db8::g',
            '12345::1',
            '1:2:3:4:5:6:7:8:9',
        ):
            with self.subTest(address=address), self.assertRaises(ValidationError):
                ip_validator(address)


class SoftDeleteModelTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name='Acme', from_date=datetime.date.today(), volume=10
        )

    def test_delete_hides_the_row_but_keeps_it(self):
        self.company.delete()
        self.assertFalse(Company.objects.filter(pk=self.company.pk).exists())
        self.assertTrue(Company.all_objects.get(pk=self.company.pk).is_deleted)

    def test_undelete_brings_the_row_back(self):
        self.company.delete()
        Company.all_objects.get(pk=self.company.pk).undelete()
        self.assertTrue(Company.objects.filter(pk=self.company.pk).exists())

    def test_hard_delete_removes_the_row_for_good(self):
        self.company.hard_delete()
        self.assertFalse(Company.all_objects.filter(pk=self.company.pk).exists())

    def test_a_company_ip_list_entry_holds_the_longest_ipv6_text_form(self):
        # The full eight group form is the longest one Django's IPv6 validator accepts.
        address = '2001:0db8:0000:0000:0000:ff00:0042:8329'
        self.assertEqual(len(address), 39)
        entry = CompanyIpList.objects.create(company=self.company, ip_address=address)
        entry.full_clean()
        entry.refresh_from_db()
        self.assertEqual(entry.ip_address, address)

    def test_a_company_ip_list_entry_rejects_a_bad_address(self):
        entry = CompanyIpList(company=self.company, ip_address='nope')
        with self.assertRaises(ValidationError):
            entry.full_clean()
