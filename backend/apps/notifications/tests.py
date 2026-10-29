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
