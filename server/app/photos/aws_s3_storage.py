"""Legacy migration import path, backed by local filesystem storage only."""

from django.core.files.storage import FileSystemStorage
from django.utils.deconstruct import deconstructible


@deconstructible
class AWSS3Storage(FileSystemStorage):
    """Keep historical migration files importable without an AWS dependency."""
