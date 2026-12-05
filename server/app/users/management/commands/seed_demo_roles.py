from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand
from django.db import transaction
from guardian.shortcuts import assign_perm


DEMO_ADMIN_GRANTS = (
    ("api", "company", "view_company"),
    ("api", "company", "add_company"),
    ("api", "company", "change_company"),
    ("api", "company", "delete_company"),
    ("users", "authuser", "view_authuser"),
    ("users", "authuser", "add_authuser"),
    ("users", "authuser", "change_authuser"),
)


class Command(BaseCommand):
    help = "Create the demo role groups and their documented permissions."

    @transaction.atomic
    def handle(self, *args, **options):
        demo_admin, _ = Group.objects.get_or_create(name="demo_admin")
        Group.objects.get_or_create(name="hr_user")
        Group.objects.get_or_create(name="dashboard_user")

        for app_label, model, codename in DEMO_ADMIN_GRANTS:
            permission = Permission.objects.get(
                content_type__app_label=app_label,
                content_type__model=model,
                codename=codename,
            )
            assign_perm(permission, demo_admin)

        self.stdout.write(self.style.SUCCESS("Demo role groups are ready."))
