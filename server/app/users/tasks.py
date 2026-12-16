import datetime as dt

import pytz
from celery.utils.log import get_task_logger
from django.conf import settings
from django.contrib.auth import get_user_model
from django.utils import translation
from django.utils.crypto import get_random_string
from django.utils.translation import gettext as _

from api.models import Company
from api.utils import MailAdapter, TokenGenerator, user_pk_to_url_str
from o3.celery import app
from users.models import (
    USER_STATUS_ACTIVE,
    USER_STATUS_DEACTIVATED,
    USER_STATUS_NOT_YET_ACTIVE,
    Session,
)


def send_hr_mail(email):
    adapter = MailAdapter(request=None)
    template = 'emails/user_hr_email.html'
    subject = _('You have been granted access to the administrator area')
    context = {}
    user = get_user_model().objects.get(email=email)
    company = Company.objects.get(id=user.company.id)
    if company.enable_login_uuid:
        context['admin_url'] = settings.HR_ADMIN_URL + '/login/' + str(company.uuid) + '/'
    else:
        context['admin_url'] = settings.HR_ADMIN_URL
    adapter.send_mail(template=template, subject=subject, email=email, context=context)


def send_hr_removed_mail(email):
    adapter = MailAdapter(request=None)
    template = 'emails/user_hr_removed_email.html'
    subject = _('Your access to the administrator area has been removed')
    adapter.send_mail(
        template=template,
        subject=subject,
        email=email,
        context={'admin_url': settings.HR_ADMIN_URL},
    )


def send_contact_mail(data, request):
    adapter = MailAdapter(request=request)
    template = 'emails/contact_email.html'
    subject = _('An inquiry email')
    adapter.send_mail(
        template=template,
        subject=subject,
        email=settings.CONTACT_EMAIL_TO,
        context={
            'contactContent': data['contactContent'],
            'username': request.user.username,
            'email': request.user.email,
            'company': request.user.company,
        },
        from_email=settings.CONTACT_EMAIL_FROM,
    )


@app.task(bind=True)
def activate_users(self, all_validated_data_by_id):
    updated_users = []
    for key, value in all_validated_data_by_id.items():
        user = get_user_model().objects.filter(uuid=key)
        user.update(**value)
        updated_users.append(user.first().id)
        logger.info(f'Activating user {user.first().username}')
    return _('Users were altered')


@app.task(bind=True)
def send_emails(self, all_validated_data_by_id):
    adapter = MailAdapter(request=None)
    context = {}

    def generate_new_token(user):
        passwordObject = TokenGenerator()
        password = get_random_string(length=12)
        # dummy password
        user.password = password
        user.save()
        token = passwordObject.make_token(user)
        return token

    for key, value in all_validated_data_by_id.items():
        user = get_user_model().objects.get(uuid=key)
        if user.language and user.language in dict(settings.LANGUAGES):
            translation.activate(user.language)
            logger.info(f'Language changed to {user.language}')
        else:
            translation.activate('ja')

        if 'reactivate' in value:
            if value['previous_is_activated'] == USER_STATUS_ACTIVE:
                template = 'emails/user_activation_email.html'
                token = generate_new_token(user)
                crypted = user_pk_to_url_str(user)
                concat_url = settings.ACTIVATION_URL + str(crypted) + '/' + str(token)
                context['user_activation_url'] = concat_url
                company = Company.objects.get(id=user.company.id)
                if company.enable_login_uuid:
                    context['login_url'] = (
                        settings.FRONTEND_URL + '/login/' + str(company.uuid) + '/'
                    )
                else:
                    context['login_url'] = settings.FRONTEND_URL
                subject = _('Your account has been activated')
                logger.info(f'Sending email for user {user.username}')
            else:
                logger.info('Nothing to update, skipping this user')
                continue

        elif (
            value['is_activated'] == USER_STATUS_ACTIVE
            and value['previous_is_activated'] == USER_STATUS_NOT_YET_ACTIVE
        ):
            template = 'emails/user_activation_email.html'
            token = generate_new_token(user)
            crypted = user_pk_to_url_str(user)
            company = Company.objects.get(id=user.company.id)
            concat_url = settings.ACTIVATION_URL + str(crypted) + '/' + str(token)
            if user.language:
                concat_url = concat_url + '?language=' + user.language
            context['user_activation_url'] = concat_url
            if company.enable_login_uuid:
                context['login_url'] = settings.FRONTEND_URL + '/login/' + str(company.uuid) + '/'
            else:
                context['login_url'] = settings.FRONTEND_URL
            subject = _('Your account has been activated')
            logger.info(f'Sending email for user {user.username}')

        elif (
            value['is_activated'] == USER_STATUS_DEACTIVATED
            and value['previous_is_activated'] == 'active'
        ):
            template = 'emails/user_deactivation_email.html'
            subject = _('Your account has been deactivated.')
            context = {'deactivation_url': settings.DEACTIVATION_URL}
            logger.info(f'Deactivating user {user.username}')

        elif (
            value['is_activated'] == USER_STATUS_ACTIVE
            and value['previous_is_activated'] == USER_STATUS_DEACTIVATED
        ):
            template = 'emails/user_reactivation_email.html'
            subject = _('Your account has been reactivated')
            context = {'reactivation_url': settings.REACTIVATION_URL}

            logger.info(f'Reactivating user {user.username}')
        else:
            logger.info('Nothing to update, skipping this user')
            continue

        adapter.send_mail(template=template, subject=subject, email=user.email, context=context)
        if user.is_activated == 'active' and user.groups.filter(name='hr_user').exists():
            send_hr_mail(user.email)
    return _('Email were send')


def activate_user_language(user):
    if user.language and user.language in dict(settings.LANGUAGES):
        translation.activate(user.language)
        logger.info(f'Language for {user.email} is changed to {user.language}')
    else:
        translation.activate('ja')


@app.task(bind=True)
def send_licence_update_mail(self, company_id):
    company = Company.objects.get(id=company_id)
    if company.skip_update_mail:
        return _('Licence update email for {company} were skipped.'.format(company=company.name))

    adapter = MailAdapter(request=None)
    template = 'emails/licence_update_email.html'

    for user in get_hr_user_list(company):
        try:
            activate_user_language(user)
            subject = _('Notice of contract renewal')
            adapter.send_mail(
                template=template,
                subject=subject,
                email=user.email,
                context={
                    'active_users': len(company.employees.all().filter(is_activated='active')),
                    'licence_volumes': company.volume,
                },
            )
            logger.info(f'Sending licence update email to {user.email}')
        except Exception as err:
            raise RuntimeError(
                f'Failed to send licence update email for company id {company.id} to {user.email}',
                err,
            ) from err

    return _(
        'Completed licence update notification mail for {company}.'.format(company=company.name)
    )


@app.task(bind=True)
def send_licence_stop_mail(self, company_id):
    adapter = MailAdapter(request=None)
    template = 'emails/licence_stop_email.html'

    company = Company.objects.get(id=company_id)
    for user in get_hr_user_list(company):
        try:
            activate_user_language(user)
            subject = _('Contract cancellation')
            adapter.send_mail(template=template, subject=subject, email=user.email, context={})
            logger.info(f'Sending licence stop email to {user.email}')
        except Exception as err:
            raise RuntimeError(
                f'Failed to send licence stop email for company id {company.id} to {user.email}',
                err,
            ) from err

    return _('Completed licence stop notification mail for {company}.'.format(company=company.name))


@app.task(bind=True)
def send_licence_change_mail(self, company_id):
    adapter = MailAdapter(request=None)
    template = 'emails/licence_change_email.html'

    company = Company.objects.get(id=company_id)
    company_history = company.history.order_by('-history_date')
    company_history_last = company_history.first()
    if company.history.count() > 1:
        last_previous_history = company_history[1]
    else:
        last_previous_history = company_history_last

    active_users = len(company.employees.all().filter(is_activated=USER_STATUS_ACTIVE))

    if active_users > company_history_last.volume:
        template = 'emails/licence_change_email_with_warning.html'

    for user in get_hr_user_list(company):
        try:
            activate_user_language(user)
            subject = _('Change of contract details')
            adapter.send_mail(
                template=template,
                subject=subject,
                email=user.email,
                context={
                    'active_users': active_users,
                    'licence_volumes': company_history_last.volume,
                    'prev_licence_volumes': last_previous_history.volume,
                    'admin_url': settings.HR_ADMIN_URL,
                },
            )
            logger.info(f'Sending licence change email to {user.email}')
        except Exception as err:
            raise RuntimeError(
                f'Failed to send licence change email for company id {company.id} to {user.email}',
                err,
            ) from err

    return _(
        'Completed licence change notification mail for {company}.'.format(company=company.name)
    )


def get_hr_user_list(company):
    return company.employees.filter(groups__name='hr_user').filter(is_activated=USER_STATUS_ACTIVE)


def within_last_month(date):
    if date is None:
        return False
    today = dt.date.today()
    if today.year == date.year:
        return today.month - date.month == 1
    elif today.year - date.year == 1:
        return date.month == 12 and today.month == 1
    else:
        return False


@app.task(bind=True)
def send_licence_notification_mail(self):
    for company in Company.objects.all():
        execute_licence_notification_mail.apply_async([company.id])


@app.task(bind=True)
def execute_licence_notification_mail(self, company_id):
    email_flag = -1
    try:
        company = Company.objects.get(id=company_id)
        last_history = company.history.order_by('history_date').last()
        today = dt.date.today()

        if within_last_month(company.to_date):
            logger.info(f'{company.name}: licence was expired within last month')
            email_flag = 0
            send_licence_stop_mail.apply_async([company.id])
        elif last_history is None:
            if company.to_date is None:
                logger.info(
                    f'{company.name}: no licence change so far and licence expiration is not set'
                )
                email_flag = 1
                send_licence_update_mail.apply_async([company.id])
            elif today < company.to_date:
                logger.info(
                    f'{company.name}: no licence change so far and licence is not expired yet'
                )
                email_flag = 1
                send_licence_update_mail.apply_async([company.id])
        else:
            if within_last_month(last_history.history_date.date()):
                if last_history.volume != 0:
                    if last_history.prev_record is None:
                        logger.info(f'{company.name}: new registered company')
                        email_flag = 1
                        send_licence_update_mail.apply_async([company.id])
                    else:
                        if last_history.prev_record.volume == last_history.volume:
                            logger.info(f'{company.name}: no licence change within last month')
                            email_flag = 1
                            send_licence_update_mail.apply_async([company.id])
                        else:
                            logger.info(
                                f'{company.name}: licence is changed to {last_history.volume} within last month'
                            )
                            email_flag = 2
                            send_licence_change_mail.apply_async([company.id])
            else:
                if company.to_date is None:
                    logger.info(
                        f'{company.name}: no licence change within last month and licence expiration is not set'
                    )
                    email_flag = 1
                    send_licence_update_mail.apply_async([company.id])
                elif today < company.to_date:
                    logger.info(
                        f'{company.name}: no licence change within last month and licence is not expired'
                    )
                    email_flag = 1
                    send_licence_update_mail.apply_async([company.id])
    except Exception as err:
        raise RuntimeError(
            f'Monthly licence notification for company id {company_id} was failed'
        ) from err
    return email_flag


@app.task(bind=True)
def send_relationship_approval_mail(self, approved_user_id, recipient_user_id):
    adapter = MailAdapter(request=None)
    template = 'emails/relationship_approval_email.html'
    try:
        approved_user = get_user_model().objects.get(id=approved_user_id)
        recipient_user = get_user_model().objects.get(id=recipient_user_id)
        activate_user_language(recipient_user)
        subject = _('Request acknowledged.')
        adapter.send_mail(
            template=template,
            subject=subject,
            email=recipient_user.email,
            context={
                'first_name': approved_user.first_name,
                'last_name': approved_user.last_name,
                'url': settings.FRONTEND_URL,
            },
        )
        logger.info(f'Sending relationship approval notification to {recipient_user.email}')
    except Exception as err:
        raise RuntimeError(
            f'Failed to send relationship approval notification to {recipient_user.email}', err
        ) from err


@app.task(bind=True)
def send_session_comment_notification_mail(
    self, commented_user_id, recipient_user_id, session_uuid, comment
):
    adapter = MailAdapter(request=None)
    template = 'emails/session_comment_notification_email.html'
    try:
        commented_user = get_user_model().objects.get(id=commented_user_id)
        recipient_user = get_user_model().objects.get(id=recipient_user_id)
        activate_user_language(recipient_user)
        subject = _('A session comment was posted.')
        adapter.send_mail(
            template=template,
            subject=subject,
            email=recipient_user.email,
            context={
                'first_name': commented_user.first_name,
                'last_name': commented_user.last_name,
                'url': settings.FRONTEND_URL
                + '/session/'
                + str(commented_user.uuid)
                + '/view/'
                + str(session_uuid),
                'comment': comment,
            },
        )
        logger.info(f'Sending session comment notification to {recipient_user.email}')
    except Exception as err:
        raise RuntimeError(
            f'Failed to send session comment notification to {recipient_user.email}', err
        ) from err


def _get_utc_from_local(date_time, local_tz=None):
    if local_tz is None:
        local_tz = pytz.timezone(settings.TIME_ZONE)
    local_time = local_tz.normalize(local_tz.localize(date_time))
    return local_time.astimezone(pytz.utc)


@app.task(bind=True)
def send_session_closing_reminder(self):
    try:
        today = dt.datetime.fromordinal(dt.date.today().toordinal())
        today_utc = _get_utc_from_local(today)
        yesterday_utc_start = today_utc + dt.timedelta(days=-1)
        yesterday_utc_end = today_utc + dt.timedelta(seconds=-1)
        yesterday_sessions = Session.objects.filter(
            date__range=[yesterday_utc_start, yesterday_utc_end]
        )

        for session in yesterday_sessions:
            if session.subordinate_rating is None:
                execute_session_closing_reminder_mail.apply_async(
                    [session.subordinate_id_id, str(session.manager_id.uuid), str(session.uuid)]
                )
    except Exception as err:
        raise RuntimeError(
            f'Session closing reminder task on {dt.date.today()} is failed', err
        ) from err


@app.task(bind=True)
def execute_session_closing_reminder_mail(self, user_id, partner_uuid, session_uuid):
    adapter = MailAdapter(request=None)
    template = 'emails/session_closing_reminder_email.html'
    try:
        user = get_user_model().objects.get(id=user_id)
        partner = get_user_model().objects.get(uuid=partner_uuid)
        activate_user_language(user)
        subject = _('Please input your evaluation.')
        adapter.send_mail(
            template=template,
            subject=subject,
            email=user.email,
            context={
                'first_name': partner.first_name,
                'last_name': partner.last_name,
                'url': settings.FRONTEND_URL + '/session/' + partner_uuid + '/view/' + session_uuid,
            },
        )
        logger.info(f'Sending session closing reminder notification to {user.email}')
    except Exception as err:
        raise RuntimeError(
            f'Failed to send session closing reminder notification to {user.email}', err
        ) from err
    return _(
        'Completed session closing reminder notification mail for {email}.'.format(email=user.email)
    )


@app.task(bind=True)
def send_upcoming_session_reminder(self):
    try:
        today = dt.datetime.fromordinal(dt.date.today().toordinal())
        today_utc = _get_utc_from_local(today)
        tomorrow_utc_start = today_utc + dt.timedelta(days=1)
        tomorrow_utc_end = today_utc + dt.timedelta(days=2, seconds=-1)
        tomorrow_sessions = Session.objects.filter(
            date__range=[tomorrow_utc_start, tomorrow_utc_end]
        )

        for session in tomorrow_sessions:
            execute_upcoming_session_reminder_mail.apply_async(
                [session.subordinate_id_id, str(session.manager_id.uuid), str(session.uuid)]
            )
            execute_upcoming_session_reminder_mail.apply_async(
                [session.manager_id_id, str(session.subordinate_id.uuid), str(session.uuid)]
            )
    except Exception as err:
        raise RuntimeError(
            f'Upcoming session reminder task on {dt.date.today()} is failed', err
        ) from err


@app.task(bind=True)
def execute_upcoming_session_reminder_mail(self, user_id, partner_uuid, session_uuid):
    adapter = MailAdapter(request=None)
    template = 'emails/upcoming_session_reminder_email.html'
    try:
        user = get_user_model().objects.get(id=user_id)
        partner = get_user_model().objects.get(uuid=partner_uuid)
        activate_user_language(user)
        subject = _('Please prepare for your session with {first_name} {last_name}.').format(
            first_name=partner.first_name, last_name=partner.last_name
        )
        adapter.send_mail(
            template=template,
            subject=subject,
            email=user.email,
            context={
                'first_name': partner.first_name,
                'last_name': partner.last_name,
                'url': settings.FRONTEND_URL + '/session/' + partner_uuid + '/view/' + session_uuid,
            },
        )
        logger.info(f'Sending upcoming session reminder notification to {user.email}')
    except Exception as err:
        raise RuntimeError(
            f'Failed to send upcoming session reminder notification to {user.email}', err
        ) from err
    return _(
        'Completed upcoming session reminder notification mail for {email}.'.format(
            email=user.email
        )
    )


logger = get_task_logger(__name__)
