from rest_framework.test import APIClient
from rest_framework import status
from django.test import TestCase

from apps.accounts.models import Company, User, CompanyMembership
from apps.notifications.models import Notification
from apps.common.permissions import UserRoles


class NotificationsAppTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.company = Company.objects.create(name='Alert Transport', slug='alert-transport')

        self.user = User.objects.create_user(
            email='operator@alert.com', password='Password@123',
            role=UserRoles.DISPATCHER, company=self.company
        )
        CompanyMembership.objects.create(user=self.user, company=self.company, role=UserRoles.DISPATCHER)

        self.notif1 = Notification.objects.create(
            company=self.company, user=self.user,
            title='Trip Delayed', message='Truck MH-04-1234 reported mechanical breakdown.',
            notification_type='delay', severity='high'
        )
        self.notif2 = Notification.objects.create(
            company=self.company, user=self.user,
            title='Document Expiring', message='Vehicle RC expiring in 7 days.',
            notification_type='expiry', severity='warning'
        )

    def test_list_notifications_and_mark_read(self):
        """Test listing unread notifications and marking one read."""
        self.client.force_authenticate(user=self.user)
        res = self.client.get('/api/v1/notifications/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data['results']), 2)

        # Mark notif1 as read
        mark_res = self.client.post(f'/api/v1/notifications/{self.notif1.id}/mark_read/')
        self.assertEqual(mark_res.status_code, status.HTTP_200_OK)
        self.notif1.refresh_from_db()
        self.assertTrue(self.notif1.is_read)

    def test_mark_all_read(self):
        """Test marking all tenant notifications as read."""
        self.client.force_authenticate(user=self.user)
        res = self.client.post('/api/v1/notifications/mark_all_read/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(Notification.objects.filter(company=self.company, is_read=False).count(), 0)

    def test_notification_preferences(self):
        """Test retrieving and updating notification preferences."""
        self.client.force_authenticate(user=self.user)
        # Get defaults
        get_res = self.client.get('/api/v1/notifications/preferences/')
        self.assertEqual(get_res.status_code, status.HTTP_200_OK)
        self.assertTrue(get_res.data['email_enabled'])

        # Update preferences
        patch_res = self.client.patch('/api/v1/notifications/preferences/', {
            'sms_enabled': True,
            'whatsapp_enabled': True,
            'notify_delays': True,
        })
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertTrue(patch_res.data['sms_enabled'])
        self.assertTrue(patch_res.data['whatsapp_enabled'])

    def test_notification_dispatcher_execution(self):
        """Test dispatching notifications records an audit delivery log."""
        from apps.notifications.delivery import NotificationDispatcher
        from apps.notifications.models import NotificationLog

        logs = NotificationDispatcher.dispatch(
            company=self.company,
            user=self.user,
            template_name='trip_delay',
            subject='Trip TRP-1001 Delayed',
            message='Trip TRP-1001 delayed due to traffic jam',
            forced_channels=['email', 'in_app']
        )
        self.assertTrue(len(logs) > 0)

        # Verify NotificationLog was created
        log_records = NotificationLog.objects.filter(company=self.company)
        self.assertTrue(log_records.exists())
