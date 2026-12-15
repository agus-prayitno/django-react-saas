import datetime
import pickle

from api.models import Company
from api.tests.base_test import BaseTestCase
from users.models import AuthUser


class SoftDeleteQuerySetTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        cls.today = datetime.date.today()

    def make_company(self, name):
        return Company.objects.create(name=name, from_date=self.today, volume=10)

    def test_queryset_delete_soft_deletes_matching_rows(self):
        keep = self.make_company("Keep")
        gone = self.make_company("Gone")

        Company.objects.filter(pk=gone.pk).delete()

        self.assertFalse(Company.objects.filter(pk=gone.pk).exists())
        self.assertTrue(Company.all_objects.get(pk=gone.pk).is_deleted)
        self.assertFalse(Company.all_objects.get(pk=keep.pk).is_deleted)

    def test_queryset_delete_reports_how_many_rows_it_deleted(self):
        self.make_company("A")
        self.make_company("B")

        total, per_model = Company.objects.filter(name__in=["A", "B"]).delete()

        self.assertEqual(total, 2)
        self.assertEqual(per_model, {"company": 2})

    def test_delete_on_an_empty_queryset_does_nothing(self):
        self.assertIsNone(Company.objects.none().delete())

    def test_delete_refuses_a_sliced_queryset(self):
        self.make_company("A")
        with self.assertRaises(AssertionError):
            Company.objects.all()[:1].delete()

    def test_delete_refuses_values_querysets(self):
        self.make_company("A")
        with self.assertRaises(TypeError):
            Company.objects.values("name").delete()

    def test_undelete_is_refused_after_values(self):
        company = self.make_company("Valued")
        with self.assertRaises(TypeError):
            Company.all_objects.filter(pk=company.pk).values("name").undelete()

    def test_hard_delete_is_refused_after_values(self):
        company = self.make_company("Valued")
        with self.assertRaises(TypeError):
            Company.objects.filter(pk=company.pk).values("name").hard_delete()

    def test_undelete_restores_soft_deleted_rows(self):
        company = self.make_company("Home")
        user = self.create_user("Una", "Delete", company)
        AuthUser.objects.filter(pk=user.pk).delete()
        self.assertFalse(AuthUser.objects.filter(pk=user.pk).exists())

        AuthUser.all_objects.filter(pk=user.pk).undelete()

        self.assertTrue(AuthUser.objects.filter(pk=user.pk).exists())
        self.assertFalse(AuthUser.all_objects.get(pk=user.pk).is_deleted)

    def test_undelete_brings_back_the_original_email(self):
        company = self.make_company("Home")
        user = self.create_user("Una", "Mail", company)
        original = user.email
        AuthUser.objects.filter(pk=user.pk).delete()
        self.assertNotEqual(AuthUser.all_objects.get(pk=user.pk).email, original)

        AuthUser.all_objects.filter(pk=user.pk).undelete()

        self.assertEqual(AuthUser.all_objects.get(pk=user.pk).email, original)

    def test_undelete_restores_a_soft_deleted_company(self):
        # Saving a soft deleted company must not need a lookup through the
        # default manager, which hides deleted rows.
        company = self.make_company("Back")
        Company.objects.filter(pk=company.pk).delete()

        Company.all_objects.filter(pk=company.pk).undelete()

        self.assertTrue(Company.objects.filter(pk=company.pk).exists())

    def test_company_can_be_saved_with_an_explicit_id_that_has_no_row(self):
        company = Company(id=987654, name="Fixture", from_date=self.today, volume=5)

        company.save()

        self.assertEqual(Company.all_objects.get(pk=987654).name, "Fixture")

    def test_undelete_refuses_a_sliced_queryset(self):
        with self.assertRaises(AssertionError):
            Company.all_objects.all()[:1].undelete()

    def test_hard_delete_removes_rows_for_good(self):
        company = self.make_company("Bye")

        Company.objects.filter(pk=company.pk).hard_delete()

        self.assertFalse(Company.all_objects.filter(pk=company.pk).exists())

    def test_hard_delete_also_removes_already_soft_deleted_rows(self):
        company = self.make_company("Bye")
        Company.objects.filter(pk=company.pk).delete()

        Company.all_objects.filter(pk=company.pk).hard_delete()

        self.assertFalse(Company.all_objects.filter(pk=company.pk).exists())

    def test_hard_delete_refuses_a_sliced_queryset(self):
        with self.assertRaises(AssertionError):
            Company.objects.all()[:1].hard_delete()

    def test_manager_only_deleted_lists_just_deleted_rows(self):
        live = self.make_company("Live")
        dead = self.make_company("Dead")
        Company.objects.filter(pk=dead.pk).delete()

        pks = set(Company.all_objects.only_deleted().values_list("pk", flat=True))

        self.assertIn(dead.pk, pks)
        self.assertNotIn(live.pk, pks)

    def test_manager_only_deleted_needs_all_objects(self):
        with self.assertRaises(ValueError):
            Company.objects.only_deleted()

    def test_queryset_only_deleted_lists_just_deleted_rows(self):
        # The queryset must know it came from all_objects, even after chaining.
        live = self.make_company("Live")
        dead = self.make_company("Dead")
        Company.objects.filter(pk=dead.pk).delete()

        pks = set(Company.all_objects.all().only_deleted().values_list("pk", flat=True))

        self.assertIn(dead.pk, pks)
        self.assertNotIn(live.pk, pks)

    def test_queryset_only_deleted_needs_all_objects(self):
        with self.assertRaises(ValueError):
            Company.objects.all().only_deleted()

    def test_queryset_only_deleted_survives_chained_calls(self):
        dead = self.make_company("Dead")
        Company.objects.filter(pk=dead.pk).delete()

        queryset = Company.all_objects.filter(name="Dead").order_by("pk").only_deleted()

        self.assertEqual(list(queryset.values_list("pk", flat=True)), [dead.pk])

    def test_queryset_keeps_the_all_objects_flag_through_values_and_pickle(self):
        queryset = Company.all_objects.all()

        self.assertTrue(queryset.values("pk").deleted_also)
        self.assertTrue(pickle.loads(pickle.dumps(queryset)).deleted_also)
        self.assertFalse(Company.objects.all().deleted_also)
