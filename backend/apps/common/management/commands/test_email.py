import smtplib
import socket
from django.core.management.base import BaseCommand, CommandError
from django.core.mail import get_connection, EmailMultiAlternatives
from django.conf import settings
from django.utils import timezone


def mask_string(val: str) -> str:
    if not val:
        return "[NOT SET]"
    if len(val) <= 4:
        return "***"
    return val[:2] + "*" * (len(val) - 4) + val[-2:]


def mask_email(val: str) -> str:
    if not val or '@' not in val:
        return mask_string(val)
    local, domain = val.split('@', 1)
    if len(local) <= 2:
        masked_local = local[0] + "*"
    else:
        masked_local = local[0] + "*" * (len(local) - 2) + local[-1]
    return f"{masked_local}@{domain}"


class Command(BaseCommand):
    help = (
        "Safely audits active SMTP configuration and sends a test email ONLY when explicitly requested with --send.\n"
        "Never exposes raw secrets or passwords in output."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--to',
            dest='recipient',
            type=str,
            default=None,
            help="Recipient email address for live email verification."
        )
        parser.add_argument(
            '--send',
            action='store_true',
            dest='send_live',
            default=False,
            help="Explicit confirmation flag required to actually send a test email."
        )

    def handle(self, *args, **options):
        recipient = options.get('recipient')
        send_live = options.get('send_live')

        backend = getattr(settings, 'EMAIL_BACKEND', '')
        host = getattr(settings, 'EMAIL_HOST', '')
        port = getattr(settings, 'EMAIL_PORT', 587)
        user = getattr(settings, 'EMAIL_HOST_USER', '')
        password = getattr(settings, 'EMAIL_HOST_PASSWORD', '')
        use_tls = getattr(settings, 'EMAIL_USE_TLS', False)
        use_ssl = getattr(settings, 'EMAIL_USE_SSL', False)
        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', '')

        self.stdout.write(self.style.MIGRATE_HEADING("=== Fleetora SMTP & Email Configuration Audit ==="))
        self.stdout.write(f"EMAIL_BACKEND       : {backend}")
        self.stdout.write(f"EMAIL_HOST / SMTP   : {host or '[EMPTY]'}")
        self.stdout.write(f"EMAIL_PORT          : {port}")
        self.stdout.write(f"EMAIL_USE_TLS       : {use_tls}")
        self.stdout.write(f"EMAIL_USE_SSL       : {use_ssl}")
        self.stdout.write(f"EMAIL_HOST_USER     : {mask_email(user)}")
        self.stdout.write(f"EMAIL_HOST_PASSWORD : {'[CONFIGURED - ' + str(len(password)) + ' chars]' if password else '[NOT SET]'}")
        self.stdout.write(f"DEFAULT_FROM_EMAIL  : {from_email}")
        self.stdout.write("=" * 50)

        # 1. Connectivity test (Dry run socket probe)
        if host:
            self.stdout.write(f"[*] Testing network reachability to {host}:{port}...")
            try:
                sock = socket.create_connection((host, int(port)), timeout=5.0)
                sock.close()
                self.stdout.write(self.style.SUCCESS(f"[OK] TCP connection to {host}:{port} succeeded."))
            except Exception as e:
                self.stdout.write(self.style.WARNING(f"[WARNING] Could not establish TCP connection to {host}:{port}: {e}"))
        else:
            if 'console' in backend:
                self.stdout.write(self.style.SUCCESS("[OK] Console email backend active (messages output to stdout)."))
            else:
                self.stdout.write(self.style.WARNING("[WARNING] No EMAIL_HOST configured."))

        # 2. If --send is NOT provided, stop safely (Audit only)
        if not send_live:
            self.stdout.write("\n[DRY RUN COMPLETE] No email was transmitted.")
            self.stdout.write("To dispatch a live verification email, re-run with:")
            self.stdout.write(self.style.NOTICE("  python backend/manage.py test_email --send --to your-email@example.com\n"))
            return

        # 3. Live send requested
        if not recipient:
            raise CommandError("Recipient email is required when --send is specified. Usage: --send --to your-email@example.com")

        self.stdout.write(f"\n[*] Initiating live verification email to: {recipient}...")

        timestamp = timezone.now().strftime("%Y-%m-%d %H:%M:%S UTC")
        subject = f"[Fleetora] SMTP Verification Test - {timestamp}"
        
        text_content = (
            f"Fleetora Transport & Fleet Management Platform\n"
            f"SMTP Integration Verification\n"
            f"--------------------------------------------------\n"
            f"Timestamp: {timestamp}\n"
            f"Server Environment: {getattr(settings, 'DJANGO_ENV', 'development')}\n"
            f"Backend: {backend}\n"
            f"Sender: {from_email}\n\n"
            f"This email confirms that your SMTP delivery pipeline is operational.\n"
        )

        html_content = (
            f"<div style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;'>"
            f"<h2 style='color: #0d9488; margin-top: 0;'>Fleetora SMTP Verification</h2>"
            f"<p style='color: #334155;'>This test email confirms that your SMTP credentials and delivery settings are configured correctly.</p>"
            f"<div style='background: #f8fafc; padding: 16px; border-radius: 6px; margin: 20px 0;'>"
            f"<p style='margin: 4px 0;'><strong>Timestamp:</strong> {timestamp}</p>"
            f"<p style='margin: 4px 0;'><strong>Backend:</strong> {backend}</p>"
            f"<p style='margin: 4px 0;'><strong>From:</strong> {from_email}</p>"
            f"</div>"
            f"<p style='color: #64748b; font-size: 13px;'>Fleetora Platform &bull; Move Smarter.</p>"
            f"</div>"
        )

        try:
            connection = get_connection(fail_silently=False)
            connection.open()

            msg = EmailMultiAlternatives(
                subject=subject,
                body=text_content,
                from_email=from_email,
                to=[recipient],
                connection=connection,
            )
            msg.attach_alternative(html_content, "text/html")
            sent_count = msg.send()
            connection.close()

            if sent_count == 1:
                self.stdout.write(self.style.SUCCESS(
                    f"\n[SUCCESS] Test email successfully dispatched and accepted by SMTP server for delivery to {recipient}."
                ))
            else:
                self.stdout.write(self.style.ERROR(
                    f"\n[FAILURE] SMTP server returned 0 sent messages for {recipient}."
                ))
        except smtplib.SMTPAuthenticationError as e:
            self.stdout.write(self.style.ERROR(f"\n[FAILURE] SMTP Authentication Error: {e}"))
            if host and 'gmail' in host.lower():
                self.stdout.write(self.style.NOTICE(
                    "TIP FOR GMAIL: Ensure you are using a 16-character Google App Password (not your primary password) "
                    "with 2-Step Verification enabled on your Google account."
                ))
        except smtplib.SMTPException as e:
            self.stdout.write(self.style.ERROR(f"\n[FAILURE] SMTP Protocol Error: {e}"))
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"\n[FAILURE] Unexpected error during email delivery: {e}"))
