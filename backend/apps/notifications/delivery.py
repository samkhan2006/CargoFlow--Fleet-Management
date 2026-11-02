import os
import logging
from abc import ABC, abstractmethod
from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone
from apps.notifications.models import Notification, NotificationPreference, NotificationLog

logger = logging.getLogger('fleetora.notifications')


# --------------------------------------------------------------------------
# Provider Abstractions
# --------------------------------------------------------------------------

class BaseSMSProvider(ABC):
    @abstractmethod
    def send_sms(self, to_phone: str, message: str) -> dict:
        """Send SMS to mobile number. Returns dict with status and provider_id."""
        pass


class TwilioSMSProvider(BaseSMSProvider):
    def __init__(self, account_sid: str, auth_token: str, from_phone: str):
        self.account_sid = account_sid
        self.auth_token = auth_token
        self.from_phone = from_phone

    def send_sms(self, to_phone: str, message: str) -> dict:
        try:
            from twilio.rest import Client
            client = Client(self.account_sid, self.auth_token)
            msg = client.messages.create(body=message, from_=self.from_phone, to=to_phone)
            return {'status': 'sent', 'provider_response_id': msg.sid}
        except Exception as e:
            logger.error(f"Twilio SMS delivery failure: {str(e)}")
            return {'status': 'failed', 'error': str(e)}


class ConsoleSMSProvider(BaseSMSProvider):
    """Sandbox/dev simulated provider for SMS when no external API credentials are provided."""
    def send_sms(self, to_phone: str, message: str) -> dict:
        logger.info(f"[SIMULATED SMS] To: {to_phone} | Message: {message[:80]}...")
        return {
            'status': 'simulated',
            'provider_response_id': f"sim-sms-{int(timezone.now().timestamp())}",
            'notes': 'Sent via Console Sandbox Provider'
        }


class BaseWhatsAppProvider(ABC):
    @abstractmethod
    def send_message(self, to_phone: str, body: str) -> dict:
        """Send WhatsApp message to destination number."""
        pass


class MetaWhatsAppProvider(BaseWhatsAppProvider):
    """Meta WhatsApp Cloud API integration."""
    def __init__(self, token: str, phone_number_id: str):
        self.token = token
        self.phone_number_id = phone_number_id

    def send_message(self, to_phone: str, body: str) -> dict:
        import urllib.request
        import json
        url = f"https://graph.facebook.com/v19.0/{self.phone_number_id}/messages"
        clean_phone = to_phone.replace('+', '').replace('-', '').replace(' ', '')
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": clean_phone,
            "type": "text",
            "text": {"preview_url": False, "body": body}
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode('utf-8'),
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json"
            }
        )
        try:
            with urllib.request.urlopen(req, timeout=5) as response:
                res_data = json.loads(response.read().decode())
                msg_id = res_data.get('messages', [{}])[0].get('id', 'wa-ok')
                return {'status': 'sent', 'provider_response_id': msg_id}
        except Exception as e:
            logger.error(f"WhatsApp Cloud API failure: {str(e)}")
            return {'status': 'failed', 'error': str(e)}


class ConsoleWhatsAppProvider(BaseWhatsAppProvider):
    """Sandbox/dev simulated provider for WhatsApp."""
    def send_message(self, to_phone: str, body: str) -> dict:
        logger.info(f"[SIMULATED WHATSAPP] To: {to_phone} | Body: {body[:80]}...")
        return {
            'status': 'simulated',
            'provider_response_id': f"sim-wa-{int(timezone.now().timestamp())}",
            'notes': 'Sent via WhatsApp Sandbox Provider'
        }


# --------------------------------------------------------------------------
# Provider Factory Helpers
# --------------------------------------------------------------------------

def get_sms_provider() -> BaseSMSProvider:
    account_sid = os.getenv('TWILIO_ACCOUNT_SID')
    auth_token = os.getenv('TWILIO_AUTH_TOKEN')
    from_phone = os.getenv('TWILIO_PHONE_NUMBER') or os.getenv('TWILIO_FROM_PHONE')

    if account_sid and auth_token and from_phone:
        return TwilioSMSProvider(account_sid, auth_token, from_phone)
    return ConsoleSMSProvider()


def get_whatsapp_provider() -> BaseWhatsAppProvider:
    token = os.getenv('WHATSAPP_API_TOKEN')
    phone_id = os.getenv('WHATSAPP_PHONE_NUMBER_ID')

    if token and phone_id:
        return MetaWhatsAppProvider(token, phone_id)
    return ConsoleWhatsAppProvider()


# --------------------------------------------------------------------------
# Centralized Notification Dispatcher
# --------------------------------------------------------------------------

class NotificationDispatcher:
    @staticmethod
    def get_or_create_preferences(user, company):
        prefs, _ = NotificationPreference.objects.get_or_create(
            user=user,
            company=company,
            defaults={
                'email_enabled': True,
                'sms_enabled': False,
                'whatsapp_enabled': False,
                'in_app_enabled': True,
            }
        )
        return prefs

    @classmethod
    def dispatch(
        cls,
        company,
        template_name: str,
        subject: str,
        message: str,
        user=None,
        recipient_email: str = None,
        recipient_phone: str = None,
        link_url: str = '',
        severity: str = 'info',
        notification_type: str = 'general',
        forced_channels: list = None,
        event_category: str = None
    ):
        """
        Multi-channel dispatch logic honoring company/user preferences,
        logging execution results into NotificationLog, and updating in-app alerts.
        """
        logs = []
        prefs = None

        # Resolve event category for preference checks
        if not event_category:
            if template_name in ['trip_dispatched', 'trip_assigned'] or notification_type in ['trip_assigned', 'trip_dispatched']:
                event_category = 'trip_dispatch'
            elif template_name in ['trip_delay'] or notification_type in ['delay_alert', 'trip_delayed']:
                event_category = 'delays'
            elif 'breakdown' in template_name or 'breakdown' in notification_type:
                event_category = 'breakdowns'
            elif template_name in ['pod_confirmed'] or notification_type in ['trip_completed', 'pod_captured']:
                event_category = 'pod'
            elif template_name in ['maintenance_due'] or notification_type in ['maintenance_due']:
                event_category = 'maintenance'
            elif 'invoice' in template_name or 'invoice' in notification_type:
                event_category = 'invoices'

        if user:
            prefs = cls.get_or_create_preferences(user, company)
            # Check event category toggle
            if event_category:
                pref_field = f"notify_{event_category}"
                if hasattr(prefs, pref_field) and not getattr(prefs, pref_field):
                    logger.info(f"Notification suppressed for {user.email}: {pref_field} is disabled.")
                    return []

            if not recipient_email and user.email:
                recipient_email = user.email
            if not recipient_phone and user.phone:
                recipient_phone = user.phone

        # Determine target channels
        channels = forced_channels or []
        if not channels:
            if not prefs:
                channels = ['email', 'in_app']
            else:
                if prefs.in_app_enabled:
                    channels.append('in_app')
                if prefs.email_enabled and recipient_email:
                    channels.append('email')
                if prefs.sms_enabled and recipient_phone:
                    channels.append('sms')
                if prefs.whatsapp_enabled and recipient_phone:
                    channels.append('whatsapp')

        company_name = company.name if company else "CargoFlow Platform"
        branded_subject = f"[{company_name}] {subject}"
        branded_content = f"{message}\n\n---\nDelivered via {company_name} • CargoFlow Fleet Management Platform"

        # 1. In-App Notification
        if 'in_app' in channels and user:
            notif = Notification.objects.create(
                company=company,
                user=user,
                title=subject,
                message=message,
                notification_type=notification_type,
                severity=severity,
                link_url=link_url
            )
            log = NotificationLog.objects.create(
                company=company,
                user=user,
                channel='in_app',
                recipient=user.email,
                template_name=template_name,
                subject=subject,
                content=message,
                status='delivered',
                provider_response_id=str(notif.id)
            )
            logs.append(log)

        # 2. Email Delivery
        if 'email' in channels and recipient_email:
            email_status = 'sent'
            err_msg = ''
            provider_id = ''
            try:
                # Use django.core.mail.send_mail
                from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'no-reply@fleetora.app')
                send_mail(
                    branded_subject,
                    branded_content,
                    from_email,
                    [recipient_email],
                    fail_silently=False
                )
                provider_id = f"smtp-{int(timezone.now().timestamp())}"
            except Exception as e:
                logger.warning(f"Email delivery failed for {recipient_email}: {str(e)}")
                email_status = 'simulated' if settings.DEBUG else 'failed'
                err_msg = str(e)
                provider_id = f"sim-email-{int(timezone.now().timestamp())}"

            log = NotificationLog.objects.create(
                company=company,
                user=user,
                channel='email',
                recipient=recipient_email,
                template_name=template_name,
                subject=branded_subject,
                content=branded_content,
                status=email_status,
                error_message=err_msg,
                provider_response_id=provider_id
            )
            logs.append(log)

        # 3. SMS Delivery
        if 'sms' in channels and recipient_phone:
            sms_provider = get_sms_provider()
            sms_res = sms_provider.send_sms(recipient_phone, f"{branded_subject}: {message[:120]}")
            log = NotificationLog.objects.create(
                company=company,
                user=user,
                channel='sms',
                recipient=recipient_phone,
                template_name=template_name,
                subject=branded_subject,
                content=message,
                status=sms_res.get('status', 'sent'),
                error_message=sms_res.get('error', ''),
                provider_response_id=sms_res.get('provider_response_id', '')
            )
            logs.append(log)

        # 4. WhatsApp Delivery
        if 'whatsapp' in channels and recipient_phone:
            wa_provider = get_whatsapp_provider()
            wa_res = wa_provider.send_message(recipient_phone, f"*{branded_subject}*\n\n{message}")
            log = NotificationLog.objects.create(
                company=company,
                user=user,
                channel='whatsapp',
                recipient=recipient_phone,
                template_name=template_name,
                subject=branded_subject,
                content=message,
                status=wa_res.get('status', 'sent'),
                error_message=wa_res.get('error', ''),
                provider_response_id=wa_res.get('provider_response_id', '')
            )
            logs.append(log)

        return logs
