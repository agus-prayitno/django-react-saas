import os

from celery import Celery
from celery.schedules import crontab
from django.conf import settings

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'o3.settings')
app = Celery('team_sessions_demo')

from celery.utils.log import get_task_logger
logger = get_task_logger(__name__)

# Using a String here means the worker will always find the configuration information
app.config_from_object('django.conf:settings', namespace='CELERY')
app.autodiscover_tasks(lambda: settings.INSTALLED_APPS)


app.conf.beat_schedule = {
    # Executes every first day of month at 0:11 a.m. UTC
    'send-licence-email-every-first-day-of-month': {
        'task': 'users.tasks.send_licence_notification_mail',
        'schedule': crontab(hour=0, minute=11, day_of_month=1),
        'args': (),
    },
    # Executes every day at 21:11 p.m. UTC
    'send-upcoming-session-reminder-every-day': {
        'task': 'users.tasks.send_upcoming_session_reminder',
        'schedule': crontab(hour=21, minute=11),
        'args': (),
    },
    # Executes every day at 21:41 p.m. UTC
    'send-closing-session-reminder-every-day': {
        'task': 'users.tasks.send_session_closing_reminder',
        'schedule': crontab(hour=21, minute=41),
        'args': (),
    },
}
