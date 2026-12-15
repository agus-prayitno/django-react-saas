from datetime import date

from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Q

from api.models import Company
from users.models import AuthUser


class Command(BaseCommand):
    help = "Create predictable local accounts for frontend browser checks."

    @transaction.atomic
    def handle(self, *args, **options):
        self.stdout.write("Creating isolated frontend test accounts.")
        company, _ = Company.all_objects.update_or_create(
            name="Frontend Browser Test Company",
            defaults={
                "from_date": date(2020, 1, 1),
                "to_date": None,
                "volume": 25,
                "order_id": "frontend-e2e-local",
                "is_deleted": False,
            },
        )
        roles = {group.name: group for group in Group.objects.all()}
        password = "LocalOnly-Test-2468"
        accounts = (
            ("e2e-admin@example.test", "Frontend", "Admin", "demo_admin"),
            ("e2e-client@example.test", "Frontend", "Client", "dashboard_user"),
        )
        for email, first_name, last_name, role_name in accounts:
            # A soft deleted account has its email renamed and the original
            # moved to old_email, so match both to restore the same row.
            existing = AuthUser.all_objects.filter(
                Q(email=email) | Q(old_email=email)
            ).first()
            lookup = {"pk": existing.pk} if existing else {"email": email}
            user, _ = AuthUser.all_objects.update_or_create(
                **lookup,
                defaults={
                    "email": email,
                    "old_email": "",
                    "username": email,
                    "first_name": first_name,
                    "last_name": last_name,
                    "company": company,
                    "is_active": True,
                    "is_deleted": False,
                    "is_activated": "active",
                    "department": "Frontend QA",
                    "employee_id": email.split("@")[0],
                },
            )
            user.set_password(password)
            user.groups.set([roles[role_name]])
            user.save()

        self.stdout.write(self.style.SUCCESS("Frontend test accounts are ready."))
